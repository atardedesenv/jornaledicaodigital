// Conexao com o PostgreSQL do banco edicaodigital (mesmo padrao do atarde-acesso).
// Uso:  const db = require('./db');  const { rows } = await db.query('SELECT ... WHERE id = $1', [id]);
// Sempre passe valores como parametros ($1, $2...), nunca concatenados no SQL.
const { Pool, types } = require('pg');
const config = require('./config');

// bigint (ids) chega como numero, nao como texto
types.setTypeParser(20, (v) => (v === null ? null : Number(v)));

let pool = null;
let poolEscrita = null;

function obterPool() {
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL não configurado no .env');
  }
  if (!pool) {
    const schema = /^[a-z_][a-z0-9_]*$/i.test(config.databaseSchema) ? config.databaseSchema : 'public';
    pool = new Pool({
      connectionString: config.databaseUrl,
      max: 10,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 30000,
      options: `-c search_path=${schema},public -c timezone=America/Bahia`,
    });
    pool.on('error', (e) => console.error(`[banco] conexão ociosa caiu: ${e.message}`));
  }
  return pool;
}

const query = (sql, params) => obterPool().query(sql, params);

/**
 * Gravacao (ex.: holos_logs). Usa DATABASE_URL_ESCRITA se definido; senao, o mesmo DATABASE_URL.
 * Abre a transacao como READ WRITE, para funcionar mesmo com usuario cujo padrao e somente leitura
 * (precisa ter GRANT INSERT na tabela).
 */
async function gravar(sql, params) {
  const url = config.databaseUrlEscrita || config.databaseUrl;
  if (!url) throw new Error('DATABASE_URL não configurado no .env');
  if (!poolEscrita) {
    poolEscrita = url === config.databaseUrl ? obterPool() : new Pool({
      connectionString: url, max: 3, connectionTimeoutMillis: 10000, idleTimeoutMillis: 30000,
      options: '-c timezone=America/Bahia',
    });
    poolEscrita.on?.('error', (e) => console.error(`[banco] conexão de gravação caiu: ${e.message}`));
  }
  const c = await poolEscrita.connect();
  try {
    await c.query('BEGIN READ WRITE');
    const r = await c.query(sql, params);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Executa fn(cliente) dentro de BEGIN/COMMIT; desfaz tudo (ROLLBACK) se der erro. */
async function transacao(fn) {
  const c = await obterPool().connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

const configurado = () => Boolean(config.databaseUrl);

async function fechar() {
  if (poolEscrita && poolEscrita !== pool) await poolEscrita.end();
  poolEscrita = null;
  if (pool) { await pool.end(); pool = null; }
}

module.exports = { query, gravar, transacao, configurado, fechar };
