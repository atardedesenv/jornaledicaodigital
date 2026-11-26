// Envio de e-mail usando o servidor SMTP ativo da tabela servidor_email (ativo = true).
// A tabela e lida a cada envio (cache de 5 min), entao trocar o servidor ativo no banco vale sem reiniciar.
// Os nomes das colunas sao reconhecidos por varias grafias comuns (veja COLUNAS); rode
// "npm run testar-email" para ver o que foi encontrado.
const nodemailer = require('nodemailer');
const config = require('./config');
const db = require('./db');

// grafias aceitas para cada informacao (minusculas)
const COLUNAS = {
  host: ['host', 'servidor', 'smtp', 'smtp_host', 'servidor_smtp', 'endereco', 'hostname'],
  porta: ['porta', 'port', 'smtp_porta', 'smtp_port'],
  usuario: ['usuario', 'user', 'username', 'login', 'smtp_usuario', 'smtp_user', 'conta'],
  senha: ['senha', 'password', 'pass', 'smtp_senha', 'smtp_password'],
  remetente: ['remetente', 'email_remetente', 'from', 'email_from', 'email', 'de'],
  nomeRemetente: ['nome_remetente', 'nome', 'from_name', 'descricao'],
  ssl: ['ssl', 'flag_ssl', 'secure', 'usa_ssl', 'tls', 'flag_tls', 'starttls', 'seguranca'],
};

function escolher(linha, nomes) {
  for (const n of nomes) if (linha[n] !== undefined && linha[n] !== null && linha[n] !== '') return { coluna: n, valor: linha[n] };
  return { coluna: null, valor: null };
}

let cache = { em: 0, valor: null };

/** Le o servidor ativo e devolve as configuracoes + as colunas usadas (sem a senha). */
async function servidorAtivo({ semCache = false } = {}) {
  if (!semCache && cache.valor && Date.now() - cache.em < 5 * 60 * 1000) return cache.valor;
  const { rows } = await db.query('SELECT * FROM servidor_email WHERE ativo = true LIMIT 2');
  if (!rows.length) throw new Error('nenhum servidor ativo em servidor_email (ativo = true)');
  if (rows.length > 1) console.warn('[email] mais de um servidor ativo em servidor_email: usando o primeiro');
  const linha = Object.fromEntries(Object.entries(rows[0]).map(([k, v]) => [k.toLowerCase(), v]));

  const s = {};
  const usadas = {};
  for (const [campo, nomes] of Object.entries(COLUNAS)) {
    const { coluna, valor } = escolher(linha, nomes);
    s[campo] = valor;
    usadas[campo] = coluna;
  }
  if (!s.host) throw new Error(`coluna do servidor SMTP não reconhecida em servidor_email (colunas: ${Object.keys(linha).join(', ')})`);
  s.porta = Number(s.porta) || 587;
  const sslTexto = String(s.ssl ?? '').toLowerCase();
  s.secure = s.porta === 465 || ['true', 't', '1', 's', 'sim', 'ssl'].includes(sslTexto);
  if (!s.remetente && s.usuario && String(s.usuario).includes('@')) s.remetente = s.usuario;

  const valor = { ...s, colunas: Object.keys(linha), usadas };
  cache = { em: Date.now(), valor };
  return valor;
}

/** Envia um e-mail HTML. @returns {Promise<string>} id da mensagem no servidor */
async function enviar({ para, assunto, html, texto }) {
  const s = await servidorAtivo();
  const transporte = nodemailer.createTransport({
    host: s.host,
    port: s.porta,
    secure: s.secure, // 465 = SSL direto; senao STARTTLS quando o servidor oferecer
    auth: s.usuario ? { user: String(s.usuario), pass: String(s.senha ?? '') } : undefined,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });
  const de = s.remetente || config.emailRemetente;
  if (!de) throw new Error('remetente não encontrado em servidor_email nem em EMAIL_REMETENTE');
  const info = await transporte.sendMail({
    from: s.nomeRemetente && !String(s.nomeRemetente).includes('@') ? `"${s.nomeRemetente}" <${de}>` : de,
    to: para,
    subject: assunto,
    html,
    text: texto,
  });
  return info.messageId;
}

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function formatarDocumento(d) {
  const n = String(d).replace(/\D/g, '');
  if (n.length === 11) return n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (n.length === 14) return n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return n;
}

/** E-mail "Solicitação de senha de acesso" (modelo consultasenha.html do site antigo). */
function modeloSolicitacaoSenha({ nome, documento, telefone, email }) {
  const doc = formatarDocumento(documento);
  const linha = (rotulo, valor) => `<p style="margin:6px 0">${rotulo}: <b>${esc(valor)}</b></p>`;
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Edição Digital A TARDE</title></head>
<body style="margin:0;background:#eef5fd;font-family:Calibri,Arial,Tahoma,sans-serif;color:#0f172a">
  <div style="max-width:560px;margin:24px auto;background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.08)">
    <div style="background:#1f6dc4;color:#fff;padding:18px 24px;font-family:Georgia,serif;font-size:24px;font-weight:bold">A TARDE <span style="font-size:13px;font-weight:normal;opacity:.85">Edição Digital</span></div>
    <div style="padding:24px 28px;font-size:15px;line-height:1.5">
      <p>Prezado(a) <b>${esc(nome)}</b>,</p>
      <p>Sua solicitação foi enviada para nossa Central de Assinaturas.</p>
      ${linha('Nome', nome)}
      ${linha('CPF / CNPJ', doc)}
      ${linha('Telefone', telefone)}
      ${linha('E-mail', email)}
      <p style="margin-top:18px">Entraremos em contato após a confirmação dos seus dados.</p>
      <p>Cordialmente,<br><b>Grupo A TARDE</b></p>
    </div>
    <div style="background:#f1f5f9;padding:16px 28px;font-size:13px;color:#475569">
      Central de Assinaturas: (71) 2886-1613 · relacionamento@grupoatarde.com.br<br>
      Seg. a sex.: 7h às 16h · Sáb., dom. e feriados: 7h às 13h
    </div>
  </div>
</body></html>`;
  const texto = `Prezado(a) ${nome},\n\nSua solicitação foi enviada para nossa Central de Assinaturas.\n\n`
    + `Nome: ${nome}\nCPF / CNPJ: ${doc}\nTelefone: ${telefone}\nE-mail: ${email}\n\n`
    + 'Entraremos em contato após a confirmação dos seus dados.\n\nCordialmente,\nGrupo A TARDE\n'
    + 'Central de Assinaturas: (71) 2886-1613';
  return { assunto: 'Edição Digital - Solicitação de senha de acesso', html, texto };
}

module.exports = { enviar, servidorAtivo, modeloSolicitacaoSenha };
