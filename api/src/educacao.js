// Edição Digital da Educação (SSO ConectaEdu / Prefeitura de Salvador).
// Reproduz Utilitarios.TokenPrefeitura + o endpoint callback-sso do servicoatarde:
//   valida o api_token na Prefeitura; se ok, o aluno entra na conta compartilhada da educação.
const config = require('./config');

/**
 * Valida o token na Prefeitura: GET {EDUCACAO_VERIFICAR_URL} com Authorization: Bearer <token>.
 * @returns {Promise<{ok: boolean, status: number, escola: {nome: string|null, email: string|null}|null}>}
 */
async function validarToken(token) {
  let r;
  try {
    r = await fetch(config.educacao.verificarUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(config.educacao.timeoutMs),
    });
  } catch (e) {
    console.error(`[educacao] Prefeitura sem resposta: ${e.cause?.code || e.message}`);
    return { ok: false, status: 0, escola: null };
  }
  if (r.status !== 200) return { ok: false, status: r.status, escola: null };

  const corpo = await r.json().catch(() => ({}));
  // o JSON da Prefeitura vira a "Escola"; nomes de campo defensivos
  const escola = {
    id: corpo.id || corpo.codigo || corpo.escola_id || 200,
    nome: corpo.nome || corpo.name || corpo.escola || corpo.razaoSocial || null,
    email: corpo.email || corpo.mail || null,
  };
  return { ok: true, status: 200, escola };
}

module.exports = { validarToken };
