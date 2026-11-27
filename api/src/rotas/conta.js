// Fluxos secundarios de conta: esqueci a senha, alterar senha e "sou assinante, mas nao tenho senha".
//
//  - esqueci a senha: Holos esqueceuSenhaAssinante + registro em public.holos_logs;
//  - alterar senha: Holos alteraSenhaAssinante;
//  - sou assinante sem senha: registro em public.holos_logs (reserva: dados/solicitacoes.jsonl).
const fs = require('fs');
const path = require('path');
const express = require('express');
const config = require('../config');
const assinatura = require('../assinatura');
const holosLog = require('../holosLog');
const email = require('../email');
const listaEmail = require('../listaEmail');
const { criarLimitador } = require('../limitador');
const { ErroHttp, rota, texto, senhaDe, validar, obrig, max, primeiro, ipDe } = require('../util');

const r = express.Router();
const limitador = criarLimitador(5, 60 * 60 * 1000);

// Mesma regra da tela: usuario@dominio.ext, sem espacos nem pontos seguidos
const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
const emailValido = (e) => EMAIL.test(e) && !/\.\./.test(e) && !/^\.|\.@|@\./.test(e);

function cpfValido(c) {
  if (!/^\d{11}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
  for (const pos of [9, 10]) {
    let soma = 0;
    for (let i = 0; i < pos; i++) soma += Number(c[i]) * (pos + 1 - i);
    if (((soma * 10) % 11) % 10 !== Number(c[pos])) return false;
  }
  return true;
}

function cnpjValido(c) {
  if (!/^\d{14}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
  const dv = (n) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = pesos.reduce((s, p, i) => s + Number(c[i]) * p, 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}

const cpfCnpjValido = (v) => (v.length === 11 ? cpfValido(v) : cnpjValido(v));

async function registrarSolicitacao(tipo, dados, req) {
  await fs.promises.mkdir(config.pastaDados, { recursive: true });
  const linha = JSON.stringify({ tipo, em: new Date().toISOString(), ip: ipDe(req), ...dados });
  await fs.promises.appendFile(path.join(config.pastaDados, 'solicitacoes.jsonl'), `${linha}\n`, 'utf8');
  console.info(`[conta] solicitação registrada: ${tipo}`);
}

function limitar(req, tipo) {
  const chave = `${tipo}|${ipDe(req)}`;
  if (limitador.bloqueado(chave)) throw new ErroHttp(429, 'Muitas solicitações seguidas. Tente de novo mais tarde.');
  limitador.falhou(chave);
}

// Esqueci a senha: a Holos gera e grava uma senha nova (esqueceuSenhaAssinante) e o resultado
// fica em public.holos_logs (operacao, email, novasenha, mensagem). A senha nunca vai para a tela.
r.post('/esqueci-senha', rota(async (req, res) => {
  const usuario = texto(req.body.usuario);
  validar({ usuario: primeiro(obrig(usuario, 'o usuário'), max(usuario, 50, 'Usuário')) });
  limitar(req, 'esqueci');

  let resultado;
  try {
    resultado = await assinatura.esqueceuSenha(usuario);
  } catch (e) {
    resultado = { novaSenha: null, mensagem: `Erro: ${e.message}`, falhaServico: true };
  }
  await holosLog.registrar({
    operacao: 'esqueceu a senha',
    login: usuario,
    novaSenha: resultado.novaSenha,
    mensagem: resultado.mensagem,
  });
  console.info(`[conta] esqueci a senha (${usuario}): ${resultado.novaSenha ? 'senha alterada' : resultado.mensagem}`);

  if (resultado.falhaServico) {
    throw new ErroHttp(503, 'O serviço de assinaturas não respondeu. Tente de novo em instantes ou ligue (71) 2886-1613.');
  }
  if (!resultado.novaSenha) {
    throw new ErroHttp(422, 'Não foi possível redefinir a senha desse usuário. Confira o usuário ou ligue (71) 2886-1613.',
      { usuario: 'Não foi possível redefinir a senha desse usuário.' });
  }
  res.json({ mensagem: 'Sua senha foi redefinida. Para receber a nova senha, fale com a Central de Assinaturas: (71) 2886-1613.' });
}));

r.post('/alterar-senha', rota(async (req, res) => {
  const usuario = texto(req.body.usuario);
  const senhaAtual = senhaDe(req.body.senhaAtual);
  const novaSenha = senhaDe(req.body.novaSenha);
  const confirmar = senhaDe(req.body.confirmarSenha);
  validar({
    usuario: primeiro(obrig(usuario, 'o usuário'), max(usuario, 50, 'Usuário')),
    senhaAtual: primeiro(obrig(senhaAtual, 'a senha atual'), max(senhaAtual, 25, 'Senha atual')),
    novaSenha: primeiro(obrig(novaSenha, 'a nova senha'), max(novaSenha, 25, 'Nova senha'),
      novaSenha.length < 6 ? 'A nova senha deve ter pelo menos 6 caracteres.' : null,
      novaSenha === senhaAtual ? 'A nova senha deve ser diferente da atual.' : null),
    confirmarSenha: primeiro(obrig(confirmar, 'a confirmação'), max(confirmar, 25, 'Confirmação'),
      confirmar !== novaSenha ? 'A confirmação não confere com a nova senha.' : null),
  });

  const chave = `${usuario.toLowerCase()}|${ipDe(req)}`;
  if (limitador.bloqueado(chave)) throw new ErroHttp(429, 'Muitas tentativas sem sucesso. Tente de novo mais tarde.');
  // Troca na Holos e registra em public.holos_logs (operacao "alteração"), com sucesso ou erro
  let r2;
  try {
    r2 = await assinatura.alterarSenha(usuario, senhaAtual, novaSenha);
  } catch (e) {
    await holosLog.registrar({
      operacao: 'alteração', login: usuario, senhaAntiga: senhaAtual, novaSenha,
      mensagem: `Erro: ${e.causa || e.message}`,
    });
    throw e;
  }
  await holosLog.registrar({
    operacao: 'alteração', login: usuario, senhaAntiga: senhaAtual, novaSenha, mensagem: r2.mensagem,
  });
  console.info(`[conta] alteração de senha (${usuario}): ${r2.mensagem}`);
  if (!r2.alterada) {
    limitador.falhou(chave);
    throw new ErroHttp(401, 'Usuário ou senha atual inválidos.', { senhaAtual: 'Usuário ou senha atual inválidos.' });
  }
  limitador.limpar(chave);
  res.json({ mensagem: 'Senha alterada. Use a nova senha no próximo acesso.' });
}));

r.post('/obter-senha', rota(async (req, res) => {
  const nome = texto(req.body.nome);
  const cpfCnpj = texto(req.body.cpfCnpj).replace(/\D/g, '');
  const telefone = texto(req.body.telefone);
  const emailAssinante = texto(req.body.email).toLowerCase();
  validar({
    nome: primeiro(obrig(nome, 'o nome'), max(nome, 100, 'Nome')),
    cpfCnpj: primeiro(obrig(cpfCnpj, 'o CPF ou CNPJ'), max(cpfCnpj, 14, 'CPF/CNPJ'),
      cpfCnpjValido(cpfCnpj) ? null : 'CPF ou CNPJ inválido.'),
    telefone: primeiro(obrig(telefone, 'o telefone'), max(telefone, 20, 'Telefone'),
      /^[\d()+\-\s]+$/.test(telefone) && [10, 11].includes(telefone.replace(/\D/g, '').length)
        ? null : 'Telefone inválido: informe DDD e número.'),
    email: primeiro(obrig(emailAssinante, 'o e-mail'), max(emailAssinante, 50, 'E-mail'), emailValido(emailAssinante) ? null : 'E-mail inválido.'),
  });
  limitar(req, 'obter');
  // 1) Destinatarios: e-mails ativos do grupo em lista_email; se nao houver, usa EMAIL_SOLICITACOES
  let destinos = [];
  try {
    destinos = await listaEmail.destinatarios(config.grupoSolicitacao);
  } catch (e) {
    console.error(`[lista_email] ${e.message}`);
  }
  if (!destinos.length && config.emailSolicitacoes) destinos = [config.emailSolicitacoes];
  // 2) Envia a solicitacao pelo servidor ativo de servidor_email
  let situacaoEmail;
  if (!destinos.length) {
    situacaoEmail = 'e-mail NÃO enviado: sem destinatário (lista_email vazia e EMAIL_SOLICITACOES não configurado)';
    console.error(`[email] ${situacaoEmail}`);
  } else {
    try {
      const m = email.modeloSolicitacaoSenha({ nome, documento: cpfCnpj, telefone, email: emailAssinante });
      await email.enviar({ para: destinos, assunto: m.assunto, html: m.html, texto: m.texto });
      situacaoEmail = `e-mail enviado para ${destinos.length} destinatário(s)`;
    } catch (e) {
      situacaoEmail = `e-mail NÃO enviado: ${e.message}`;
      console.error(`[email] ${situacaoEmail}`);
    }
  }
  // 2) Grava em public.holos_logs; se o banco falhar, guarda no arquivo para o pedido nao se perder
  const gravou = await holosLog.registrar({
    operacao: 'sou assinante sem senha',
    nome,
    documento: cpfCnpj,
    telefone,
    email: emailAssinante,
    mensagem: `Solicitação registrada pelo site; ${situacaoEmail}`,
  });
  if (!gravou) await registrarSolicitacao('obter-senha', { nome, cpfCnpj, telefone, email: emailAssinante, situacaoEmail }, req);
  console.info(`[conta] sou assinante sem senha (${emailAssinante}): ${situacaoEmail}; ${gravou ? 'gravado em holos_logs' : 'gravado em dados/solicitacoes.jsonl'}`);
  res.json({ mensagem: 'Pedido registrado. A Central de Assinaturas vai conferir seus dados e entrar em contato. Se preferir, ligue (71) 2886-1613.' });
}));

module.exports = r;
module.exports.cpfCnpjValido = cpfCnpjValido;
