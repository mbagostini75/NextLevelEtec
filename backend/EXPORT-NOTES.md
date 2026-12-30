# Exportação do backend

Este diretório reúne o código-fonte do backend Next Level, incluindo autenticação por e-mail ou apelido, perfis públicos, grupos, rankings, API, esquema D1, migrations, testes e arquivos estáticos necessários ao build.

## Origem do código

- Repositório: mbagostini75/NextLevelEtec
- Branch de origem do backend: codex/nextlevel-cloudflare-auth-fix
- Commit de origem: 5c923428fcbae2b612dc5a5b765beee60bed7515
- Branch de destino: backend-atual
- A árvore foi integrada sobre o commit atual da branch main no momento da exportação.

## Higienização

- Nenhum arquivo .env foi incluído.
- O arquivo .env.example foi omitido.
- IDs de conta Cloudflare, ID do banco D1, OAuth Client ID e remetente de e-mail foram removidos do wrangler.toml.
- Nenhuma base de usuários, senha de usuário ou dado de produção foi exportado.
- Os arquivos em data/ são conteúdo educacional (questões e materiais de estudo), não registros de usuários.
- Valores usados nos testes são fictícios e locais.

## Configuração antes do deploy

Preencha database_id em wrangler.toml e configure no painel Cloudflare as variáveis GOOGLE_OAUTH_CLIENT_ID e MAIL_SENDER. Configure ADMIN_EMAIL, GMAIL_STORAGE_KEY e ACCOUNT_CSRF_KEY como secrets conforme o ambiente. Não grave esses valores no Git.
