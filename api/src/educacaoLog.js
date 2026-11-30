// Registro do SSO da Educação (ConectaEdu) na tabela public.educacao_logs.
// Equivale ao gravaLog/LogDAO do servicoatarde:
//   INSERT INTO PUBLIC.EDUCACAO_LOGS (DATA, TOKEN_ID, NOME, EMAIL, FLAG_VALIDO, CODIGO_RETORNO, MENSAGEM)
//   VALUES (CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?)
// As colunas sao lidas uma vez do banco (varias grafias aceitas) e a API grava nas que existirem;
// a janela do npm start mostra quais foram usadas. Falha ao gravar o log nao interrompe o acesso.
const db = require('./db');

const NOMES = {
  token: ['token_id', 'token', 'api_token'],
  nome: ['nome', 'nome_escola', 'escola', 'razao_social'],
  email: ['email', 'e_mail'],
  flagValido: ['flag_valido', 'sucesso', 'autenticado', 'flag_autenticado', 'valido', 'autorizado'],
  codigoRetorno: ['codigo_retorno', 'codigo', 'escola_id', 'cod_retorno', 'retorno_codigo'],
  mensagem: ['mensagem', 'descricao', 'obs', 'observacao', 'retorno'],
};
const COL_DATA = ['data', 'data_log', 'created_at', 'criado_em', 'dthr'];

let plano = null; // { campos: Map campo->{coluna,tipo}, colData: string|null }

async function montar() {
  if (plano) return plano;
  const { rows } = await db.query(
    `SELECT column_name, data_type, column_default FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'educacao_logs'`);
  if (!rows.length) throw new Error('tabela public.educacao_logs não encontrada (ou sem permissão)');
  const cols = new Map(rows.map((r) => [r.column_name.toLowerCase(), r]));
  const campos = new Map();
  for (const [campo, nomes] of Object.entries(NOMES)) {
    const col = nomes.find((n) => cols.has(n));
    if (col) campos.set(campo, { coluna: col, tipo: cols.get(col).data_type });
  }
  // coluna DATA sem default: precisamos preencher com CURRENT_TIMESTAMP
  const dataCol = COL_DATA.find((n) => cols.has(n));
  const colData = dataCol && !cols.get(dataCol).column_default ? dataCol : null;
  if (!campos.size) throw new Error(`nenhuma coluna reconhecida em educacao_logs (colunas: ${[...cols.keys()].join(', ')})`);
  plano = { campos, colData };
  console.info(`[educacao_logs] colunas: ${[...campos.values()].map((c) => c.coluna).join(', ')}${colData ? ` (+${colData}=now)` : ''}`);
  return plano;
}

/** @param {{token,nome,email,flagValido,codigoRetorno,mensagem}} d */
async function registrar(d) {
  if (!db.configurado()) { console.warn('[educacao_logs] DATABASE_URL vazio: log não gravado'); return false; }
  try {
    const { campos, colData } = await montar();
    const nomes = [];
    const exprs = [];
    const params = [];
    if (colData) { nomes.push(`"${colData}"`); exprs.push('CURRENT_TIMESTAMP'); }
    for (const [campo, info] of campos) {
      const v = d[campo];
      if (v === undefined || v === null) continue;
      nomes.push(`"${info.coluna}"`);
      params.push(campo === 'flagValido'
        ? (info.tipo === 'boolean' ? Boolean(v) : (v ? '1' : '0'))
        : String(v).slice(0, 200));
      exprs.push(`$${params.length}`);
    }
    if (params.length === 0 && !colData) return false;
    await db.gravar(`INSERT INTO public.educacao_logs (${nomes.join(', ')}) VALUES (${exprs.join(', ')})`, params);
    return true;
  } catch (e) {
    if (e.code === '42703') plano = null;
    console.error(`[educacao_logs] não gravou: ${e.message}`);
    return false;
  }
}

module.exports = { registrar, _limparCache: () => { plano = null; } };
