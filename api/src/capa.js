// Capa da edicao mais recente, lida do banco edicaodigital, com a mesma regra do site antigo
// (internos/edicaodigital: IndexFaces.carregarCapa + EdicaoCaderno.getDiretorioDownload + DimensaoModel.getPrefixo):
//
//   URL = CAPA_BASE_URL + AAAA/MM/ + prefixo + edicao_cadernos.capa
//   - caderno da capa: jornais.capa_id
//   - prefixo: 1a dimensao do recorte do jornal (ORDER BY flag_crop DESC, largura DESC, altura)
//              "LxA_" ou "L_"/"A_" quando uma das medidas e 0
//   - miniatura: prefixo fixo "240x430_"
//   - original: sem prefixo (EdicaoCaderno.getCaminhoCompletoArquivoDownload), usada para ampliar
const config = require('./config');
const db = require('./db');

const SQL = `
SELECT to_char(e.data, 'YYYY-MM-DD') AS data,
       to_char(e.data, 'YYYY/MM/')
       || CASE WHEN d.largura IS NULL THEN ''
               WHEN d.largura = 0 THEN d.altura || '_'
               WHEN d.altura  = 0 THEN d.largura || '_'
               ELSE d.largura || 'x' || d.altura || '_' END
       || ec.capa AS caminho,
       to_char(e.data, 'YYYY/MM/') || '240x430_' || ec.capa AS caminho_menor,
       to_char(e.data, 'YYYY/MM/') || ec.capa AS caminho_original
  FROM jornais j
  JOIN edicoes e          ON e.jornal_id = j.id
  JOIN edicao_cadernos ec ON ec.edicao_id = e.id AND ec.caderno_id = j.capa_id
  LEFT JOIN LATERAL (
        SELECT dm.largura, dm.altura
          FROM dimensoes dm
          JOIN recortes r ON r.id = dm.recorte_id
         WHERE r.jornal_id = j.id
         ORDER BY dm.flag_crop DESC, dm.largura DESC, dm.altura
         LIMIT 1) d ON true
 WHERE j.id = $1
   AND ec.capa IS NOT NULL AND ec.capa <> ''
 ORDER BY e.data DESC
 LIMIT 1`;

const CACHE_MS = 5 * 60 * 1000;
let cache = { em: 0, valor: null };

/** @returns {Promise<{data: string, capa: string, capaMenor: string, capaOriginal: string} | null>} */
async function ultimaCapa() {
  if (!db.configurado()) return null;
  if (Date.now() - cache.em < CACHE_MS) return cache.valor;
  try {
    const { rows: [r] } = await db.query(SQL, [config.jornalId]);
    const base = config.capaBaseUrl.replace(/\/?$/, '/');
    const valor = r ? {
      data: r.data,
      capa: base + r.caminho,
      capaMenor: base + r.caminho_menor,
      capaOriginal: base + r.caminho_original,
    } : null;
    cache = { em: Date.now(), valor };
    return valor;
  } catch (e) {
    console.error(`[capa] erro ao consultar o banco: ${e.message}`);
    // Mantem a ultima capa boa por mais 1 minuto antes de tentar de novo
    cache = { em: Date.now() - CACHE_MS + 60000, valor: cache.valor };
    return cache.valor;
  }
}

module.exports = { ultimaCapa, SQL };
