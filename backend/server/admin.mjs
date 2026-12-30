// Painel do administrador: alunos e aceites de ofertas. Somente leitura.
const ADMIN_PAGE=50;
const adminDate=t=>t?new Date(t*1000).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}):'—';
async function studentsPage(env,url){
  const child=consentChildCutoff(),adult=consentCutoff(CONSENT_ADULT),q=(url.searchParams.get('q')||'').trim().slice(0,80);
  const page=Math.min(100000,Math.max(1,Number.parseInt(url.searchParams.get('page')||'1',10)||1));
  const t=await accountQuery(env,`SELECT COUNT(*) AS total,COALESCE(SUM(u.birth_date>?),0) AS criancas,COALESCE(SUM(u.birth_date<=? AND u.birth_date>?),0) AS jovens,COALESCE(SUM(u.birth_date<=?),0) AS adultos,COALESCE(SUM(u.created_at>=?),0) AS novos,COALESCE(SUM(u.birth_date>? AND c.guardian_at IS NULL),0) AS semAutorizacao,COALESCE(SUM(c.offers_status='aceito'),0) AS ofertas,COALESCE(SUM(c.offers_status='pendente'),0) AS pendentes FROM users u LEFT JOIN user_consents c ON c.user_id=u.id`,child,child,adult,adult,now()-7*86400,child).first();
  const like='%'+q.replace(/[\\%_]/g,'\\$&')+'%',filter="(p.nick LIKE ? ESCAPE '\\' OR u.school LIKE ? ESCAPE '\\')";
  const found=(await accountQuery(env,'SELECT COUNT(*) AS n FROM users u JOIN user_public_profiles p ON p.user_id=u.id WHERE '+filter,like,like).first()).n;
  const rows=(await accountQuery(env,`SELECT p.nick,u.school,u.grade,u.birth_date,u.created_at,c.guardian_at,c.offers_status,(SELECT COALESCE(SUM(xp),0) FROM xp_ledger x WHERE x.user_id=u.id) AS xp,(SELECT MAX(created_at) FROM study_attempts a WHERE a.user_id=u.id) AS studied FROM users u JOIN user_public_profiles p ON p.user_id=u.id LEFT JOIN user_consents c ON c.user_id=u.id WHERE ${filter} ORDER BY u.created_at DESC,u.id LIMIT ? OFFSET ?`,like,like,ADMIN_PAGE,(page-1)*ADMIN_PAGE).all()).results;
  const card=(n,label)=>'<li><strong>'+n+'</strong>'+label+'</li>',link=(p,label)=>'<a href="/admin/alunos?'+esc(new URLSearchParams({q,page:p}))+'">'+label+'</a>';
  const offers={aceito:'Aceitou',pendente:'Aguarda responsável'};
  const body=rows.map(r=>{const kid=r.birth_date>child;return '<tr><td>'+esc(r.nick)+'</td><td>'+esc(r.school)+'</td><td>'+esc(r.grade)+'</td><td>'+(kid?'Menos de 13':r.birth_date>adult?'13 a 17':'18 ou mais')+'</td><td>'+r.xp+'</td><td>'+adminDate(r.created_at)+'</td><td>'+adminDate(r.studied)+'</td><td>'+(kid?(r.guardian_at?'Sim, '+adminDate(r.guardian_at):'Falta'):'Não precisa')+'</td><td>'+(offers[r.offers_status]||'Não')+'</td></tr>';}).join('');
  return response(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Alunos · Next Level</title>
  <style>body{margin:0;background:#07111f;color:#eef6ff;font:16px/1.5 system-ui}main{max-width:1200px;margin:auto;padding:24px 16px}a{color:#69d5ff}ul{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}li{background:#10203a;border:1px solid #29456e;border-radius:12px;padding:14px;font-size:14px}li strong{display:block;font-size:28px}form{display:flex;gap:8px;margin:20px 0}input,button{font:inherit;padding:11px;border-radius:8px;border:1px solid #29456e}input{flex:1;min-width:0;background:#10203a;color:#fff}button{background:#69d5ff;color:#07111f;font-weight:700}.table{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;padding:10px;border-bottom:1px solid #29456e}th{white-space:nowrap}</style>
  <main><a href="/">Voltar ao Next Level</a> · <a href="/admin/email">E-mail</a><h1>Alunos</h1>
  <ul>${card(t.total,'contas no total')}${card(t.novos,'novas em 7 dias')}${card(t.criancas,'menos de 13')}${card(t.jovens,'de 13 a 17')}${card(t.adultos,'18 ou mais')}${card(t.semAutorizacao,'menos de 13 sem autorização')}${card(t.ofertas,'aceitaram ofertas')}${card(t.pendentes,'aguardam o responsável')}</ul>
  <p><a href="/admin/ofertas.csv">Baixar lista de quem aceitou ofertas</a></p>
  <form><input name="q" aria-label="Buscar por nick ou escola" placeholder="Nick ou escola" value="${esc(q)}"><button>Buscar</button></form>
  <div class="table"><table><thead><tr><th>Nick</th><th>Escola</th><th>Série</th><th>Idade</th><th>XP</th><th>Cadastro</th><th>Último estudo</th><th>Autorização</th><th>Ofertas</th></tr></thead><tbody>${body||'<tr><td colspan="9">Nenhum aluno encontrado.</td></tr>'}</tbody></table></div>
  <p>${page>1?link(page-1,'‹ Anterior')+' · ':''}Página ${page} de ${Math.max(1,Math.ceil(found/ADMIN_PAGE))}${page*ADMIN_PAGE<found?' · '+link(page+1,'Próxima ›'):''}</p></main></html>`);
}
async function offersCSV(env){
  const rows=(await accountQuery(env,"SELECT c.offers_email,p.nick,u.birth_date,c.offers_at FROM user_consents c JOIN users u ON u.id=c.user_id JOIN user_public_profiles p ON p.user_id=u.id WHERE c.offers_status='aceito' ORDER BY c.offers_at DESC").all()).results;
  // Apóstrofo inicial impede que planilhas executem o texto como fórmula.
  const cell=v=>'"'+String(v).replace(/^[=+\-@\t\r]/,"'$&").replace(/"/g,'""')+'"',adult=consentCutoff(CONSENT_ADULT);
  const text='\ufeff'+[['E-mail','Nick do aluno','Quem recebe','Aceite em'],...rows.map(r=>[r.offers_email,r.nick,r.birth_date>adult?'Responsável':'Aluno',adminDate(r.offers_at)])].map(r=>r.map(cell).join(';')).join('\r\n')+'\r\n';
  return response(text,200,'text/csv; charset=utf-8',{'content-disposition':'attachment; filename="ofertas-next-level.csv"'});
}
