import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
const worker=(await import('../dist/server/index.js')).default,origin='https://nextlevel.example';
const database=new DatabaseSync(':memory:');database.exec('PRAGMA foreign_keys=ON');
// Banco antigo, sem a migração 0005: o servidor precisa criar a tabela sozinho.
for(const file of fs.readdirSync('drizzle').filter(x=>x.endsWith('.sql')&&!x.startsWith('0005')).sort())database.exec(fs.readFileSync('drizzle/'+file,'utf8'));
const statement=(sql,args=[])=>({bind:(...v)=>statement(sql,v),first:async()=>database.prepare(sql).get(...args)||null,all:async()=>({results:database.prepare(sql).all(...args)}),run:async()=>database.prepare(sql).run(...args)});
const env={APP_ORIGIN:origin,GOOGLE_OAUTH_CLIENT_ID:'t',MAIL_SENDER:'nextleveletec@gmail.com',ADMIN_EMAIL:'admin@example.com',GMAIL_STORAGE_KEY:randomBytes(32).toString('base64url'),ACCOUNT_CSRF_KEY:randomBytes(32).toString('base64url'),DB:{prepare:statement,async batch(list){database.exec('BEGIN');try{for(const s of list)await s.run();database.exec('COMMIT');}catch(e){database.exec('ROLLBACK');throw e;}}},ASSETS:{fetch:()=>new Response('asset')}};
const mails=[];
globalThis.fetch=async(url,init)=>{if(url.endsWith('/token'))return Response.json({access_token:'a',refresh_token:'r',scope:'https://www.googleapis.com/auth/gmail.send'});if(url.endsWith('/userinfo'))return Response.json({email:'nextleveletec@gmail.com',email_verified:true});if(url.endsWith('/messages/send')){mails.push(Buffer.from(JSON.parse(init.body).raw,'base64url').toString());return Response.json({id:'m'});}throw Error('externo');};
let ip=0;
function client(){let csrf='';const address='10.0.0.'+(++ip);const jar=new Map();return {async raw(path,init={}){const r=await worker.fetch(new Request(origin+path,{...init,headers:{...init.headers,'cf-connecting-ip':address,cookie:[...jar].map(x=>x.join('=')).join('; ')}}),env);for(const c of r.headers.getSetCookie()){const p=c.split(';')[0],i=p.indexOf('=');jar.set(p.slice(0,i),p.slice(i+1));}return r;},async call(path,body,expected=200){const r=await this.raw(path,body===undefined?{}:{method:'POST',headers:{'content-type':'application/json','x-nextlevel-request':'1','x-nextlevel-csrf':csrf},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,expected,path+' '+JSON.stringify(d));if(d.csrf)csrf=d.csrf;return d;}};}
const day=years=>{const d=new Date(Date.now()-3*3600*1000).toISOString().slice(0,10);return (Number(d.slice(0,4))-years)+d.slice(4,8)+'01';};
const person=(nick,years,extra={})=>({name:nick+' Silva',nick,email:nick.toLowerCase()+'@example.com',password:'123456',birthDate:day(years),school:'Escola A',grade:'6º ano A',...extra});
const guardian={guardianName:'Maria Silva',guardianEmail:'mae@example.com',guardianBirth:'1985-01-01',guardianOk:'1'};
const row=nick=>database.prepare('SELECT c.* FROM user_consents c JOIN user_public_profiles p ON p.user_id=c.user_id WHERE p.nick=?').get(nick);
const signup=async(data,status=201)=>{const c=client();await c.call('/api/conta');const r=await c.call('/api/cadastro',data,status);await c.call('/api/conta');return Object.assign(c,{result:r});};

const admin=await signup(person('Admin',30));
const form=async(path,data={})=>{const html=await (await admin.raw('/admin/email')).text();return admin.raw(path,{method:'POST',body:new URLSearchParams({csrf:html.match(/name="csrf" value="([^"]+)"/)[1],...data})});};
await form('/admin/email/credencial',{secret:'mock-client-secret'});const go=await form('/admin/email/conectar');
assert.equal((await admin.raw('/admin/email/retorno?code=x&state='+new URL(go.headers.get('location')).searchParams.get('state'))).status,303);

// Cadastro de menor de 13
await signup(person('Kid',11),400);
await signup(person('Kid',11,{...guardian,guardianBirth:day(16)}),400);
await signup(person('Kid',11,{...guardian,guardianEmail:'kid@example.com'}),400);
await signup(person('Kid',11,{...guardian,guardianOk:undefined}),400);
const kid=await signup(person('Kid',11,guardian));
assert.equal(row('Kid').guardian_email,'mae@example.com');assert.ok(row('Kid').guardian_at);assert.equal(row('Kid').offers_status,'nao');
assert.ok(!JSON.stringify(row('Kid')).includes('1985'),'nascimento do responsável não é guardado');
const teen=await signup(person('Teen',14,{grade:'9º ano B'}));assert.equal((await teen.call('/api/conta')).consent.child,false);

// Grupos
await kid.call('/api/grupos/criar',{name:'Turma',password:'123456'},403);
await kid.call('/api/grupos/entrar',{token:'x',password:'123456'},403);
await kid.call('/api/responsavel',{...guardian,guardianBirth:day(15)},400);
assert.equal((await kid.call('/api/responsavel',guardian)).consent.groups,true);
for(const name of ['Os M3rda','Zap 11 98765-4321','site.com/x','insta @joao'])await kid.call('/api/grupos/criar',{name,password:'123456'},400);
const group=await kid.call('/api/grupos/criar',{name:'Disputa Etec 2027',password:'123456'},201);
assert.equal((await kid.call('/api/responsavel',{block:'1'})).consent.groups,false);assert.ok(row('Kid').guardian_at);
await kid.call('/api/grupos/criar',{name:'Outra',password:'123456'},403);
await teen.call('/api/grupos/criar',{name:'Turma 9B',password:'123456'},201);await teen.call('/api/responsavel',guardian,400);

// Ranking: menor de 13 aparece só com nick e XP
const all=(await teen.call('/api/ranking/alunos')).ranking;
assert.deepEqual([all.find(x=>x.nick==='Kid').school,all.find(x=>x.nick==='Kid').grade],['','']);assert.equal(all.find(x=>x.nick==='Teen').school,'Escola A');
const bySchool=await teen.call('/api/ranking/alunos?school=Escola%20A');assert.ok(!bySchool.ranking.some(x=>x.nick==='Kid'));assert.equal(bySchool.pagination.total,bySchool.ranking.length);
// Quem tem nick automático não pode ter o nome real exposto
const auto=await signup(person('Auto',15,{nick:undefined,name:'Nome Real Completo',email:'auto@example.com'}));await auto.call('/api/ofertas',{});
assert.ok(!JSON.stringify(await teen.call('/api/ranking/alunos')).includes('Nome Real'));assert.ok(!JSON.stringify(await teen.call('/api/ranking/classe')).includes('Nome Real'));
database.prepare("DELETE FROM users WHERE email='auto@example.com'").run();
assert.ok((await kid.call('/api/ranking/classe')).ranking.some(x=>x.nick==='Kid'));
assert.equal((await kid.call('/api/ranking/grupo/'+group.id)).ranking[0].school,'');

// Ofertas
const adult=await signup(person('Adult',20,{offers:'1'}));assert.equal(row('Adult').offers_status,'aceito');assert.equal(row('Adult').offers_email,'adult@example.com');
await teen.call('/api/ofertas',{offers:'1'},400);await teen.call('/api/ofertas',{offers:'1',offersGuardianEmail:'teen@example.com'},400);
let sent=await teen.call('/api/ofertas',{offers:'1',offersGuardianEmail:'pai@example.com'});
assert.equal(sent.mailSent,true);assert.equal(row('Teen').offers_status,'pendente');assert.match(mails.at(-1),/To: pai@example\.com\r\n/);
const link=new URL(mails.at(-1).match(/https:\/\/\S+confirmar\?\S+/)[0]),token=link.searchParams.get('token'),anon=client();
assert.match(await (await anon.raw(link.pathname+link.search)).text(),/autorizo/);assert.equal(row('Teen').offers_status,'pendente','abrir o link não autoriza');
const confirm=()=>anon.raw('/api/ofertas/confirmar',{method:'POST',body:new URLSearchParams({token})});
assert.equal((await confirm()).status,200);assert.equal(row('Teen').offers_status,'aceito');assert.equal((await confirm()).status,400);
// Cadastro de criança com ofertas usa o e-mail do responsável; cancelar invalida o link
const kid2=await signup(person('Kid2',10,{...guardian,offers:'1'}));assert.equal(row('Kid2').offers_status,'pendente');assert.equal(row('Kid2').offers_email,'mae@example.com');
const old=new URL(mails.at(-1).match(/https:\/\/\S+confirmar\?\S+/)[0]);await kid2.call('/api/ofertas',{});assert.equal((await anon.raw(old.pathname+old.search)).status,400);assert.equal(row('Kid2').offers_status,'nao');assert.ok(row('Kid2').guardian_at);

// Login por apelido ou e-mail
for(const identifier of ['teen','TEEN','teen@example.com']){const c=client();await c.call('/api/conta');await c.call('/api/entrar',{identifier,password:'123456'});assert.equal((await c.call('/api/conta')).user.nick,'Teen');}
const wrong=client();await wrong.call('/api/conta');await wrong.call('/api/entrar',{identifier:'teen',password:'errada1'},401);

// Painel
database.prepare('INSERT INTO users (id,email,name,birth_date,school,grade,address,password_hash,verified,created_at) VALUES (?,?,?,?,?,?,?,?,1,0)').run('old','old@example.com','Antigo',day(12),'<b>Escola</b>','6º ano A','','x');database.prepare('INSERT INTO user_public_profiles (user_id,nick) VALUES (?,?)').run('old','Antigo');
assert.equal((await anon.raw('/admin/alunos')).status,303);assert.equal((await teen.raw('/admin/alunos')).status,403);assert.equal((await teen.raw('/admin/ofertas.csv')).status,403);assert.equal((await anon.raw('/admin/ofertas.csv')).status,401);
assert.equal((await admin.raw('/admin')).headers.get('location'),'/admin/alunos');
const html=await (await admin.raw('/admin/alunos')).text(),stat=label=>Number(html.match(new RegExp('<strong>(\\d+)</strong>'+label+'<'))[1]);
assert.deepEqual(['contas no total','novas em 7 dias','menos de 13','de 13 a 17','18 ou mais','menos de 13 sem autorização','aceitaram ofertas','aguardam o responsável'].map(stat),[6,5,3,1,2,1,2,0]);
assert.ok(!html.includes('<b>Escola'));assert.ok(!html.includes('@example.com'));assert.ok(!html.includes('Silva'));
const search=await (await admin.raw('/admin/alunos?q=teen')).text();assert.match(search,/<td>Teen</);assert.ok(!search.includes('<td>Adult<'));assert.match(await (await admin.raw('/admin/alunos?q=%25')).text(),/Nenhum aluno/);
const csv=await (await admin.raw('/admin/ofertas.csv')).text();assert.match(csv,/"pai@example.com";"Teen";"Responsável"/);assert.match(csv,/"adult@example.com";"Adult";"Aluno"/);assert.equal(csv.trim().split('\r\n').length,3);
database.prepare("DELETE FROM users WHERE id=(SELECT user_id FROM user_public_profiles WHERE nick='Adult')").run();assert.equal(database.prepare("SELECT COUNT(*) AS n FROM user_consents WHERE offers_email='adult@example.com'").get().n,0);
console.log('Consents passed: autorização do responsável, grupos, ranking, ofertas com confirmação, login por apelido e painel.');
