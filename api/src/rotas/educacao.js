// SSO da Edição Digital da Educação (ConectaEdu / Prefeitura de Salvador).
//
//   GET /api/educacao/callback-sso?api_token=XXXX
//
// Reproduz o endpoint callback-sso do servicoatarde:
//   1. sem token            -> 303 para o portal da Prefeitura (EDUCACAO_URL_ERRO)
//   2. token inválido        -> 303 para o portal da Prefeitura
//   3. token válido          -> gera a chave do leitor da conta da educação e 303 para o leitor
//   4. leitor indisponível   -> 303 para o portal da Prefeitura
// Cada etapa é registrada em public.holos_logs (operacao "educacao sso").
const express = require('express');
const config = require('../config');
const educacao = require('../educacao');
const assinatura = require('../assinatura');
const educacaoLog = require('../educacaoLog');
const { rota, texto } = require('../util');

const r = express.Router();

async function registrar({ token, escola, mensagem, valido = false, codigoRetorno }) {
  await educacaoLog.registrar({
    token: token || 'ACESSO SEM TOKEN',
    nome: escola?.nome || null,
    email: escola?.email || null,
    flagValido: valido,
    codigoRetorno: codigoRetorno === undefined || codigoRetorno === null ? null : String(codigoRetorno),
    mensagem,
  });
}

r.get('/callback-sso', rota(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const urlErro = config.educacao.urlErro;
  const token = texto(req.query.api_token);

  // 1) sem token
  if (!token) {
    await registrar({ token: null, escola: null, mensagem: 'TOKEN NÃO INFORMADO', codigoRetorno: -1 });
    return res.redirect(303, urlErro);
  }

  // 2) valida na Prefeitura
  const v = await educacao.validarToken(token);
  if (!v.ok) {
    await registrar({ token, escola: null, mensagem: v.status === 0 ? 'SEM RETORNO DA PREFEITURA' : `NÃO AUTORIZADO (HTTP ${v.status})`, codigoRetorno: v.status === 0 ? 403 : v.status });
    return res.redirect(303, urlErro);
  }

  // 3) token válido: autentica a conta compartilhada da educação na Holos e gera a chave do leitor
  let resultado;
  try {
    resultado = await assinatura.autenticar(config.educacao.login, config.educacao.senha);
  } catch (e) {
    console.error(`[educacao] ${e.message}`);
    await registrar({ token, escola: v.escola, mensagem: 'SERVIÇO MARVEN SEM ACESSO', codigoRetorno: v.escola?.id || 200 });
    return res.redirect(303, urlErro);
  }
  if (!resultado.autorizado) {
    await registrar({ token, escola: v.escola, mensagem: 'USUÁRIO N LOCALIZADO E OU INATIVO', codigoRetorno: v.escola?.id || 200 });
    return res.redirect(303, urlErro);
  }

  await registrar({ token, escola: v.escola, mensagem: 'SUCESSO', valido: true, codigoRetorno: v.escola?.id || 200 });
  const base = config.educacao.leitorUrl || config.leitorUrl;
  const urlLeitor = base + resultado.chave;
  console.info(`[educacao] SUCESSO (login ${config.educacao.login}) -> ${urlLeitor}`);
  return res.redirect(303, urlLeitor);
}));

module.exports = r;
