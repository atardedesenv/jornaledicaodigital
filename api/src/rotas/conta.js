// Fluxos secundarios de conta: esqueci a senha, alterar senha e "sou assinante, mas nao tenho senha".
//
// A classe de referencia nao traz esses servicos. Por isso:
//  - alterar senha confere a senha atual pelo mesmo login e chama a ponte (/alterar-senha);
//  - esqueci e obter senha ficam registrados em dados/solicitacoes.jsonl para a Central de Assinaturas
//    tratar. Troque registrarSolicitacao() pela rotina real (e-mail, CRM, sistema de assinaturas).
const fs = require('fs');
const path = require('path');
const express = require('express');
const config = require('../config');
const assinatura = require('../assinatura');
const { criarLimitador } = require('../limitador');
const { ErroHttp, rota, texto, senhaDe, validar, obrig, max, primeiro, ipDe } = require('../util');

const r = express.Router();
const limitador = criarLimitador(5, 60 * 60 * 1000);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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

r.post('/esqueci-senha', rota(async (req, res) => {
  const usuario = texto(req.body.usuario).toLowerCase();
  validar({ usuario: primeiro(obrig(usuario, 'o usuário'), max(usuario, 50, 'Usuário')) });
  limitar(req, 'esqueci');
  await registrarSolicitacao('esqueci-senha', { usuario }, req);
  // Mesma resposta exista ou nao o usuario, para nao revelar quem e assinante
  res.json({ mensagem: 'Pedido recebido. Se o usuário for de um assinante, enviaremos as instruções para o e-mail cadastrado.' });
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
  const r2 = await assinatura.alterarSenha(usuario, senhaAtual, novaSenha);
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
  const email = texto(req.body.email).toLowerCase();
  validar({
    nome: primeiro(obrig(nome, 'o nome'), max(nome, 100, 'Nome')),
    cpfCnpj: primeiro(obrig(cpfCnpj, 'o CPF ou CNPJ'), max(cpfCnpj, 14, 'CPF/CNPJ'),
      cpfCnpjValido(cpfCnpj) ? null : 'CPF ou CNPJ inválido.'),
    telefone: primeiro(obrig(telefone, 'o telefone'), max(telefone, 20, 'Telefone'),
      /^[\d()+\-\s]+$/.test(telefone) && telefone.replace(/\D/g, '').length >= 10 ? null : 'Telefone inválido (inclua o DDD).'),
    email: primeiro(obrig(email, 'o e-mail'), max(email, 50, 'E-mail'), EMAIL.test(email) ? null : 'E-mail inválido.'),
  });
  limitar(req, 'obter');
  await registrarSolicitacao('obter-senha', { nome, cpfCnpj, telefone, email }, req);
  res.json({ mensagem: 'Pedido recebido. A Central de Assinaturas vai conferir seus dados e enviar o acesso para o seu e-mail.' });
}));

module.exports = r;
module.exports.cpfCnpjValido = cpfCnpjValido;
