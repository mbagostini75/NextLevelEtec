// Autorização do responsável, ofertas e regras de grupos. Incluído no Worker pelo build.
const CONSENT_POLICY='2026-12-30';
const CONSENT_CHILD=13;
const CONSENT_ADULT=18;
let consentSchemaReady;
async function consentEnsureSchema(env){
  if(!consentSchemaReady)consentSchemaReady=accountQuery(env,"CREATE TABLE IF NOT EXISTS user_consents (user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE, guardian_name TEXT, guardian_email TEXT, guardian_at INTEGER, groups_at INTEGER, offers_status TEXT NOT NULL DEFAULT 'nao', offers_email TEXT, offers_at INTEGER, policy TEXT)").run().catch(error=>{consentSchemaReady=null;throw error;});
  return consentSchemaReady;
}
// Quem nasceu depois desta data ainda não completou a idade (dia de São Paulo).
function consentCutoff(years){
  const today=new Date(Date.now()-3*3600*1000).toISOString().slice(0,10);
  return String(Number(today.slice(0,4))-years).padStart(4,'0')+today.slice(4);
}
const consentChildCutoff=()=>consentCutoff(CONSENT_CHILD);
const consentIsChild=birth=>birth>consentChildCutoff();
const consentIsMinor=birth=>birth>consentCutoff(CONSENT_ADULT);
function consentGuardianData(b,minorEmail){
  const birth=String(b.guardianBirth||'');
  if(b.guardianOk!=='1'&&b.guardianOk!==true)throw new Failure(400,'Um responsável precisa autorizar.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(birth)||!Number.isFinite(Date.parse(birth))||birth<'1900-01-01'||consentIsMinor(birth))throw new Failure(400,'A autorização precisa ser feita por um responsável com 18 anos ou mais.');
  const email=accountEmail(b.guardianEmail);
  if(email===minorEmail)throw new Failure(400,'O e-mail do responsável precisa ser diferente do e-mail do aluno.');
  return {guardian_name:accountText(b.guardianName,80,3),guardian_email:email,guardian_at:now()};
}
// Maior de idade aceita por si. Menor só recebe ofertas depois que o responsável confirma por e-mail.
function consentOffersData(b,birth,email,guardianEmail){
  if(b.offers!=='1'&&b.offers!==true)return {offers_status:'nao',offers_email:null,offers_at:null};
  if(!consentIsMinor(birth))return {offers_status:'aceito',offers_email:email,offers_at:now()};
  const target=guardianEmail||accountEmail(b.offersGuardianEmail);
  if(target===email)throw new Failure(400,'O e-mail do responsável precisa ser diferente do e-mail do aluno.');
  return {offers_status:'pendente',offers_email:target,offers_at:null};
}
function consentAtSignup(b,birth,email){
  const guardian=consentIsChild(birth)?consentGuardianData(b,email):{guardian_name:null,guardian_email:null,guardian_at:null};
  return {...guardian,groups_at:null,...consentOffersData(b,birth,email,guardian.guardian_email),policy:CONSENT_POLICY};
}
const CONSENT_FIELDS=['guardian_name','guardian_email','guardian_at','groups_at','offers_status','offers_email','offers_at','policy'];
function consentInsert(env,id,c){return accountQuery(env,'INSERT INTO user_consents (user_id,'+CONSENT_FIELDS.join(',')+') VALUES (?,?,?,?,?,?,?,?,?)',id,...CONSENT_FIELDS.map(f=>c[f]));}
async function consentUpdate(env,id,changes){
  const fields=Object.keys(changes);
  await accountQuery(env,'INSERT INTO user_consents (user_id,'+fields.join(',')+') VALUES (?'+',?'.repeat(fields.length)+') ON CONFLICT(user_id) DO UPDATE SET '+fields.map(f=>f+'=excluded.'+f).join(','),id,...fields.map(f=>changes[f])).run();
}
async function consentOf(env,id){return await accountQuery(env,'SELECT * FROM user_consents WHERE user_id=?',id).first();}
function consentPublic(c,u){return {version:CONSENT_POLICY,child:consentIsChild(u.birth_date),minor:consentIsMinor(u.birth_date),guardian:!!c?.guardian_at,groups:!!c?.groups_at,offers:c?.offers_status||'nao'};}
async function consentRequireGroups(env,u){if(consentIsChild(u.birth_date)&&!(await consentOf(env,u.id))?.groups_at)throw new Failure(403,'Um responsável precisa autorizar o uso de grupos.');}
async function consentGuardian(env,u,b){
  if(!consentIsChild(u.birth_date))throw new Failure(400,'Esta conta não precisa de autorização.');
  if(b.block==='1'||b.block===true)await consentUpdate(env,u.id,{groups_at:null});
  else {await accountRate(env,'guardian:'+u.id,10,3600);await consentUpdate(env,u.id,{...consentGuardianData(b,u.email),groups_at:now(),policy:CONSENT_POLICY});}
  return accountJSON({ok:true,consent:consentPublic(await consentOf(env,u.id),u)});
}
async function consentOffers(env,u,b){
  await accountRate(env,'offers:'+u.id,10,3600);
  const offers=consentOffersData(b,u.birth_date,u.email,null);
  await accountQuery(env,"DELETE FROM account_tokens WHERE user_id=? AND kind='offers'",u.id).run();
  await consentUpdate(env,u.id,{...offers,policy:CONSENT_POLICY});
  const mailSent=offers.offers_status==='pendente'?await consentAskGuardian(env,u.id,u.public_nick,offers.offers_email):undefined;
  return accountJSON({ok:true,mailSent,consent:consentPublic(await consentOf(env,u.id),u)});
}
async function consentAskGuardian(env,id,nick,email){
  try{
    // Protege terceiros de receber pedidos repetidos vindos de contas diferentes.
    await accountRate(env,'offers-mail:'+await digest(email),3,86400);
    const raw=random(32);
    await accountQuery(env,"DELETE FROM account_tokens WHERE user_id=? AND kind='offers'",id).run();
    await accountQuery(env,'INSERT INTO account_tokens (hash,user_id,kind,expires_at) VALUES (?,?,?,?)',await digest(raw),id,'offers',now()+7*86400).run();
    await accountMail(env,{id,email},'Autorize ou ignore: ofertas do Next Level','O aluno "'+nick+'" informou este e-mail como sendo do responsável e pediu para receber ofertas do Next Level.\n\nPara autorizar, abra este link em até 7 dias:\n'+ORIGIN+'/api/ofertas/confirmar?token='+encodeURIComponent(raw)+'\n\nSe você não autoriza ou não conhece o aluno, ignore esta mensagem. Nenhuma oferta será enviada.');
    return true;
  }catch{return false;}
}
function consentHTML(title,body,status=200){return response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+' · Next Level</title><style>body{margin:0;background:#07111f;color:#eef6ff;font:17px/1.6 system-ui}main{max-width:560px;margin:auto;padding:32px 20px}a{color:#69d5ff}button{width:100%;padding:14px;border:0;border-radius:10px;background:#69d5ff;color:#07111f;font:inherit;font-weight:700}</style><main><h1>'+esc(title)+'</h1>'+body+'</main></html>',status);}
async function consentConfirmPage(request,env,url){
  // O GET só mostra o botão: leitores automáticos de e-mail abrem links e não podem autorizar sozinhos.
  const raw=request.method==='POST'?new URLSearchParams((await request.text()).slice(0,2000)).get('token')||'':url.searchParams.get('token')||'';
  const hash=await digest(raw.slice(0,100));
  const token=await accountQuery(env,"SELECT t.user_id,p.nick FROM account_tokens t JOIN user_public_profiles p ON p.user_id=t.user_id WHERE t.hash=? AND t.kind='offers' AND t.expires_at>?",hash,now()).first();
  if(!token)return consentHTML('Link expirado ou já usado','<p>Peça ao aluno para solicitar outro em “Minha conta”.</p>',400);
  if(request.method!=='POST')return consentHTML('Receber ofertas do Next Level','<p>O aluno <strong>'+esc(token.nick)+'</strong> indicou você como responsável.</p><p>Ao autorizar, você receberá ofertas do Next Level neste e-mail. Para cancelar, desative em “Minha conta” ou escreva para '+esc(SENDER)+'.</p><form method="post" action="/api/ofertas/confirmar"><input type="hidden" name="token" value="'+esc(raw)+'"><button>Sou o responsável e autorizo</button></form>');
  await db(env).batch([accountQuery(env,"UPDATE user_consents SET offers_status='aceito',offers_at=? WHERE user_id=? AND offers_status='pendente' AND EXISTS (SELECT 1 FROM account_tokens WHERE hash=?)",now(),token.user_id,hash),accountQuery(env,'DELETE FROM account_tokens WHERE hash=?',hash)]);
  return consentHTML('Autorização registrada','<p>Pronto. Você receberá as ofertas do Next Level neste e-mail.</p>');
}
const CONSENT_BAD=/(^|[^a-z])(porra|caralho|merda|bosta|foda|fod[ae]-se|fodase|puta|puto|buceta|cuzao|arrombad[oa]|viad[oa]|viadinho|piranha|vagabund[oa]|otari[oa]|desgracad[oa]|penis|sexo|porno|nudes?|nazista|macaco)s?(?![a-z])/;
function consentCheckGroupText(text){
  const plain=text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/0/g,'o').replace(/1/g,'i').replace(/3/g,'e').replace(/4|@/g,'a').replace(/\$|5/g,'s');
  if(CONSENT_BAD.test(plain))throw new Failure(400,'Escolha outro nome ou descrição, sem palavras ofensivas.');
  if(/https?:|www\.|\.(com|net|org|br|me|gg)\b|@\w/i.test(text))throw new Failure(400,'Não coloque links, e-mails ou redes sociais no grupo.');
  if(/(?:\d[\s().+-]*){8,}/.test(text))throw new Failure(400,'Não coloque telefone no nome ou na descrição do grupo.');
}
