// Edicao do dia (publica) e acesso ao leitor (exige login).
const express = require('express');
const config = require('../config');
const { exigirLogin } = require('./auth');
const { ultimaCapa } = require('../capa');
const { rota } = require('../util');

const r = express.Router();

/** Data de hoje no fuso de Salvador (America/Bahia, UTC-3) */
function hoje() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { ano: p.year, mes: p.month, dia: p.day };
}

// Capa: 1) banco edicaodigital (DATABASE_URL), como o site antigo; 2) CAPA_URL; 3) capa ilustrativa (null)
r.get('/hoje', rota(async (req, res) => {
  const d = hoje();
  const doBanco = await ultimaCapa();
  const capa = doBanco?.capa || (config.capaUrl
    ? config.capaUrl.replace(/\{AAAA\}/g, d.ano).replace(/\{MM\}/g, d.mes).replace(/\{DD\}/g, d.dia)
    : null);
  res.set('Cache-Control', 'public, max-age=300');
  res.json({
    data: doBanco?.data || `${d.ano}-${d.mes}-${d.dia}`,
    capa,
    capaMenor: doBanco?.capaMenor || null,
    capaOriginal: doBanco?.capaOriginal || null,
    links: config.links,
  });
}));

/** URL do leitor: LEITOR_URL + AutenticacaoUtil.gerarToken(usuario), igual a TesteMarvenToken */
r.get('/acesso', exigirLogin, (req, res) => {
  res.set('Cache-Control', 'no-store');
  // Concatenacao direta, como em TesteMarvenToken: URL_MAVEN + AutenticacaoUtil.gerarToken(usuario)
  res.json({ url: config.leitorUrl + req.assinante.chave });
});

module.exports = r;
