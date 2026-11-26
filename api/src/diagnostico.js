// Testa, passo a passo, as chamadas que o login faz: token do Holos, loginPortal e generateMapToken do mFlip.
// Uso (na pasta api):  npm run diagnostico
// A senha e pedida no terminal e nunca e exibida nem gravada.
const readline = require('readline');
const config = require('./config');
const holos = require('./holos');
const mflip = require('./mflip');

function perguntar(texto, oculto = false) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (oculto) {
      rl._writeToOutput = (s) => { if (s.includes(texto)) rl.output.write(s); };
    }
    rl.question(texto, (r) => { rl.close(); if (oculto) process.stdout.write('\n'); resolve(r); });
  });
}

async function passo(nome, fn) {
  process.stdout.write(`- ${nome}... `);
  try {
    const r = await fn();
    console.log('OK');
    return r;
  } catch (e) {
    console.log(`FALHOU\n    ${e.message}`);
    return undefined;
  }
}

// Encerra pelo exitCode, sem process.exit(): no Windows, process.exit() logo apos um fetch
// pode derrubar o Node com "Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)".
async function principal() {
  console.log(`Holos: ${config.holos.url}   mFlip WSDL: ${config.mflip.wsdlUrl}\n`);

  const token = await passo('Holos /login (usuário de serviço)', () => holos.obterToken(true));
  if (!token) return 1;

  const login = (await perguntar('Login do assinante para teste: ')).trim();
  const senha = await perguntar('Senha (não aparece): ', true);

  const assinante = await passo('Holos loginPortal', () => holos.autenticar(login, senha));
  if (assinante === undefined) return 1;
  if (!assinante) {
    console.log('    Holos não reconheceu esse login/senha (ou o assinante está inativo).');
    return 1;
  }
  console.log(`    contrato ${assinante.contrato}${assinante.nome ? ` - ${assinante.nome}` : ''}`);

  const chave = await passo('mFlip generateMapToken', () => mflip.gerarToken(login));
  if (!chave) return 1;
  console.log(`\nURL do leitor (válida por ${config.mflip.expiraMinutos} min):\n${config.leitorUrl}${chave}`);
  return 0;
}

principal().then((codigo) => { process.exitCode = codigo; }, (e) => { console.error(e); process.exitCode = 1; });
