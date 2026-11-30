// Configuracao lida do arquivo .env (copie env.exemplo para .env e preencha).
// Le sempre o .env desta pasta e ele tem prioridade sobre variaveis do Windows com o mesmo nome.
const path = require('path');

const arquivoEnv = path.join(__dirname, '..', '.env');
const lidoEnv = require('dotenv').config({ path: arquivoEnv, override: true });
if (lidoEnv.error) console.warn(`Arquivo de configuracao nao encontrado: ${arquivoEnv} (copie env.exemplo para .env)`);

function obrigatorio(nome) {
  const v = process.env[nome];
  if (!v || !v.trim()) {
    console.error(`Configure ${nome} no arquivo .env (veja env.exemplo).`);
    process.exit(1);
  }
  if (/^\s*<.*>\s*$/.test(v) || /^TROQUE/i.test(v.trim())) {
    console.error(`${nome} no .env ainda está com o texto de exemplo. Coloque o valor real.`);
    process.exit(1);
  }
  return v.trim();
}

const txt = (nome, padrao = '') => (process.env[nome] || padrao).trim();

const modo = txt('MODO_AUTENTICACAO', 'holos').toLowerCase();
if (!['holos', 'simulado'].includes(modo)) {
  console.error('MODO_AUTENTICACAO deve ser "holos" ou "simulado".');
  process.exit(1);
}

/** "login:senha,login2:senha2" -> Map */
function lerSimulados(v) {
  const m = new Map();
  for (const par of v.split(',').map((s) => s.trim()).filter(Boolean)) {
    const i = par.indexOf(':');
    if (i > 0) m.set(par.slice(0, i).trim().toLowerCase(), par.slice(i + 1));
  }
  return m;
}

module.exports = {
  arquivoEnv,
  porta: Number(process.env.PORT || 3010),
  jwtSegredo: obrigatorio('JWT_SEGREDO'),
  tokenHoras: Number(process.env.TOKEN_HORAS || 12),
  tokenHorasLembrar: Number(process.env.TOKEN_HORAS_LEMBRAR || 720),
  modo,
  // Holos (gestorservice): login do servico + GraphQL do assinante (classe Holos.java)
  holos: {
    url: txt('HOLOS_URL', 'https://hc-atarde.com.br/gestorservice').replace(/\/$/, ''),
    usuario: modo === 'holos' ? obrigatorio('HOLOS_USUARIO') : txt('HOLOS_USUARIO'),
    senha: modo === 'holos' ? obrigatorio('HOLOS_SENHA') : txt('HOLOS_SENHA'),
    timeoutMs: Number(process.env.HOLOS_TIMEOUT_MS || 20000),
  },
  // mFlip (CustomerWS SOAP): generateMapToken (AutenticacaoUtil.gerarToken)
  mflip: {
    wsdlUrl: txt('MFLIP_WSDL_URL', 'http://digital.mflip.com.br/CustomerWS?wsdl'),
    endpoint: txt('MFLIP_ENDPOINT'), // vazio = le o soap:address do WSDL
    expiraMinutos: txt('MFLIP_EXPIRA_MINUTOS', '1440'),
    timeoutMs: Number(process.env.MFLIP_TIMEOUT_MS || 20000),
  },
  simulados: lerSimulados(txt('USUARIOS_SIMULADOS')),
  leitorUrl: txt('LEITOR_URL', 'http://digital.mflip.com.br/pub/editoraatarde/?key='),
  capaUrl: txt('CAPA_URL'),
  links: {
    assine: txt('ASSINE_URL', 'https://atarde.com.br/assine'),
    vantagens: txt('VANTAGENS_URL', 'https://atarde.com.br/assine'),
    android: txt('APP_ANDROID_URL', 'https://play.google.com/store/search?q=jornal%20a%20tarde&c=apps'),
    ios: txt('APP_IOS_URL', 'https://apps.apple.com/br/app/jornal-a-tarde/id663955316'),
  },
  // PostgreSQL do banco edicaodigital (opcional: vazio = API roda sem banco)
  databaseUrl: txt('DATABASE_URL'),
  databaseSchema: txt('DATABASE_SCHEMA', 'public'),
  // Usuario com INSERT em public.holos_logs (opcional; vazio = usa DATABASE_URL)
  databaseUrlEscrita: txt('DATABASE_URL_ESCRITA'),
  // Capa vinda do banco (regra do site antigo)
  jornalId: Number(process.env.JORNAL_ID || 1),
  capaBaseUrl: txt('CAPA_BASE_URL', 'http://fw.atarde.com.br/edicaodigital/'),
  // E-mail: servidor SMTP vem da tabela servidor_email (ativo = true)
  emailSolicitacoes: txt('EMAIL_SOLICITACOES', 'carloscarv.matos@gmail.com'),
  emailRemetente: txt('EMAIL_REMETENTE'), // usado se servidor_email nao tiver remetente
  grupoSolicitacao: Number(process.env.GRUPO_SOLICITACAO || 1), // grupo de lista_email p/ as solicitacoes
  // Edicao Digital da Educacao (SSO ConectaEdu / Prefeitura de Salvador)
  educacao: {
    verificarUrl: txt('EDUCACAO_VERIFICAR_URL', 'https://conectaedu-educacao.salvador.ba.gov.br/api/verificar'),
    urlErro: txt('EDUCACAO_URL_ERRO', 'https://conectaedu-educacao.salvador.ba.gov.br/?sistemas=atarde'),
    // Conta compartilhada da educacao, autenticada na Holos (como o SUPORTE do servicoatarde)
    login: txt('EDUCACAO_LOGIN', 'SUPORTE'),
    senha: txt('EDUCACAO_SENHA'),
    // URL do leitor da educacao (vazio = usa o mesmo LEITOR_URL da edicao normal, como no sistema antigo)
    leitorUrl: txt('EDUCACAO_LEITOR_URL'),
    timeoutMs: Number(process.env.EDUCACAO_TIMEOUT_MS || 20000),
  },
  corsOrigens: txt('CORS_ORIGENS').split(',').map((s) => s.trim()).filter(Boolean),
  // Tela React ja compilada (web/dist)
  pastaWeb: process.env.PASTA_WEB || path.join(__dirname, '..', '..', 'web', 'dist'),
  // Onde ficam registradas as solicitacoes de conta (esqueci/obter senha)
  pastaDados: process.env.PASTA_DADOS || path.join(__dirname, '..', 'dados'),
};

/** Resumo da conexao sem a senha, para mensagens de erro. */
module.exports.descreverBanco = function descreverBanco() {
  const v = module.exports.databaseUrl;
  if (!v) return 'DATABASE_URL vazio';
  try {
    const u = new URL(v);
    const senha = decodeURIComponent(u.password || '');
    return `usuario "${decodeURIComponent(u.username)}" em ${u.hostname}:${u.port || 5432}, banco "${u.pathname.slice(1)}", senha com ${senha.length} caractere(s)`;
  } catch (e) {
    return 'DATABASE_URL invalido: use postgres://usuario:senha@servidor:5432/edicaodigital';
  }
};
