// Registro das operacoes feitas na Holos, na tabela public.holos_logs:
//   id BIGSERIAL, data TIMESTAMP DEFAULT now(), operacao VARCHAR(20), email VARCHAR(100),
//   senha_antiga VARCHAR(30), novasenha VARCHAR(30), mensagem VARCHAR(200)
// "senha_antiga" so e usada na operacao "alteração". Se a coluna ainda nao existir no banco,
// o log e gravado sem ela (aviso no console) - rode o ALTER TABLE do README.
// Falha ao gravar o log nao interrompe a operacao: so aparece no console.
const db = require('./db');

const corta = (v, n) => (v === null || v === undefined ? null : String(v).slice(0, n));

async function registrar({ operacao, email, senhaAntiga, novaSenha, mensagem }) {
  if (!db.configurado()) {
    console.warn('[holos_logs] DATABASE_URL vazio: log não gravado');
    return false;
  }
  const base = [corta(operacao, 20), corta(email, 100), corta(novaSenha, 30), corta(mensagem, 200)];
  try {
    if (senhaAntiga !== undefined) {
      try {
        await db.gravar(
          'INSERT INTO public.holos_logs (operacao, email, novasenha, mensagem, senha_antiga) VALUES ($1, $2, $3, $4, $5)',
          [...base, corta(senhaAntiga, 30)],
        );
        return true;
      } catch (e) {
        if (e.code !== '42703') throw e; // 42703 = coluna inexistente
        console.warn('[holos_logs] coluna "senha_antiga" não existe: gravando sem ela (veja o README)');
      }
    }
    await db.gravar('INSERT INTO public.holos_logs (operacao, email, novasenha, mensagem) VALUES ($1, $2, $3, $4)', base);
    return true;
  } catch (e) {
    console.error(`[holos_logs] não gravou (${operacao}, ${email}): ${e.message}`);
    return false;
  }
}

module.exports = { registrar };
