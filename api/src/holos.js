// Cliente do Holos (gestorservice), equivalente a br.com.atarde.assinatura.util.Holos:
//
//   validarToken()      POST {HOLOS_URL}/login     {"usuario","senha"}  -> {"token"} -> "Bearer <token>"
//   autenticarLogin()   POST {HOLOS_URL}/graphql   query loginPortal(...)         -> numeroDoContrato
//   alterarLogin()      POST {HOLOS_URL}/graphql   mutation alteraSenhaAssinante  -> numeroDoContrato
//   esqueceuLogin()     POST {HOLOS_URL}/graphql   mutation esqueceuSenhaAssinante -> novaSenha
//
// Diferencas em relacao ao Java, por seguranca:
//  - o certificado TLS e verificado (o Java aceitava qualquer certificado);
//  - login e senha entram na consulta GraphQL escapados (o Java fazia replace direto, o que permite injecao);
//  - o token do servico e reaproveitado ate perto de expirar, em vez de pedir um novo a cada login.
const config = require('./config');

class ErroHolos extends Error {}

let tokenCache = null; // { bearer, expiraEm }

/** Le o "exp" do JWT sem validar a assinatura (so para saber quando renovar). */
function expiracaoJwt(jwt) {
  try {
    const payload = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch (e) {
    return null;
  }
}

async function post(caminho, corpo, headers) {
  let r;
  try {
    r = await fetch(`${config.holos.url}${caminho}`, {
      method: 'POST',
      headers,
      body: corpo,
      signal: AbortSignal.timeout(config.holos.timeoutMs),
    });
  } catch (e) {
    const causa = e.cause?.code || e.cause?.message || e.message;
    throw new ErroHolos(`Holos sem resposta em ${caminho}: ${causa}`);
  }
  const texto = await r.text();
  return { status: r.status, texto };
}

/** Holos.validarToken(): token do usuario de servico. */
async function obterToken(forcar = false) {
  if (!forcar && tokenCache && Date.now() < tokenCache.expiraEm) return tokenCache.bearer;

  const { status, texto } = await post('/login',
    JSON.stringify({ usuario: config.holos.usuario, senha: config.holos.senha }),
    { 'Content-Type': 'application/json' });
  if (status !== 200) {
    const detalhe = texto ? `: ${texto.replace(/\s+/g, ' ').slice(0, 200)}` : '';
    const dica = status === 401 || status === 403 ? ' (confira HOLOS_USUARIO e HOLOS_SENHA no .env)' : '';
    throw new ErroHolos(`Holos /login respondeu ${status}${dica}${detalhe}`);
  }

  let token;
  try { token = JSON.parse(texto).token; } catch (e) { /* trata abaixo */ }
  if (!token) throw new ErroHolos('Holos /login nao devolveu "token"');

  const exp = expiracaoJwt(token);
  // Renova 2 min antes do vencimento; sem "exp", guarda por 10 min.
  tokenCache = { bearer: `Bearer ${token}`, expiraEm: exp ? exp - 120000 : Date.now() + 600000 };
  return tokenCache.bearer;
}

/** Envia uma consulta GraphQL (Content-Type application/graphql, como no Java). */
async function graphql(consulta) {
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const bearer = await obterToken(tentativa > 0);
    const { status, texto } = await post('/graphql', consulta,
      { Authorization: bearer, 'Content-Type': 'application/graphql' });
    if ((status === 401 || status === 403) && tentativa === 0) { tokenCache = null; continue; }
    if (status !== 200) throw new ErroHolos(`Holos /graphql respondeu ${status}`);
    try { return JSON.parse(texto); } catch (e) { throw new ErroHolos('Holos /graphql devolveu JSON invalido'); }
  }
  throw new ErroHolos('Holos recusou o token do servico');
}

/** Texto como literal GraphQL ("..."), com aspas, barras e quebras de linha escapadas. */
const str = (v) => JSON.stringify(String(v));

/**
 * Holos.autenticarLogin(): confere login e senha do assinante.
 * @returns {Promise<{contrato: string, codigo: string|null, nome: string|null} | null>} null = nao autorizado
 */
async function autenticar(login, senha) {
  const r = await graphql(
    `query{\nloginPortal( loginDoUsuarioAssinante:${str(login)},\nsenhaDoUsuarioAssinante:${str(senha)}){\ncodigoDoAssinante,\nnomeRazaoSocial,\nnumeroDoContrato\n}\n}`);
  const dados = r?.data?.loginPortal;
  if (!dados || dados.numeroDoContrato === null || dados.numeroDoContrato === undefined || dados.numeroDoContrato === '') {
    return null;
  }
  return {
    contrato: String(dados.numeroDoContrato),
    codigo: dados.codigoDoAssinante == null ? null : String(dados.codigoDoAssinante),
    nome: dados.nomeRazaoSocial || null,
  };
}

/**
 * Holos.alterarLogin(): troca a senha.
 * @returns {Promise<{alterada: boolean, mensagem: string}>}
 */
async function alterarSenha(login, senhaAtual, novaSenha) {
  const r = await graphql(
    `mutation{\n  alteraSenhaAssinante(login:${str(login)},senhaAntiga:${str(senhaAtual)},\n  novaSenha:${str(novaSenha)}){\n    nomeRazaoSocial,\n    numeroDoContrato,\n    tipoPessoa,\n    codigoDaPessoa,\n    email\n  }\n}`);
  const dados = r?.data?.alteraSenhaAssinante;
  if (dados && dados.numeroDoContrato !== null && dados.numeroDoContrato !== undefined) {
    return { alterada: true, mensagem: 'Senha alterada com sucesso na Holos' };
  }
  const erro = Array.isArray(r?.errors) && r.errors[0]?.message;
  return { alterada: false, mensagem: erro ? `Holos: ${erro}` : 'Holos não alterou a senha (usuário ou senha atual inválidos)' };
}

/**
 * Holos.esqueceuLogin(): a Holos gera e grava uma senha nova para o assinante.
 * @returns {Promise<{novaSenha: string|null, mensagem: string}>}
 */
async function esqueceuSenha(login) {
  const r = await graphql(` mutation{ esqueceuSenhaAssinante(login:${str(login)}){ novaSenha }} `);
  const novaSenha = r?.data?.esqueceuSenhaAssinante?.novaSenha;
  if (novaSenha === null || novaSenha === undefined || novaSenha === '') {
    const erro = Array.isArray(r?.errors) && r.errors[0]?.message;
    return { novaSenha: null, mensagem: erro ? `Holos: ${erro}` : 'Holos não gerou nova senha (usuário não encontrado ou inativo)' };
  }
  return { novaSenha: String(novaSenha), mensagem: 'Senha alterada com sucesso na Holos' };
}

module.exports = { autenticar, alterarSenha, esqueceuSenha, obterToken, ErroHolos, _limparCache: () => { tokenCache = null; } };
