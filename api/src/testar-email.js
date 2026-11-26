// Mostra o servidor ativo em servidor_email (sem a senha) e envia um e-mail de teste.
// Uso (na pasta api):  npm run testar-email            -> envia para EMAIL_SOLICITACOES
//                      npm run testar-email -- outro@email.com
const config = require('./config');
const db = require('./db');
const email = require('./email');

async function principal() {
  const para = process.argv[2] || config.emailSolicitacoes;
  try {
    const s = await email.servidorAtivo({ semCache: true });
    console.log(`Colunas de servidor_email: ${s.colunas.join(', ')}`);
    console.log('Usadas:', JSON.stringify(s.usadas));
    console.log(`Servidor: ${s.host}:${s.porta} ${s.secure ? '(SSL)' : '(STARTTLS se disponível)'}`);
    console.log(`Usuário: ${s.usuario || '(sem autenticação)'}   Senha: ${s.senha ? `${String(s.senha).length} caractere(s)` : '(vazia)'}`);
    console.log(`Remetente: ${s.remetente || config.emailRemetente || '(não encontrado)'}\n`);

    const m = email.modeloSolicitacaoSenha({
      nome: 'Teste da Edição Digital', documento: '52998224725', telefone: '(71) 2886-1613', email: para,
    });
    const id = await email.enviar({ para, assunto: `[TESTE] ${m.assunto}`, html: m.html, texto: m.texto });
    console.log(`OK! E-mail de teste enviado para ${para} (id ${id}).`);
    return 0;
  } catch (e) {
    console.log(`FALHOU: ${e.message}`);
    return 1;
  } finally {
    await db.fechar();
  }
}

principal().then((c) => { process.exitCode = c; });
