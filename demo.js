const HOJE = '2026-12-15', ABRE = HOJE + 'T14:00:00-03:00';
const LOGIN = 'visitante', SENHA = 'demonstracao';
const FAIXA = 'Demonstração: gente inventada · hoje é 15/12/2026 · recarregar a página volta tudo ao começo';
const raiz = new URL('.', document.baseURI.split('#')[0]).href;
const aviso = document.getElementById('demo-abrindo');
const dizer = (t) => { aviso.querySelector('p').textContent = t; };
let tratador, biscoito = '';
async function chamar(metodo, url, corpo, tipo, quadro) {
  for (let salto = 0; salto < 10; salto++) {
    const cabecalhos = { host: 'demo.local', cookie: biscoito };
    if (quadro) cabecalhos['sec-fetch-dest'] = 'iframe';
    if (metodo === 'POST') { cabecalhos.origin = 'http://demo.local'; cabecalhos['content-type'] = tipo; cabecalhos['content-length'] = String(corpo.length); }
    const r = await NodeDaDemo.pedir(tratador, { metodo, url, cabecalhos, corpo });
    const novo = r.cabecalhos['set-cookie'];
    if (novo) { const [par] = String(novo).split(';'); biscoito = /Max-Age=0\b/i.test(novo) ? '' : par; }
    if (r.codigo >= 300 && r.codigo < 400) { const d = new URL(r.cabecalhos.location, 'http://demo.local' + url); url = d.pathname + d.search + d.hash; metodo = 'GET'; corpo = null; continue; }
    return { codigo: r.codigo, url, html: arrumar(r.corpo.toString('utf8'), r.cabecalhos['content-type']) };
  }
  throw new Error('voltas demais');
}
function arrumar(html, tipo) {
  if (!/html/.test(tipo || '')) return '<!doctype html><html><head><title>Aviso</title></head><body class="al"><p style="padding:24px">' + html.replace(/[&<]/g, (c) => ({ '&': '&amp;', '<': '&lt;' }[c])) + '</p></body></html>';
  return html
    .replace('TREINO — cópia para testar. Nada aqui vai para o sistema valendo.', FAIXA)
    .replace('<h3 class="card-title">Treino</h3>', '<h3 class="card-title">Demonstração</h3>')
    .replace('Este sistema está em <b>TREINO</b>. O treino é uma cópia: pode estragar à vontade.', 'Este sistema está em <b>DEMONSTRAÇÃO</b>, com gente inventada: pode estragar à vontade.')
    .replace('Entendi: tudo que fiz no treino some e ele volta igual ao sistema de hoje. Meu login continua.', 'Entendi: tudo que fiz nesta demonstração some e ela volta ao começo.')
    .replace('Refazer o treino</button>', 'Recomeçar a demonstração</button>')
    .replace('Refazendo o treino do zero. O sistema desliga e liga sozinho; espere 1 minuto e entre de novo. Os logins ficam.', 'Voltando ao começo...')
    .replace(/(<form method="post" action="\/entrar">)/, `<div class="alert alert-info">Demonstração. Entrada: <b>${LOGIN}</b> · senha: <b>${SENHA}</b></div>$1`)
    .replace(/onclick="location='([^']*)'"/g, 'onclick="Demo.ir(\'$1\')"')
    .replace(/location\.reload\(\)/g, 'Demo.recarregar()').replace(/location\.replace\(/g, 'Demo.ir(').replace(/location\.search/g, 'Demo.busca()')
    .replace(/document\.getElementById\('quadro-if'\)\.src=/g, 'Demo.quadro=').replace(/document\.addEventListener\(/g, 'Demo.ouvir(');
}
const paginasDePost = new Map(); let proximoPost = 1;
function criarNavegacao(janela, { quadro = null, aoMudar }) {
  const nav = { url: '/', vez: 0, ouvidos: [] };
  const resolver = (href) => new URL(href, 'http://demo.local' + nav.url);
  nav.abrir = async (metodo, url, { corpo = null, tipo = '', historico = true, rolar = true } = {}) => {
    const vez = ++nav.vez;
    document.documentElement.classList.add('demo-esperando');
    try {
      const r = await chamar(metodo, url, corpo, tipo, quadro);
      if (vez !== nav.vez) return;
      nav.url = r.url;
      aoMudar(r, { metodo, historico, rolar });
    } catch (e) { console.error('demonstração: ' + (e && e.message)); } finally { if (vez === nav.vez) document.documentElement.classList.remove('demo-esperando'); }
  };
  const seguir = (href) => {
    const u = resolver(href);
    if (u.host !== 'demo.local') { alert('Na demonstração os endereços de fora (como o WhatsApp) não abrem.'); return; }
    const alvo = u.pathname + u.search;
    if (u.hash && alvo === nav.url.split('#')[0]) { const el = janela.document.getElementById(u.hash.slice(1)); if (el) el.scrollIntoView(); return; }
    nav.abrir('GET', alvo + u.hash);
  };
  const enviar = async (form, botao) => {
    const dados = botao && botao.name ? new janela.FormData(form, botao) : new janela.FormData(form);
    const u = resolver(form.getAttribute('action') || nav.url);
    if ((form.getAttribute('method') || 'get').toLowerCase() === 'get') { nav.abrir('GET', u.pathname + '?' + new URLSearchParams(dados)); return; }
    const mensagem = new Response(form.enctype === 'multipart/form-data' ? dados : new URLSearchParams(dados));
    const corpo = new Uint8Array(await mensagem.arrayBuffer());
    nav.abrir('POST', u.pathname + u.search, { corpo, tipo: mensagem.headers.get('content-type') });
  };
  nav.ligar = () => {
    janela.document.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || e.defaultPrevented || a.hasAttribute('download') || a.getAttribute('href').startsWith('blob:')) return;
      e.preventDefault(); seguir(a.getAttribute('href'));
    });
    janela.document.addEventListener('submit', (e) => { if (e.defaultPrevented) return; e.preventDefault(); enviar(e.target, e.submitter); });
    janela.HTMLFormElement.prototype.submit = function () { enviar(this); };
    janela.Demo = {
      ir: seguir, recarregar: () => nav.abrir('GET', nav.url.split('#')[0], { historico: false, rolar: false }), busca: () => new URL(nav.url, 'http://demo.local').search,
      ouvir: (tipo, f) => { nav.ouvidos.push([tipo, f]); janela.document.addEventListener(tipo, f); },
      set quadro(url) { abrirQuadro(janela.document.getElementById('quadro-if'), url); },
    };
  };
  nav.soltar = () => { for (const [tipo, f] of nav.ouvidos.splice(0)) janela.document.removeEventListener(tipo, f); };
  return nav;
}
function abrirQuadro(iframe, url) {
  if (!iframe || url === 'about:blank') return;
  const nav = criarNavegacao(iframe.contentWindow, { quadro: true, aoMudar: (r) => {
    const d = iframe.contentWindow.document;
    d.open(); nav.ligar(); d.write(r.html.replace(/href="\/(visual\/[^"]+\.css|estilo\.css)"/g, (_, c) => `href="${raiz}${c}"`)); d.close();
  } });
  nav.abrir('GET', url);
}
const folhas = [...document.querySelectorAll('link[data-folha]')];
function mostrar(html, rolar = true) {
  const novo = new DOMParser().parseFromString(html, 'text/html');
  const usa = [...novo.querySelectorAll('link[rel=stylesheet]')].map((l) => l.getAttribute('href'));
  principal.soltar();
  folhas.forEach((l) => { l.media = usa.includes(l.dataset.folha) ? 'all' : 'not all'; });
  document.querySelectorAll('style[data-pagina]').forEach((s) => s.remove());
  novo.head.querySelectorAll('style').forEach((s) => { const c = document.createElement('style'); c.dataset.pagina = '1'; c.textContent = s.textContent; document.head.append(c); });
  document.title = novo.title + ' · Demonstração';
  document.body.className = novo.body.className;
  document.body.setAttribute('style', novo.body.getAttribute('style') || '');
  const menu = document.getElementById('al-menu'), altura = menu ? menu.scrollTop : 0;
  document.body.innerHTML = novo.body.innerHTML;
  const menuNovo = document.getElementById('al-menu'); if (menuNovo) menuNovo.scrollTop = altura;
  if (rolar) { const ancora = principal.url.split('#')[1]; const el = ancora && document.getElementById(ancora); if (el) el.scrollIntoView(); else window.scrollTo(0, 0); }
  document.body.querySelectorAll('script').forEach((s) => { const c = document.createElement('script'); c.textContent = s.textContent; s.replaceWith(c); });
  const foco = document.body.querySelector('[autofocus]'); if (foco) foco.focus({ preventScroll: true });
  window.demoPronta = (window.demoPronta || 0) + 1;
}
const principal = criarNavegacao(window, { aoMudar: (r, { metodo, historico, rolar }) => {
  const id = metodo === 'POST' ? proximoPost++ : null;
  if (id) paginasDePost.set(id, r);
  if (historico) history.pushState({ post: id }, '', '#' + r.url);
  mostrar(r.html, rolar);
} });
window.addEventListener('popstate', (e) => {
  const guardada = e.state && e.state.post && paginasDePost.get(e.state.post);
  if (guardada) { principal.url = guardada.url; mostrar(guardada.html); return; }
  principal.abrir('GET', decodeURI(location.hash.slice(1)) || '/', { historico: false });
});
async function baixar(arquivo, rotulo) {
  const r = await fetch(raiz + arquivo);
  if (!r.ok) throw new Error('não achei ' + arquivo);
  const total = Number(document.documentElement.dataset.foto), leitor = r.body.getReader(), pedacos = []; let n = 0;
  for (;;) { const { done, value } = await leitor.read(); if (done) break; pedacos.push(value); n += value.length; dizer(rotulo + ' ' + Math.min(99, Math.round(n * 100 / total)) + '%'); }
  return new Blob(pedacos, { type: 'application/x-gzip' });
}
async function iniciar() {
  const t0 = performance.now();
  const [foto, { PGlite }] = await Promise.all([baixar('foto.bin', 'Baixando a empresa inventada...'), import(raiz + 'pglite/index.js')]);
  dizer('Ligando o banco de dados...');
  acertarRelogio(ABRE);
  const pg = new PGlite({ loadDataDir: foto });
  await pg.waitReady;
  const embrulhar = (a) => ({ motor: 'embutido', query: (s, p) => a.query(s, p), exec: (s) => a.exec(s), transacao: (fn) => pg.transaction((tx) => fn(embrulhar(tx))), fechar: () => pg.close() });
  const db = embrulhar(pg);
  await db.exec("set timezone = 'America/Sao_Paulo'");
  const { criarServidor } = NodeDaDemo.exigir('escritorio/servidor.js');
  ({ tratador } = await criarServidor(db, { modo: 'treino', refazerTreino: () => location.reload() }));
  dizer('Entrando...');
  await chamar('POST', '/entrar', NodeDaDemo.Buffer.from(new URLSearchParams({ login: LOGIN, senha: SENHA }).toString()), 'application/x-www-form-urlencoded');
  principal.ligar();
  const pedido = decodeURI(location.hash.slice(1));
  let r = await chamar('GET', pedido.startsWith('/') ? pedido : '/');
  if (r.codigo >= 400) r = await chamar('GET', '/');
  principal.url = r.url;
  history.replaceState({ post: null }, '', '#' + r.url);
  mostrar(r.html);
  window.demoAbriuEm = Math.round(performance.now() - t0);
}
iniciar().catch((e) => { console.error(e); dizer('Não abriu. Use um navegador atualizado (Chrome, Edge, Firefox ou Safari) e recarregue a página. Detalhe: ' + (e && e.message)); });
