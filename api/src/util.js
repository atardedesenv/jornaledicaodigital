// Erros HTTP, validacao de campos e tratador central de erros.

class ErroHttp extends Error {
  constructor(status, mensagem, campos) {
    super(mensagem);
    this.status = status;
    this.campos = campos;
  }
}

/** Envolve um handler async para que erros cheguem ao tratador central */
const rota = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());
/** Senha: mantem exatamente o que foi digitado (sem trim) */
const senhaDe = (v) => (typeof v === 'string' ? v : '');

/** Junta os erros de campo; lanca 400 se houver algum */
function validar(regras) {
  const campos = {};
  for (const [campo, erro] of Object.entries(regras)) if (erro) campos[campo] = erro;
  if (Object.keys(campos).length) throw new ErroHttp(400, Object.values(campos)[0], campos);
}

const obrig = (v, rotulo) => (!v ? `Informe ${rotulo}.` : null);
const max = (v, n, rotulo) => (v && v.length > n ? `${rotulo}: no máximo ${n} caracteres.` : null);
const primeiro = (...erros) => erros.find(Boolean) || null;

const ipDe = (req) => (req.ip || '').replace(/^::ffff:/, '');

function tratarErro(err, req, res, _next) {
  if (err instanceof ErroHttp) {
    return res.status(err.status).json({ erro: err.message, campos: err.campos });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ erro: 'JSON inválido no corpo da requisição.' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ erro: 'Requisição grande demais.' });
  }
  console.error(err);
  return res.status(500).json({ erro: 'Erro interno no servidor.' });
}

module.exports = { ErroHttp, rota, texto, senhaDe, validar, obrig, max, primeiro, ipDe, tratarErro };
