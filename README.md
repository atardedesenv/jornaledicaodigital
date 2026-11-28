# Edição Digital A TARDE

Nova tela de acesso da Edição Digital (substitui http://edicaodigital.atarde.com.br/), com a mesma stack do `atarde-acesso`:

- **api/**: Node.js 18+ e Express 4, com JWT (`jsonwebtoken`) e configuração no `.env` (`dotenv`)
- **web/**: React 18, Tailwind 3 e ícones Lucide. O esbuild gera um único `dist/index.html`, servido pela própria API

Não há Java nem jars: a API chama direto os mesmos serviços que `Holos.java` e `AutenticacaoUtil.java` usam.

```
Navegador ──► api (Express :3010)
                │ 1. POST {HOLOS_URL}/login            usuário de serviço → Bearer token (reaproveitado até vencer)
                │ 2. POST {HOLOS_URL}/graphql          query loginPortal(login, senha) → numeroDoContrato
                │ 3. SOAP CustomerWS.generateMapToken  user = login, expiry_minutes = 1440 → chave
                └─► leitor: LEITOR_URL + chave
```

## Como rodar

```bat
cd web
npm install
npm run build

cd ..\api
copy env.exemplo .env
rem edite o .env: JWT_SEGREDO, HOLOS_USUARIO, HOLOS_SENHA...
npm install
npm run diagnostico   & rem testa Holos e mFlip com um assinante real
npm start
```

Abra http://localhost:3010.

**Sem acesso à Holos (só para desenvolvimento):** use `MODO_AUTENTICACAO=simulado` e `USUARIOS_SIMULADOS=teste@atarde.com.br:teste123`.

### `npm run diagnostico`

Executa cada etapa separadamente e mostra qual falhou:

1. Token do usuário de serviço na Holos (`/login`).
2. `loginPortal` com um login e senha de assinante, digitados no terminal. A senha não aparece na tela.
3. `generateMapToken` no mFlip, mostrando a URL final do leitor.

## Banco PostgreSQL (edicaodigital)

No `api\.env`:

```
DATABASE_URL=postgres://USUARIO:SENHA@SERVIDOR:5432/edicaodigital
DATABASE_SCHEMA=public
```

Na senha, caracteres especiais precisam ser codificados: `@`→`%40`, `#`→`%23`, `:`→`%3A`, `/`→`%2F`, `%`→`%25`.
Teste com `npm run testar-banco`. Ele mostra o banco, o usuário e as tabelas visíveis, ou o motivo da falha.

No código, use `src/db.js`, sempre com parâmetros:

```js
const db = require('./db');
const { rows } = await db.query('SELECT * FROM capas WHERE data = $1', [data]);
```

## Equivalência com o código Java

| Java (servicoatarde) | Node (api/src) |
| --- | --- |
| `Holos.validarToken()` | `holos.obterToken()` |
| `Holos.autenticarLogin(usuario)` / `AutenticacaoUtil.autenticar(...)` | `holos.autenticar(login, senha)` |
| `Holos.alterarLogin(usuario)` | `holos.alterarSenha(login, atual, nova)` |
| `AutenticacaoUtil.gerarToken(usuario)` (CustomerWS SOAP) | `mflip.gerarToken(login)` |
| `URL_MAVEN + token` | `GET /api/edicao/acesso` → `LEITOR_URL + chave` |

Diferenças propositais em relação ao Java:

- **Certificado TLS verificado:** o certificado da Holos é conferido normalmente; o Java aceitava qualquer certificado.
- **Sem injeção na consulta:** login e senha são escapados antes de entrar no GraphQL. O Java colava os valores direto, o que permite injeção.
- **Senha fora do código:** a senha do usuário de serviço da Holos fica no `.env`.
- **Sem o login fixo `SUPORTE`:** o atalho que existe em `AutenticacaoUtil.autenticar` não foi reproduzido.

## Fluxo de login e token

1. A tela envia usuário e senha para `POST /api/auth/login`.
2. A API confere o assinante na Holos e pede a chave do leitor ao mFlip.
3. A API devolve um JWT (HS256), com a chave do leitor **cifrada** (AES-256-GCM).
4. A tela usa esse token uma única vez, em memória: chama `GET /api/edicao/acesso` e vai para o leitor mFlip (`LEITOR_URL + chave`).
5. **Nada fica guardado no navegador.** Quem volta do leitor, pela seta "voltar", por `/sair` ou abrindo a página de novo, precisa digitar a senha outra vez.
   "Lembrar-me" guarda só o usuário, nunca a senha nem o token.

A chave do mFlip vale `MFLIP_EXPIRA_MINUTOS` (1440 min = 24 h). Sair do nosso login não invalida essa chave: a sessão dentro do leitor é controlada pelo mFlip.

### Voltar ao login quando o assinante sair do leitor

A página **`/sair`** (ex.: `https://edicaodigital.atarde.com.br/sair`) mostra a tela de login com o aviso "Você saiu da Edição Digital". `?sair` no endereço principal faz o mesmo.

Quem decide para onde o botão "Sair" do leitor leva é o mFlip, não esta aplicação. Peça ao suporte do mFlip, ou configure no painel da editora, que a **URL de logout/retorno** da publicação `editoraatarde` seja esse endereço `/sair`.

Proteções:

- Bloqueio de 15 minutos após 5 erros de login (por usuário e IP).
- A mesma mensagem para usuário inexistente, senha errada e assinatura inativa.
- A senha nunca vai para os logs.

## Edição Digital da Educação (SSO ConectaEdu)

Entrada dos alunos da rede municipal pelo ConectaEdu da Prefeitura de Salvador, equivalente ao `callback-sso` do `servicoatarde`.

```
GET /api/educacao/callback-sso?api_token=XXXX
```

1. **Sem token** → redireciona (303) para o portal da Prefeitura (`EDUCACAO_URL_ERRO`).
2. **Valida o token** na Prefeitura: `GET EDUCACAO_VERIFICAR_URL` com `Authorization: Bearer <token>`.
3. **Token válido** (HTTP 200) → gera a chave do leitor para a conta compartilhada `EDUCACAO_LOGIN_LEITOR` (padrão `SUPORTE`) no mFlip e redireciona (303) para o leitor.
4. **Token inválido ou leitor indisponível** → redireciona para o portal da Prefeitura.

Cada etapa é registrada em `public.holos_logs` com operação `educacao sso` (nome e e-mail da escola, e a mensagem: `SUCESSO`, `NÃO AUTORIZADO`, etc.).

Configure no ConectaEdu a URL de retorno apontando para `.../api/educacao/callback-sso`.

## Rotas da API

| Rota | Login | O que faz |
| --- | --- | --- |
| `GET /api/edicao/hoje` | não | Data da edição, URL da capa e links comerciais |
| `POST /api/auth/login` | não | `{login, senha, lembrar}` → `{token, usuario}` |
| `GET /api/auth/eu` | sim | Confere se o token ainda vale |
| `GET /api/edicao/acesso` | sim | `{url}` do leitor mFlip |
| `GET /api/educacao/callback-sso` | não | SSO ConectaEdu: valida `api_token` e redireciona ao leitor |
| `POST /api/conta/esqueci-senha` | não | `{usuario}` (máx. 50) → Holos `esqueceuSenhaAssinante` + `public.holos_logs` |
| `POST /api/conta/alterar-senha` | não | Holos `alteraSenhaAssinante` + `public.holos_logs` |
| `POST /api/conta/obter-senha` | não | `{nome (100), cpfCnpj (14, com DV), telefone (20), email (50)}` → `public.holos_logs` |

## Pendências

- **Esqueci a senha:** chama `esqueceuSenhaAssinante` na Holos. A Holos gera e grava uma senha nova, que **não é enviada por e-mail nem mostrada na tela**. Cada tentativa fica em `public.holos_logs`, com operação `esqueceu a senha`, o e-mail, a nova senha e a mensagem de sucesso ou erro. O assinante é orientado a ligar para a Central, que consulta essa tabela.
- **Alterar senha:** chama `alteraSenhaAssinante` na Holos e grava em `public.holos_logs` a operação `alteração`, com login, senha antiga, senha nova e a mensagem de sucesso ou erro.

  A senha antiga precisa da coluna `senha_antiga`. Sem ela, o log é gravado sem a senha antiga:

  ```sql
  ALTER TABLE public.holos_logs ADD COLUMN IF NOT EXISTS senha_antiga VARCHAR(30);
  ALTER TABLE public.holos_logs ADD COLUMN IF NOT EXISTS login VARCHAR(100);
  ```

  A API lê as colunas da tabela ao iniciar e grava em todas que existirem (`operacao`, `login`, `email`, `senha_antiga`, `novasenha`, `mensagem`). O login vai para `login` e também para `email`.
- **Sou assinante, mas não tenho senha:**
  1. Monta a lista de destinatários: e-mails ativos da tabela `lista_email` do grupo `GRUPO_SOLICITACAO` (padrão 1). Se a lista vier vazia, usa `EMAIL_SOLICITACOES` como reserva.
  2. Envia o e-mail "Edição Digital - Solicitação de senha de acesso" (nome, CPF/CNPJ, telefone e e-mail) para esses destinatários, pelo servidor SMTP da tabela `servidor_email` com `ativo = true`.
  3. Grava em `public.holos_logs` a operação `sou assinante sem senha` com os dados. A `mensagem` informa se o e-mail foi enviado ou o erro.
  4. Se o banco falhar, o pedido vai para `api/dados/solicitacoes.jsonl`.

  Teste o servidor de e-mail com `npm run testar-email`. Libere a leitura da lista para o usuário da API:

  ```sql
  GRANT SELECT ON lista_email TO consulta;
  ```

  A API reconhece o e-mail na coluna `email` e aceita, para ativo/grupo, nomes como `ativo`/`flag_ativo` e `grupo`/`grupo_id`. Ao iniciar, a janela mostra quais colunas foram usadas.

  ```sql
  ALTER TABLE public.holos_logs ALTER COLUMN operacao TYPE VARCHAR(30);
  ALTER TABLE public.holos_logs
    ADD COLUMN IF NOT EXISTS nome VARCHAR(100),
    ADD COLUMN IF NOT EXISTS documento VARCHAR(14),
    ADD COLUMN IF NOT EXISTS telefone VARCHAR(20);
  ```
- **Capa do dia:** preencha `CAPA_URL`.
- **App Android:** troque `APP_ANDROID_URL` pelo link direto.
- **Pastas antigas:** `ponte-java/` não é mais usada e pode ser apagada. `referencia/` só serviu para leitura; ela tem credenciais, já está fora do Git e também pode ser apagada.

## Produção

- Publique atrás de HTTPS. Se o mFlip aceitar, use `https://` em `LEITOR_URL` e `MFLIP_WSDL_URL`.
- Gere um `JWT_SEGREDO` aleatório e longo e não versione o `.env`.
- Troque a senha do usuário de serviço da Holos: hoje ela está gravada no código Java.
