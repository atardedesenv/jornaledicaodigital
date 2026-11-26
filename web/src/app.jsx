import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import {
  User, Lock, Eye, EyeOff, KeyRound, Mail, Phone, MessageCircle, Twitter, Facebook,
  CalendarDays, X, Loader2, CircleCheck, CircleAlert, CircleHelp, Newspaper, Clock,
  UserPlus, ShieldCheck, ZoomIn, Archive, Gift,
} from 'lucide-react';

/* -------------------------------------------------------------------- API */

// Mesmo endereço da página (a API serve a tela). Para apontar outra API: window.EDICAO_API = 'http://servidor:3010'
const API = `${(window.EDICAO_API || '').replace(/\/$/, '')}/api`;
const CHAVE_TOKEN = 'edicao-digital-token';
const CHAVE_LOGIN = 'edicao-digital-login';

// Token: sessionStorage (some ao fechar a aba) ou localStorage quando "Lembrar-me" está marcado
const armazenamentos = () => [sessionStorage, localStorage];
function lerSessao() {
  for (const s of armazenamentos()) {
    try { const v = JSON.parse(s.getItem(CHAVE_TOKEN)); if (v?.token) return v; } catch (e) { /* sem storage */ }
  }
  return null;
}
function gravarSessao(sessao, lembrar) {
  for (const s of armazenamentos()) { try { s.removeItem(CHAVE_TOKEN); } catch (e) { /* sem storage */ } }
  if (!sessao) return;
  try { (lembrar ? localStorage : sessionStorage).setItem(CHAVE_TOKEN, JSON.stringify(sessao)); } catch (e) { /* sem storage */ }
}
const loginLembrado = () => { try { return localStorage.getItem(CHAVE_LOGIN) || ''; } catch (e) { return ''; } };
const lembrarLogin = (login) => { try { login ? localStorage.setItem(CHAVE_LOGIN, login) : localStorage.removeItem(CHAVE_LOGIN); } catch (e) { /* sem storage */ } };

class ErroApi extends Error {
  constructor(mensagem, status, campos) { super(mensagem); this.status = status; this.campos = campos || {}; }
}

async function api(metodo, caminho, corpo, tokenExplicito) {
  const sessao = tokenExplicito ? { token: tokenExplicito } : lerSessao();
  const headers = {};
  if (corpo !== undefined) headers['Content-Type'] = 'application/json';
  if (sessao?.token) headers.Authorization = `Bearer ${sessao.token}`;
  let r;
  try {
    r = await fetch(API + caminho, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  } catch (e) {
    throw new ErroApi(window.location.protocol === 'file:'
      ? 'Abra a Edição Digital pelo endereço do servidor (ex.: http://localhost:3010), não pelo arquivo index.html.'
      : 'O servidor da Edição Digital não respondeu. Recarregue a página e tente de novo; se continuar, avise a Central de Assinaturas.', 0);
  }
  const dados = await r.json().catch(() => ({}));
  if (r.status === 401 && caminho !== '/auth/login' && !caminho.startsWith('/conta/')) {
    gravarSessao(null);
    window.dispatchEvent(new Event('edicao-sair'));
  }
  if (!r.ok) throw new ErroApi(dados.erro || `Erro ${r.status} no servidor.`, r.status, dados.campos);
  return dados;
}

/* ------------------------------------------------------------- utilitários */

const CENTRAL = {
  salvador: '(71) 2886-1613',
  email: 'relacionamento@grupoatarde.com.br',
  horario: ['Seg. a sex.: 7h às 16h', 'Sáb., dom. e feriados: 7h às 13h'],
};
const tel = (t) => `tel:${t.replace(/[^\d+]/g, '')}`;

function dataExtenso(iso) {
  if (!iso) return '';
  const [a, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(a, m - 1, d)));
}
const dataCurta = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

function useEsc(fechar) {
  useEffect(() => {
    const f = (e) => e.key === 'Escape' && fechar();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [fechar]);
}

/** Estado de um formulário que grava na API: enviando, erro geral e erros por campo */
function useEnvio() {
  const [enviando, setEnviando] = useState(false);
  const [erros, setErros] = useState({});
  const [erro, setErro] = useState('');
  const enviar = async (fn) => {
    setEnviando(true); setErros({}); setErro('');
    try { await fn(); } catch (e) { setErros(e.campos || {}); setErro(e.message); } finally { setEnviando(false); }
  };
  return { enviando, erros, erro, setErro, enviar };
}

const Girando = ({ size = 18 }) => <Loader2 size={size} className="animate-spin" aria-hidden="true" />;

/* ------------------------------------------------------------------- 3D */

const semMovimento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const ponteiroFino = () => window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

/**
 * Inclina o elemento em 3D seguindo o mouse (so em computador e sem "reduzir movimento").
 * Atualiza --rx/--ry (angulos) e --gx/--gy (posicao do brilho) direto no estilo, sem re-render.
 */
function useInclinacao(ref, { max = 6, pausarEmFoco = false } = {}) {
  useEffect(() => {
    const el = ref.current;
    if (!el || semMovimento() || !ponteiroFino()) return undefined;
    let quadro = 0;
    const zerar = () => {
      cancelAnimationFrame(quadro);
      el.classList.remove('ativo');
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    };
    const mover = (e) => {
      if (pausarEmFoco && el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') { zerar(); return; }
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        el.classList.add('ativo');
        el.style.setProperty('--ry', `${((x - 0.5) * 2 * max).toFixed(2)}deg`);
        el.style.setProperty('--rx', `${((0.5 - y) * 2 * max).toFixed(2)}deg`);
        el.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
        el.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
      });
    };
    const foco = (e) => { if (pausarEmFoco && e.target.tagName === 'INPUT') zerar(); };
    el.addEventListener('pointermove', mover);
    el.addEventListener('pointerleave', zerar);
    el.addEventListener('focusin', foco);
    return () => {
      el.removeEventListener('pointermove', mover);
      el.removeEventListener('pointerleave', zerar);
      el.removeEventListener('focusin', foco);
      zerar();
    };
  }, [ref, max, pausarEmFoco]);
}

/** Bloco que entra girando (atraso em ms) e inclina com o mouse. */
function Card3D({ as: Tag = 'div', atraso = 0, max = 5, pausarEmFoco = false, brilho = true, className = '', children, ...props }) {
  const ref = useRef(null);
  useInclinacao(ref, { max, pausarEmFoco });
  return (
    <div className="entra-3d" style={{ '--atraso': `${atraso}ms` }}>
      <Tag ref={ref} className={`card-3d ${className}`} {...props}>
        {children}
        {brilho && <span className="brilho-3d" aria-hidden="true" />}
      </Tag>
    </div>
  );
}

/* ---------------------------------------------------------- peças visuais */

const foco = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-azul-600';
const btn = {
  pri: `inline-flex w-full items-center justify-center gap-2 h-12 px-5 rounded-lg bg-azul-600 text-white font-semibold tracking-wide hover:bg-azul-700 disabled:opacity-60 ${foco}`,
  sec: `inline-flex w-full items-center justify-center gap-2 h-12 px-5 rounded-lg border border-slate-300 bg-white text-slate-800 font-medium hover:border-azul-500 hover:text-azul-700 ${foco}`,
  cta: `inline-flex w-full items-center justify-center gap-2 h-12 px-5 rounded-lg bg-vermelho-600 text-white font-semibold hover:bg-vermelho-700 ${foco}`,
  link: `rounded text-sm font-medium text-azul-700 underline-offset-4 hover:underline ${foco}`,
  icone: `inline-flex items-center justify-center h-10 w-10 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 ${foco}`,
};
const inp = 'w-full h-12 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-azul-600 focus:outline-none focus:ring-2 focus:ring-azul-600/25';

function Campo({ rotulo, erro, children, dica, id }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">{rotulo}</label>
      {children}
      {dica && !erro && <span className="mt-1 block text-xs text-slate-500">{dica}</span>}
      {erro && <span className="mt-1 block text-sm text-vermelho-700" role="alert">{erro}</span>}
    </div>
  );
}

function CampoIcone({ icone: Icone, erro, direita, ...props }) {
  return (
    <div className="relative">
      <Icone size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input {...props} className={`${inp} pl-11 ${direita ? 'pr-12' : ''} ${erro ? 'border-vermelho-600' : ''}`} aria-invalid={erro ? 'true' : undefined} />
      {direita && <div className="absolute right-1 top-1/2 -translate-y-1/2">{direita}</div>}
    </div>
  );
}

function CampoSenha({ id, valor, mudar, erro, maxLength = 25, autoComplete = 'current-password', placeholder }) {
  const [ver, setVer] = useState(false);
  return (
    <CampoIcone icone={Lock} id={id} type={ver ? 'text' : 'password'} value={valor} onChange={(e) => mudar(e.target.value)}
      maxLength={maxLength} autoComplete={autoComplete} placeholder={placeholder} erro={erro}
      direita={<button type="button" className={btn.icone} onClick={() => setVer(!ver)} aria-label={ver ? 'Ocultar senha' : 'Mostrar senha'}>
        {ver ? <EyeOff size={18} /> : <Eye size={18} />}</button>} />
  );
}

function Aviso({ tipo = 'erro', children }) {
  const estilos = {
    erro: 'border-vermelho-600/30 bg-vermelho-50 text-vermelho-700',
    ok: 'border-emerald-600/30 bg-emerald-50 text-emerald-800',
    info: 'border-azul-500/30 bg-azul-50 text-azul-700',
  };
  const Icone = tipo === 'ok' ? CircleCheck : tipo === 'info' ? CircleHelp : CircleAlert;
  return (
    <div className={`sobe flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm ${estilos[tipo]}`} role={tipo === 'erro' ? 'alert' : 'status'}>
      <Icone size={18} className="mt-px flex-none" aria-hidden="true" /><span>{children}</span>
    </div>
  );
}

function Modal({ titulo, subtitulo, fechar, children, rodape }) {
  useEsc(fechar);
  const caixa = useRef(null);
  useEffect(() => {
    const anterior = document.activeElement;
    caixa.current?.querySelector('input, button:not([aria-label="Fechar"])')?.focus();
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; anterior?.focus?.(); };
  }, []);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-marinho-950/60 sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && fechar()}>
      <div ref={caixa} role="dialog" aria-modal="true" aria-label={titulo}
        className="sobe flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-2xl sm:max-w-md sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-serif text-xl font-bold text-marinho-900">{titulo}</h2>
            {subtitulo && <p className="mt-0.5 text-sm text-slate-500">{subtitulo}</p>}
          </div>
          <button className={btn.icone} onClick={fechar} aria-label="Fechar"><X size={20} /></button>
        </div>
        <div className="overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {rodape && <div className="flex flex-col-reverse gap-2 border-t border-slate-200 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">{rodape}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ cabeçalho */

function Marca({ pequena }) {
  return (
    <span className="inline-flex flex-col items-end leading-none">
      <span className={`font-serif font-extrabold tracking-tight text-white ${pequena ? 'text-xl' : 'text-[26px] sm:text-[30px]'}`}>A TARDE</span>
      <span className="-mt-0.5 text-[10px] font-semibold tracking-wider text-white/80">.com.br</span>
    </span>
  );
}

function Cabecalho({ data }) {
  return (
    <header className="bg-azul-600 text-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <a href="https://atarde.com.br" className={`rounded ${foco}`} aria-label="Portal A TARDE"><Marca /></a>
        <div className="flex items-center gap-2 text-sm">
          <span className="hidden items-center gap-1.5 text-white/90 md:inline-flex"><CalendarDays size={16} aria-hidden="true" />{dataExtenso(data)}</span>
          <a href={tel(CENTRAL.salvador)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-medium text-white hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white`}>
            <Phone size={16} aria-hidden="true" /><span className="hidden sm:inline">Central de Assinaturas</span><span className="sm:hidden">Central</span>
          </a>
        </div>
      </div>
    </header>
  );
}

/* ---------------------------------------------------- vitrine da edição */

function CapaIlustrativa({ data }) {
  return (
    <div className="flex h-full w-full flex-col bg-[#fbfaf7] p-3 text-left" aria-hidden="true">
      <div className="flex items-center justify-between border-b border-slate-300 pb-1 text-[7px] text-slate-500">
        <span>SALVADOR</span><span>{dataCurta(data)}</span><span>R$ 5,00</span>
      </div>
      <div className="my-1.5 bg-marinho-900 py-1 text-center font-serif text-xl font-extrabold tracking-tight text-white">A TARDE</div>
      <div className="font-serif text-[13px] font-bold leading-tight text-slate-900">A edição de hoje está pronta para você ler</div>
      <div className="mt-2 grid flex-1 grid-cols-3 gap-1.5">
        <div className="col-span-2 rounded-sm bg-gradient-to-br from-azul-100 to-slate-300" />
        <div className="space-y-1">{[...Array(7)].map((_, i) => <div key={i} className="h-1 rounded bg-slate-300" />)}</div>
        <div className="space-y-1">{[...Array(5)].map((_, i) => <div key={i} className="h-1 rounded bg-slate-300" />)}</div>
        <div className="space-y-1">{[...Array(5)].map((_, i) => <div key={i} className="h-1 rounded bg-slate-300" />)}</div>
        <div className="rounded-sm bg-gradient-to-br from-slate-200 to-slate-300" />
      </div>
    </div>
  );
}

// Capa vinda do banco (GET /api/edicao/hoje).
// Exibida pequena (ate 240 px) na proporcao real 3:5, sem cortar nem esticar. Com srcSet, o navegador
// usa a 600x1000 em telas de alta densidade (fica nitida) e a 240x430 nas comuns (carrega rapido).
// Clique amplia a imagem original (sem prefixo).
function Vitrine({ edicao, carregando }) {
  const fontes = [edicao?.capa, edicao?.capaMenor].filter(Boolean);
  const [indice, setIndice] = useState(0);
  const [carregou, setCarregou] = useState(false);
  const [ampliada, setAmpliada] = useState(false);
  useEffect(() => { setIndice(0); setCarregou(false); }, [edicao?.capa, edicao?.capaMenor]);

  const src = fontes[indice];
  // So monta srcSet com as duas versoes enquanto a grande nao falhou
  const srcSet = indice === 0 && edicao?.capa && edicao?.capaMenor
    ? `${edicao.capaMenor} 240w, ${edicao.capa} 600w` : undefined;
  const data = dataCurta(edicao?.data);
  const moldura = 'relative aspect-[3/5] w-full overflow-hidden rounded-[3px] bg-white shadow-[0_12px_28px_-10px_rgba(6,24,51,.45)] ring-1 ring-slate-300/70';

  return (
    <Card3D as="section" atraso={120} max={3} aria-labelledby="titulo-vitrine" className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-vermelho-600">Capa da edição</p>
          <h2 id="titulo-vitrine" className="font-serif text-lg font-bold text-marinho-900">{carregando ? 'Carregando…' : data}</h2>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-azul-50 px-2.5 py-1 text-xs font-semibold text-azul-700">
          <Newspaper size={14} aria-hidden="true" />1º caderno
        </span>
      </div>

      <div className="mx-auto w-full max-w-[200px] sm:max-w-[240px]">
          <div>
            {carregando ? (
              <div className={moldura}><div className="h-full w-full animate-pulse bg-slate-200" /></div>
            ) : src ? (
              <button type="button" onClick={() => carregou && setAmpliada(true)} disabled={!carregou}
                className={`${moldura} group block cursor-zoom-in ${foco}`} aria-label={`Ampliar a capa de ${data}`}>
                {!carregou && <span className="absolute inset-0 animate-pulse bg-slate-200" aria-hidden="true" />}
                <img key={src} src={src} srcSet={srcSet} sizes="(min-width: 640px) 240px, 200px"
                  width="600" height="1000" decoding="async" fetchpriority="high" referrerPolicy="no-referrer"
                  alt={`Capa do jornal A TARDE de ${data}`}
                  className={`h-full w-full object-contain transition duration-300 group-hover:scale-[1.02] ${carregou ? 'opacity-100' : 'opacity-0'}`}
                  onLoad={() => setCarregou(true)}
                  onError={() => { setCarregou(false); setIndice((n) => n + 1); }} />
                {carregou && (
                  <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-marinho-900/80 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    <ZoomIn size={13} aria-hidden="true" />Ampliar
                  </span>
                )}
              </button>
            ) : (
              <div className={moldura}><CapaIlustrativa data={edicao?.data} /></div>
            )}
          </div>
      </div>
      {!carregando && !src && <p className="mt-3 text-center text-xs text-slate-500">Imagem ilustrativa. Entre para ler a edição completa.</p>}
      {!carregando && src && <p className="mt-3 text-center text-xs text-slate-500">Toque na capa para ampliar.</p>}

      {ampliada && (
        <CapaAmpliada fontes={[edicao.capaOriginal, edicao.capa, edicao.capaMenor].filter(Boolean)} data={data} fechar={() => setAmpliada(false)} />
      )}
    </Card3D>
  );
}

/** Capa em tamanho grande: tenta a original e cai para a 600x1000 se ela nao existir. */
function CapaAmpliada({ fontes, data, fechar }) {
  useEsc(fechar);
  const [indice, setIndice] = useState(0);
  const [carregou, setCarregou] = useState(false);
  const fecharRef = useRef(null);
  useEffect(() => {
    const anterior = document.activeElement;
    fecharRef.current?.focus();
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; anterior?.focus?.(); };
  }, []);
  const src = fontes[indice];
  // Portal no <body>: dentro de um cartao 3D (com transform) o position:fixed nao cobriria a tela
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-marinho-950/90 p-3 sm:p-6" role="dialog" aria-modal="true"
      aria-label={`Capa de ${data}`} onMouseDown={(e) => e.target === e.currentTarget && fechar()}>
      <button ref={fecharRef} type="button" onClick={fechar} aria-label="Fechar"
        className={`absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 ${foco}`}>
        <X size={22} />
      </button>
      {!carregou && src && <Loader2 size={32} className="absolute animate-spin text-white/70" aria-hidden="true" />}
      {src ? (
        <img key={src} src={src} alt={`Capa do jornal A TARDE de ${data}`} referrerPolicy="no-referrer" decoding="async"
          className={`max-h-[92vh] max-w-full rounded-sm bg-white object-contain shadow-2xl transition-opacity ${carregou ? 'opacity-100' : 'opacity-0'}`}
          onLoad={() => setCarregou(true)} onError={() => { setCarregou(false); setIndice((n) => n + 1); }} />
      ) : (
        <p className="text-white">Não foi possível carregar a capa ampliada.</p>
      )}
    </div>,
    document.body,
  );
}

/* --------------------------------------------------------------- login */

function Login({ abrir, saiu }) {
  const [login, setLogin] = useState(loginLembrado);
  const [senha, setSenha] = useState('');
  const [lembrar, setLembrar] = useState(Boolean(loginLembrado()));
  const { enviando, erros, erro, enviar } = useEnvio();

  const [abrindo, setAbrindo] = useState(false);

  // Ao voltar do leitor pela seta "voltar", o navegador pode restaurar esta pagina do cache
  // com o botao ainda em "Abrindo a edição…": limpa o estado e exige novo login.
  useEffect(() => {
    const voltou = (e) => { if (e.persisted) { gravarSessao(null); setAbrindo(false); setSenha(''); } };
    window.addEventListener('pageshow', voltou);
    return () => window.removeEventListener('pageshow', voltou);
  }, []);

  // Login ok -> vai direto para o leitor mFlip. Se a chave do leitor falhar, fica na tela de "conectado".
  const entrar = (e) => {
    e.preventDefault();
    enviar(async () => {
      const r = await api('POST', '/auth/login', { login, senha, lembrar });
      lembrarLogin(lembrar ? r.usuario.login : '');
      setSenha('');
      // O token so vive nesta chamada: nada fica guardado no navegador.
      // Ao voltar do leitor, o assinante precisa entrar de novo.
      const { url } = await api('GET', '/edicao/acesso', undefined, r.token);
      gravarSessao(null);
      setAbrindo(true);
      window.location.assign(url);
    });
  };

  return (
    <form onSubmit={entrar} noValidate className="space-y-4">
      <div>
        <h2 className="font-serif text-2xl font-bold text-marinho-900">Acesse sua edição</h2>
        <p className="mt-1 text-sm text-slate-600">Entre com o usuário e a senha da sua assinatura.</p>
      </div>
      {saiu && !erro && <Aviso tipo="ok">Você saiu da Edição Digital. Até a próxima leitura!</Aviso>}
      {erro && <Aviso>{erro}</Aviso>}
      <Campo rotulo="Usuário" id="login-usuario" erro={erros.login}>
        <CampoIcone icone={User} id="login-usuario" type="text" inputMode="email" autoComplete="username" placeholder="seu e-mail ou usuário"
          value={login} onChange={(e) => setLogin(e.target.value)} maxLength={50} erro={erros.login} autoCapitalize="none" spellCheck={false} />
      </Campo>
      <Campo rotulo="Senha" id="login-senha" erro={erros.senha}>
        <CampoSenha id="login-senha" valor={senha} mudar={setSenha} erro={erros.senha} placeholder="sua senha" />
      </Campo>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={lembrar} onChange={(e) => setLembrar(e.target.checked)} className="h-4 w-4 rounded border-slate-300 accent-azul-600" />
          Lembrar-me
        </label>
        <div className="flex gap-4">
          <button type="button" className={btn.link} onClick={() => abrir('esqueci')}>Esqueci a senha</button>
          <button type="button" className={btn.link} onClick={() => abrir('alterar')}>Alterar senha</button>
        </div>
      </div>
      <button type="submit" className={btn.pri} disabled={enviando || abrindo}>
        {abrindo ? <><Girando />Abrindo a edição…</> : enviando ? <><Girando />Entrando…</> : 'ACESSAR'}
      </button>
      <div className="flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />ou<span className="h-px flex-1 bg-slate-200" /></div>
      <button type="button" className={`${btn.sec} text-sm`} onClick={() => abrir('obter')}>
        <KeyRound size={18} className="flex-none" aria-hidden="true" />Sou assinante, mas não tenho senha
      </button>
      {lembrar && <p className="text-xs text-slate-500">"Lembrar-me" guarda só o seu usuário neste aparelho. A senha é pedida a cada acesso.</p>}
    </form>
  );
}

/* --------------------------------------------------------- modais de conta */

function ModalEsqueci({ fechar }) {
  const [usuario, setUsuario] = useState(loginLembrado);
  const [ok, setOk] = useState('');
  const { enviando, erros, erro, enviar } = useEnvio();
  const enviarForm = (e) => { e.preventDefault(); enviar(async () => setOk((await api('POST', '/conta/esqueci-senha', { usuario })).mensagem)); };
  return (
    <Modal titulo="Esqueci a senha" subtitulo="Informe seu usuário para receber as instruções." fechar={fechar}>
      {ok ? <div className="space-y-4"><Aviso tipo="ok">{ok}</Aviso><button className={btn.pri} onClick={fechar}>Entendi</button></div> : (
        <form onSubmit={enviarForm} noValidate className="space-y-4">
          {erro && !erros.usuario && <Aviso>{erro}</Aviso>}
          <Campo rotulo="Usuário" id="esq-usuario" erro={erros.usuario} dica="O mesmo usado para entrar (geralmente o e-mail).">
            <CampoIcone icone={User} id="esq-usuario" value={usuario} onChange={(e) => setUsuario(e.target.value)} maxLength={50}
              autoComplete="username" autoCapitalize="none" spellCheck={false} erro={erros.usuario} />
          </Campo>
          <button type="submit" className={btn.pri} disabled={enviando}>{enviando ? <><Girando />Enviando…</> : 'Enviar'}</button>
        </form>
      )}
    </Modal>
  );
}

function ModalAlterar({ fechar }) {
  const [f, setF] = useState({ usuario: loginLembrado(), senhaAtual: '', novaSenha: '', confirmarSenha: '' });
  const [ok, setOk] = useState('');
  const { enviando, erros, erro, enviar } = useEnvio();
  const muda = (campo) => (v) => setF((x) => ({ ...x, [campo]: v }));
  const enviarForm = (e) => { e.preventDefault(); enviar(async () => setOk((await api('POST', '/conta/alterar-senha', f)).mensagem)); };
  const erroGeral = erro && !Object.keys(erros).length;
  return (
    <Modal titulo="Alterar senha" subtitulo="Troque a senha de acesso à Edição Digital." fechar={fechar}>
      {ok ? <div className="space-y-4"><Aviso tipo="ok">{ok}</Aviso><button className={btn.pri} onClick={fechar}>Fechar</button></div> : (
        <form onSubmit={enviarForm} noValidate className="space-y-4">
          {erroGeral && <Aviso>{erro}</Aviso>}
          <Campo rotulo="Usuário" id="alt-usuario" erro={erros.usuario}>
            <CampoIcone icone={User} id="alt-usuario" value={f.usuario} onChange={(e) => muda('usuario')(e.target.value)} maxLength={50}
              autoComplete="username" autoCapitalize="none" spellCheck={false} erro={erros.usuario} />
          </Campo>
          <Campo rotulo="Senha atual" id="alt-atual" erro={erros.senhaAtual}>
            <CampoSenha id="alt-atual" valor={f.senhaAtual} mudar={muda('senhaAtual')} erro={erros.senhaAtual} />
          </Campo>
          <Campo rotulo="Nova senha" id="alt-nova" erro={erros.novaSenha} dica="De 6 a 25 caracteres.">
            <CampoSenha id="alt-nova" valor={f.novaSenha} mudar={muda('novaSenha')} erro={erros.novaSenha} autoComplete="new-password" />
          </Campo>
          <Campo rotulo="Confirmar nova senha" id="alt-conf" erro={erros.confirmarSenha}>
            <CampoSenha id="alt-conf" valor={f.confirmarSenha} mudar={muda('confirmarSenha')} erro={erros.confirmarSenha} autoComplete="new-password" />
          </Campo>
          <button type="submit" className={btn.pri} disabled={enviando}>{enviando ? <><Girando />Salvando…</> : 'Alterar senha'}</button>
        </form>
      )}
    </Modal>
  );
}

/** Mascara de telefone: (71) 9999-9999 (fixo) ou (71) 99999-9999 (celular). */
function mascaraTelefone(v) {
  const d = v.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** E-mail: usuario@dominio.ext, sem espacos, sem pontos seguidos ou nas pontas. */
const EMAIL_VALIDO = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
function erroEmail(v) {
  const e = v.trim();
  if (!e) return 'Informe o e-mail.';
  if (!EMAIL_VALIDO.test(e) || /\.\./.test(e) || /^\.|\.@|@\./.test(e)) return 'E-mail inválido. Ex.: nome@provedor.com.br';
  return null;
}
function erroTelefone(v) {
  const d = v.replace(/\D/g, '');
  if (!d) return 'Informe o telefone.';
  if (d.length < 10) return 'Telefone incompleto: informe DDD e número.';
  if (d.length === 11 && d[2] !== '9') return 'Celular deve começar com 9 depois do DDD.';
  return null;
}

function ModalObter({ fechar }) {
  const [f, setF] = useState({ nome: '', cpfCnpj: '', telefone: '', email: '' });
  const [locais, setLocais] = useState({});
  const [ok, setOk] = useState('');
  const { enviando, erros, erro, enviar } = useEnvio();
  const muda = (campo, filtro = (v) => v) => (e) => {
    const valor = filtro(e.target.value);
    setF((x) => ({ ...x, [campo]: valor }));
    // corrige o erro na hora, se o campo ja estava marcado
    if (locais[campo]) setLocais((x) => ({ ...x, [campo]: campo === 'email' ? erroEmail(valor) : erroTelefone(valor) }));
  };
  const conferir = (campo) => () => {
    if (!f[campo]) return;
    setLocais((x) => ({ ...x, [campo]: campo === 'email' ? erroEmail(f[campo]) : erroTelefone(f[campo]) }));
  };
  const enviarForm = (e) => {
    e.preventDefault();
    const agora = { telefone: erroTelefone(f.telefone), email: erroEmail(f.email) };
    setLocais(agora);
    if (agora.telefone || agora.email) {
      document.getElementById(agora.telefone ? 'obt-tel' : 'obt-email')?.focus();
      return;
    }
    enviar(async () => setOk((await api('POST', '/conta/obter-senha', { ...f, email: f.email.trim() })).mensagem));
  };
  const erroDe = (c) => locais[c] || erros[c];
  const erroGeral = erro && !Object.keys(erros).length;
  return (
    <Modal titulo="Sou assinante, mas não tenho senha" subtitulo="Informe seus dados e a Central de Assinaturas entrará em contato." fechar={fechar}>
      {ok ? <div className="space-y-4"><Aviso tipo="ok">{ok}</Aviso><button className={btn.pri} onClick={fechar}>Entendi</button></div> : (
        <form onSubmit={enviarForm} noValidate className="space-y-4">
          {erroGeral && <Aviso>{erro}</Aviso>}
          <Campo rotulo="Nome completo" id="obt-nome" erro={erros.nome}>
            <CampoIcone icone={User} id="obt-nome" value={f.nome} onChange={muda('nome')} maxLength={100} autoComplete="name" erro={erros.nome} />
          </Campo>
          <Campo rotulo="CPF ou CNPJ" id="obt-doc" erro={erros.cpfCnpj} dica="Somente números, como no cadastro da assinatura.">
            <CampoIcone icone={ShieldCheck} id="obt-doc" value={f.cpfCnpj} onChange={muda('cpfCnpj', (v) => v.replace(/\D/g, ''))} maxLength={14}
              inputMode="numeric" autoComplete="off" erro={erros.cpfCnpj} />
          </Campo>
          <Campo rotulo="Telefone" id="obt-tel" erro={erroDe('telefone')} dica="Com DDD. Fixo ou celular.">
            <CampoIcone icone={Phone} id="obt-tel" type="tel" inputMode="tel" value={f.telefone} onChange={muda('telefone', mascaraTelefone)}
              onBlur={conferir('telefone')} maxLength={15} autoComplete="tel-national" placeholder="(71) 99999-9999" erro={erroDe('telefone')} />
          </Campo>
          <Campo rotulo="E-mail" id="obt-email" erro={erroDe('email')}>
            <CampoIcone icone={Mail} id="obt-email" type="email" inputMode="email" value={f.email} onChange={muda('email', (v) => v.replace(/\s/g, ''))}
              onBlur={conferir('email')} maxLength={50} autoComplete="email" autoCapitalize="none" spellCheck={false}
              placeholder="nome@provedor.com.br" erro={erroDe('email')} />
          </Campo>
          <button type="submit" className={btn.pri} disabled={enviando}>{enviando ? <><Girando />Enviando…</> : 'Solicitar acesso'}</button>
        </form>
      )}
    </Modal>
  );
}

/* ---------------------------------------------- área comercial e suporte */

function Assine({ links }) {
  const vantagens = [
    [Newspaper, 'Edição digital do jornal todos os dias'],
    [Archive, 'Acesso às edições anteriores'],
    [Gift, 'Clube A TARDE com descontos em parceiros'],
  ];
  return (
    <section aria-labelledby="titulo-assine" className="overflow-hidden rounded-2xl bg-azul-50 text-marinho-900 shadow-sm ring-1 ring-azul-100">
      <div className="p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-azul-700">Ainda não é assinante?</p>
        <h2 id="titulo-assine" className="mt-1 font-serif text-2xl font-bold text-marinho-900">Quero ser assinante!</h2>
        <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
          {vantagens.map(([Icone, t]) => <li key={t} className="flex items-start gap-2.5"><Icone size={18} className="mt-px flex-none text-azul-600" aria-hidden="true" />{t}</li>)}
        </ul>
        <a href={links?.assine || 'https://atarde.com.br/assine'} target="_blank" rel="noopener" className={`${btn.pri} mt-5`}>
          <UserPlus size={18} aria-hidden="true" />Conheça os planos
        </a>
        {links?.vantagens && links.vantagens !== links.assine && (
          <a href={links.vantagens} target="_blank" rel="noopener" className="mt-3 block text-center text-sm text-azul-700 underline-offset-4 hover:underline">Conheça as vantagens de ser assinante</a>
        )}
      </div>
    </section>
  );
}

function Central() {
  const linha = `flex items-center gap-3 rounded-lg px-2 py-2 -mx-2 hover:bg-slate-50 ${foco}`;
  return (
    <section aria-labelledby="titulo-central" className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <h2 id="titulo-central" className="font-serif text-lg font-bold text-marinho-900">Central de Assinaturas</h2>
      <div className="mt-2 space-y-0.5 text-sm">
        <a href={tel(CENTRAL.salvador)} className={linha}><Phone size={18} className="text-azul-600" aria-hidden="true" /><span><span className="block text-xs text-slate-500">Salvador e demais localidades</span><b className="text-slate-900">{CENTRAL.salvador}</b></span></a>
        <a href={`mailto:${CENTRAL.email}`} className={linha}><Mail size={18} className="text-azul-600" aria-hidden="true" /><span className="min-w-0"><span className="block text-xs text-slate-500">E-mail</span><b className="block truncate text-slate-900">{CENTRAL.email}</b></span></a>
      </div>
      <div className="mt-3 flex gap-2.5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
        <Clock size={16} className="flex-none text-slate-400" aria-hidden="true" /><span>{CENTRAL.horario.map((h) => <span key={h} className="block">{h}</span>)}</span>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ rodapé */

// Rodape com o mesmo conteudo de internos/edicaodigital/WebContent/rodape.xhtml
const RODAPE = {
  editorias: [
    ['Bahia', 'https://atarde.com.br/bahia'],
    ['E.C. Bahia', 'https://atarde.com.br/esportes/bahia'],
    ['Brasil', 'https://atarde.com.br/brasil'],
    ['E.C. Vitória', 'https://atarde.com.br/esportes/vitoria'],
    ['Ciência e Vida', 'https://atarde.com.br/cienciaevida'],
    ['Empregos', 'https://atarde.com.br/empregos'],
    ['Cinema', 'http://www.cineinsite.com.br'],
    ['Gastronomia', 'https://atarde.com.br/gastronomia'],
    ['Cultura', 'https://atarde.com.br/cultura'],
    ['Motor', 'https://atarde.com.br/motor'],
    ['Concursos', 'https://atarde.com.br/concursos'],
    ['Mundo', 'https://atarde.com.br/mundo'],
    ['Digital', 'https://atarde.com.br/digital'],
    ['Opinião', 'https://atarde.com.br/opiniao'],
    ['Economia', 'https://atarde.com.br/economia'],
    ['Política', 'https://atarde.com.br/politica'],
    ['Salvador', 'https://atarde.com.br/bahia/salvador'],
  ],
  grupo: [
    ['A TARDE', 'https://atarde.com.br/'],
    ['A TARDE FM', 'http://www.atardefm.com.br/'],
    ['MASSA!', 'http://www.jornalmassa.com.br/'],
    ['A TARDE EDUCAÇÃO', 'http://www.atardeeducacao.com.br/'],
  ],
  redes: [
    [Twitter, 'Twitter @atarde', 'https://www.twitter.com/atarde'],
    [Facebook, 'Facebook', 'https://www.facebook.com/atarde.online'],
  ],
  telefones: [
    ['WhatsApp', '(71) 9601-0020', MessageCircle],
    ['Redação', '(71) 3340-8800', Phone],
    ['Central', '(71) 3340-8500', Phone],
    ['Classificados', '(71) 3533-0855', Phone],
  ],
  faleConosco: 'https://atarde.com.br/contato',
};

function Rodape() {
  const link = `rounded text-white/75 hover:text-white ${foco}`;
  const titulo = 'mb-3 text-xs font-semibold uppercase tracking-wider text-white';
  return (
    <footer className="mt-10 bg-marinho-950 text-sm text-white/75">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-12">
        {/* Canais e editorias */}
        <nav aria-labelledby="rodape-canais" className="md:col-span-5">
          <p id="rodape-canais" className={titulo}>Canais e editorias</p>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-3 md:grid-cols-2">
            {RODAPE.editorias.map(([t, u]) => (
              <li key={t}><a href={u} target="_blank" rel="noopener" className={link}>{t}</a></li>
            ))}
          </ul>
        </nav>

        {/* Grupo A TARDE */}
        <nav aria-labelledby="rodape-grupo" className="md:col-span-3 md:border-l md:border-white/10 md:pl-8">
          <p id="rodape-grupo" className={`${titulo} flex items-center gap-2`}>
            <span className="grid h-5 w-5 place-items-center rounded-full bg-white font-serif text-[11px] font-extrabold text-marinho-950" aria-hidden="true">A</span>
            Grupo A TARDE
          </p>
          <ul className="space-y-1.5">
            {RODAPE.grupo.map(([t, u]) => (
              <li key={t}><a href={u} target="_blank" rel="noopener" className={link}>{t}</a></li>
            ))}
          </ul>
        </nav>

        {/* Contatos */}
        <div className="md:col-span-4 md:border-l md:border-white/10 md:pl-8">
          <div className="flex items-center gap-2">
            {RODAPE.redes.map(([Icone, rotulo, u]) => (
              <a key={rotulo} href={u} target="_blank" rel="noopener" aria-label={rotulo} title={rotulo}
                className={`grid h-9 w-9 place-items-center rounded-full border border-white/30 text-white hover:bg-white/10 ${foco}`}>
                <Icone size={16} aria-hidden="true" />
              </a>
            ))}
            <a href={RODAPE.faleConosco} target="_blank" rel="noopener"
              className={`ml-1 inline-flex h-9 items-center gap-2 rounded-full bg-white px-4 text-xs font-semibold uppercase tracking-wide text-marinho-950 hover:bg-azul-50 ${foco}`}>
              <Mail size={15} aria-hidden="true" />Fale conosco
            </a>
          </div>
          <dl className="mt-5 divide-y divide-white/10 border-y border-white/10">
            {RODAPE.telefones.map(([rotulo, numero, Icone]) => (
              <div key={rotulo} className="flex items-center justify-between gap-3 py-2">
                <dt className="flex items-center gap-2 text-white/60"><Icone size={15} aria-hidden="true" />{rotulo}</dt>
                <dd><a href={tel(numero)} className={`font-medium text-white ${foco} rounded hover:underline`}>{numero}</a></dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-white/60">
        Copyright © 1997 - {new Date().getFullYear()} Grupo A TARDE. Todos os direitos reservados.
      </div>
    </footer>
  );
}

/* --------------------------------------------------------------- aplicação */

// Endereco de retorno do logout do leitor: /sair (ou ?sair). Apaga a sessao e mostra o login.
const VEIO_DO_LOGOUT = /^\/sair\/?$/i.test(window.location.pathname) || new URLSearchParams(window.location.search).has('sair');
if (VEIO_DO_LOGOUT) {
  try { window.history.replaceState(null, '', '/'); } catch (e) { /* sem history */ }
}
// Nunca reaproveita login anterior: cada acesso ao leitor exige usuario e senha.
gravarSessao(null);

function App() {
  const [edicao, setEdicao] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [modal, setModal] = useState(null);
  const fechar = useCallback(() => setModal(null), []);

  useEffect(() => {
    api('GET', '/edicao/hoje').then(setEdicao).catch(() => setEdicao({ data: null, capa: null, links: {} })).finally(() => setCarregando(false));
  }, []);

  // Confere se o token guardado ainda vale


  return (
    <div className="fundo-3d flex min-h-screen flex-col">
      <Cabecalho data={edicao?.data} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 sm:px-6 sm:pt-8">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2 border-b border-slate-300 pb-4">
          <div>
            <h1 className="titulo-3d font-serif text-3xl font-extrabold tracking-tight text-azul-600 sm:text-4xl">EDIÇÃO DIGITAL</h1>
            <p className="mt-1 text-sm text-slate-600 first-letter:uppercase md:hidden">{dataExtenso(edicao?.data)}</p>
          </div>
          <p className="hidden text-sm text-slate-600 md:block">O jornal completo, página por página, onde você estiver.</p>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          <div className="order-2 lg:order-1 lg:col-span-4"><Vitrine edicao={edicao} carregando={carregando} /></div>
          <div className="order-1 lg:order-2 lg:col-span-4 lg:self-start">
            <Card3D as="section" atraso={0} max={2.5} pausarEmFoco aria-label="Acesso do assinante" className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-6">
            <Login abrir={setModal} saiu={VEIO_DO_LOGOUT} />
            </Card3D>
          </div>
          <aside className="order-3 space-y-5 lg:col-span-4">
            <Card3D atraso={220} max={5} className="rounded-2xl"><Assine links={edicao?.links} /></Card3D>
            <Card3D atraso={380} max={4} className="rounded-2xl"><Central /></Card3D>
          </aside>
        </div>
      </main>
      <Rodape />

      {modal === 'esqueci' && <ModalEsqueci fechar={fechar} />}
      {modal === 'alterar' && <ModalAlterar fechar={fechar} />}
      {modal === 'obter' && <ModalObter fechar={fechar} />}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
