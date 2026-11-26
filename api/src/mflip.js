// Cliente SOAP do mFlip (CustomerWS), equivalente a AutenticacaoUtil.gerarToken(usuario):
//
//   CustomerWS_Service servico = new CustomerWS_Service();     // WSDL http://digital.mflip.com.br//CustomerWS?wsdl
//   map: user = login do assinante, expiry_minutes = 1440
//   return servico.getCustomerWSPort().generateMapToken(map);
//
// A chave devolvida vai no fim de LEITOR_URL (http://digital.mflip.com.br/pub/editoraatarde/?key=).
const config = require('./config');

class ErroMflip extends Error {}

const NS = 'http://ws.flip.maven.com.br/';
let endpointCache = config.mflip.endpoint || null;

const xmlAttr = (v) => String(v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const xmlTexto = (v) => v
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/&amp;/g, '&');

async function http(url, opcoes) {
  try {
    const r = await fetch(url, { ...opcoes, signal: AbortSignal.timeout(config.mflip.timeoutMs) });
    return { status: r.status, texto: await r.text() };
  } catch (e) {
    throw new ErroMflip(`mFlip sem resposta em ${url}: ${e.cause?.code || e.cause?.message || e.message}`);
  }
}

/** Endereco do servico: o soap:address do WSDL (como o JAX-WS faz), ou MFLIP_ENDPOINT se definido. */
async function endpoint() {
  if (endpointCache) return endpointCache;
  const { status, texto } = await http(config.mflip.wsdlUrl, { method: 'GET' });
  const m = status === 200 && texto.match(/<(?:\w+:)?address[^>]*\blocation\s*=\s*"([^"]+)"/i);
  endpointCache = m ? xmlTexto(m[1]) : config.mflip.wsdlUrl.replace(/\?wsdl$/i, '');
  return endpointCache;
}

function envelope(entradas) {
  const itens = entradas.map(([k, v]) => `<entry key="${xmlAttr(k)}" value="${xmlAttr(v)}"/>`).join('');
  return '<?xml version="1.0" encoding="UTF-8"?>'
    + `<S:Envelope xmlns:S="http://schemas.xmlsoap.org/soap/envelope/"><S:Body>`
    + `<ns2:generateMapToken xmlns:ns2="${NS}"><map>${itens}</map></ns2:generateMapToken>`
    + '</S:Body></S:Envelope>';
}

/** generateMapToken: devolve a chave do leitor para o login informado. */
async function gerarToken(login) {
  const url = await endpoint();
  const { status, texto } = await http(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: '""' },
    body: envelope([['user', login], ['expiry_minutes', config.mflip.expiraMinutos]]),
  });
  if (status !== 200) {
    const falha = texto.match(/<faultstring>([\s\S]*?)<\/faultstring>/i);
    throw new ErroMflip(`mFlip generateMapToken respondeu ${status}${falha ? `: ${xmlTexto(falha[1])}` : ''}`);
  }
  const m = texto.match(/<(?:\w+:)?return>([\s\S]*?)<\/(?:\w+:)?return>/i);
  const chave = m ? xmlTexto(m[1]).trim() : '';
  if (!chave) throw new ErroMflip('mFlip generateMapToken nao devolveu a chave');
  return chave;
}

module.exports = { gerarToken, envelope, ErroMflip, _definirEndpoint: (u) => { endpointCache = u; } };
