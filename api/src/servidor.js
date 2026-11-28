// API da Edicao Digital A TARDE. Sobe com: npm start
const fs = require('fs');
const path = require('path');
const express = require('express');
const config = require('./config');
const { tratarErro } = require('./util');
const auth = require('./rotas/auth');

// Um erro inesperado e registrado no console, sem derrubar o servidor
// (antes, a tela so mostraria "Sem conexão com o servidor").
process.on('unhandledRejection', (e) => console.error('[erro nao tratado]', e));
process.on('uncaughtException', (e) => console.error('[excecao nao tratada]', e));

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback');
app.use(express.json({ limit: '20kb' }));

app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'same-origin');
  res.set('X-Frame-Options', 'DENY');
  const origem = req.get('origin');
  if (origem && config.corsOrigens.includes(origem)) {
    res.set('Access-Control-Allow-Origin', origem);
    res.set('Vary', 'Origin');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.set('Access-Control-Allow-Methods', 'GET, POST');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
  }
  next();
});

app.get('/api/saude', (req, res) => res.json({ ok: true, modo: config.modo }));
app.use('/api/auth', auth.router);
app.use('/api/edicao', require('./rotas/edicao'));
app.use('/api/conta', require('./rotas/conta'));
app.use('/api/educacao', require('./rotas/educacao'));
app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));
app.use(tratarErro);

// A tela React compilada (web/dist) e servida pela propria API
if (fs.existsSync(path.join(config.pastaWeb, 'index.html'))) {
  app.use(express.static(config.pastaWeb, { index: 'index.html' }));
  // Retorno do logout do leitor mFlip: a tela apaga a sessao e mostra o login
  app.get('/sair', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(config.pastaWeb, 'index.html'));
  });
} else {
  app.get('/', (req, res) => res.type('text').send('API da Edição Digital no ar. Gere a tela com "npm run build" em web.'));
}

app.listen(config.porta, () => {
  console.log(`Edição Digital A TARDE: http://localhost:${config.porta}`);
  if (config.modo === 'simulado') {
    console.warn('ATENÇÃO: MODO_AUTENTICACAO=simulado. Use só em desenvolvimento.');
  } else {
    console.log(`Autenticação: Holos (${config.holos.url}) + mFlip (${config.mflip.wsdlUrl})`);
    require('./holos').obterToken()
      .then(() => console.log('Holos respondendo (token do serviço obtido).'))
      .catch((e) => {
        console.error(`ATENÇÃO: não foi possível obter o token do Holos (${e.message}).`);
        console.error('  Confira HOLOS_URL, HOLOS_USUARIO e HOLOS_SENHA no .env, ou rode: npm run diagnostico');
      });
  }
});
