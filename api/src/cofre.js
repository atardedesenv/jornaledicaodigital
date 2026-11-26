// Cifra a chave do leitor (gerarToken) antes de colocá-la no JWT, para que o token guardado
// no navegador não exponha a chave em texto. AES-256-GCM com chave derivada de JWT_SEGREDO.
const crypto = require('crypto');
const config = require('./config');

const CHAVE = crypto.createHash('sha256').update(`edicao-digital|leitor|${config.jwtSegredo}`).digest();

function cifrar(texto) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', CHAVE, iv);
  const dados = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), dados]).toString('base64url');
}

function decifrar(valor) {
  const b = Buffer.from(String(valor), 'base64url');
  const d = crypto.createDecipheriv('aes-256-gcm', CHAVE, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

module.exports = { cifrar, decifrar };
