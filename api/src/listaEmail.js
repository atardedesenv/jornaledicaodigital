// Destinatarios das solicitacoes: e-mails ativos da tabela public.lista_email de um grupo.
//   SELECT <email> FROM public.lista_email WHERE <ativo> é verdadeiro AND <grupo> = $1
// Os nomes das colunas sao reconhecidos por varias grafias comuns (lidos uma vez do banco),
// porque a tabela veio do sistema antigo (LISTA_EMAIL_ALERTA) e pode ter outro nome de coluna.
const db = require('./db');

const NOMES = {
  email: ['email', 'e_mail', 'endereco', 'destinatario'],
  ativo: ['ativo', 'ativos', 'flag_ativo', 'situacao', 'status'],
  grupo: ['grupo', 'grupo_id', 'id_grupo', 'grupoemail', 'grupo_email_id', 'grupo_email'],
};
// valores que contam como "ativo" quando a coluna nao e boolean
const ATIVO_SIM = ['true', 't', '1', 's', 'sim', 'ativo', 'a'];

let plano = null; // { email, ativo, grupo } nomes reais, ou erro

async function montarPlano() {
  if (plano) return plano;
  const { rows } = await db.query(
    `SELECT column_name, data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'lista_email'`);
  if (!rows.length) throw new Error('tabela public.lista_email não encontrada (ou sem permissão)');
  const cols = new Map(rows.map((r) => [r.column_name.toLowerCase(), r.data_type]));
  const achar = (nomes) => nomes.find((n) => cols.has(n));
  const email = achar(NOMES.email);
  const ativo = achar(NOMES.ativo);
  const grupo = achar(NOMES.grupo);
  if (!email) throw new Error(`coluna de e-mail não encontrada em lista_email (colunas: ${[...cols.keys()].join(', ')})`);
  plano = { email, ativo, ativoBool: ativo && cols.get(ativo) === 'boolean', grupo };
  console.info(`[lista_email] email="${email}" ativo="${ativo || '(sem filtro)'}" grupo="${grupo || '(sem filtro)'}"`);
  return plano;
}

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * E-mails ativos do grupo informado.
 * @returns {Promise<string[]>} lista (pode ser vazia)
 */
async function destinatarios(grupo = 1) {
  const p = await montarPlano();
  const cond = [];
  const params = [];
  if (p.ativo) {
    if (p.ativoBool) cond.push(`"${p.ativo}" = true`);
    else { params.push(ATIVO_SIM); cond.push(`lower("${p.ativo}"::text) = ANY($${params.length})`); }
  }
  if (p.grupo) { params.push(String(grupo)); cond.push(`"${p.grupo}"::text = $${params.length}`); }
  const sql = `SELECT DISTINCT "${p.email}" AS email FROM public.lista_email`
    + (cond.length ? ` WHERE ${cond.join(' AND ')}` : '');
  const { rows } = await db.query(sql, params);
  return rows
    .map((r) => (r.email || '').trim())
    .filter((e) => EMAIL_OK.test(e))
    .filter((e, i, a) => a.indexOf(e) === i);
}

module.exports = { destinatarios, _limparCache: () => { plano = null; } };
