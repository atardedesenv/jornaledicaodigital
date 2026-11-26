// Registro das operacoes feitas na Holos, na tabela public.holos_logs.
// Colunas usadas (as que existirem na tabela; as demais sao ignoradas):
//   operacao, login, email, senha_antiga, novasenha, mensagem,
//   nome, documento (CPF/CNPJ), telefone        (id e data sao preenchidos pelo banco)
// Texto maior que a coluna e cortado no tamanho dela.
// As colunas existentes sao lidas uma vez do information_schema; assim, criar uma coluna nova
// (ex.: login, senha_antiga) passa a valer no proximo reinicio da API.
// Falha ao gravar o log nao interrompe a operacao: so aparece no console.
const db = require('./db');

let colunas = null; // Map nome -> tamanho maximo (ou null)

async function lerColunas() {
  if (colunas) return colunas;
  const { rows } = await db.query(
    `SELECT column_name, character_maximum_length
       FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'holos_logs'`);
  if (!rows.length) throw new Error('tabela public.holos_logs não encontrada (ou sem permissão)');
  colunas = new Map(rows.map((r) => [r.column_name.toLowerCase(), r.character_maximum_length]));
  console.info(`[holos_logs] colunas: ${[...colunas.keys()].join(', ')}`);
  return colunas;
}

async function registrar({ operacao, login, email, senhaAntiga, novaSenha, mensagem, nome, documento, telefone }) {
  if (!db.configurado()) {
    console.warn('[holos_logs] DATABASE_URL vazio: log não gravado');
    return false;
  }
  try {
    const cols = await lerColunas();
    const valores = {
      operacao,
      login,
      email: email !== undefined ? email : login, // nas operacoes de senha, o login e o e-mail
      senha_antiga: senhaAntiga,
      novasenha: novaSenha,
      mensagem,
      nome,
      documento,
      telefone,
    };
    const nomes = Object.keys(valores).filter((c) => cols.has(c) && valores[c] !== undefined);
    const params = nomes.map((c) => {
      const v = valores[c];
      if (v === null || v === undefined) return null;
      const max = cols.get(c);
      return max ? String(v).slice(0, max) : String(v);
    });
    const faltando = Object.keys(valores).filter((c) => valores[c] !== undefined && valores[c] !== null && !cols.has(c));
    if (faltando.length) console.warn(`[holos_logs] colunas inexistentes, não gravadas: ${faltando.join(', ')}`);
    const opMax = cols.get('operacao');
    if (opMax && operacao && operacao.length > opMax) {
      console.warn(`[holos_logs] operação "${operacao}" cortada para ${opMax} caracteres (aumente a coluna operacao)`);
    }
    await db.gravar(
      `INSERT INTO public.holos_logs (${nomes.join(', ')}) VALUES (${nomes.map((_, i) => `$${i + 1}`).join(', ')})`,
      params,
    );
    return true;
  } catch (e) {
    if (e.code === '42703') colunas = null; // coluna mudou: rele na proxima vez
    console.error(`[holos_logs] não gravou (${operacao}, ${login || email}): ${e.message}`);
    return false;
  }
}

module.exports = { registrar, _limparCache: () => { colunas = null; } };
