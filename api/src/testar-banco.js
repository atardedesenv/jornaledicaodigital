// Testa a conexao com o PostgreSQL e lista o que existe no banco.
// Uso (na pasta api):  npm run testar-banco
const config = require('./config');
const db = require('./db');

const DICAS = {
  '28P01': 'Senha errada para esse usuário. Se a senha tem @ # : / %, codifique no DATABASE_URL (@ = %40, # = %23...).',
  '3D000': 'Esse banco não existe no servidor. Confira o nome depois da última "/" do DATABASE_URL.',
  '28000': 'O servidor recusou esse usuário/origem (pg_hba.conf). Peça liberação ao DBA para o IP desta máquina.',
  ECONNREFUSED: 'Nada respondendo nesse servidor/porta. Confira host e porta (padrão 5432) e se o PostgreSQL está no ar.',
  ENOTFOUND: 'Nome do servidor não encontrado. Confira o host do DATABASE_URL.',
  ETIMEDOUT: 'Sem resposta: firewall ou VPN. Teste se a porta 5432 do servidor está acessível desta máquina.',
};

async function principal() {
  console.log(`Conectando: ${config.descreverBanco()}\n`);
  if (!db.configurado()) {
    console.log('Preencha DATABASE_URL no api\\.env (veja env.exemplo).');
    return 1;
  }
  try {
    const { rows: [info] } = await db.query(
      "SELECT current_database() AS banco, current_user AS usuario, current_setting('search_path') AS search_path, version() AS versao");
    console.log(`OK! banco "${info.banco}" como "${info.usuario}"`);
    console.log(`search_path: ${info.search_path}`);
    console.log(`${info.versao.split(',')[0]}\n`);

    const { rows } = await db.query(`
      SELECT table_schema AS schema, table_name AS tabela, table_type AS tipo
        FROM information_schema.tables
       WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
       ORDER BY table_schema, table_name
       LIMIT 200`);
    if (!rows.length) {
      console.log('Nenhuma tabela visível para esse usuário.');
    } else {
      console.log(`Tabelas e views visíveis (${rows.length}${rows.length === 200 ? '+' : ''}):`);
      for (const r of rows) console.log(`  ${r.schema}.${r.tabela}${r.tipo === 'VIEW' ? ' (view)' : ''}`);
    }
    return 0;
  } catch (e) {
    console.log(`FALHOU: ${e.message}`);
    const dica = DICAS[e.code];
    if (dica) console.log(`  ${dica}`);
    return 1;
  } finally {
    await db.fechar();
  }
}

principal().then((c) => { process.exitCode = c; });
