// Login do assinante: autentica nos servicos do A TARDE e devolve um token JWT.
// A chave do leitor (gerarToken) vai cifrada dentro do token; o navegador nunca a ve em texto.
const express = require('express');
const jwt = require('jsonwebtoken');
const config = require('../config');
const assinatura = require('../assinatura');
const cofre = require('../cofre');
const { criarLimitador } = require('../limitador');
const { ErroHttp, rota, texto, senhaDe, validar, obrig, max, primeiro, ipDe } = require('../util');

const r = express.Router();
const limitador = criarLimitador();

const INVALIDO = 'Usuário ou senha inválidos, ou assinatura inativa.';

r.post('/login', rota(async (req, res) => {
  // Enviado como digitado (sem espacos nas pontas), igual ao new Usuario(login, senha) da referencia
  const login = texto(req.body.login);
  const senha = senhaDe(req.body.senha);
  const lembrar = req.body.lembrar === true;
  validar({
    login: primeiro(obrig(login, 'o usuário'), max(login, 50, 'Usuário')),
    senha: primeiro(obrig(senha, 'a senha'), max(senha, 25, 'Senha')),
  });

  const chaveLimite = `${login.toLowerCase()}|${ipDe(req)}`;
  if (limitador.bloqueado(chaveLimite)) {
    throw new ErroHttp(429, 'Muitas tentativas sem sucesso. Tente de novo em alguns minutos.');
  }

  const resultado = await assinatura.autenticar(login, senha);
  if (!resultado.autorizado) {
    limitador.falhou(chaveLimite);
    console.info(`[login] recusado: ${login} (${ipDe(req)})`);
    throw new ErroHttp(401, INVALIDO);
  }
  limitador.limpar(chaveLimite);
  console.info(`[login] ok: ${login} (${ipDe(req)})`);

  const horas = lembrar ? config.tokenHorasLembrar : config.tokenHoras;
  const token = jwt.sign({ sub: login, nm: resultado.nome || undefined, lk: cofre.cifrar(resultado.chave) }, config.jwtSegredo,
    { expiresIn: `${horas}h`, algorithm: 'HS256' });
  res.json({ token, usuario: { login, nome: resultado.nome || null }, expiraEmHoras: horas });
}));

/** Exige token valido. Deixa req.assinante = { login, chave }. */
function exigirLogin(req, res, next) {
  const h = req.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return next(new ErroHttp(401, 'Faça login para continuar.'));
  try {
    const dados = jwt.verify(token, config.jwtSegredo, { algorithms: ['HS256'] });
    req.assinante = { login: dados.sub, nome: dados.nm, chave: cofre.decifrar(dados.lk) };
    return next();
  } catch (e) {
    return next(new ErroHttp(401, 'Sua sessão expirou. Entre de novo.'));
  }
}

r.get('/eu', exigirLogin, (req, res) => res.json({ login: req.assinante.login, nome: req.assinante.nome || null }));

module.exports = { router: r, exigirLogin };
