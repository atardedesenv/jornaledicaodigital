// Bloqueio simples contra forca bruta: 5 erros em 15 minutos por chave (login + IP).
// Fica em memoria: com mais de um servidor atras de balanceador, cada um conta separado.
const LIMITE = 5;
const JANELA = 15 * 60 * 1000;

function criarLimitador(limite = LIMITE, janela = JANELA) {
  const tentativas = new Map();
  return {
    bloqueado(chave) {
      const t = tentativas.get(chave);
      if (!t) return false;
      if (Date.now() - t.desde > janela) { tentativas.delete(chave); return false; }
      return t.n >= limite;
    },
    falhou(chave) {
      const t = tentativas.get(chave);
      if (!t || Date.now() - t.desde > janela) tentativas.set(chave, { n: 1, desde: Date.now() });
      else t.n += 1;
      if (tentativas.size > 50000) {
        for (const [k, v] of tentativas) if (Date.now() - v.desde > janela) tentativas.delete(k);
      }
    },
    limpar(chave) { tentativas.delete(chave); },
  };
}

module.exports = { criarLimitador };
