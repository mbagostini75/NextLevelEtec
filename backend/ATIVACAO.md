# Ativar painel, autorização do responsável e ofertas

Este código parte da branch `backend-atual`, que corresponde ao Worker no ar na Cloudflare
(mesma resposta de login). O servidor do ChatGPT, usado hoje pelo site, é outro código.

1. Fazer backup dos dois bancos (ChatGPT e Cloudflare) e comparar as contas de 14 e 15/10/2026.
2. Juntar as contas no D1, sem e-mails nem nicks repetidos.
3. Aplicar somente `drizzle/0005_consents.sql` no D1. O servidor também cria a tabela sozinho.
4. Conferir `ADMIN_EMAIL`, `GMAIL_STORAGE_KEY` e `ACCOUNT_CSRF_KEY` no painel da Cloudflare e testar o envio em `/admin/email`.
5. `npm test`, `npm run test:local` e `npm run deploy`.
6. Em `vercel.json`, apontar `/api/*` e `/admin/*` para o Worker.
7. Atualizar no mesmo dia `privacidade.html` e `loja/ficha.md`:
   - guardamos nome e e-mail do responsável e a data da autorização; a data de nascimento dele só é conferida;
   - ofertas são opcionais; no caso de menores de 18, vão para o responsável, após confirmação por e-mail;
   - retirar "não usa os dados para publicidade".

Endereços: `/admin/alunos` (painel) e `/admin/ofertas.csv` (quem aceitou ofertas).
