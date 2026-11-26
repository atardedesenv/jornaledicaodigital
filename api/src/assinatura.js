// Autenticacao do assinante, no mesmo fluxo de TesteMarvenToken / AutenticacaoUtil, sem a biblioteca Java:
//
//   1. Holos: token do servico (/login) + loginPortal (GraphQL) -> numeroDoContrato
//      sem contrato = nao autorizado (no Java: "Assinante inativo" / "Acesso NEGADO")
//   2. mFlip: generateMapToken(user = login, expiry_minutes = 1440) -> chave do leitor
//
// Modo "simulado": so para desenvolvimento, sem chamar Holos nem mFlip.
const crypto = require('crypto');
const config = require('./config');
const holos = require('./holos');
const mflip = require('./mflip');
const { ErroHttp } = require('./util');

const INDISPONIVEL = 'O serviço de assinaturas não respondeu. Tente de novo em instantes.';

function iguais(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Converte falhas de rede/servico em 503, registrando a causa no console. */
async function servico(nome, fn) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ErroHttp) throw e;
    console.error(`[${nome}] ${e.message}`);
    const erro = new ErroHttp(503, INDISPONIVEL);
    erro.causa = e.message; // detalhe para o holos_logs
    throw erro;
  }
}

/**
 * @returns {Promise<{autorizado: boolean, chave?: string, contrato?: string, nome?: string}>}
 */
async function autenticar(login, senha) {
  if (config.modo === 'simulado') {
    const esperada = config.simulados.get(login.toLowerCase());
    if (esperada !== undefined && iguais(esperada, senha)) {
      return { autorizado: true, chave: `SIMULADO-${crypto.randomUUID()}` };
    }
    return { autorizado: false };
  }

  const assinante = await servico('holos', () => holos.autenticar(login, senha));
  if (!assinante) return { autorizado: false };

  const chave = await servico('mflip', () => mflip.gerarToken(login));
  return { autorizado: true, chave, contrato: assinante.contrato, nome: assinante.nome };
}

async function alterarSenha(login, senhaAtual, novaSenha) {
  if (config.modo === 'simulado') {
    const esperada = config.simulados.get(login.toLowerCase());
    if (esperada === undefined || !iguais(esperada, senhaAtual)) {
      return { alterada: false, mensagem: 'Simulado: usuário ou senha atual inválidos' };
    }
    config.simulados.set(login.toLowerCase(), novaSenha);
    return { alterada: true, mensagem: 'Simulado: senha alterada com sucesso' };
  }
  return servico('holos', () => holos.alterarSenha(login, senhaAtual, novaSenha));
}

/**
 * Esqueci a senha: a Holos gera e grava uma senha nova.
 * Falha de rede/servico e lancada (vira 503); "nao encontrado" volta com novaSenha null.
 * @returns {Promise<{novaSenha: string|null, mensagem: string}>}
 */
async function esqueceuSenha(login) {
  if (config.modo === 'simulado') {
    const chave = login.toLowerCase();
    if (!config.simulados.has(chave)) return { novaSenha: null, mensagem: 'Simulado: usuário não encontrado' };
    const novaSenha = crypto.randomBytes(4).toString('hex');
    config.simulados.set(chave, novaSenha);
    return { novaSenha, mensagem: 'Simulado: senha alterada com sucesso' };
  }
  return holos.esqueceuSenha(login);
}

module.exports = { autenticar, alterarSenha, esqueceuSenha };
