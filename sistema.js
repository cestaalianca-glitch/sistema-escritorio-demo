globalThis.modulosDoSistema = {
"escritorio/servidor.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const http = require('http');
const fs = require('fs');
const path = require('path');
const { abrir } = require('../nucleo/lib/conexao');
const login = require('../nucleo/lib/login');
const { servirVisual, pagina, esc } = require('../visual/pagina');
const { criarTratador: tratadorRecebimento } = require('../recebimento/rotas');
const T = require('../recebimento/telas');
const { molde, capturar } = require('./molde');
const { ROTA_DE } = require('./menu');
const { TREINO, BASE } = require('./treino');
const D = require('./duplicatas');
const P = require('./pessoa');
const V = require('./venda');
const C = require('./contas');
const RE = require('./recebimento-emissao');
const ACESSO = require('./acesso');
const F = require('./ficha');
const { relatorioCobranca, paginaCobranca, lerFiltro } = require('../telas/cobranca');
const { lerBusca, buscarClientes, paginaBusca, lerFicha, fichaDoCliente, paginaFicha } = require('../telas/consulta-cliente');
const { conferencia, paginaConferencia, lerFiltroConferencia } = require('../telas/conferencia');
const { movimentoCaixa, paginaCaixa, lerFiltroCaixa } = require('../telas/caixa');
const { relatorioRecebimento, paginaRecebimento, lerFiltroRecebimento } = require('../telas/recebimento');
const { relatorioVendaPeriodo, paginaVendaPeriodo, lerFiltroVendaPeriodo } = require('../telas/venda-periodo');
const { cadastroDeApoio, paginaCadastro, lerFiltroCadastro } = require('../telas/cadastros');
const { relatorioConferePagamento, paginaConferePagamento, lerFiltroConferePagamento } = require('../telas/confere-pagamento');
const { relatorioRemonte, paginaRemonte, lerFiltroRemonte } = require('../telas/remonte');
const { relatorioSemCompra, paginaSemCompra, lerFiltroSemCompra } = require('../telas/sem-compra');
const ESTILO_ANTIGO = fs.readFileSync(path.join(__dirname, '..', 'telas', 'estilo.css'));
const PAPEIS = ['gestor', 'escritorio'];
const LEITURA = {
  '/cobranca': (db, q) => relatorioCobranca(db, lerFiltro(q)).then(paginaCobranca),
  '/venda': (db, q) => buscarClientes(db, lerBusca(q)).then(paginaBusca),
  '/ficha': (db, q) => fichaDoCliente(db, lerFicha(q)).then(paginaFicha),
  '/venda-periodo': (db, q) => relatorioVendaPeriodo(db, lerFiltroVendaPeriodo(q)).then(paginaVendaPeriodo),
  '/recebimento': (db, q) => relatorioRecebimento(db, lerFiltroRecebimento(q)).then(paginaRecebimento),
  '/confere-pagamento': (db, q) => relatorioConferePagamento(db, lerFiltroConferePagamento(q)).then(paginaConferePagamento),
  '/remonte': (db, q) => relatorioRemonte(db, lerFiltroRemonte(q)).then(paginaRemonte),
  '/sem-compra': (db, q) => relatorioSemCompra(db, lerFiltroSemCompra(q)).then(paginaSemCompra),
  '/cadastros': (db, q) => cadastroDeApoio(db, lerFiltroCadastro(q)).then(paginaCadastro),
  '/caixa': (db, q) => movimentoCaixa(db, lerFiltroCaixa(q)).then(paginaCaixa),
  '/conferencia': (db, q) => conferencia(db, lerFiltroConferencia(q)).then(paginaConferencia),
};
const cookieDe = (req, nome) => { const m = new RegExp('(?:^|; )' + nome + '=([^;]*)').exec(req.headers.cookie || ''); return m ? decodeURIComponent(m[1]) : null; };
const corpoForm = (req) => new Promise((ok, no) => { let n = 0; const p = []; req.on('data', (c) => { n += c.length; if (n > 16384) { no(new Error('grande')); req.destroy(); } else p.push(c); }); req.on('end', () => ok(Object.fromEntries(new URLSearchParams(Buffer.concat(p).toString('utf8'))))); req.on('error', no); });
function emConstrucao(titulo, texto) {
  return pagina({ titulo, tipo: 'painel', corpo: `<div class="page-body"><div class="container-xl"><h2 class="mb-2">${esc(titulo)}</h2><div class="card"><div class="card-body">${esc(texto)}</div></div></div></div>` });
}
const EM_CONSTRUCAO = {
};
async function criarServidor(db, { modo = 'treino', refazerTreino = null } = {}) {
  const recebimento = tratadorRecebimento(db, { papelBanco: null });
  const responder = (res, codigo, tipo, corpo, cab = {}) => { res.writeHead(codigo, { 'Content-Type': tipo, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...cab }); res.end(corpo); };
  const cookie = (v, seg = 12 * 3600) => 'sessao=' + encodeURIComponent(v) + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + seg;
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const p = url.pathname, rota = p + url.search;
    const ir = (para, cab = {}) => { res.writeHead(302, { Location: para, ...cab }); res.end(); };
    try {
      if (req.method === 'GET' && p.startsWith('/visual/')) return servirVisual(req, res);
      if (req.method === 'GET' && p === '/estilo.css') return responder(res, 200, 'text/css; charset=utf-8', ESTILO_ANTIGO);
      if (p === '/primeiro-acesso') {
        if (!ACESSO.doComputador(req) || !(await ACESSO.precisa(db))) return ir('/entrar');
        if (req.method !== 'POST') return ir('/entrar');
        if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return responder(res, 403, 'text/plain; charset=utf-8', 'Pedido de outro endereço.');
        const f = await corpoForm(req);
        const c = await ACESSO.criar(db, f);
        if (!c.ok) return responder(res, 400, 'text/html; charset=utf-8', ACESSO.tela({ erro: c.erro, valores: { nome: f.nome, login: f.login } }));
        const r = await login.entrar(db, f.login, f.senha, req.socket.remoteAddress);
        return r.erro ? ir('/entrar') : ir('/', { 'Set-Cookie': cookie(r.token) });
      }
      if (p === '/entrar') {
        if (req.method === 'GET') return responder(res, 200, 'text/html; charset=utf-8', ACESSO.doComputador(req) && (await ACESSO.precisa(db)) ? ACESSO.tela() : T.entrar());
        if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return responder(res, 403, 'text/html; charset=utf-8', T.entrar({ erro: 'Pedido de outro endereço. Entre de novo por aqui.' }));
        const f = await corpoForm(req);
        const r = await login.entrar(db, f.login, f.senha, req.socket.remoteAddress);
        if (r.erro) return responder(res, 401, 'text/html; charset=utf-8', T.entrar({ erro: r.erro }));
        if (!PAPEIS.includes(r.usuario.papel)) return responder(res, 403, 'text/html; charset=utf-8', T.entrar({ erro: 'Este sistema é só do escritório.' }));
        return ir('/', { 'Set-Cookie': cookie(r.token) });
      }
      if (p === '/sair') { await login.sair(db, cookieDe(req, 'sessao')); return ir('/entrar', { 'Set-Cookie': cookie('', 0) }); }
      const token = cookieDe(req, 'sessao');
      const u = await login.quemEsta(db, token);
      if (!u) return ir('/entrar');
      if (!PAPEIS.includes(u.papel)) return responder(res, 403, 'text/html; charset=utf-8', T.entrar({ erro: 'Este sistema é só do escritório.' }));
      const contexto = { rota, modo, usuario: u };
      const embutida = req.headers['sec-fetch-dest'] === 'iframe';
      const comMoldura = () => { if (!embutida) capturar(res, (h) => molde(h, contexto)); };
      if (p === '/') return ir('/escritorio');
      if (req.method === 'GET' && LEITURA[p]) {
        comMoldura();
        return responder(res, 200, 'text/html; charset=utf-8', await LEITURA[p](db, url.searchParams));
      }
      if (req.method === 'GET' && p === '/cliente') {
        comMoldura();
        const cod = /^\d{1,9}$/.test(url.searchParams.get('codigo') || '') ? Number(url.searchParams.get('codigo')) : null;
        if (cod) {
          const f = await F.ler(db, cod);
          if (!f) return responder(res, 404, 'text/html; charset=utf-8', F.telaBusca({ linhas: [], texto: 'código ' + cod, vazio: false }));
          return responder(res, 200, 'text/html; charset=utf-8', F.tela(f, { quadro: url.searchParams.get('abrir') || '' }));
        }
        const r = await F.buscar(db, url.searchParams.get('texto'));
        if (r.linhas.length === 1) return ir('/cliente?codigo=' + r.linhas[0].codigo);
        return responder(res, 200, 'text/html; charset=utf-8', F.telaBusca(r));
      }
      if (p === '/pessoa' || p === '/pessoa/novo' || p === '/pessoa/ver' || (p === '/pessoa/salvar' && req.method === 'POST')) {
        comMoldura();
        const html = (c, h) => responder(res, c, 'text/html; charset=utf-8', h);
        const podeSituacao = u.papel === 'gestor';
        if (p === '/pessoa') return html(200, P.telaBusca(await P.buscar(db, { texto: url.searchParams.get('texto'), campo: url.searchParams.get('campo') || 'qualquer' })));
        if (p === '/pessoa/novo') return html(200, P.telaCadastro({ apoio: await P.apoio(db), podeSituacao }));
        if (p === '/pessoa/ver') {
          const cod = Number(url.searchParams.get('codigo'));
          const pessoa = cod ? await P.ler(db, cod) : null;
          if (!pessoa) return html(404, emConstrucao('Pessoa', 'Não achei essa pessoa.'));
          return html(200, P.telaCadastro({ pessoa, apoio: await P.apoio(db), podeSituacao, aviso: url.searchParams.get('ok') ? { ok: true, texto: 'Cadastro salvo.' } : null }));
        }
        if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return responder(res, 403, 'text/plain; charset=utf-8', 'Pedido de outro endereço.');
        const f = await corpoForm(req);
        if (!podeSituacao) delete f.situacao;
        const r = await P.salvar(db, u, f);
        if (r.ok) return ir('/pessoa/ver?codigo=' + r.codigo + '&ok=1');
        const pessoa = f.codigo ? await P.ler(db, Number(f.codigo)) : null;
        return html(400, P.telaCadastro({ pessoa, valores: f, apoio: await P.apoio(db), podeSituacao, aviso: r }));
      }
      if (p === '/venda/nova' || (p === '/venda/lancar' && req.method === 'POST')) {
        comMoldura();
        const html = (c, h) => responder(res, c, 'text/html; charset=utf-8', h);
        if (p === '/venda/nova') {
          const cod = Number(url.searchParams.get('pessoa'));
          const d = cod ? await V.dados(db, cod) : null;
          if (d && d.pessoa) return html(200, V.telaVenda(d));
          return html(200, V.telaEscolher(await P.buscar(db, { texto: url.searchParams.get('texto') })));
        }
        if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return responder(res, 403, 'text/plain; charset=utf-8', 'Pedido de outro endereço.');
        const f = await corpoForm(req);
        const r = await V.lancar(db, u, f);
        const d = await V.dados(db, Number(f.pessoa));
        if (!r.ok) return html(400, V.telaVenda(d, { valores: f, aviso: r, chave: f.chave }));
        return html(200, V.telaFeita({ ...r, pessoa: d.pessoa }));
      }
      if (req.method === 'GET' && p === '/recebimento-emissao') {
        comMoldura();
        const q = {}; for (const k of url.searchParams.keys()) q[k] = k === 'rota' ? url.searchParams.getAll(k) : url.searchParams.get(k);
        const filtro = await RE.lerFiltro(db, q);
        return responder(res, 200, 'text/html; charset=utf-8', RE.tela(await RE.ler(db, filtro), filtro));
      }
      if (p === '/ajustes' || (p === '/ajustes/refazer-treino' && req.method === 'POST')) {
        comMoldura();
        const html = (c, h) => responder(res, c, 'text/html; charset=utf-8', h);
        const caixa = (corpo) => pagina({ titulo: 'Ajustes', tipo: 'painel', corpo: `<div class="page-body"><div class="container-xl"><h2 class="mb-3">Ajustes</h2>${corpo}</div></div>` });
        if (p === '/ajustes/refazer-treino') {
          if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return responder(res, 403, 'text/plain; charset=utf-8', 'Pedido de outro endereço.');
          const f = await corpoForm(req);
          if (u.papel !== 'gestor' || !refazerTreino || f.confirmo !== 'sim') return html(403, caixa('<div class="alert alert-danger">Só o Gestor refaz o treino, marcando a confirmação.</div>'));
          setTimeout(() => refazerTreino(), 300);
          return html(200, caixa('<div class="alert alert-warning">Refazendo o treino do zero. O sistema desliga e liga sozinho; espere 1 minuto e entre de novo. Os logins ficam.</div>'));
        }
        return html(200, caixa(`<div class="card mb-3"><div class="card-header"><h3 class="card-title">Treino</h3></div><div class="card-body">
          <p>Este sistema está em <b>${modo === 'treino' ? 'TREINO' : 'VALENDO'}</b>. ${modo === 'treino' ? 'O treino é uma cópia: pode estragar à vontade.' : ''}</p>
          ${modo === 'treino' && refazerTreino && u.papel === 'gestor' ? `<form method="post" action="/ajustes/refazer-treino"><label class="form-check mb-3"><input class="form-check-input" type="checkbox" name="confirmo" value="sim" required><span class="form-check-label">Entendi: tudo que fiz no treino some e ele volta igual ao sistema de hoje. Meu login continua.</span></label><button class="btn btn-danger" type="submit">Refazer o treino</button></form>` : '<p class="text-secondary">Refazer o treino é só do Gestor.</p>'}</div></div>
          <div class="card"><div class="card-body text-secondary">Preços, parcelas, rotas, vendedores, formas de pagamento, textos do recibo e motivos: em construção.</div></div>`));
      }
      if (p === '/duplicatas' || (p === '/duplicatas/gerar' && req.method === 'POST')) {
        comMoldura();
        const hoje = (await db.query('select nucleo.hoje_br()::text d')).rows[0].d;
        let aviso = null;
        if (req.method === 'POST') {
          if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return responder(res, 403, 'text/plain; charset=utf-8', 'Pedido de outro endereço.');
          aviso = await D.gerar(db, u, await corpoForm(req));
        }
        return responder(res, aviso && !aviso.ok ? 400 : 200, 'text/html; charset=utf-8', D.tela(await D.ler(db, Object.fromEntries(url.searchParams)), { aviso, hoje }));
      }
      if (req.method === 'GET' && EM_CONSTRUCAO[p]) { comMoldura(); return responder(res, 200, 'text/html; charset=utf-8', emConstrucao(...EM_CONSTRUCAO[p])); }
      if (p === '/contas' || (req.method === 'POST' && (p === '/contas/lancar' || p === '/contas/pagar'))) {
        comMoldura();
        let aviso = null, valores = {}, chave;
        if (req.method === 'POST') {
          if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return responder(res, 403, 'text/plain; charset=utf-8', 'Pedido de outro endereço.');
          const f = await corpoForm(req);
          aviso = p === '/contas/lancar' ? await C.lancar(db, u, f) : await C.pagar(db, u, f);
          if (p === '/contas/lancar' && !aviso.ok) { valores = f; chave = f.chave; }
        }
        const filtro = C.lerFiltro(Object.fromEntries(url.searchParams));
        return responder(res, aviso && !aviso.ok ? 400 : 200, 'text/html; charset=utf-8', C.tela(await C.ler(db, filtro), filtro, { aviso, valores, chave }));
      }
      comMoldura();
      if (await recebimento(req, res)) return;
      return responder(res, 404, 'text/html; charset=utf-8', emConstrucao('Tela não encontrada', 'Esta tela não existe neste sistema.'));
    } catch (e) {
      console.error('ERRO ' + p + ': ' + String(e.message || e).split('\n')[0]);
      if (!res.headersSent) return responder(res, 500, 'text/plain; charset=utf-8', 'Erro ao montar a tela. Nada foi gravado pela metade.');
    }
  });
}
async function iniciar() {
  const modo = process.env.ALIANCA_MODO === 'valendo' ? 'valendo' : 'treino';
  if (modo === 'valendo') throw new Error('modo valendo só liga com a ordem do Gestor (ainda não liberado)');
  const url = process.env.ALIANCA_DB_URL || `${BASE}/${TREINO}`;
  const db = await abrir({ url, migrar: false });
  const porta = Number(process.env.PORTA) || 8820;
  let servidor;
  const refazerTreino = async () => {
    try { servidor.close(); await db.fechar(); await require('./treino').refazer({ aviso: (t) => console.log(t) }); } catch (e) { console.error('ERRO ao refazer o treino: ' + e.message); }
    process.exit(0);
  };
  servidor = await criarServidor(db, { modo, refazerTreino: process.env.ALIANCA_DB_URL ? null : refazerTreino });
  await new Promise((ok, no) => { servidor.once('error', no); servidor.listen(porta, '127.0.0.1', ok); });
  console.log(`Sistema do escritório (${modo}): http://127.0.0.1:${porta}/`);
  return { servidor, db };
}
if (require.main === module) iniciar().catch((e) => { console.error('ERRO: ' + String(e.message || e).split('\n')[0]); process.exit(1); });
module.exports = { criarServidor, iniciar };

},
"nucleo/lib/conexao.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
module.exports = { abrir: async () => { throw new Error('na demonstração o banco já vem aberto'); } };
},
"nucleo/lib/login.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const crypto = require('crypto');
const senha = require('./senha');
const LIMITE_FALHAS = 5;
const HORAS_SESSAO = 12;
const sha = (token) => crypto.createHash('sha256').update(token).digest();
async function entrar(db, login, senhaDigitada, ip = null) {
  const l = String(login || '').trim().toLowerCase();
  const r = (await db.query('select * from nucleo.dados_de_login($1)', [l])).rows[0];
  if (r && r.falhas_15min >= LIMITE_FALHAS) {
    await db.query('select nucleo.registrar_acesso($1, false, $2)', [l, ip]);
    return { erro: 'Muitas tentativas. Espere 15 minutos.' };
  }
  const ok = senha.conferir(String(senhaDigitada || ''), (r && r.senha_hash) || senha.RESUMO_FALSO) && r && r.ativo;
  if (!ok) {
    await db.query('select nucleo.registrar_acesso($1, false, $2)', [l, ip]);
    return { erro: 'Login ou senha não confere.' };
  }
  const token = crypto.randomBytes(32).toString('base64url');
  await db.query('select nucleo.registrar_acesso($1, true, $2, $3, $4, $5)', [l, ip, Number(r.id), sha(token), HORAS_SESSAO]);
  return { token, usuario: { id: Number(r.id), nome: r.nome, papel: r.papel } };
}
async function quemEsta(db, token) {
  if (!token) return null;
  const u = (await db.query('select * from nucleo.sessao_valida($1)', [sha(token)])).rows[0];
  return u ? { id: Number(u.usuario_id), login: u.login, nome: u.nome, papel: u.papel, vendedor: u.vendedor_codigo } : null;
}
async function sair(db, token) {
  if (token) await db.query('select nucleo.encerrar_sessao($1)', [sha(token)]);
}
module.exports = { entrar, quemEsta, sair, LIMITE_FALHAS };

},
"nucleo/lib/senha.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const crypto = require('crypto');
const resumo = (senha, sal) => crypto.createHash('sha256').update(sal + '|' + senha.normalize('NFC')).digest('hex');
function resumir(senha) {
  if (typeof senha !== 'string' || senha.length < 8) throw new Error('senha precisa de 8 caracteres ou mais');
  const sal = crypto.randomBytes(8).toString('hex');
  return 'leve$' + sal + '$' + resumo(senha, sal);
}
function conferir(senha, guardado) {
  const [nome, sal, r] = String(guardado || '').split('$');
  return nome === 'leve' && typeof senha === 'string' && resumo(senha, sal) === r;
}
module.exports = { resumir, conferir, RESUMO_FALSO: resumir('nao-existe') };

},
"visual/pagina.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const fs = require('fs');
const path = require('path');
const PASTA = __dirname;
const TIPOS = { '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const ARQUIVOS = {
  painel: ['tabler-1.8.2/tabler.min.css', 'alianca.css', 'alianca-tabler.css'],
  celular: ['alianca.css'],
  rua: ['alianca.css'],
};
const CLASSE = { painel: '', celular: 'al', rua: 'al al-rua' };
const SITUACOES = ['bom', 'atencao', 'serio', 'critico', 'aberto'];
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function pagina({ titulo, corpo, tipo = 'painel' }) {
  if (!ARQUIVOS[tipo]) throw new Error('tipo de página desconhecido: ' + tipo);
  const css = ARQUIVOS[tipo].map((a) => `<link rel="stylesheet" href="/visual/${a}">`).join('');
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1">'
    + `<title>${esc(titulo)}</title>${css}</head><body${CLASSE[tipo] ? ` class="${CLASSE[tipo]}"` : ''}>${corpo}</body></html>`;
}
function situacao(tipo, palavra) {
  if (!SITUACOES.includes(tipo)) throw new Error('situação desconhecida: ' + tipo);
  return `<span class="al-situacao al-situacao--${tipo}">${esc(palavra)}</span>`;
}
function dinheiro(texto) {
  const s = String(texto), neg = s.startsWith('-');
  const [int, dec = ''] = s.replace('-', '').split('.');
  return `<span class="al-dinheiro">${neg ? '−' : ''}R$ ${int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${(dec + '00').slice(0, 2)}</span>`;
}
function servirVisual(req, res) {
  const url = decodeURIComponent((req.url || '').split('?')[0]);
  if (!url.startsWith('/visual/')) return false;
  const alvo = path.resolve(PASTA, '.' + url.slice('/visual'.length));
  const tipo = TIPOS[path.extname(alvo)];
  if (!alvo.startsWith(PASTA + path.sep) || !tipo || !fs.existsSync(alvo) || !fs.statSync(alvo).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('não encontrado'); return true;
  }
  res.writeHead(200, { 'content-type': tipo, 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' });
  fs.createReadStream(alvo).pipe(res);
  return true;
}
module.exports = { pagina, servirVisual, esc, situacao, dinheiro };

},
"recebimento/rotas.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const crypto = require('crypto');
const { comando, explicarErro } = require('../nucleo/lib/comando');
const login = require('../nucleo/lib/login');
const { servirVisual } = require('../visual/pagina');
const T = require('./telas');
const { criarAgenda } = require('./agenda');
const E = require('./escritorio');
const TE = require('./tela-escritorio');
const B = require('./banco');
const TB = require('./tela-banco');
const PAPEIS = ['gestor', 'escritorio'];
const LIMITE_CORPO = 16 * 1024;
const LIMITE_ARQUIVO = 16 * 1024 * 1024;
const COM_ARQUIVO = new Set(['/escritorio/banco/ofx', '/escritorio/banco/deposito']);
const dinheiroEntrada = (t) => { const s = String(t ?? '').trim().replace(/\./g, '').replace(',', '.'); return /^\d+(\.\d{1,2})?$/.test(s) ? s : null; };
const dataEntrada = (t) => (/^\d{4}-\d{2}-\d{2}$/.test(String(t || '')) ? t : null);
const inteiro = (t) => (/^\d{1,12}$/.test(String(t || '')) ? Number(t) : null);
const um = async (db, sql, p) => (await db.query(sql, p)).rows[0];
function partesDoFormulario(corpo, tipo) {
  const b = /boundary=(?:"([^"]+)"|([^;\s]+))/.exec(tipo);
  if (!b) return {};
  const marca = Buffer.from('--' + (b[1] || b[2])), campos = {};
  let i = corpo.indexOf(marca);
  while (i >= 0) {
    const fim = corpo.indexOf(marca, i + marca.length);
    if (fim < 0) break;
    const parte = corpo.subarray(i + marca.length + 2, fim - 2), corte = parte.indexOf('\r\n\r\n');
    const cab = parte.subarray(0, Math.max(corte, 0)).toString('utf8'), valor = parte.subarray(corte + 4);
    const nome = /[; ]name="([^"]*)"/.exec(cab), arquivo = /filename="([^"]*)"/.exec(cab);
    if (nome && corte >= 0) campos[nome[1]] = arquivo ? { nome: arquivo[1], tipo: (/Content-Type: *([^\r\n]+)/i.exec(cab) || [])[1] || '', dados: Buffer.from(valor) } : valor.toString('utf8');
    i = fim;
  }
  return campos;
}
function lerCorpo(req, limite = LIMITE_CORPO) {
  return new Promise((ok, falha) => {
    let n = 0; const partes = [];
    req.on('data', (c) => { n += c.length; if (n > limite) { falha(new Error('pedido grande demais')); req.destroy(); } else partes.push(c); });
    req.on('end', () => {
      const corpo = Buffer.concat(partes), tipo = String(req.headers['content-type'] || '');
      ok(tipo.startsWith('multipart/form-data') ? partesDoFormulario(corpo, tipo) : Object.fromEntries(new URLSearchParams(corpo.toString('utf8'))));
    });
    req.on('error', falha);
  });
}
const cookieDe = (req, nome) => { const m = new RegExp('(?:^|; )' + nome + '=([^;]*)').exec(req.headers.cookie || ''); return m ? decodeURIComponent(m[1]) : null; };
function criarTratador(db, { papelBanco = null, agora = () => new Date(), pastaAnexos = null, pagbank = {} } = {}) {
  const cmd = (u, fn, extra = {}) => comando(db, { usuario: u.id, origem: 'tela', papel: papelBanco, ...extra }, fn);
  const hora = () => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(agora());
  async function dadosReceber(q) {
    const cod = inteiro(q.cliente) ?? (q.venda ? (await um(db, 'select pessoa_codigo::int c from nucleo.venda where numero = $1', [inteiro(q.venda)] )) ?.c : null);
    const hoje = (await um(db, 'select recebimento.hoje()::text d')).d;
    if (!cod) return { hoje, vendas: [] };
    const cliente = await um(db, 'select codigo::int, nome from nucleo.pessoa where codigo = $1', [cod]);
    const vendas = (await db.query(`select s.venda_numero::text numero, v.data_compra::text "dtCompra", s.valor_venda::text liquido, s.pago::text pago, s.saldo::text restante, va.data_visita::text visita
      from relatorio.saldo_venda s join nucleo.venda v on v.numero = s.venda_numero left join relatorio.visita_atual va on va.venda_numero = s.venda_numero
      where s.pessoa_codigo = $1 and s.saldo > 0 order by v.data_compra, s.venda_numero`, [cod])).rows;
    return { hoje, cliente: cliente && { codigo: cliente.codigo, nome: cliente.nome }, vendas };
  }
  async function telaReceber(q, extra = {}) {
    const d = await dadosReceber(q);
    const venda = q.venda ? d.vendas.find((v) => v.numero === String(q.venda)) || null : null;
    const sugestao = venda ? (await um(db, 'select recebimento.visita_sugerida($1)::text d', [Number(venda.numero)])).d || '' : '';
    return T.receber({ ...d, venda, sugestaoVisita: sugestao, chave: crypto.randomUUID(), atualizadoEm: hora(), ...extra });
  }
  async function telaRemarcar(q, extra = {}) {
    const n = inteiro(q.venda);
    const venda = n && await um(db, 'select s.venda_numero::text numero, s.saldo::text restante from relatorio.saldo_venda s where s.venda_numero = $1', [n]);
    if (!venda) return T.remarcar({ venda: { numero: q.venda || '', restante: '0.00' }, erro: 'Não achei essa venda.', atualizadoEm: hora() });
    const atual = await um(db, 'select data_visita::text d from relatorio.visita_atual where venda_numero = $1', [n]);
    const hist = (await db.query('select v.data_anterior::text data_anterior, v.data_nova::text data_nova, u.nome quem, v.motivo from livro.visita v join nucleo.usuario u on u.id = v.registrado_por where v.venda_numero = $1 order by v.seq desc', [n])).rows;
    return T.remarcar({ venda, visitaAtual: atual ? atual.d : '', historico: hist, chave: crypto.randomUUID(), atualizadoEm: hora(), ...extra });
  }
  async function telaConfirma(extra = {}) {
    const itens = (await db.query(`select a.id::text id, a.venda_numero::text venda, p.nome, a.valor::text valor, a.forma, a.data_receb::text "dataReceb", a.cartao_final cartao
      from relatorio.a_confirmar_pendente a join nucleo.venda v on v.numero = a.venda_numero join nucleo.pessoa p on p.codigo = v.pessoa_codigo order by a.id`)).rows;
    return T.confirma({ itens, atualizadoEm: hora(), ...extra });
  }
  async function telaCaixa(q, extra = {}) {
    const hoje = (await um(db, 'select recebimento.hoje()::text d')).d;
    const dia = dataEntrada(q.dia) || hoje;
    const contas = [];
    for (const c of (await db.query('select codigo, descricao from nucleo.conta order by codigo')).rows) {
      const saldo = (await um(db, 'select saldo::text s from relatorio.saldo_conta where conta = $1', [c.codigo])).s;
      const linhas = (await db.query('select e.data::text data, e.valor::text valor, e.saldo::text saldo, e.venda_numero::text venda, l.motivo descricao from relatorio.extrato_conta e join livro.lancamento l on l.id = e.id where e.conta = $1 and e.data = $2 order by e.id', [c.codigo, dia])).rows;
      const soma = (sinal) => linhas.filter((x) => (sinal > 0) === !x.valor.startsWith('-')).reduce((s, x) => s + Math.abs(Math.round(Number(x.valor) * 100)), 0);
      const reais = (c100) => (c100 / 100).toFixed(2);
      contas.push({ conta: c.codigo, descricao: c.descricao, saldo, linhas, entrou: reais(soma(1)), saiu: reais(soma(-1)) });
    }
    const trocos = (await db.query('select id::text id, venda_numero::text venda, valor::text valor, conta from relatorio.troco_a_devolver order by id')).rows;
    const classificacoes = (await db.query('select codigo::text, descricao from nucleo.classificacao_caixa order by descricao')).rows.map((r) => [r.codigo, r.descricao]);
    return T.caixa({ dia, contas, trocos, classificacoes, atualizadoEm: hora(), ...extra });
  }
  async function telaBanco(extra = {}) {
    const hoje = (await um(db, 'select recebimento.hoje()::text d')).d;
    return TB.banco({ ...(await B.ler(db)), hoje, atualizadoEm: hora(), ...extra });
  }
  const doBanco = (faz) => ({ onde: () => telaBanco(), async faz(u, f) { const recado = await faz((fn) => cmd(u, fn), f); return telaBanco({ recado: recado || '' }); } });
  const trouxe = (r) => `Li ${r.lidos} entrada(s): ${r.novos} nova(s), ${r.casados} conferida(s) sozinha(s).`;
  async function telaEscritorio(extra = {}) {
    return TE.escritorio({ filas: await E.ler(db), tratados: await E.tratadosHoje(db), cartoes: await E.cartoes(db), precos: await E.precoDiferente(db), recados: await E.recados(db), faltaNoBanco: (await B.ler(db)).falta.length, atualizadoEm: hora(), ...extra });
  }
  async function telaAlertas(extra = {}) {
    const sinais = (await db.query('select id::text id, tipo, venda_numero::text venda_numero, conta, detalhe, criado_em::text criado_em from relatorio.sinal_aberto order by id desc')).rows;
    return T.alertas({ sinais, atualizadoEm: hora(), ...extra });
  }
  async function reciboDe(tx, op, venda) {
    const linhas = (await tx.query('select tipo, conta, valor::text valor, data_do_fato::text data_do_fato from livro.lancamento where operacao_id = $1 order by id', [op])).rows;
    const s = await um(tx, 'select saldo::text s from relatorio.saldo_venda where venda_numero = $1', [venda]);
    const v = await um(tx, 'select data_visita::text d from relatorio.visita_atual where venda_numero = $1', [venda]);
    const c = await um(tx, 'select pessoa_codigo::text c from nucleo.venda where numero = $1', [venda]);
    return { operacao: String(op), linhas, restante: s.s, visita: v ? v.d : '', cliente: c.c };
  }
  async function fazerReceber(u, f) {
    const venda = inteiro(f.venda), valor = dinheiroEntrada(f.valor), data = dataEntrada(f.data), visita = f.visita ? dataEntrada(f.visita) : null;
    const forma = ['pix', 'dinheiro', 'cartao_credito', 'cartao_debito', 'vale_alimentacao'].includes(f.forma) ? f.forma : null;
    if (!venda || !valor || !data || !forma || (f.visita && !visita)) throw Object.assign(new Error('Confira o valor, a forma e os dias. Algum campo não está certo.'), { amigavel: true });
    const conta = forma === 'dinheiro' ? 'caixa_dinheiro' : forma === 'vale_alimentacao' ? 'vale_alimentacao' : 'conta_pix_cartao';
    const vale = forma === 'vale_alimentacao';
    if (vale && (!/^[0-9]{4}$/.test(String(f.cartao || '')) || !String(f.cupom || '').trim())) throw Object.assign(new Error('Vale: informe os 4 últimos números do cartão e a foto do cupom do mercado.'), { amigavel: true });
    const chave = f.chave ? 'tela-receber-' + String(f.chave).slice(0, 64) : null;
    const sombra = f.acao === 'sombra';
    const exec = (tx) => tx.query('select recebimento.baixar_pagamento($1,$2,$3,$4,$5,$6,$7,$8,$9,null,true,$10,$11) as op', [venda, valor, forma, conta, data, visita, f.recibo || null, sombra ? null : chave, f.repetir === '1', vale ? f.cartao : null, vale ? String(f.cupom).trim() : null])
      .then(async (r) => {
        if (forma === 'pix' && String(f.pagador_pix || '').trim()) await tx.query('select recebimento.informar_pagador_pix($1,$2)', [r.rows[0].op, String(f.pagador_pix).slice(0, 120)]);
        return { ...(await reciboDe(tx, r.rows[0].op, venda)), venda };
      });
    const r = await cmd(u, exec, { sombra });
    const rec = sombra ? r.resultado : r;
    return T.recibo({ sombra, venda, cliente: rec.cliente, linhas: rec.linhas, restante: rec.restante, visita: rec.visita, quem: u.nome, operacao: sombra ? '' : rec.operacao,
      campos: { venda, valor: f.valor, forma, data, visita: f.visita || '', recibo: f.recibo || '', chave: f.chave || '', cartao: f.cartao || '', cupom: f.cupom || '', pagador_pix: f.pagador_pix || '' }, atualizadoEm: hora() });
  }
  const POSTS = {
    '/receber': { onde: (f) => telaReceber({ cliente: f.cliente, venda: f.venda }), faz: fazerReceber },
    '/remarcar': {
      onde: (f) => telaRemarcar({ venda: f.venda }),
      async faz(u, f) {
        const venda = inteiro(f.venda), nova = dataEntrada(f.nova);
        if (!venda || !nova) throw Object.assign(new Error('Diga o novo dia de pagar.'), { amigavel: true });
        await cmd(u, (tx) => tx.query('select recebimento.remarcar_venda($1,$2,$3,$4)', [venda, nova, f.motivo || null, f.chave ? 'tela-remarcar-' + String(f.chave).slice(0, 64) : null]));
        return telaRemarcar({ venda }, { erro: '' });
      },
    },
    '/confirmar': {
      onde: () => telaConfirma(),
      async faz(u, f) {
        const item = inteiro(f.item);
        if (!item || !['caixa_dinheiro', 'conta_pix_cartao', 'vale_alimentacao'].includes(f.conta)) throw Object.assign(new Error('Escolha a conta do caixa.'), { amigavel: true });
        await cmd(u, (tx) => tx.query('select recebimento.confirmar_recebimento($1,$2)', [item, f.conta]));
        return telaConfirma();
      },
    },
    '/recusar': {
      onde: () => telaConfirma(),
      async faz(u, f) {
        const item = inteiro(f.item);
        if (!item) throw Object.assign(new Error('Item inválido.'), { amigavel: true });
        await cmd(u, (tx) => tx.query('select recebimento.recusar_recebimento($1,$2)', [item, f.motivo]));
        return telaConfirma();
      },
    },
    '/fechar-caixa': {
      onde: (f) => telaCaixa({ dia: f.dia }),
      async faz(u, f) {
        const contado = dinheiroEntrada(f.contado), dia = dataEntrada(f.dia);
        if (!contado || !dia || !['caixa_dinheiro', 'conta_pix_cartao'].includes(f.conta)) throw Object.assign(new Error('Diga quanto tem na mão.'), { amigavel: true });
        await cmd(u, (tx) => tx.query('select recebimento.contar_caixa($1,$2,$3)', [f.conta, dia, contado]));
        return telaCaixa({ dia });
      },
    },
    '/despesa': {
      onde: (f) => telaCaixa({ dia: f.dia }),
      async faz(u, f) {
        const valor = dinheiroEntrada(f.valor), dia = dataEntrada(f.dia), classe = inteiro(f.classificacao);
        if (!valor || !dia || !classe || !f.descricao || !['caixa_dinheiro', 'conta_pix_cartao'].includes(f.conta)) throw Object.assign(new Error('Diga quanto saiu, o tipo de gasto e com o quê.'), { amigavel: true });
        await cmd(u, (tx) => tx.query('select recebimento.lancar_despesa($1,$2,$3,$4,$5)', [f.conta, valor, dia, classe, f.descricao]));
        return telaCaixa({ dia });
      },
    },
    '/devolver-troco': {
      onde: (f) => telaCaixa({ dia: f.dia }),
      async faz(u, f) {
        const troco = inteiro(f.troco);
        if (!troco) throw Object.assign(new Error('Troco inválido.'), { amigavel: true });
        await cmd(u, (tx) => tx.query('select recebimento.devolver_troco($1)', [troco]));
        return telaCaixa({ dia: dataEntrada(f.dia) });
      },
    },
    '/escritorio/agir': {
      onde: () => telaEscritorio(),
      async faz(u, f) { await E.agir((fn) => cmd(u, fn), f); return telaEscritorio(); },
    },
    '/escritorio/recado': {
      onde: () => telaEscritorio(),
      async faz(u, f) { await E.enviarRecado((fn) => cmd(u, fn), f); return telaEscritorio(); },
    },
    '/escritorio/devolver-cartao': {
      onde: () => telaEscritorio(),
      async faz(u, f) { await E.devolverCartao((fn) => cmd(u, fn), f); return telaEscritorio(); },
    },
    '/escritorio/banco/ofx': doBanco(async (c, f) => trouxe(await B.importarOfx(db, c, f.extrato))),
    '/escritorio/banco/maquininha': doBanco(async (c, f) => trouxe(await B.importarPagbank(db, c, f.dia, pagbank))),
    '/escritorio/banco/deposito': doBanco(async (c, f) => {
      const data = dataEntrada(f.data), valor = dinheiroEntrada(f.valor);
      if (!data || !valor) throw Object.assign(new Error('Confira o dia e o valor do depósito.'), { amigavel: true });
      await B.lancarDeposito(db, c, { data, valor, nota: String(f.nota || '').slice(0, 200), foto: f.foto }, pastaAnexos);
      return 'Depósito lançado.';
    }),
    '/escritorio/banco/casar': doBanco(async (c, f) => {
      const movimento = inteiro(f.movimento), id = inteiro(f.alvo_id);
      if (!movimento || !id || !['lanc', 'item'].includes(f.alvo)) throw Object.assign(new Error('Escolha de novo.'), { amigavel: true });
      await c((tx) => tx.query('select recebimento.casar_banco($1,$2,$3)', [movimento, f.alvo, id]));
    }),
    '/escritorio/banco/desfazer': doBanco(async (c, f) => { await c((tx) => tx.query('select recebimento.desfazer_casamento_banco($1,$2)', [inteiro(f.casamento), String(f.motivo || '')])); }),
    '/escritorio/banco/fora': doBanco(async (c, f) => { await c((tx) => tx.query('select recebimento.marcar_fora_do_banco($1,$2)', [inteiro(f.movimento), String(f.motivo || '')])); }),
    '/escritorio/banco/mes': doBanco(async (c, f) => { await c((tx) => tx.query("select recebimento.conferir_mes_do_banco('caixa',$1)", [dataEntrada(f.mes)])); }),
    '/alerta-visto': {
      onde: () => telaAlertas(),
      async faz(u, f) {
        const sinal = inteiro(f.sinal);
        if (!sinal) throw Object.assign(new Error('Alerta inválido.'), { amigavel: true });
        await cmd(u, (tx) => tx.query('select recebimento.marcar_sinal_visto($1,$2)', [sinal, f.nota || null]));
        return telaAlertas();
      },
    },
  };
  const GETS = {
    '/receber': (q) => telaReceber(q), '/remarcar': (q) => telaRemarcar(q), '/confirma': () => telaConfirma(),
    '/caixa-do-dia': (q) => telaCaixa(q), '/alertas': () => telaAlertas(), '/escritorio': () => telaEscritorio(),
    '/escritorio/banco': () => telaBanco(),
  };
  async function tratar(req, res) {
    if (req.method === 'GET' && String(req.url).startsWith('/visual/')) return servirVisual(req, res);
    const url = new URL(req.url, 'http://127.0.0.1');
    const p = url.pathname;
    const nosso = p === '/entrar' || p === '/sair' || GETS[p] || POSTS[p];
    if (!nosso) return false;
    const responder = (codigo, corpo, cab = {}) => { res.writeHead(codigo, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...cab }); res.end(corpo); return true; };
    const ir = (para, cab = {}) => { res.writeHead(302, { Location: para, ...cab }); res.end(); return true; };
    const cookie = (v, seg = 12 * 3600) => 'sessao=' + encodeURIComponent(v) + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + seg;
    try {
      if (req.method === 'POST') {
        const origem = req.headers.origin;
        if (origem && new URL(origem).host !== req.headers.host) return responder(403, T.entrar({ erro: 'Pedido de outro endereço. Entre de novo por aqui.' }));
      }
      if (p === '/entrar') {
        if (req.method === 'GET') return responder(200, T.entrar());
        const f = await lerCorpo(req);
        const r = await login.entrar(db, f.login, f.senha, req.socket.remoteAddress);
        if (r.erro) return responder(401, T.entrar({ erro: r.erro }));
        if (!PAPEIS.includes(r.usuario.papel)) return responder(403, T.entrar({ erro: 'Esta tela é só do escritório.' }));
        return ir('/receber', { 'Set-Cookie': cookie(r.token) });
      }
      if (p === '/sair') { await login.sair(db, cookieDe(req, 'sessao')); return ir('/entrar', { 'Set-Cookie': cookie('', 0) }); }
      const u = await login.quemEsta(db, cookieDe(req, 'sessao'));
      if (!u) return ir('/entrar');
      if (!PAPEIS.includes(u.papel)) return responder(403, T.entrar({ erro: 'Esta tela é só do escritório.' }));
      if (req.method === 'GET' && GETS[p]) return responder(200, await GETS[p](Object.fromEntries(url.searchParams)));
      if (req.method === 'POST' && POSTS[p]) {
        const f = await lerCorpo(req, COM_ARQUIVO.has(p) ? LIMITE_ARQUIVO : LIMITE_CORPO);
        try { return responder(200, await POSTS[p].faz(u, f)); }
        catch (e) {
          const msg = e.amigavel ? e.message : explicarErro(e);
          return responder(400, await POSTS[p].onde(f).then((h) => h.replace('<div class="page-body"><div class="container-xl">', '<div class="page-body"><div class="container-xl"><div class="alert alert-danger" role="alert">' + T.escapar(msg) + '</div>')));
        }
      }
      return responder(405, T.entrar({ erro: 'Este pedido não existe.' }));
    } catch (e) {
      console.error('ERRO ' + p + ': ' + String(e.message || e).split('\n')[0]);
      return responder(500, T.entrar({ erro: 'Não deu para abrir. Tentar de novo.' }));
    }
  }
  tratar.agenda = criarAgenda(db, { papelBanco, agora, aoErrar: (e) => console.error('ERRO agenda: ' + String(e.message || e).split('\n')[0]) });
  return tratar;
}
module.exports = { criarTratador };

},
"nucleo/lib/comando.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const ERROS = {
  AL001: 'sem autor ou autor inválido',
  AL002: 'o papel do usuário não permite',
  AL003: 'o livro e os cadastros não se alteram nem se apagam',
  AL004: 'regra do núcleo recusou',
  AL005: 'pedido repetido',
};
const DESFAZER = Symbol('sombra');
async function comando(db, { usuario, origem = 'tela', motivo = null, papel = null, sombra = false }, fn) {
  if (!Number.isInteger(usuario)) throw new Error('comando sem usuário');
  let saida;
  try {
    return await db.transacao(async (tx) => {
      if (papel) await tx.exec('set local role ' + papel);
      await tx.query('select nucleo.definir_contexto($1, $2, $3)', [usuario, origem, motivo]);
      const antes = sombra ? (await tx.query('select coalesce(max(id), 0) as m from livro.lancamento')).rows[0].m : null;
      const resultado = await fn(tx);
      if (!sombra) return resultado;
      await tx.exec('set constraints all immediate');
      const livro = (await tx.query('select tipo, afeta, valor::text, data_do_fato::text, venda_numero, conta, titulo_id, forma from livro.lancamento where id > $1 order by seq', [antes])).rows;
      saida = { resultado, livro, sombra: true };
      throw DESFAZER;
    });
  } catch (e) {
    if (e === DESFAZER) return saida;
    throw e;
  }
}
function explicarErro(e) {
  const codigo = e && e.code;
  return ERROS[codigo] ? ERROS[codigo] + ': ' + e.message : (e && e.message) || String(e);
}
module.exports = { comando, explicarErro, ERROS };

},
"recebimento/telas.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const { pagina, esc, situacao, dinheiro } = require('../visual/pagina');
const din = (v, t = 16) => `<span style="--al-t-numero:${t}px">${dinheiro(v)}</span>`;
const data = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const FORMAS = [['pix', 'Pix'], ['dinheiro', 'Dinheiro'], ['cartao_credito', 'Cartão de crédito'], ['cartao_debito', 'Cartão de débito'], ['vale_alimentacao', 'Vale Alimentação']];
const CONTAS = { caixa_dinheiro: 'Caixa Dinheiro', conta_pix_cartao: 'Conta PIX/Cartão', vale_alimentacao: 'Vale Alimentação' };
const CONTA_DA_FORMA = { pix: 'conta_pix_cartao', dinheiro: 'caixa_dinheiro', cartao_credito: 'conta_pix_cartao', cartao_debito: 'conta_pix_cartao', vale_alimentacao: 'vale_alimentacao' };
const NOME_FORMA = Object.fromEntries(FORMAS);
const opcoes = (lista, sel) => lista.map(([v, t]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(t)}</option>`).join('');
const cabeca = (titulo, sub, atualizadoEm) => `<div class="page-header d-print-none"><div class="container-xl"><div class="row align-items-center"><div class="col"><div class="subheader">${esc(sub)}</div><h2 class="page-title">${esc(titulo)}</h2></div><div class="col-auto text-secondary">${atualizadoEm ? 'Atualizado ' + esc(atualizadoEm) : ''}</div></div></div></div>`;
const moldura = (titulo, sub, corpo, atualizadoEm) => pagina({ titulo, tipo: 'painel', corpo: `<div class="page"><div class="page-wrapper">${cabeca(titulo, sub, atualizadoEm)}<div class="page-body"><div class="container-xl">${corpo}</div></div></div></div>` });
const aviso = (erro) => (erro ? `<div class="alert alert-danger" role="alert">${esc(erro)}</div>` : '');
function receber({ cliente, vendas = [], venda = null, sugestaoVisita = '', hoje = '', chave = '', erro = '', atualizadoEm = '' }) {
  const linhas = vendas.map((v) => `<tr><td class="al-mono">${esc(v.numero)}</td><td>${data(v.dtCompra)}</td><td class="text-end">${din(v.liquido)}</td><td class="text-end">${din(v.pago)}</td><td class="text-end">${din(v.restante)}</td><td>${data(v.visita)}</td><td class="text-end text-nowrap"><a class="btn btn-primary btn-sm" href="?venda=${encodeURIComponent(v.numero)}">Receber parcela</a> <a class="btn btn-sm" href="/remarcar?venda=${encodeURIComponent(v.numero)}">Remarcar</a></td></tr>`).join('');
  const grade = vendas.length ? `<div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr><th>Venda</th><th>Compra</th><th class="text-end">Líquido</th><th class="text-end">Pago</th><th class="text-end">Falta pagar</th><th>Próxima visita</th><th></th></tr></thead><tbody>${linhas}</tbody></table></div>` : '<div class="card-body text-secondary">Este cliente não tem venda em aberto.</div>';
  const form = venda ? `<div class="card mt-3"><div class="card-header"><h3 class="card-title">Receber parcela · venda ${esc(venda.numero)}</h3></div><div class="card-body"><form method="post" action="/receber" class="row g-3"><input type="hidden" name="venda" value="${esc(venda.numero)}"><input type="hidden" name="chave" value="${esc(chave)}">
<div class="col-md-3"><label class="form-label" for="valor">Quanto o cliente pagou?</label><input id="valor" class="form-control al-mono" name="valor" inputmode="decimal" required placeholder="0,00"><div class="form-hint">Falta pagar ${din(venda.restante)}</div></div>
<div class="col-md-3"><label class="form-label" for="forma">Como pagou?</label><select id="forma" class="form-select" name="forma">${opcoes(FORMAS, 'pix')}</select><div class="form-hint">Pix, cartão: Conta PIX/Cartão. Dinheiro: Caixa Dinheiro. Vale: caixa à parte. O sistema escolhe a conta.</div></div>
<div class="col-md-3"><label class="form-label" for="pagador_pix">Quem fez o Pix?</label><input id="pagador_pix" class="form-control" name="pagador_pix" maxlength="120"><div class="form-hint">Só se não foi a própria cliente.</div></div>
<div class="col-md-3"><label class="form-label" for="cartao">Vale: 4 últimos números do cartão</label><input id="cartao" class="form-control al-mono" name="cartao" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" placeholder="0000"><div class="form-hint">Só para Vale Alimentação.</div></div>
<div class="col-md-3"><label class="form-label" for="cupom">Vale: foto do cupom do mercado</label><input id="cupom" class="form-control" name="cupom" placeholder="arquivo anexado"><div class="form-hint">Só para Vale Alimentação. Sem a foto, o Vale não salva.</div></div>
<div class="col-md-3"><label class="form-label" for="data">Dia do pagamento</label><input id="data" class="form-control" type="date" name="data" value="${esc(hoje)}" max="${esc(hoje)}" required></div>
<div class="col-md-3"><label class="form-label" for="recibo">Número do recibo</label><input id="recibo" class="form-control" name="recibo"></div>
<div class="col-md-3"><label class="form-label" for="visita">Próxima visita</label><input id="visita" class="form-control" type="date" name="visita" value="${esc(sugestaoVisita)}"><div class="form-hint">Deixe como está para seguir a regra: o dia combinado, ou o mesmo dia, ou daqui a 1 mês se já passou.</div></div>
<div class="col-12"><button class="btn btn-primary" type="submit" name="acao" value="gravar">Receber parcela</button> <button class="btn" type="submit" name="acao" value="sombra">Conferir antes de salvar</button> <a class="btn" href="?">Voltar</a></div></form></div></div>` : '';
  return moldura('Receber parcela', cliente ? `${cliente.nome} · cliente ${cliente.codigo}` : 'Buscar cliente',
    `${aviso(erro)}<div class="card"><div class="card-header"><h3 class="card-title">Vendas em aberto</h3></div>${grade}</div>${form}`, atualizadoEm);
}
function remarcar({ venda, visitaAtual = '', historico = [], hoje = '', chave = '', erro = '', atualizadoEm = '' }) {
  const h = historico.length ? historico.map((x) => `<tr><td>${data(x.data_anterior)}</td><td>${data(x.data_nova)}</td><td>${esc(x.quem)}</td><td>${esc(x.motivo || '')}</td></tr>`).join('') : '<tr><td colspan="4" class="text-secondary">Ainda não foi remarcada.</td></tr>';
  return moldura('Remarcar', `Venda ${venda.numero} · falta pagar ${venda.restante}`,
    `${aviso(erro)}<div class="card"><div class="card-body"><form method="post" action="/remarcar" class="row g-3"><input type="hidden" name="venda" value="${esc(venda.numero)}"><input type="hidden" name="chave" value="${esc(chave)}">
<div class="col-md-4"><label class="form-label" for="nova">Qual é o novo dia de pagar?</label><input id="nova" class="form-control" type="date" name="nova" required><div class="form-hint">Hoje a visita é ${data(visitaAtual) || 'sem data'}. Remarcar nunca trava: dia muito longe só avisa o escritório.</div></div>
<div class="col-md-8"><label class="form-label" for="motivo">Por quê?</label><input id="motivo" class="form-control" name="motivo" placeholder="Ex.: cliente recebe dia 15"></div>
<div class="col-12"><button class="btn btn-primary" type="submit">Remarcar</button> <a class="btn" href="/receber">Voltar</a></div></form></div></div>
<div class="card mt-3"><div class="card-header"><h3 class="card-title">Datas anteriores</h3></div><div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr><th>Era</th><th>Passou para</th><th>Quem</th><th>Por quê</th></tr></thead><tbody>${h}</tbody></table></div></div>`, atualizadoEm);
}
function confirma({ itens = [], erro = '', atualizadoEm = '' }) {
  const linhas = itens.map((i) => `<tr><td class="al-mono">${esc(i.venda)}</td><td>${esc(i.nome || '')}</td><td class="text-end">${din(i.valor)}</td><td>${esc(NOME_FORMA[i.forma] || i.forma)}${i.cartao ? ' · cartão final ' + esc(i.cartao) : ''}</td><td>${data(i.dataReceb)}</td>
<td><form method="post" action="/confirmar" class="d-flex gap-2 align-items-center flex-wrap"><input type="hidden" name="item" value="${esc(i.id)}"><select class="form-select form-select-sm w-auto" name="conta" aria-label="Conta do caixa">${opcoes(Object.entries(CONTAS), CONTA_DA_FORMA[i.forma])}</select><button class="btn btn-primary btn-sm" type="submit">Salvar</button></form>
<form method="post" action="/recusar" class="d-flex gap-2 mt-1"><input type="hidden" name="item" value="${esc(i.id)}"><input class="form-control form-control-sm" name="motivo" placeholder="Por que não entrou?" required aria-label="Motivo"><button class="btn btn-sm" type="submit">Recusar</button></form></td></tr>`).join('');
  const corpo = itens.length ? `<div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr><th>Venda</th><th>Cliente</th><th class="text-end">Valor</th><th>Forma</th><th>Recebido em</th><th>Conta do caixa</th></tr></thead><tbody>${linhas}</tbody></table></div>` : '<div class="card-body text-secondary">Nada esperando você. Tudo o que chegou da rua já foi conferido.</div>';
  return moldura('Confirma Recebimento', 'Dinheiro da rua esperando você', `${aviso(erro)}<div class="card"><div class="card-header"><h3 class="card-title">Esperando você (${itens.length})</h3></div>${corpo}</div>`, atualizadoEm);
}
function caixa({ dia, contas = [], trocos = [], classificacoes = [], erro = '', atualizadoEm = '' }) {
  const bloco = contas.map((c) => {
    const l = (c.linhas || []).map((x) => `<tr><td>${data(x.data)}</td><td>${esc(x.descricao || (x.valor.startsWith('-') ? 'Saída' : 'Recebimento'))}${x.venda ? ` · venda <span class="al-mono">${esc(x.venda)}</span>` : ''}</td><td class="text-end">${din(x.valor)}</td><td class="text-end">${din(x.saldo)}</td></tr>`).join('') || '<tr><td colspan="4" class="text-secondary">Sem movimento neste dia.</td></tr>';
    return `<div class="card mb-3"><div class="card-header"><h3 class="card-title">${esc(c.descricao)}</h3><div class="card-actions">Entrou ${din(c.entrou || '0.00')} · Saiu ${din(c.saiu || '0.00')} · Saldo ${din(c.saldo)}</div></div><div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr><th>Dia</th><th>O que foi</th><th class="text-end">Valor</th><th class="text-end">Saldo</th></tr></thead><tbody>${l}</tbody></table></div>
<div class="card-footer"><form method="post" action="/fechar-caixa" class="row g-2 align-items-end"><input type="hidden" name="conta" value="${esc(c.conta)}"><input type="hidden" name="dia" value="${esc(dia)}"><div class="col-auto"><label class="form-label" for="c-${esc(c.conta)}">Quanto tem na mão?</label><input id="c-${esc(c.conta)}" class="form-control al-mono" name="contado" inputmode="decimal" required placeholder="0,00"></div><div class="col-auto"><button class="btn btn-primary" type="submit">Fechar o caixa</button></div></form>
<form method="post" action="/despesa" class="row g-2 align-items-end mt-2"><input type="hidden" name="conta" value="${esc(c.conta)}"><input type="hidden" name="dia" value="${esc(dia)}"><div class="col-auto"><label class="form-label" for="dv-${esc(c.conta)}">Saiu quanto?</label><input id="dv-${esc(c.conta)}" class="form-control al-mono" name="valor" inputmode="decimal" required placeholder="0,00"></div><div class="col-auto"><label class="form-label" for="dc-${esc(c.conta)}">Tipo de gasto</label><select id="dc-${esc(c.conta)}" class="form-select" name="classificacao">${opcoes(classificacoes)}</select></div><div class="col"><label class="form-label" for="dd-${esc(c.conta)}">Com o quê?</label><input id="dd-${esc(c.conta)}" class="form-control" name="descricao" required></div><div class="col-auto"><button class="btn" type="submit">Lançar gasto</button></div></form></div></div>`;
  }).join('');
  const devolver = trocos.length ? `<div class="card mb-3"><div class="card-header"><h3 class="card-title">Troco a devolver (${trocos.length})</h3></div><div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr><th>Venda</th><th class="text-end">Valor</th><th>Conta</th><th></th></tr></thead><tbody>${trocos.map((t) => `<tr><td class="al-mono">${esc(t.venda)}</td><td class="text-end">${din(t.valor)}</td><td>${esc(CONTAS[t.conta] || t.conta)}</td><td><form method="post" action="/devolver-troco"><input type="hidden" name="troco" value="${esc(t.id)}"><input type="hidden" name="dia" value="${esc(dia)}"><button class="btn btn-sm btn-primary" type="submit">Devolvi o troco</button></form></td></tr>`).join('')}</tbody></table></div></div>` : '';
  return moldura('Caixa do dia', `Dia ${data(dia)}`, `${aviso(erro)}${devolver}${bloco}`, atualizadoEm);
}
const ALERTA = {
  muitas_remarcacoes: ['atencao', 'Remarcada demais'], data_muito_longe: ['atencao', 'Data muito longe'], data_no_passado: ['atencao', 'Data que já passou'],
  baixa_longe_do_endereco: ['serio', 'Longe do endereço'], caixa_nao_bate: ['critico', 'Caixa não bate'],
  troco_a_devolver: ['serio', 'Devolver troco'], recebido_nao_entregue: ['critico', 'Não entregou'],
  sobra_em_outra_cesta: ['atencao', 'Sobra em outra cesta'],
};
function alertas({ sinais = [], erro = '', atualizadoEm = '' }) {
  const l = sinais.map((s) => { const [tipo, palavra] = ALERTA[s.tipo] || ['atencao', 'Olhar']; return `<tr><td>${situacao(tipo, palavra)}</td><td>${s.venda_numero ? 'Venda <span class="al-mono">' + esc(s.venda_numero) + '</span>' : esc(CONTAS[s.conta] || '')}</td><td>${esc(s.detalhe)}</td><td class="text-secondary">${data(s.criado_em)}</td><td><form method="post" action="/alerta-visto" class="d-flex gap-2"><input type="hidden" name="sinal" value="${esc(s.id)}"><input class="form-control form-control-sm" name="nota" placeholder="O que você viu?" aria-label="Nota"><button class="btn btn-sm" type="submit">Conferir</button></form></td></tr>`; }).join('');
  const corpo = sinais.length ? `<div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr><th>Situação</th><th>Onde</th><th>O que houve</th><th>Dia</th><th></th></tr></thead><tbody>${l}</tbody></table></div>` : '<div class="card-body text-secondary">Nada fora do normal.</div>';
  return moldura('Alertas', 'O que saiu do normal (ninguém foi barrado)', `${aviso(erro)}<div class="card"><div class="card-header"><h3 class="card-title">Para o escritório olhar (${sinais.length})</h3></div>${corpo}</div>`, atualizadoEm);
}
function recibo({ sombra = false, venda, cliente = '', linhas = [], restante = '0.00', visita = '', quem = '', operacao = '', campos = {}, atualizadoEm = '' }) {
  const nomeLinha = { pagamento: 'Pagamento na venda', credito_caixa: 'Entrada no caixa' };
  const l = linhas.map((x) => `<tr><td>${esc(nomeLinha[x.tipo] || x.tipo)}</td><td>${esc(CONTAS[x.conta] || '')}</td><td>${data(x.data_do_fato)}</td><td class="text-end">${din(x.valor)}</td></tr>`).join('');
  const ocultos = Object.entries(campos).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('');
  const rodape = sombra
    ? `<form method="post" action="/receber">${ocultos}<button class="btn btn-primary" type="submit" name="acao" value="gravar">Receber parcela</button> <a class="btn" href="/receber?venda=${encodeURIComponent(venda)}">Corrigir</a></form>`
    : `<a class="btn btn-primary" href="/receber?cliente=${encodeURIComponent(cliente)}">Voltar</a>`;
  return moldura(sombra ? 'Conferir antes de salvar' : 'Parcela recebida', `Venda ${venda}${cliente ? ' · cliente ' + cliente : ''}`,
    `<div class="card"><div class="card-header"><h3 class="card-title">${sombra ? situacao('atencao', 'Ainda não foi salvo') : situacao('bom', 'Salvo')}</h3>${operacao ? '<div class="card-actions">Recibo <span class="al-mono">' + esc(operacao) + '</span></div>' : ''}</div>
<div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr><th>O que entra</th><th>Conta</th><th>Dia</th><th class="text-end">Valor</th></tr></thead><tbody>${l}</tbody></table></div>
<div class="card-body"><div>Falta pagar <strong>${din(restante)}</strong>${visita ? ' · próxima visita ' + data(visita) : ''}</div><div class="text-secondary">Feito por ${esc(quem)}</div></div><div class="card-footer">${rodape}</div></div>`, atualizadoEm);
}
function entrar({ erro = '' } = {}) {
  return pagina({ titulo: 'Entrar', tipo: 'painel', corpo: `<div class="page page-center"><div class="container-tight py-4"><div class="card card-md"><div class="card-body"><h2 class="h2 text-center mb-4">Entrar</h2>${aviso(erro)}<form method="post" action="/entrar"><div class="mb-3"><label class="form-label" for="login">Seu nome de entrada</label><input id="login" class="form-control" name="login" autocomplete="username" required></div><div class="mb-3"><label class="form-label" for="senha">Sua senha</label><input id="senha" class="form-control" type="password" name="senha" autocomplete="current-password" required></div><button class="btn btn-primary w-100" type="submit">Entrar</button></form></div></div></div></div>` });
}
module.exports = { receber, remarcar, confirma, caixa, alertas, recibo, entrar, data, escapar: esc, moldura, aviso, din };

},
"recebimento/agenda.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const { comando } = require('../nucleo/lib/comando');
const SP = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short' });
function relogio(d) {
  const p = Object.fromEntries(SP.formatToParts(d).map((x) => [x.type, x.value]));
  return { dia: p.year + '-' + p.month + '-' + p.day, hora: Number(p.hour), semana: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
}
function devida(agora, ultimaFatia, { horaIni = 8, horaFim = 18, dias = [1, 2, 3, 4, 5, 6] } = {}) {
  const r = relogio(agora), fatia = r.dia + ' ' + String(r.hora).padStart(2, '0');
  return { rodar: dias.includes(r.semana) && r.hora >= horaIni && r.hora <= horaFim && fatia !== ultimaFatia, fatia };
}
function criarAgenda(db, { papelBanco = null, agora = () => new Date(), conferirACadaMs = 60 * 1000, horaIni, horaFim, dias, aoRodar = () => {}, aoErrar = () => {} } = {}) {
  let ultima = null, relogioTimer = null, rodando = false;
  const janela = { horaIni, horaFim, dias };
  async function tick() {
    if (rodando) return null;
    const d = devida(agora(), ultima, Object.fromEntries(Object.entries(janela).filter(([, v]) => v !== undefined)));
    if (!d.rodar) return null;
    rodando = true; ultima = d.fatia;
    try {
      const n = Number((await comando(db, { usuario: 1, origem: 'sistema', papel: papelBanco }, (tx) => tx.query('select recebimento.vigiar_entregas() as n'))).rows[0].n);
      aoRodar({ fatia: d.fatia, avisos: n });
      return n;
    } catch (e) { aoErrar(e); return null; } finally { rodando = false; }
  }
  return {
    tick,
    iniciar() { if (!relogioTimer) { relogioTimer = setInterval(() => { tick(); }, conferirACadaMs); if (relogioTimer.unref) relogioTimer.unref(); } return this; },
    parar() { if (relogioTimer) { clearInterval(relogioTimer); relogioTimer = null; } },
    get ligada() { return !!relogioTimer; },
  };
}
module.exports = { criarAgenda, devida, relogio };

},
"recebimento/escritorio.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const um = async (db, sql, p) => (await db.query(sql, p)).rows[0];
const amigavel = (m) => Object.assign(new Error(m), { amigavel: true });
const FILAS = [
  { chave: 'autorizacao', titulo: 'Pedidos de autorização', vazio: 'Nenhum vendedor esperando resposta.', botoes: [['autorizar', 'Autorizar', 'primario'], ['recusar', 'Recusar', 'neutro']], motivo: 'Motivo (obrigatório para recusar)' },
  { chave: 'mudanca', titulo: 'Mudança de cadastro', vazio: 'Nenhum pedido de mudança esperando.', botoes: [['aprovar', 'Mudar o cadastro', 'primario'], ['recusar', 'Recusar', 'neutro']], motivo: 'Motivo (obrigatório para recusar)' },
  { chave: 'telefone', titulo: 'Liberar telefone', vazio: 'Nenhum telefone esperando liberação.', botoes: [['liberar', 'Liberar hoje', 'primario'], ['nao_liberar', 'Não liberar', 'neutro']], motivo: 'Motivo (ex.: liguei e o cliente confirmou)' },
  { chave: 'recebimento', titulo: 'Alertas do Recebimento', vazio: 'Nada fora do normal no recebimento.', botoes: [['resolvido', 'Resolvido', 'primario'], ['acompanhar', 'Vou acompanhar', 'neutro']], motivo: 'O que foi feito (opcional)' },
  { chave: 'gps', titulo: 'Entregas sem GPS', vazio: 'Todas as entregas tiveram localização.', botoes: [['resolvido', 'Resolvido', 'primario'], ['acompanhar', 'Vou acompanhar', 'neutro']], motivo: 'O que foi feito (opcional)' },
  { chave: 'promissoria', titulo: 'Promissória diferente do lido', vazio: 'Nenhuma promissória fora do que foi lido.', botoes: [['resolvido', 'Resolvido', 'primario'], ['acompanhar', 'Vou acompanhar', 'neutro']], motivo: 'O que foi feito (opcional)' },
];
const PADROES = { autorizacao: '%Pede autorização para vender para %', gps: 'Entrega sem GPS%', promissoria: 'A promissória diz%' };
const temTabela = async (db, nome) => (await um(db, 'select to_regclass($1) t', [nome])).t != null;
const dono = (r) => (r.decisao === 'acompanhando' ? r.quem : null);
async function clienteDe(db, codigo) {
  const c = Number(codigo);
  if (!Number.isSafeInteger(c)) return null;
  const r = await um(db, 'select codigo::text codigo, nome from nucleo.pessoa where codigo = $1', [c]);
  return r ? { codigo: r.codigo, nome: r.nome } : { codigo: String(c), nome: '' };
}
async function clientePorNome(db, nome) {
  const r = (await db.query('select codigo::text codigo, nome from nucleo.pessoa where upper(btrim(nome)) = upper(btrim($1)) limit 2', [nome])).rows;
  return r.length === 1 ? { codigo: r[0].codigo, nome: r[0].nome } : { codigo: '', nome: String(nome).trim() };
}
async function alertasDoApp(db, fonte, padrao, extra) {
  const rs = (await db.query(`select a.id::text id, a.nivel, a.texto, a.registrado_em::text quando, a.vendedor_codigo::text vendedor, v.nome vendedor_nome, t.decisao, t.quem
    from nucleo.alerta_app a left join nucleo.vendedor v on v.codigo = a.vendedor_codigo
    left join relatorio.tratativa_atual t on t.fonte = $1 and t.item_id = a.id
    where a.texto like $2 and coalesce(t.final, false) = false order by a.id desc limit 200`, [fonte, padrao])).rows;
  const saida = [];
  for (const r of rs) saida.push({ id: r.id, nivel: r.nivel, quando: r.quando, vendedor: r.vendedor_nome || r.vendedor || '', dono: dono(r), ...(await extra(r)) });
  return saida;
}
async function ler(db) {
  const f = Object.fromEntries(FILAS.map((x) => [x.chave, []]));
  const venda = await temTabela(db, 'nucleo.alerta_app');
  if (venda) {
    f.autorizacao = await alertasDoApp(db, 'autorizacao', PADROES.autorizacao, async (r) => {
      const m = /^(?:Cliente (\d+) · )?Pede autorização para vender para (.+?) \((.*?)\): ([\s\S]*)$/.exec(r.texto);
      return m ? { cliente: m[1] ? await clienteDe(db, m[1]) : await clientePorNome(db, m[2]), situacao: m[3], pediu: m[4], fonte: 'autorizacao' } : { cliente: { codigo: '', nome: '' }, situacao: '', pediu: r.texto, fonte: 'autorizacao' };
    });
    const doTexto = async (r) => { const m = /\(cliente (\d+)\)/.exec(r.texto); return { cliente: m ? await clienteDe(db, m[1]) : { codigo: '', nome: '' }, pediu: r.texto.replace(/\s*\(cliente \d+\)/, ''), fonte: 'alerta_app' }; };
    f.gps = await alertasDoApp(db, 'alerta_app', PADROES.gps, doTexto);
    f.promissoria = await alertasDoApp(db, 'alerta_app', PADROES.promissoria, doTexto);
    f.mudanca = (await db.query(`select m.id::text id, m.pessoa_codigo::text codigo, p.nome, m.campo, m.valor_novo, to_jsonb(p) ->> m.campo as valor_atual, m.motivo, m.registrado_em::text quando,
        m.vendedor_codigo::text vendedor, v.nome vendedor_nome
      from nucleo.pedido_mudanca m join nucleo.pessoa p on p.codigo = m.pessoa_codigo left join nucleo.vendedor v on v.codigo = m.vendedor_codigo
      where not exists (select 1 from nucleo.decisao_mudanca d where d.pedido_id = m.id) order by m.id desc limit 200`)).rows
      .map((r) => ({ id: r.id, fonte: 'mudanca', cliente: { codigo: r.codigo, nome: r.nome }, vendedor: r.vendedor_nome || r.vendedor || '', quando: r.quando, dono: null,
        campo: r.campo, valorAtual: r.valor_atual || '', valorNovo: r.valor_novo, pediu: r.motivo || '' }));
  }
  if (await temTabela(db, 'nucleo.teste_telefone')) {
    f.telefone = (await db.query(`select * from (
        select distinct on (e.pessoa_codigo) e.id::text id, e.pessoa_codigo::text codigo, p.nome, e.telefone, e.pedido_em::text quando, e.estado, e.pedido_por,
               u.vendedor_codigo::text vendedor, vv.nome vendedor_nome, t.decisao, t.quem, coalesce(t.final, false) final,
               nucleo.telefone_confirmado_hoje(e.pessoa_codigo) confirmado, nucleo.liberado_hoje(e.pessoa_codigo) liberado
        from relatorio.teste_telefone_estado e join nucleo.pessoa p on p.codigo = e.pessoa_codigo join nucleo.usuario u on u.id = e.pedido_por
        left join nucleo.vendedor vv on vv.codigo = u.vendedor_codigo left join relatorio.tratativa_atual t on t.fonte = 'telefone' and t.item_id = e.id
        order by e.pessoa_codigo, e.id desc) x
      where x.estado = 'nao_entregue' and not x.confirmado and not x.liberado and not x.final and x.quando::timestamptz > now() - interval '7 days' order by x.id::bigint desc limit 200`)).rows
      .map((r) => ({ id: r.id, fonte: 'telefone', cliente: { codigo: r.codigo, nome: r.nome }, vendedor: r.vendedor_nome || r.vendedor || '', quando: r.quando, dono: dono(r),
        pediu: 'O teste do WhatsApp não chegou no número ' + r.telefone + '. Ligue e confirme com o cliente.' }));
  }
  f.recebimento = (await db.query(`select s.id::text id, s.tipo, s.venda_numero::text venda, s.conta, s.detalhe, s.criado_em::text quando, p.codigo::text codigo, p.nome, v.vendedor_codigo::text vendedor, vv.nome vendedor_nome, t.decisao, t.quem
    from relatorio.sinal_aberto s left join nucleo.venda v on v.numero = s.venda_numero left join nucleo.pessoa p on p.codigo = v.pessoa_codigo
    left join nucleo.vendedor vv on vv.codigo = v.vendedor_codigo left join relatorio.tratativa_atual t on t.fonte = 'sinal' and t.item_id = s.id
    order by s.id desc limit 200`)).rows
    .map((r) => ({ id: r.id, fonte: 'sinal', tipo: r.tipo, venda: r.venda || '', conta: r.conta || '', cliente: r.codigo ? { codigo: r.codigo, nome: r.nome } : { codigo: '', nome: '' },
      vendedor: r.vendedor_nome || r.vendedor || '', quando: r.quando, dono: dono(r), pediu: r.detalhe }));
  return FILAS.map((x) => ({ ...x, itens: f[x.chave] }));
}
async function tratadosHoje(db) {
  return (await db.query(`select x.quando, x.quem, x.o_que, x.motivo from (
      select t.registrado_em::text quando, u.nome quem, t.fonte || ' ' || t.item_id || ': ' || t.decisao o_que, t.motivo, t.registrado_em
        from recebimento.tratativa t join nucleo.usuario u on u.id = t.registrado_por where t.registrado_em > clock_timestamp() - interval '24 hours'
      ${await temTabela(db, 'nucleo.decisao_mudanca') ? `union all select d.registrado_em::text, u.nome, 'mudança ' || d.pedido_id || ': ' || case when d.aceito then 'aprovada' else 'recusada' end, d.motivo, d.registrado_em
        from nucleo.decisao_mudanca d join nucleo.usuario u on u.id = d.registrado_por where d.registrado_em > clock_timestamp() - interval '24 hours'` : ''}
    ) x order by x.registrado_em desc limit 30`)).rows;
}
const MOTIVO_MIN = 5;
async function agir(cmd, { fila, id, acao, motivo }) {
  const item = /^\d{1,12}$/.test(String(id || '')) ? Number(id) : null;
  if (!item) throw amigavel('Item inválido.');
  const m = String(motivo || '').trim();
  const exigir = (txt) => { if (m.length < MOTIVO_MIN) throw amigavel(txt); };
  const tratar = (fonte, decisao) => cmd((tx) => tx.query('select recebimento.tratar_item($1,$2,$3,$4)', [fonte, item, decisao, m || null]));
  if (fila === 'autorizacao') {
    if (acao === 'autorizar') return tratar('autorizacao', 'autorizado');
    if (acao === 'recusar') { exigir('Diga o motivo para recusar (pelo menos 5 letras).'); return tratar('autorizacao', 'recusado'); }
  } else if (fila === 'mudanca') {
    if (acao === 'aprovar') return cmd((tx) => tx.query('select nucleo.decidir_mudanca($1,true,$2)', [item, m || null]));
    if (acao === 'recusar') { exigir('Diga o motivo para recusar (pelo menos 5 letras).'); return cmd((tx) => tx.query('select nucleo.decidir_mudanca($1,false,$2)', [item, m])); }
  } else if (fila === 'telefone') {
    if (acao === 'liberar') {
      exigir('Diga como o telefone foi conferido (pelo menos 5 letras).');
      return cmd(async (tx) => {
        const t = await um(tx, 'select pessoa_codigo::text p from nucleo.teste_telefone where id = $1', [item]);
        if (!t) throw Object.assign(new Error('o teste ' + item + ' não existe'), { code: 'AL004' });
        await tx.query('select nucleo.liberar_sem_telefone($1,$2)', [Number(t.p), m]);
        return tx.query('select recebimento.tratar_item($1,$2,$3,$4)', ['telefone', item, 'liberado', m]);
      });
    }
    if (acao === 'nao_liberar') { exigir('Diga por que não libera (pelo menos 5 letras).'); return tratar('telefone', 'recusado'); }
  } else if (fila === 'recebimento' || fila === 'gps' || fila === 'promissoria') {
    const fonte = fila === 'recebimento' ? 'sinal' : 'alerta_app';
    if (acao === 'resolvido') return tratar(fonte, 'resolvido');
    if (acao === 'acompanhar') return tratar(fonte, 'acompanhando');
  }
  throw amigavel('Esta ação não existe.');
}
async function cartoes(db) {
  return (await db.query(`select e.pessoa_codigo::text codigo, p.nome, e.ultimos4, e.desde::text desde, e.usos, e.valor::text valor, e.devolvido_em::text devolvido_em, e.com_a_empresa
    from relatorio.cartao_vale_estado e join nucleo.pessoa p on p.codigo = e.pessoa_codigo
    where e.com_a_empresa or e.devolvido_em >= recebimento.hoje() - 30
    order by e.com_a_empresa desc, e.desde nulls last, e.pessoa_codigo limit 100`)).rows;
}
async function precoDiferente(db) {
  return (await db.query(`select venda_numero::text venda, produto, quantidade::text quantidade, preco_tabela::text tabela, preco_cobrado::text cobrado, diferenca::text diferenca,
      diferenca_total::text diferenca_total, p.nome cliente, coalesce(quem, vendedor, 'não identificado') quem, registrado_em::text quando
    from relatorio.preco_diferente d left join nucleo.pessoa p on p.codigo = d.pessoa_codigo
    order by d.registrado_em desc nulls last, d.venda_numero desc, d.item limit 50`)).rows;
}
async function recados(db) {
  const sem = (await db.query(`select id::text id, vendedor, tipo, texto, cliente, criado_em::text criado_em from relatorio.recado_estado where resposta is null order by id limit 100`)).rows;
  const vendedores = (await db.query('select codigo::text codigo, nome from nucleo.vendedor order by nome')).rows;
  return { sem, vendedores };
}
const TIPOS_RECADO = ['cobranca', 'visita', 'cadastro', 'aviso'];
async function enviarRecado(cmd, { vendedor, tipo, texto, pessoa }) {
  const v = /^\d{1,12}$/.test(String(vendedor || '')) ? Number(vendedor) : null;
  const p = /^\d{1,12}$/.test(String(pessoa || '').trim()) ? Number(String(pessoa).trim()) : null;
  if (!v) throw amigavel('Escolha o vendedor.');
  if (!TIPOS_RECADO.includes(tipo)) throw amigavel('Escolha o tipo do recado.');
  if (!String(texto || '').trim()) throw amigavel('Escreva o recado.');
  return cmd((tx) => tx.query('select recebimento.enviar_recado($1,$2,$3,$4)', [v, tipo, String(texto).slice(0, 300), p]));
}
async function devolverCartao(cmd, { pessoa, ultimos4, dia }) {
  const p = /^\d{1,12}$/.test(String(pessoa || '')) ? Number(pessoa) : null;
  if (!p || !/^\d{4}$/.test(String(ultimos4 || ''))) throw amigavel('Cartão inválido.');
  return cmd((tx) => tx.query('select recebimento.devolver_cartao($1,$2,$3)', [p, String(ultimos4), /^\d{4}-\d{2}-\d{2}$/.test(String(dia || '')) ? dia : null]));
}
module.exports = { ler, agir, tratadosHoje, cartoes, precoDiferente, recados, enviarRecado, devolverCartao, FILAS };

},
"recebimento/tela-escritorio.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const { esc, situacao, dinheiro } = require('../visual/pagina');
const { moldura, aviso, data } = require('./telas');
const SINAL = {
  recebido_nao_entregue: ['critico', 'Não entregou'], troco_a_devolver: ['serio', 'Devolver troco'], muitas_remarcacoes: ['atencao', 'Remarcada demais'],
  sobra_em_outra_cesta: ['atencao', 'Sobra em outra cesta'], data_muito_longe: ['atencao', 'Data muito longe'], data_no_passado: ['atencao', 'Data que já passou'], baixa_longe_do_endereco: ['serio', 'Longe do endereço'], caixa_nao_bate: ['critico', 'Caixa não bate'],
};
const CAMPO = { telefone: 'Telefone', celular: 'Celular', endereco: 'Endereço', numero: 'Número', bairro: 'Bairro', cidade: 'Cidade', complemento: 'Complemento', observacao: 'Observação' };
const hora = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2})/.exec(String(iso || '')); return m ? `${m[3]}/${m[2]} ${m[4]}` : data(iso); };
const quemE = (i) => (i.cliente && (i.cliente.codigo || i.cliente.nome)
  ? `<div><span class="al-mono">${esc(i.cliente.codigo || '—')}</span> · <strong>${esc(i.cliente.nome || 'cliente não achado')}</strong></div>` : '<div class="text-secondary">cliente não identificado</div>');
function oQue(i) {
  if (i.fonte === 'mudanca') return `<div><strong>${esc(CAMPO[i.campo] || i.campo)}</strong>: ${i.valorAtual ? esc(i.valorAtual) + ' → ' : ''}<strong>${esc(i.valorNovo)}</strong></div>${i.pediu ? `<div class="text-secondary">${esc(i.pediu)}</div>` : ''}`;
  if (i.fonte === 'autorizacao') return `${i.situacao ? `<div class="text-secondary">Hoje: ${esc(i.situacao)}</div>` : ''}<div>${esc(i.pediu)}</div>`;
  if (i.fonte === 'sinal') {
    const [tipo, palavra] = SINAL[i.tipo] || ['atencao', 'Olhar'];
    return `<div>${situacao(tipo, palavra)}${i.venda ? ` venda <span class="al-mono">${esc(i.venda)}</span>` : ''}</div><div class="text-secondary">${esc(i.pediu)}</div>`;
  }
  return `<div>${esc(i.pediu)}</div>`;
}
function botoes(fila, i) {
  const id = `${fila.chave}-${i.id}`;
  const b = fila.botoes.map(([acao, texto, estilo]) => `<button class="btn ${estilo === 'primario' ? 'btn-primary' : ''}" type="submit" name="acao" value="${esc(acao)}">${esc(texto)}</button>`).join(' ');
  return `<form method="post" action="/escritorio/agir" class="d-flex flex-column gap-2"><input type="hidden" name="fila" value="${esc(fila.chave)}"><input type="hidden" name="id" value="${esc(i.id)}">
<input id="m-${esc(id)}" class="form-control form-control-sm" name="motivo" maxlength="300" placeholder="${esc(fila.motivo)}" aria-label="${esc(fila.motivo)}"><div class="d-flex gap-2">${b}</div></form>`;
}
function fila(f) {
  const linhas = f.itens.map((i) => `<tr><td>${quemE(i)}${i.dono ? `<div>${situacao('atencao', 'Com ' + i.dono)}</div>` : ''}</td><td>${esc(i.vendedor || '—')}</td><td>${oQue(i)}</td><td class="text-secondary">${hora(i.quando)}</td><td>${botoes(f, i)}</td></tr>`).join('');
  const corpo = f.itens.length
    ? `<div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr><th>Cliente</th><th>Vendedor</th><th>O que pediu</th><th>Quando</th><th></th></tr></thead><tbody>${linhas}</tbody></table></div>`
    : `<div class="card-body text-secondary">${esc(f.vazio)}</div>`;
  return `<div class="card mb-3" id="${esc(f.chave)}"><div class="card-header"><h3 class="card-title">${esc(f.titulo)} (${f.itens.length})</h3></div>${corpo}</div>`;
}
function cartoesCard(cartoes) {
  const data = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
  if (!cartoes.length) return '<div class="card mb-3" id="cartoes"><div class="card-header"><h3 class="card-title">Cartões com a empresa (0)</h3></div><div class="card-body text-secondary">Nenhum cartão de Vale com a empresa.</div></div>';
  const com = cartoes.filter((c) => c.com_a_empresa);
  const linhas = cartoes.map((c) => `<tr><td><span class="al-mono">${esc(c.codigo)}</span> · ${esc(c.nome)}</td><td class="al-mono">final ${esc(c.ultimos4)}</td><td>${c.com_a_empresa ? 'desde ' + data(c.desde) + ' · ' + esc(c.usos) + (Number(c.usos) === 1 ? ' uso' : ' usos') + ' · ' + dinheiro(c.valor) : 'devolvido em ' + data(c.devolvido_em)}</td>
<td>${c.com_a_empresa ? `<form method="post" action="/escritorio/devolver-cartao" class="d-flex gap-2"><input type="hidden" name="pessoa" value="${esc(c.codigo)}"><input type="hidden" name="ultimos4" value="${esc(c.ultimos4)}"><button class="btn btn-sm btn-primary" type="submit">Devolvi o cartão</button></form>` : situacao('bom', 'Devolvido')}</td></tr>`).join('');
  return `<div class="card mb-3" id="cartoes"><div class="card-header"><h3 class="card-title">Cartões com a empresa (${com.length})</h3></div><div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr><th>De quem é</th><th>Cartão</th><th>Situação</th><th></th></tr></thead><tbody>${linhas}</tbody></table></div></div>`;
}
function precoCard(itens) {
  const dia = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[3] + '/' + m[2] : ''; };
  if (!itens.length) return '<div class="card mb-3" id="preco"><div class="card-header"><h3 class="card-title">Preço diferente da tabela (0)</h3></div><div class="card-body text-secondary">Nenhuma venda com preço diferente.</div></div>';
  const linhas = itens.map((i) => `<tr><td class="text-secondary">${hora(i.quando)}</td><td>${esc(i.quem)}</td><td>${esc(i.cliente || '')} <span class="text-secondary al-mono">#${esc(i.venda)}</span></td><td>${esc(i.produto)}</td><td class="text-end">${dinheiro(i.tabela)}</td><td class="text-end">${dinheiro(i.cobrado)}</td><td class="text-end">${situacao(Number(i.diferenca) < 0 ? 'atencao' : 'aberto', (Number(i.diferenca) > 0 ? '+' : '') + dinheiro(i.diferenca))}</td></tr>`).join('');
  return `<div class="card mb-3" id="preco"><div class="card-header"><h3 class="card-title">Preço diferente da tabela (${itens.length})</h3></div><div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr><th>Quando</th><th>Quem lançou</th><th>Cliente</th><th>Produto</th><th class="text-end">Tabela</th><th class="text-end">Cobrado</th><th class="text-end">Diferença</th></tr></thead><tbody>${linhas}</tbody></table></div></div>`;
}
const TIPO_RECADO = { cobranca: 'Cobrança', visita: 'Visita', cadastro: 'Cadastro', aviso: 'Aviso' };
function recadosCard({ sem = [], vendedores = [] }) {
  const horas = (iso) => { const t = Date.parse(String(iso || '').replace(' ', 'T')); if (!t) return ''; const h = Math.max(0, Math.floor((Date.now() - t) / 3600e3)); return h < 24 ? h + ' h' : Math.floor(h / 24) + ' d'; };
  const linhas = sem.map((r) => `<tr><td class="text-secondary">${hora(r.criado_em)} <span class="text-secondary">(${horas(r.criado_em)})</span></td><td>${esc(r.vendedor)}</td><td>${esc(TIPO_RECADO[r.tipo] || r.tipo)}</td><td>${esc(r.texto)}${r.cliente ? ' · ' + esc(r.cliente) : ''}</td></tr>`).join('');
  const lista = sem.length ? `<div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr><th>Mandado</th><th>Vendedor</th><th>Tipo</th><th>Recado</th></tr></thead><tbody>${linhas}</tbody></table></div>` : '<div class="card-body text-secondary">Todos os recados foram respondidos.</div>';
  const form = `<form method="post" action="/escritorio/recado" class="card-body d-flex flex-wrap gap-2 border-top"><select name="vendedor" class="form-select w-auto" required><option value="">Vendedor</option>${vendedores.map((v) => `<option value="${esc(v.codigo)}">${esc(v.nome)}</option>`).join('')}</select><select name="tipo" class="form-select w-auto">${Object.entries(TIPO_RECADO).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><input name="pessoa" class="form-control w-auto" placeholder="Código do cliente (opcional)" inputmode="numeric"><input name="texto" class="form-control flex-fill" maxlength="300" placeholder="Recado" required><button class="btn btn-primary" type="submit">Mandar recado</button></form>`;
  return `<div class="card mb-3" id="recados"><div class="card-header"><h3 class="card-title">Recados sem resposta (${sem.length})</h3></div>${lista}${form}</div>`;
}
function escritorio({ filas = [], tratados = [], cartoes = [], precos = [], recados = {}, faltaNoBanco = 0, erro = '', atualizadoEm = '' }) {
  const total = filas.reduce((s, f) => s + f.itens.length, 0);
  const resumo = filas.map((f) => `<a class="btn ${f.itens.length ? '' : 'disabled'}" href="#${esc(f.chave)}">${esc(f.titulo)} <span class="badge bg-${f.itens.length ? 'red' : 'secondary'}-lt ms-2">${f.itens.length}</span></a>`).join(' ');
  const hist = tratados.length
    ? `<div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr><th>Quando</th><th>Quem</th><th>O que foi feito</th><th>Motivo</th></tr></thead><tbody>${tratados.map((t) => `<tr><td class="text-secondary">${hora(t.quando)}</td><td>${esc(t.quem)}</td><td>${esc(t.o_que)}</td><td>${esc(t.motivo || '')}</td></tr>`).join('')}</tbody></table></div>`
    : '<div class="card-body text-secondary">Ainda nada hoje.</div>';
  return moldura('Escritório', total ? `${total} para decidir` : 'Tudo em dia', `${aviso(erro)}<div class="d-flex flex-wrap gap-2 mb-3">${resumo}<a class="btn ms-auto" href="/escritorio/banco">Conferência do banco <span class="badge bg-${faltaNoBanco ? 'red' : 'secondary'}-lt ms-2">${faltaNoBanco}</span></a></div>${filas.map(fila).join('')}${cartoesCard(cartoes)}${precoCard(precos)}${recadosCard(recados)}
<div class="card"><div class="card-header"><h3 class="card-title">Decidido nas últimas 24 horas</h3></div>${hist}</div>`, atualizadoEm);
}
module.exports = { escritorio };

},
"recebimento/banco.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const crypto = require('crypto');
const { lerOfx } = require('./banco-ofx');
const pagbank = require('./banco-pagbank');
const anexos = require('../nucleo/lib/anexos');
const um = async (db, sql, p) => (await db.query(sql, p)).rows[0];
const erro = (m) => Object.assign(new Error(m), { amigavel: true });
const sha = (d) => crypto.createHash('sha256').update(d).digest('hex');
const dias = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 86400e3);
const MEIO = { pix: ['pix'], credito: ['cartao_credito'], debito: ['cartao_debito'], cartao: ['cartao_credito', 'cartao_debito'] };
const LIGA = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E']);
const palavras = (n) => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().split(/[^A-Z]+/).filter((p) => p.length > 1 && !LIGA.has(p));
function mesmoNome(a, b) {
  const x = palavras(a), y = palavras(b);
  return x.length > 1 && y.length > 1 && x[0] === y[0] && x.slice(1).some((p) => y.slice(1).includes(p));
}
const cabe = (m, l, janela) => m.valor === l.valor && (MEIO[m.tipo] || []).includes(l.forma) && Math.abs(dias(m.data, l.data)) <= janela;
const nomeBate = (m, l) => mesmoNome(m.nome, l.nome) || mesmoNome(m.nome, l.pagador_pix);
function paresCertos(entradas, lancados) {
  const soltas = entradas.filter((m) => !m.fora && Number(m.casado) === 0 && m.fonte !== 'caixa');
  const livres = lancados.filter((l) => !l.casado);
  const pares = [];
  for (const m of soltas) {
    const janela = m.tipo === 'pix' ? 1 : 0;
    const ls = livres.filter((l) => cabe(m, l, janela));
    if (ls.length !== 1) continue;
    if (soltas.filter((o) => cabe(o, ls[0], o.tipo === 'pix' ? 1 : 0)).length !== 1) continue;
    if (m.tipo === 'pix' && !nomeBate(m, ls[0])) continue;
    pares.push({ movimento: m.id, alvo: ls[0].alvo, alvoId: ls[0].alvo_id });
  }
  return pares;
}
const SQL_ENTRADA = `select id::text id, fonte, fonte_nome, data::text data, valor::text valor, tipo, nome, parcelas, anexo, nota, casado::text casado, fora from relatorio.banco_entrada`;
const SQL_LANCADO = `select alvo, alvo_id::text alvo_id, data::text data, valor::text valor, forma, venda_numero::text venda, nome, pagador_pix, casado from relatorio.banco_lancado`;
async function casarSozinho(db, cmd) {
  const pares = paresCertos((await db.query(SQL_ENTRADA)).rows, (await db.query(SQL_LANCADO)).rows);
  let n = 0;
  for (const p of pares) {
    try { await cmd((tx) => tx.query("select recebimento.casar_banco($1,$2,$3,'auto')", [p.movimento, p.alvo, p.alvoId])); n++; }
    catch (e) { if (e.code !== 'AL005') throw e; }
  }
  return n;
}
async function importar(db, cmd, fonte, arquivo, hash, ini, fim, movimentos) {
  const novos = Number((await cmd((tx) => um(tx, 'select recebimento.importar_banco($1,$2,$3,$4,$5,$6) n', [fonte, arquivo, hash, ini, fim, JSON.stringify(movimentos)]))).n);
  return { novos, lidos: movimentos.length, casados: await casarSozinho(db, cmd) };
}
async function importarOfx(db, cmd, arquivo) {
  if (!arquivo || !arquivo.dados || !arquivo.dados.length) throw erro('Escolha o arquivo do extrato (.ofx).');
  const x = lerOfx(arquivo.dados);
  return importar(db, cmd, 'nubank', String(arquivo.nome || 'extrato.ofx').slice(0, 120), sha(arquivo.dados), x.ini, x.fim, x.movimentos);
}
async function importarPagbank(db, cmd, data, opcoes) {
  const x = await pagbank.buscarDia(data, opcoes);
  return importar(db, cmd, 'pagbank', 'EDI ' + data, sha('EDI ' + data + ' ' + JSON.stringify(x.movimentos)), data, data, x.movimentos);
}
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
async function lancarDeposito(db, cmd, { data, valor, nota, foto }, pasta) {
  if (!foto || !foto.dados || !foto.dados.length) throw erro('Anexe a foto do comprovante.');
  const extensao = EXT[foto.tipo] || String(foto.nome || '').split('.').pop().toLowerCase();
  let a;
  try { a = await anexos.guardar(foto.dados, { extensao, ...(pasta ? { pasta } : {}) }); }
  catch (e) { throw erro('A foto não foi aceita: ' + e.message + '.'); }
  await cmd((tx) => tx.query('select recebimento.lancar_deposito($1,$2,$3,$4)', [data, valor, a.caminho, nota || null]));
  return a;
}
async function ler(db) {
  const entradas = (await db.query(SQL_ENTRADA + ' order by data desc, id::bigint desc limit 2000')).rows;
  const lancados = (await db.query(SQL_LANCADO + ' order by data desc, alvo_id::bigint desc limit 2000')).rows;
  const arquivos = (await db.query(`select f.cobre, a.periodo_ini::text ini, a.periodo_fim::text fim, (a.criado_em at time zone 'America/Sao_Paulo')::date::text importado
      from recebimento.banco_arquivo a join recebimento.banco_fonte f on f.codigo = a.fonte`)).rows;
  const coberto = (l) => arquivos.some((a) => [].concat(a.cobre).join(',').includes(l.forma) && a.ini <= l.data && (a.fim > l.data || (a.fim === l.data && a.importado > l.data)));
  const resto = (m) => (Number(m.valor) - Number(m.casado)).toFixed(2);
  const candidatos = (m) => lancados.filter((l) => !l.casado && Math.abs(dias(m.data, l.data)) <= 3 && (Number(l.valor).toFixed(2) === resto(m) || (Number(l.valor) < Number(resto(m)) && nomeBate(m, l)))
    && ((MEIO[m.tipo] || []).includes(l.forma) || m.tipo === 'deposito' || m.tipo === 'outro'))
    .sort((a, b) => (b.valor === m.valor) - (a.valor === m.valor) || (nomeBate(m, b) - nomeBate(m, a)) || Math.abs(dias(m.data, a.data)) - Math.abs(dias(m.data, b.data))).slice(0, 5);
  const sobra = entradas.filter((m) => !m.fora && Number(m.casado) < Number(m.valor)).map((m) => ({ ...m, candidatos: candidatos(m) }));
  const semPar = lancados.filter((l) => !l.casado);
  const falta = semPar.filter(coberto).map((l) => ({ ...l, revisar: sobra.some((m) => m.candidatos.some((c) => c.alvo === l.alvo && c.alvo_id === l.alvo_id)) }));
  const aConferir = semPar.filter((l) => !coberto(l));
  const bateu = (await db.query(`select c.id::text id, e.data::text data, e.valor::text valor, e.fonte_nome, e.nome nome_banco, c.como, u.nome quem, l.nome, l.venda_numero::text venda
      from relatorio.banco_casamento_valendo c join relatorio.banco_entrada e on e.id = c.movimento_id
      join nucleo.usuario u on u.id = c.criado_por
      left join relatorio.banco_lancado l on (l.alvo = 'lanc' and l.alvo_id = c.lancamento_id) or (l.alvo = 'item' and l.alvo_id = c.item_id)
        or (l.alvo = 'lanc' and l.alvo_id in (select x.id from livro.lancamento x join recebimento.decisao r on r.operacao_id = x.operacao_id where r.item_id = c.item_id))
      order by e.data desc, c.id desc limit 200`)).rows;
  const meses = (await db.query(`with m as (select to_char(data, 'YYYY-MM') mes, count(*)::int qt, sum(valor)::text total from recebimento.banco_movimento where fonte = 'caixa' group by 1)
      select m.mes, m.qt, m.total, u.nome conferido_por, b.total::text total_conferido
      from m left join lateral (select x.total, x.criado_por from recebimento.banco_mes x where x.fonte = 'caixa' and to_char(x.mes, 'YYYY-MM') = m.mes order by x.id desc limit 1) b on true
      left join nucleo.usuario u on u.id = b.criado_por order by m.mes desc limit 6`)).rows;
  const depositos = entradas.filter((m) => m.fonte === 'caixa').slice(0, 15);
  const ultimos = (await db.query(`select f.nome, max(a.periodo_fim)::text ate from recebimento.banco_fonte f left join recebimento.banco_arquivo a on a.fonte = f.codigo
      where cardinality(f.cobre) > 0 group by f.codigo, f.nome order by f.codigo`)).rows;
  return { falta, sobra, bateu, aConferir, meses, depositos, ultimos, maquininha: pagbank.configurado() };
}
module.exports = { ler, importarOfx, importarPagbank, lancarDeposito, casarSozinho, paresCertos, mesmoNome };

},
"recebimento/banco-ofx.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const crypto = require('crypto');
const erro = (m) => Object.assign(new Error(m), { amigavel: true });
const dia = (t) => { const m = /^(\d{4})(\d{2})(\d{2})/.exec(t || ''); return m ? `${m[1]}-${m[2]}-${m[3]}` : null; };
const campo = (bloco, tag) => { const m = new RegExp('<' + tag + '>([^<\\r\\n]*)', 'i').exec(bloco); return m ? m[1].trim() : ''; };
const semEntidade = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
function texto(buffer) {
  const t = buffer.toString('utf8');
  return t.includes('�') ? buffer.toString('latin1') : t;
}
function descrever(memo) {
  const partes = memo.split(' - ').map((p) => p.trim()).filter(Boolean);
  const oQue = (partes[0] || '').toLowerCase();
  const tipo = /pix|transfer[eê]ncia recebida/.test(oQue) ? 'pix' : 'outro';
  return { tipo, nome: partes.length > 1 ? partes[1].slice(0, 120) : (partes[0] || '').slice(0, 120) };
}
function lerOfx(buffer) {
  const t = texto(buffer);
  if (!/<OFX>/i.test(t)) throw erro('Esse arquivo não é um extrato OFX. No app do banco: saldo → Exportar Extrato → OFX.');
  const movimentos = [];
  for (const bloco of t.split(/<STMTTRN>/i).slice(1).map((b) => b.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0])) {
    const data = dia(campo(bloco, 'DTPOSTED')), bruto = campo(bloco, 'TRNAMT').replace(',', '.'), valor = Number(bruto);
    if (!data || !Number.isFinite(valor)) throw erro('O extrato tem uma linha sem data ou sem valor. Exporte de novo pelo app do banco.');
    if (valor <= 0) continue;
    const memo = semEntidade(campo(bloco, 'MEMO') || campo(bloco, 'NAME'));
    const chave = campo(bloco, 'FITID') || crypto.createHash('sha256').update(bloco).digest('hex');
    movimentos.push({ chave, data, valor: valor.toFixed(2), ...descrever(memo) });
  }
  const datas = movimentos.map((m) => m.data).sort();
  const ini = dia(campo(t, 'DTSTART')) || datas[0], fim = dia(campo(t, 'DTEND')) || datas[datas.length - 1];
  if (!ini || !fim) throw erro('O extrato não diz de que dias ele é. Exporte de novo pelo app do banco.');
  return { ini, fim, movimentos };
}
module.exports = { lerOfx };

},
"recebimento/banco-pagbank.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const BASE = 'https://edi.api.pagbank.com.br';
const erro = (m) => Object.assign(new Error(m), { amigavel: true });
const configurado = (env = process.env) => Boolean(env.PAGBANK_EDI_USUARIO && env.PAGBANK_EDI_TOKEN);
function movimento(r) {
  const valor = Number(r.valor_total_transacao);
  const arranjo = String(r.arranjo_ur || '').toUpperCase();
  const tipo = String(r.meio_pagamento) === '11' || arranjo === 'PIX' ? 'pix' : arranjo.startsWith('CREDIT') ? 'credito' : arranjo.startsWith('DEBIT') ? 'debito' : 'cartao';
  const parcelas = Number.parseInt(r.quantidade_parcelas, 10);
  const chave = String(r.codigo_transacao || r.movimento_api_codigo || '');
  if (!chave || !/^\d{4}-\d{2}-\d{2}/.test(r.data_inicial_transacao || '') || !Number.isFinite(valor)) return null;
  if (valor <= 0) return null;
  return { chave, data: r.data_inicial_transacao.slice(0, 10), valor: valor.toFixed(2), tipo, nome: String(r.instituicao_financeira || '').slice(0, 60) || null, parcelas: parcelas >= 1 ? parcelas : null };
}
async function buscarDia(data, { env = process.env, buscar = fetch, base = env.PAGBANK_EDI_URL || BASE } = {}) {
  if (!configurado(env)) throw erro('Falta o token da maquininha: pedir a API EDI na conta PagBank e colocar no computador (PAGBANK_EDI_USUARIO e PAGBANK_EDI_TOKEN).');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data))) throw erro('Escolha o dia.');
  const auth = 'Basic ' + Buffer.from(env.PAGBANK_EDI_USUARIO + ':' + env.PAGBANK_EDI_TOKEN).toString('base64');
  const vistos = new Map(); let pagina = 1, paginas = 1, ignorados = 0;
  do {
    let r;
    try { r = await buscar(`${base}/movement/v3.00/transactional/${data}?pageNumber=${pagina}&pageSize=1000`, { headers: { Authorization: auth }, signal: AbortSignal.timeout(30000) }); }
    catch { throw erro('Não deu para falar com o PagBank agora. Tentar de novo.'); }
    if (r.status === 401 || r.status === 403) throw erro('O PagBank recusou o token da maquininha. Conferir o número do estabelecimento e o token.');
    if (!r.ok) throw erro('O PagBank respondeu com erro (' + r.status + '). Tentar de novo mais tarde.');
    if (String(r.headers.get('validado') || '').toUpperCase() !== 'TRUE') throw erro('O PagBank ainda não fechou esse dia (os dados saem no dia seguinte). Tentar mais tarde.');
    const j = await r.json();
    for (const d of j.detalhes || []) {
      if (String(d.tipo_registro) !== '1') continue;
      const m = movimento(d);
      if (m) vistos.set(m.chave, m); else ignorados++;
    }
    paginas = Number(j.pagination?.totalPages) || 1;
  } while (++pagina <= paginas && pagina <= 200);
  return { movimentos: [...vistos.values()], ignorados };
}
module.exports = { buscarDia, movimento, configurado };

},
"nucleo/lib/anexos.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const PASTA = () => process.env.ALIANCA_ANEXOS || path.join(__dirname, '..', '..', '..', 'anexos-alianca');
const EXTENSOES = new Set(['jpg', 'jpeg', 'png', 'webp', 'pdf']);
const LIMITE = 15 * 1024 * 1024;
async function guardar(origem, { extensao, pasta = PASTA() } = {}) {
  const ext = String(extensao || '').toLowerCase();
  if (!EXTENSOES.has(ext)) throw new Error('tipo de arquivo não aceito: ' + ext + ' (aceitos: ' + [...EXTENSOES].join(', ') + ')');
  const dados = Buffer.isBuffer(origem) ? origem : fs.readFileSync(origem);
  if (!dados.length) throw new Error('arquivo vazio');
  if (dados.length > LIMITE) throw new Error('arquivo maior que 15 MB');
  const sha256 = crypto.createHash('sha256').update(dados).digest('hex');
  const caminho = sha256.slice(0, 2) + '/' + sha256 + '.' + ext;
  const alvo = path.join(pasta, caminho);
  if (!fs.existsSync(alvo)) {
    fs.mkdirSync(path.dirname(alvo), { recursive: true });
    const tmp = alvo + '.' + process.pid + '.parcial';
    fs.writeFileSync(tmp, dados, { flag: 'wx' });
    fs.renameSync(tmp, alvo);
  }
  return { sha256, tamanho: dados.length, caminho };
}
function caminhoCompleto(caminho, pasta = PASTA()) {
  if (!/^[0-9a-f]{2}\/[0-9a-f]{64}\.[a-z]{3,4}$/.test(caminho)) throw new Error('caminho de anexo inválido');
  return path.join(pasta, caminho);
}
function conferir(caminho, pasta = PASTA()) {
  const f = caminhoCompleto(caminho, pasta);
  if (!fs.existsSync(f)) return false;
  return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') === path.basename(caminho).split('.')[0];
}
function listar(pasta = PASTA()) {
  if (!fs.existsSync(pasta)) return [];
  return fs.readdirSync(pasta).filter((d) => /^[0-9a-f]{2}$/.test(d))
    .flatMap((d) => fs.readdirSync(path.join(pasta, d)).filter((f) => /^[0-9a-f]{64}\.[a-z]{3,4}$/.test(f)).map((f) => d + '/' + f));
}
module.exports = { guardar, caminhoCompleto, conferir, listar, PASTA };

},
"recebimento/tela-banco.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const { esc, situacao, dinheiro } = require('../visual/pagina');
const { moldura, aviso } = require('./telas');
const data = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const FORMA = { pix: 'Pix', cartao_credito: 'Cartão de crédito', cartao_debito: 'Cartão de débito', dinheiro: 'Dinheiro' };
const TIPO = { pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito', cartao: 'Cartão', deposito: 'Depósito', outro: 'Outro' };
const mesPorExtenso = (m) => m.slice(5) + '/' + m.slice(0, 4);
const botao = (acao, campos, texto, classe = 'btn-primary') => `<form method="post" action="/escritorio/banco/${acao}" class="d-inline">${Object.entries(campos).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join('')}<button class="btn btn-sm ${classe}" type="submit">${texto}</button></form>`;
const tabela = (cabecas, linhas) => `<div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr>${cabecas.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${linhas.join('')}</tbody></table></div>`;
const cartao = (id, titulo, corpo, vazio) => `<div class="card mb-3" id="${id}"><div class="card-header"><h3 class="card-title">${titulo}</h3></div>${corpo || `<div class="card-body text-secondary">${vazio}</div>`}</div>`;
function falta(itens, aConferir) {
  const linhas = itens.map((l) => `<tr><td>${data(l.data)}</td><td>${esc(l.nome)}${l.pagador_pix ? `<div class="text-secondary">Pix de ${esc(l.pagador_pix)}</div>` : ''}<div class="text-secondary">venda <span class="al-mono">${esc(l.venda)}</span></div></td><td>${esc(FORMA[l.forma] || l.forma)}</td><td class="text-end">${dinheiro(l.valor)}</td><td>${l.revisar ? situacao('atencao', 'Revisar') : situacao('critico', 'Não apareceu')}</td></tr>`);
  const espera = aConferir.length ? `<div class="card-footer text-secondary">${aConferir.length} lançamento(s) a conferir: o extrato desses dias ainda não subiu.</div>` : '';
  return cartao('falta', `Falta no banco (${itens.length})`, itens.length ? tabela(['Dia', 'Cliente', 'Como', '<span class="d-block text-end">Valor</span>', 'Situação'], linhas) + espera : (aConferir.length ? '<div class="card-body text-secondary">Nada faltando nos extratos que já subiram.</div>' + espera : ''), 'Tudo que foi lançado apareceu no banco.');
}
function sobra(itens) {
  const linhas = itens.map((m) => {
    const cands = m.candidatos.map((c) => `<div class="d-flex gap-2 align-items-center mb-1"><span>${esc(c.nome)}${c.pagador_pix ? ' (Pix de ' + esc(c.pagador_pix) + ')' : ''} · ${data(c.data)} · ${dinheiro(c.valor)}</span>${botao('casar', { movimento: m.id, alvo: c.alvo, alvo_id: c.alvo_id }, 'É este')}</div>`).join('');
    return `<tr><td>${data(m.data)}</td><td>${esc(m.nome || m.nota || '')}<div class="text-secondary">${esc(m.fonte_nome)} · ${esc(TIPO[m.tipo])}${Number(m.parcelas) > 1 ? ' · ' + esc(m.parcelas) + ' parcelas' : ''}</div></td>
<td class="text-end">${dinheiro(m.valor)}${Number(m.casado) > 0 ? `<div class="text-secondary">falta ${dinheiro((Number(m.valor) - Number(m.casado)).toFixed(2))}</div>` : ''}</td>
<td>${cands ? situacao('atencao', 'Revisar') + cands : situacao('serio', 'Ninguém lançou')}</td>
<td>${Number(m.casado) > 0 ? '' : `<form method="post" action="/escritorio/banco/fora" class="d-flex gap-2"><input type="hidden" name="movimento" value="${esc(m.id)}"><input class="form-control form-control-sm" name="motivo" minlength="5" required placeholder="o que é?" aria-label="O que é esse dinheiro"><button class="btn btn-sm" type="submit">Não é de cliente</button></form>`}</td></tr>`;
  });
  return cartao('sobra', `Sobra no banco (${itens.length})`, itens.length ? tabela(['Dia', 'De quem', '<span class="d-block text-end">Valor</span>', 'O que fazer', ''], linhas) : '', 'Todo dinheiro que entrou tem lançamento.');
}
function bateu(itens) {
  const linhas = itens.map((b) => `<tr><td>${data(b.data)}</td><td>${esc(b.nome || '')}<div class="text-secondary">venda <span class="al-mono">${esc(b.venda || '')}</span> · ${esc(b.fonte_nome)}</div></td><td class="text-end">${dinheiro(b.valor)}</td><td class="text-secondary">${b.como === 'auto' ? 'Sozinho' : esc(b.quem)}</td>
<td><form method="post" action="/escritorio/banco/desfazer" class="d-flex gap-2"><input type="hidden" name="casamento" value="${esc(b.id)}"><input class="form-control form-control-sm" name="motivo" minlength="5" required placeholder="por quê?" aria-label="Por que desfazer"><button class="btn btn-sm" type="submit">Desfazer o par</button></form></td></tr>`);
  return cartao('bateu', `Bateu (${itens.length})`, itens.length ? tabela(['Dia', 'Cliente', '<span class="d-block text-end">Valor</span>', 'Quem conferiu', ''], linhas) : '', 'Ainda nada conferido.');
}
function envios({ ultimos, maquininha }, hoje) {
  const ate = ultimos.map((u) => `${esc(u.nome)}: ${u.ate ? 'até ' + data(u.ate) : 'nada ainda'}`).join(' · ');
  return `<div class="card mb-3" id="enviar"><div class="card-header"><h3 class="card-title">Trazer o banco</h3></div><div class="card-body">
<div class="text-secondary mb-3">${ate}</div>
<div class="row g-3">
<form class="col-md-6" method="post" action="/escritorio/banco/ofx" enctype="multipart/form-data"><label class="form-label" for="extrato">Extrato do Nubank (arquivo OFX)</label><div class="input-group"><input id="extrato" class="form-control" type="file" name="extrato" accept=".ofx" required><button class="btn btn-primary" type="submit">Enviar extrato</button></div><div class="form-hint">No app: saldo → Exportar Extrato → OFX.</div></form>
<form class="col-md-6" method="post" action="/escritorio/banco/maquininha"><label class="form-label" for="dia">Vendas da maquininha (PagBank)</label><div class="input-group"><input id="dia" class="form-control" type="date" name="dia" max="${esc(hoje)}" required><button class="btn" type="submit"${maquininha ? '' : ' disabled'}>Buscar o dia</button></div><div class="form-hint">${maquininha ? 'Os dados saem no dia seguinte.' : 'Falta o token da maquininha (PagBank EDI).'}</div></form>
</div></div></div>`;
}
function caixa({ meses, depositos }, hoje) {
  const lista = meses.map((m) => `<tr><td>${mesPorExtenso(m.mes)}</td><td>${m.qt} depósito(s)</td><td class="text-end">${dinheiro(m.total)}</td><td>${m.conferido_por && m.total_conferido === m.total ? situacao('bom', 'Conferido') + ` <span class="text-secondary">${esc(m.conferido_por)}</span>` : (m.conferido_por ? situacao('atencao', 'Mudou depois') + ' ' : '') + botao('mes', { mes: m.mes + '-01' }, 'Mês conferido')}</td></tr>`);
  const deps = depositos.map((d) => `<li>${data(d.data)} · ${dinheiro(d.valor)}${d.nota ? ' · ' + esc(d.nota) : ''}</li>`).join('');
  return `<div class="card mb-3" id="caixa"><div class="card-header"><h3 class="card-title">Depósitos na Caixa</h3></div><div class="card-body">
<form method="post" action="/escritorio/banco/deposito" enctype="multipart/form-data" class="row g-2 align-items-end">
<div class="col-md-2"><label class="form-label" for="ddata">Dia</label><input id="ddata" class="form-control" type="date" name="data" max="${esc(hoje)}" required></div>
<div class="col-md-2"><label class="form-label" for="dvalor">Valor</label><input id="dvalor" class="form-control al-mono" name="valor" inputmode="decimal" placeholder="0,00" required></div>
<div class="col-md-4"><label class="form-label" for="dfoto">Foto do comprovante</label><input id="dfoto" class="form-control" type="file" name="foto" accept="image/*,application/pdf" required></div>
<div class="col-md-2"><label class="form-label" for="dnota">Anotação</label><input id="dnota" class="form-control" name="nota"></div>
<div class="col-md-2"><button class="btn btn-primary w-100" type="submit">Lançar depósito</button></div></form>
${deps ? `<ul class="mt-3 mb-0">${deps}</ul>` : ''}</div>${lista.length ? tabela(['Mês', 'Quantos', '<span class="d-block text-end">Total</span>', 'Conferência do mês'], lista) : ''}</div>`;
}
function banco(d) {
  const { falta: f = [], sobra: s = [], bateu: b = [], aConferir = [], meses = [], depositos = [], ultimos = [], maquininha = false, hoje = '', erro = '', recado = '', atualizadoEm = '' } = d;
  const resumo = [['falta', 'Falta no banco', f.length, 'red'], ['sobra', 'Sobra no banco', s.length, 'orange'], ['bateu', 'Bateu', b.length, 'green']]
    .map(([id, t, n, cor]) => `<a class="btn" href="#${id}">${t} <span class="badge bg-${n ? cor : 'secondary'}-lt ms-2">${n}</span></a>`).join(' ');
  return moldura('Conferência do banco', f.length ? `${f.length} sem aparecer no banco` : 'Nada faltando', `${aviso(erro)}${recado ? `<div class="alert alert-success" role="status">${esc(recado)}</div>` : ''}
<div class="d-flex flex-wrap gap-2 mb-3">${resumo}<a class="btn ms-auto" href="/escritorio">Voltar ao painel</a></div>${falta(f, aConferir)}${sobra(s)}${envios({ ultimos, maquininha }, hoje)}${caixa({ meses, depositos }, hoje)}${bateu(b)}`, atualizadoEm);
}
module.exports = { banco };

},
"escritorio/molde.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const { arvore } = require('./menu');
const { esc } = require('../visual/pagina');
const CSS = `<style id="al-molde-css">
body{margin:0!important}
#al-menu{position:fixed;left:0;top:0;bottom:0;width:236px;background:#0d1b40;color:#fff;overflow:auto;font:14px/1.35 "IBM Plex Sans",system-ui,"Segoe UI",sans-serif;z-index:50;display:flex;flex-direction:column}
#al-menu a{color:#c3cbe3;text-decoration:none;display:block;padding:6px 18px 6px 26px;border-left:3px solid transparent}
#al-menu a:hover{background:#17285f;color:#fff}
#al-menu a.ativa{background:#17285f;color:#fff;border-left-color:#f2b705;font-weight:600}
#al-menu .embreve{display:block;padding:6px 18px 6px 26px;color:#6f7aa0;cursor:default}#al-menu .embreve small{font-size:10px;text-transform:uppercase;letter-spacing:.05em;margin-left:4px;color:#f2b705;opacity:.7}
#al-menu .grupo{padding:14px 18px 4px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#f2b705}
#al-menu .marca{padding:16px 18px 6px;font-size:17px;font-weight:700}
#al-menu .modo{margin:6px 14px 4px;padding:6px 10px;border-radius:8px;font-weight:700;font-size:13px;text-align:center}
#al-menu .modo.treino{background:#f2b705;color:#0d1b40}
#al-menu .modo.valendo{background:#0a6b0a;color:#fff}
#al-menu .rodape{margin-top:auto;padding:12px 18px;border-top:1px solid #17285f;font-size:13px;color:#c3cbe3}
#al-menu .rodape a{display:inline;padding:0;border:0;color:#f2b705}
#al-faixa{position:fixed;top:0;left:236px;right:0;height:26px;z-index:40;text-align:center;font:700 13px/26px "IBM Plex Sans",system-ui,sans-serif;letter-spacing:.04em}
#al-faixa.treino{background:#f2b705;color:#0d1b40}
#al-corpo{margin-left:236px;padding-top:26px}
@media print{#al-menu,#al-faixa{display:none}#al-corpo{margin:0;padding:0}}
</style>`;
function menuHtml(rota, modo, usuario) {
  let atual = String(rota || '').split('?')[0]; if (atual.startsWith('/pessoa')) atual = '/cliente';
  const arv = arvore(), itens = arv.flatMap((g) => (g.rota ? [g] : g.filhos));
  const casa = (i) => (i.rota.includes('?') ? i.rota === rota : i.rota === atual || atual.startsWith(i.rota + '/'));
  const melhor = itens.filter(casa).sort((x, y) => y.rota.length - x.rota.length)[0];
  const link = (i) => i.emBreve ? `<span class="embreve">${esc(i.rotulo)} <small>em breve</small></span>` : `<a href="${esc(i.rota)}"${i === melhor ? ' class="ativa"' : ''}>${esc(i.rotulo)}</a>`;
  const partes = arv.map((g) => (g.rota ? `<div class="grupo">${link(g)}</div>` : `<div class="grupo">${esc(g.rotulo)}</div>${g.filhos.map(link).join('')}`));
  const etiqueta = modo === 'treino' ? '' : '<div class="modo valendo">VALENDO</div>';
  return `<nav id="al-menu"><div class="marca">Aliança</div>${etiqueta}${partes.join('')}`
    + `<div class="rodape">${esc(usuario ? usuario.nome : '')}<br><a href="/ajustes">Ajustes</a> · <a href="/sair">Sair</a></div></nav>`
    + (modo === 'treino' ? '<div id="al-faixa" class="treino">TREINO — cópia para testar. Nada aqui vai para o sistema valendo.</div>' : '');
}
function molde(html, { rota, modo, usuario }) {
  if (!/<body[^>]*>/i.test(html) || html.includes('id="al-menu"')) return html;
  return html.replace(/<\/head>/i, CSS + '</head>').replace(/<body([^>]*)>/i, (m) => m + menuHtml(rota, modo, usuario) + '<div id="al-corpo">').replace(/<\/body>/i, '</div></body>');
}
function capturar(res, fn) {
  const escreve = res.writeHead.bind(res), termina = res.end.bind(res), escrever = res.write.bind(res);
  let cab = null, codigo = 200, ehHtml = false; const pedacos = [];
  res.writeHead = (c, a, b) => {
    codigo = c; const h = typeof a === 'object' && a ? a : b || {};
    cab = Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), v]));
    ehHtml = /text\/html/i.test(String(cab['content-type'] || ''));
    if (!ehHtml) escreve(c, h);
    return res;
  };
  res.write = (c) => { if (!ehHtml) return escrever(c); pedacos.push(Buffer.from(c)); return true; };
  res.end = (c) => {
    if (!ehHtml) return c ? termina(c) : termina();
    if (c) pedacos.push(Buffer.from(c));
    const corpo = Buffer.from(fn(Buffer.concat(pedacos).toString('utf8')), 'utf8');
    delete cab['content-length']; escreve(codigo, { ...cab, 'content-length': corpo.length });
    return termina(corpo);
  };
}
module.exports = { molde, capturar };

},
"escritorio/menu.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const menus = require('../mapa-legado/menus.json');
const situacao = require('../mapa-legado/situacao.json').telas;
const ROTA_DE = {
  '/webforms/cadastro/pessoa/conPessoa.aspx': '/cliente',
  '/webforms/cadastro/atividade/atividade.aspx': '/cadastros?tipo=atividade',
  '/webforms/cadastro/rota/rota.aspx': '/cadastros?tipo=rota',
  '/webforms/cadastro/rota/cidade.aspx': '/cadastros?tipo=cidade',
  '/webforms/cadastro/rota/bairro.aspx': '/cadastros?tipo=bairro',
  '/webforms/cadastro/produto/produto.aspx': '/cadastros?tipo=produto',
  '/webforms/cadastro/conta/conta.aspx': '/cadastros?tipo=conta',
  '/webforms/Venda/conVenda.aspx': '/venda',
  '/webforms/conta/contaMovimento.aspx': '/caixa',
  '/webforms/titulos/RecebimentoSimples.aspx': '/receber',
  '/webforms/titulos/ConfirmaRecebimento.aspx': '/confirma',
  '/webforms/titulos/titulo.aspx': '/contas',
  '/webforms/titulos/controleDuplicata.aspx': '/duplicatas',
  '/webforms/cobranca/ClientesSemCompra.aspx': '/sem-compra',
  '/webforms/relatorios/relatorioCobranca.aspx': '/cobranca',
  '/webforms/relatorios/relatorioVendaPeriodo.aspx': '/venda-periodo',
  '/webforms/relatorios/relatorioRecebimento.aspx': '/recebimento',
  '/webforms/relatorios/relatorioRemonte.aspx': '/remonte',
  '/webforms/relatorios/relatorioRecebimentoEmissao.aspx': '/recebimento-emissao',
  '/webforms/relatorios/ConferePagamento.aspx': '/confere-pagamento',
};
const ESCRITORIO = { rotulo: 'Escritório', filhos: [
  { rotulo: 'Lançar venda', rota: '/venda/nova' },
  { rotulo: 'Conferência da manhã', rota: '/escritorio' },
  { rotulo: 'Caixa do dia', rota: '/caixa-do-dia' },
  { rotulo: 'Alertas', rota: '/alertas' },
  { rotulo: 'Conferência do banco', rota: '/escritorio/banco' },
  { rotulo: 'Conferência dos números', rota: '/conferencia' },
] };
const EM_BREVE = new Set([]);
function arvore() {
  const grupos = [];
  for (const g of menus.arvore) {
    const itens = (g.filhos || []).filter((f) => f.caminho && situacao[f.caminho] && situacao[f.caminho].uso === 'usa' && ROTA_DE[f.caminho])
      .map((f) => ({ rotulo: f.rotulo, rota: ROTA_DE[f.caminho], emBreve: EM_BREVE.has(ROTA_DE[f.caminho]) }));
    if (g.caminho && situacao[g.caminho] && situacao[g.caminho].uso === 'usa' && ROTA_DE[g.caminho]) grupos.push({ rotulo: g.rotulo, rota: ROTA_DE[g.caminho], filhos: [] });
    else if (itens.length) grupos.push({ rotulo: g.rotulo, filhos: itens });
  }
  grupos.push(ESCRITORIO);
  return grupos;
}
module.exports = { arvore, ROTA_DE, EM_BREVE };

},
"mapa-legado/menus.json": function (module, exports, require, __dirname, __filename, Buffer, process) {
module.exports = {"arvore":[{"rotulo":"Cadastros","filhos":[{"rotulo":"Pessoa","caminho":"/webforms/cadastro/pessoa/conPessoa.aspx"},{"rotulo":"Atividade","caminho":"/webforms/cadastro/atividade/atividade.aspx"},{"rotulo":"Rota","caminho":"/webforms/cadastro/rota/rota.aspx"},{"rotulo":"Cidade","caminho":"/webforms/cadastro/rota/cidade.aspx"},{"rotulo":"Bairro","caminho":"/webforms/cadastro/rota/bairro.aspx"},{"rotulo":"Produto","caminho":"/webforms/cadastro/produto/produto.aspx"},{"rotulo":"Contas/Caixas","caminho":"/webforms/cadastro/conta/conta.aspx"}]},{"rotulo":"Venda","caminho":"/webforms/Venda/conVenda.aspx","filhos":[]},{"rotulo":"Financeiro","filhos":[{"rotulo":"Mov. Conta/Caixa","caminho":"/webforms/conta/contaMovimento.aspx"},{"rotulo":"Recebimento","caminho":"/webforms/titulos/RecebimentoSimples.aspx"},{"rotulo":"Confirma Recebimento","caminho":"/webforms/titulos/ConfirmaRecebimento.aspx"},{"rotulo":"Contas à Pagar/Receber","caminho":"/webforms/titulos/titulo.aspx"},{"rotulo":"Duplicatas","caminho":"/webforms/titulos/controleDuplicata.aspx"},{"rotulo":"Clientes Sem Compra","caminho":"/webforms/cobranca/ClientesSemCompra.aspx"}]},{"rotulo":"Relatórios","filhos":[{"rotulo":"Cobrança","caminho":"/webforms/relatorios/relatorioCobranca.aspx"},{"rotulo":"Vendas por Período","caminho":"/webforms/relatorios/relatorioVendaPeriodo.aspx"},{"rotulo":"Recebimento por Período","caminho":"/webforms/relatorios/relatorioRecebimento.aspx"},{"rotulo":"Relatório de Remonte","caminho":"/webforms/relatorios/relatorioRemonte.aspx"},{"rotulo":"Recebimento x Emissão","caminho":"/webforms/relatorios/relatorioRecebimentoEmissao.aspx"},{"rotulo":"Conferência de Pagamento","caminho":"/webforms/relatorios/ConferePagamento.aspx"}]}]};
},
"mapa-legado/situacao.json": function (module, exports, require, __dirname, __filename, Buffer, process) {
module.exports = {"telas":{"/webforms/cadastro/pessoa/conPessoa.aspx":{"uso":"usa"},"/webforms/cadastro/atividade/atividade.aspx":{"uso":"usa"},"/webforms/cadastro/rota/rota.aspx":{"uso":"usa"},"/webforms/cadastro/rota/cidade.aspx":{"uso":"usa"},"/webforms/cadastro/rota/bairro.aspx":{"uso":"usa"},"/webforms/cadastro/produto/produto.aspx":{"uso":"usa"},"/webforms/cadastro/conta/conta.aspx":{"uso":"usa"},"/webforms/Venda/conVenda.aspx":{"uso":"usa"},"/webforms/conta/contaMovimento.aspx":{"uso":"usa"},"/webforms/titulos/RecebimentoSimples.aspx":{"uso":"usa"},"/webforms/titulos/ConfirmaRecebimento.aspx":{"uso":"usa"},"/webforms/titulos/titulo.aspx":{"uso":"usa"},"/webforms/titulos/controleDuplicata.aspx":{"uso":"usa"},"/webforms/cobranca/ClientesSemCompra.aspx":{"uso":"usa"},"/webforms/relatorios/relatorioCobranca.aspx":{"uso":"usa"},"/webforms/relatorios/relatorioVendaPeriodo.aspx":{"uso":"usa"},"/webforms/relatorios/relatorioRecebimento.aspx":{"uso":"usa"},"/webforms/relatorios/relatorioRemonte.aspx":{"uso":"usa"},"/webforms/relatorios/relatorioRecebimentoEmissao.aspx":{"uso":"usa"},"/webforms/relatorios/ConferePagamento.aspx":{"uso":"usa"}}};
},
"escritorio/treino.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
module.exports = { TREINO: '', BASE: '' };

},
"escritorio/duplicatas.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const crypto = require('crypto');
const { pagina, esc, situacao } = require('../visual/pagina');
const { comando, explicarErro } = require('../nucleo/lib/comando');
const SQL_LISTA = `
  with base as (
    select l.numero, l.vendedor_codigo, l.emissao, d.venda_numero, d.data_entrega,
           max(case when d.numero is not null then l.numero end) over (partition by l.vendedor_codigo) as maior_usado
    from nucleo.duplicata_livre l left join nucleo.duplicata d on d.numero = l.numero)
  select b.numero::text, b.vendedor_codigo::text vendedor, coalesce(v.nome, '') nome, b.emissao::text, b.venda_numero::text venda, b.data_entrega::text entrega,
         case when b.venda_numero is not null then 'usada' when b.maior_usado > b.numero then 'pulada' else 'livre' end as estado
  from base b left join nucleo.vendedor v on v.codigo = b.vendedor_codigo
  where ($1::bigint is null or b.vendedor_codigo = $1) and ($2::bigint is null or b.numero = $2)
  order by b.vendedor_codigo, b.numero desc`;
const inteiro = (t) => (/^\d{1,12}$/.test(String(t || '')) ? Number(t) : null);
const data = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const ESTADO = { usada: ['bom', 'Usada'], livre: ['aberto', 'Livre'], pulada: ['critico', 'PULADA'] };
async function ler(db, q = {}) {
  const vendedor = inteiro(q.vendedor), numero = inteiro(q.numero);
  const linhas = (await db.query(SQL_LISTA, [vendedor, numero])).rows;
  const vendedores = (await db.query('select codigo::text, nome from nucleo.vendedor where ativo order by nome')).rows;
  const resumo = new Map();
  for (const l of linhas) {
    const r = resumo.get(l.vendedor) || { vendedor: l.vendedor, nome: l.nome, gerados: 0, usada: 0, livre: 0, pulada: 0 };
    r.gerados++; r[l.estado]++; resumo.set(l.vendedor, r);
  }
  let historico = null;
  if (numero) {
    try { historico = (await db.query('select numero::text venda, to_char(data_compra, \'DD/MM/YYYY\') data from legado.venda where duplicata = $1 order by numero limit 3', [numero])).rows; } catch (_) { historico = null; }
  }
  return { linhas, vendedores, resumo: [...resumo.values()], filtro: { vendedor, numero }, historico };
}
function tela({ linhas, vendedores, resumo, filtro, historico }, { aviso = null, chave = crypto.randomUUID(), hoje = '' } = {}) {
  const opcoes = (sel) => '<option value="">Todos</option>' + vendedores.map((v) => `<option value="${esc(v.codigo)}"${String(sel) === v.codigo ? ' selected' : ''}>${esc(v.nome)}</option>`).join('');
  const gerar = `<form method="post" action="/duplicatas/gerar" class="row g-2 align-items-end"><input type="hidden" name="chave" value="${esc(chave)}">
    <div class="col-auto"><label class="form-label">Vendedor</label><select class="form-select" name="vendedor" required>${vendedores.map((v) => `<option value="${esc(v.codigo)}">${esc(v.nome)}</option>`).join('')}</select></div>
    <div class="col-auto"><label class="form-label">Data da entrega do bloco</label><input class="form-control" type="date" name="data" value="${esc(hoje)}" max="${esc(hoje)}" required></div>
    <div class="col-auto"><label class="form-label">Quantidade (1 a 500)</label><input class="form-control" type="number" name="quantidade" min="1" max="500" value="50" required></div>
    <div class="col-auto"><button class="btn btn-primary" type="submit">Gerar bloco</button></div></form>`;
  const cartoes = resumo.length ? resumo.map((r) => `<tr><td><a href="/duplicatas?vendedor=${esc(r.vendedor)}">${esc(r.nome)}</a></td><td class="text-end">${r.gerados}</td><td class="text-end">${r.usada}</td><td class="text-end">${r.livre}</td>`
    + `<td class="text-end">${r.pulada ? situacao('critico', r.pulada + ' pulada' + (r.pulada > 1 ? 's' : '')) : '0'}</td></tr>`).join('')
    : '<tr><td colspan="5" class="text-secondary">Nenhum bloco gerado ainda.</td></tr>';
  const corpoLista = linhas.length ? linhas.slice(0, 300).map((l) => {
    const [tipo, palavra] = ESTADO[l.estado];
    return `<tr${l.estado === 'pulada' ? ' style="background:#fdeaea"' : ''}><td><b>${esc(l.numero)}</b></td><td>${esc(l.nome)}</td><td>${data(l.emissao)}</td><td>${situacao(tipo, palavra)}</td>`
      + `<td>${l.venda ? `<a href="/receber?venda=${esc(l.venda)}">venda ${esc(l.venda)}</a>` : ''}</td><td>${data(l.entrega)}</td></tr>`;
  }).join('') : '<tr><td colspan="6" class="text-secondary">Nada com esse filtro.</td></tr>';
  const nota = filtro.numero && historico && historico.length ? `<div class="alert alert-info">Número ${esc(filtro.numero)} já foi usado na venda ${historico.map((h) => esc(h.venda) + ' (' + esc(h.data) + ')').join(', ')} (antes da virada).</div>` : '';
  return pagina({ titulo: 'Duplicatas', tipo: 'painel', corpo: `<div class="page-body"><div class="container-xl">
    <h2 class="mb-3">Duplicatas</h2>${aviso ? `<div class="alert alert-${aviso.ok ? 'success' : 'danger'}">${esc(aviso.texto)}</div>` : ''}
    <div class="card mb-3"><div class="card-header"><h3 class="card-title">Gerar bloco</h3></div><div class="card-body">${gerar}</div></div>
    <div class="card mb-3"><div class="card-header"><h3 class="card-title">Por vendedor</h3></div><div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr><th>Vendedor</th><th class="text-end">Geradas</th><th class="text-end">Usadas</th><th class="text-end">Livres</th><th class="text-end">Puladas</th></tr></thead><tbody>${cartoes}</tbody></table></div></div>
    <div class="card"><div class="card-header"><h3 class="card-title">Números</h3></div><div class="card-body">${nota}
      <form method="get" action="/duplicatas" class="row g-2 mb-3"><div class="col-auto"><select class="form-select" name="vendedor">${opcoes(filtro.vendedor)}</select></div>
      <div class="col-auto"><input class="form-control" name="numero" placeholder="Número" value="${esc(filtro.numero || '')}"></div><div class="col-auto"><button class="btn" type="submit">Ver</button></div></form></div>
      <div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr><th>Número</th><th>Vendedor</th><th>Gerada em</th><th>Situação</th><th>Venda</th><th>Entrega</th></tr></thead><tbody>${corpoLista}</tbody></table></div>
      ${linhas.length > 300 ? '<div class="card-footer text-secondary">Mostrando 300 de ' + linhas.length + '. Filtre por vendedor.</div>' : ''}</div></div></div>` });
}
async function gerar(db, usuario, f, { papelBanco = null } = {}) {
  const vendedor = inteiro(f.vendedor), qtd = inteiro(f.quantidade);
  if (!vendedor || !qtd || !/^\d{4}-\d{2}-\d{2}$/.test(String(f.data || ''))) return { ok: false, texto: 'Preencha vendedor, data e quantidade.' };
  try {
    const ids = await comando(db, { usuario: usuario.id, origem: 'tela', papel: papelBanco, motivo: 'bloco de duplicatas' },
      async (tx) => (await tx.query('select nucleo.gerar_duplicatas($1, $2::date, $3, $4) as ids', [vendedor, f.data, qtd, String(f.chave || crypto.randomUUID())])).rows[0].ids);
    const l = Array.isArray(ids) ? ids : String(ids).replace(/[{}]/g, '').split(',');
    return { ok: true, texto: `Bloco gerado: de ${l[0]} a ${l[l.length - 1]} (${l.length} números).` };
  } catch (e) { return { ok: false, texto: explicarErro(e) }; }
}
module.exports = { ler, tela, gerar, SQL_LISTA };

},
"escritorio/pessoa.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const { pagina, esc, situacao } = require('../visual/pagina');
const { comando, explicarErro } = require('../nucleo/lib/comando');
const CAMPOS = [
  { id: 'nome', rotulo: 'Nome', tipo: 'texto', grupo: 'Quem é', largura: 6, obrigatorio: true },
  { id: 'cpf', rotulo: 'CPF', tipo: 'cpf', grupo: 'Quem é', largura: 3 },
  { id: 'rg', rotulo: 'RG', tipo: 'texto', grupo: 'Quem é', largura: 3 },
  { id: 'nascimento', rotulo: 'Nascimento', tipo: 'data', grupo: 'Quem é', largura: 3 },
  { id: 'renda', rotulo: 'Renda', tipo: 'dinheiro', grupo: 'Quem é', largura: 3 },
  { id: 'situacao', rotulo: 'Situação', tipo: 'situacao', grupo: 'Quem é', largura: 3 },
  { id: 'rota_codigo', rotulo: 'Rota', tipo: 'rota', grupo: 'Quem é', largura: 3 },
  { id: 'celular', rotulo: 'Celular', tipo: 'texto', grupo: 'Telefones', largura: 3 },
  { id: 'celular2', rotulo: 'Celular 2', tipo: 'texto', grupo: 'Telefones', largura: 3 },
  { id: 'telefone', rotulo: 'Telefone', tipo: 'texto', grupo: 'Telefones', largura: 3 },
  { id: 'telefone2', rotulo: 'Telefone 2', tipo: 'texto', grupo: 'Telefones', largura: 3 },
  { id: 'endereco', rotulo: 'Rua', tipo: 'texto', grupo: 'Endereço', largura: 6 },
  { id: 'numero', rotulo: 'Número', tipo: 'texto', grupo: 'Endereço', largura: 2 },
  { id: 'complemento', rotulo: 'Complemento', tipo: 'texto', grupo: 'Endereço', largura: 4 },
  { id: 'bairro', rotulo: 'Bairro', tipo: 'texto', grupo: 'Endereço', largura: 4 },
  { id: 'cidade', rotulo: 'Cidade', tipo: 'texto', grupo: 'Endereço', largura: 4 },
  { id: 'estado', rotulo: 'UF', tipo: 'uf', grupo: 'Endereço', largura: 2 },
  { id: 'cep', rotulo: 'CEP', tipo: 'texto', grupo: 'Endereço', largura: 2 },
  { id: 'como_conheceu', rotulo: 'Como conheceu', tipo: 'texto', grupo: 'Outros', largura: 4 },
  { id: 'indicado_por', rotulo: 'Indicado por (código)', tipo: 'numero', grupo: 'Outros', largura: 3 },
  { id: 'observacao', rotulo: 'Observação', tipo: 'longo', grupo: 'Outros', largura: 12 },
];
const SOMENTE_DIGITOS = (t) => String(t || '').replace(/\D/g, '');
const data = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const NOMES_ROTA = (r) => 'Rota ' + r.numero;
async function apoio(db) {
  const rotas = (await db.query('select codigo::text, numero::text from nucleo.rota order by numero')).rows;
  const situacoes = (await db.query('select codigo, descricao from nucleo.situacao_pessoa order by descricao')).rows;
  return { rotas, situacoes };
}
async function buscar(db, { texto = '', campo = 'qualquer' } = {}) {
  const t = String(texto || '').trim();
  if (!t) return { linhas: [], texto: '', campo, vazio: true };
  const dig = SOMENTE_DIGITOS(t), like = '%' + t.replace(/[%_\\]/g, '\\$&') + '%';
  const nome = 'p.nome ilike $1', rua = "(coalesce(p.endereco,'') || ' ' || coalesce(p.bairro,'')) ilike $1";
  const cpf = dig.length >= 3 ? "p.cpf like $2 || '%'" : 'false';
  const fone = dig.length >= 4 ? "(regexp_replace(coalesce(p.telefone,'') || ' ' || coalesce(p.telefone2,'') || ' ' || coalesce(p.celular,'') || ' ' || coalesce(p.celular2,''), '\\D', '', 'g') like '%' || $2 || '%')" : 'false';
  const cod = dig && dig.length <= 9 ? 'p.codigo = $2::bigint' : 'false';
  const onde = { nome, cpf, telefone: fone, rua, codigo: cod }[campo] || `(${nome} or ${cpf} or ${fone} or ${rua} or ${cod})`;
  const linhas = (await db.query(`select p.codigo::text, p.nome, coalesce(p.endereco,'') endereco, coalesce(p.numero,'') numero, coalesce(p.bairro,'') bairro,
      coalesce(nullif(p.celular,''), nullif(p.telefone,''), '') fone, coalesce('Rota ' || r.numero, '') rota, p.situacao, coalesce(a.aberto, 0)::text aberto
    from nucleo.pessoa p left join nucleo.rota r on r.codigo = p.rota_codigo
    left join (select pessoa_codigo, sum(saldo) aberto from relatorio.saldo_venda where saldo > 0 group by 1) a on a.pessoa_codigo = p.codigo
    where p.anonimizado_em is null and $2::text is not null and $1::text is not null and ${onde} order by p.nome limit 51`, [like, dig || '0'])).rows;
  return { linhas, texto: t, campo, vazio: false };
}
async function ler(db, codigo) {
  const p = (await db.query('select p.*, p.nascimento::text as nascimento_txt from nucleo.pessoa p where p.codigo = $1', [codigo])).rows[0];
  if (!p) return null;
  p.nascimento = p.nascimento_txt;
  const venda = (await db.query(`select count(*)::int n, coalesce(sum(saldo) filter (where saldo > 0), 0)::text aberto from relatorio.saldo_venda where pessoa_codigo = $1`, [codigo])).rows[0];
  return { ...p, _vendas: venda };
}
function paraBanco(f) {
  const d = {}; const erros = [];
  for (const c of CAMPOS) {
    let v = String(f[c.id] ?? '').trim();
    if (c.tipo === 'situacao' && f[c.id] === undefined) continue;
    if (v === '') { if (c.obrigatorio) erros.push(c.rotulo + ' é obrigatório.'); d[c.id] = null; continue; }
    if (c.tipo === 'cpf') { v = SOMENTE_DIGITOS(v); if (!/^(\d{11}|\d{14})$/.test(v)) erros.push('CPF precisa ter 11 números (ou 14, para empresa).'); }
    else if (c.tipo === 'data') { if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) erros.push('Data de ' + c.rotulo.toLowerCase() + ' inválida.'); }
    else if (c.tipo === 'dinheiro') { v = v.replace(/\./g, '').replace(',', '.'); if (!/^\d+(\.\d{1,2})?$/.test(v)) erros.push('Renda: escreva assim 1.234,56'); }
    else if (c.tipo === 'uf') { v = v.toUpperCase(); if (!/^[A-Z]{2}$/.test(v)) erros.push('UF com 2 letras.'); }
    else if (c.tipo === 'rota' || c.tipo === 'numero') { if (!/^\d{1,12}$/.test(v)) erros.push(c.rotulo + ' inválido.'); else v = Number(v); }
    d[c.id] = v;
  }
  return { dados: d, erros };
}
async function salvar(db, usuario, f, { papelBanco = null } = {}) {
  const { dados, erros } = paraBanco(f);
  if (erros.length) return { ok: false, texto: erros[0] };
  const codigo = /^\d{1,12}$/.test(String(f.codigo || '')) ? Number(f.codigo) : null;
  try {
    const novo = await comando(db, { usuario: usuario.id, origem: 'tela', papel: papelBanco, motivo: codigo ? 'alterar cadastro' : 'novo cadastro' }, async (tx) => {
      if (codigo) { await tx.query('select nucleo.alterar_pessoa($1, $2::jsonb)', [codigo, JSON.stringify(dados)]); return codigo; }
      return Number((await tx.query('select nucleo.cadastrar_pessoa($1::jsonb) as c', [JSON.stringify(dados)])).rows[0].c);
    });
    return { ok: true, codigo: novo, texto: codigo ? 'Cadastro salvo.' : 'Pessoa cadastrada com o código ' + novo + '.' };
  } catch (e) { return { ok: false, texto: explicarErro(e) }; }
}
const miolo = (corpo) => pagina({ titulo: 'Pessoa', tipo: 'painel', corpo: `<div class="page-body"><div class="container-xl">${corpo}</div></div>` });
function telaBusca(r) {
  const campos = [['qualquer', 'Qualquer um'], ['nome', 'Nome'], ['cpf', 'CPF'], ['telefone', 'Telefone'], ['rua', 'Rua / bairro'], ['codigo', 'Código']];
  const form = `<form method="get" action="/pessoa" class="row g-2 mb-3"><div class="col-auto"><select class="form-select" name="campo">${campos.map(([v, t]) => `<option value="${v}"${r.campo === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="col"><input class="form-control" name="texto" value="${esc(r.texto)}" placeholder="Nome, CPF, telefone ou rua" autofocus></div>
    <div class="col-auto"><button class="btn btn-primary" type="submit">Pesquisar</button> <a class="btn" href="/pessoa/novo">Nova pessoa</a></div></form>`;
  const sit = (s) => situacao(s === 'ativo' ? 'bom' : 'aberto', s);
  const linhas = r.linhas.slice(0, 50).map((l) => `<tr><td><a href="/pessoa/ver?codigo=${esc(l.codigo)}">${esc(l.codigo)}</a></td><td>${esc(l.nome)}</td><td>${esc(l.endereco)} ${esc(l.numero)}</td><td>${esc(l.bairro)}</td><td>${esc(l.fone)}</td><td>${esc(l.rota)}</td><td>${sit(l.situacao)}</td>`
    + `<td class="text-end">${Number(l.aberto) > 0 ? 'R$ ' + Number(l.aberto).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : ''}</td><td><a class="btn btn-sm" href="/ficha?pessoa=${esc(l.codigo)}&amp;caixas=1&amp;naoQuitadas=on">Vendas</a> <a class="btn btn-sm" href="/venda/nova?pessoa=${esc(l.codigo)}">Vender</a></td></tr>`).join('');
  const lista = r.vazio ? '<div class="card-body text-secondary">Escreva um nome, CPF, telefone ou rua e pesquise.</div>'
    : r.linhas.length ? `<div class="table-responsive"><table class="table table-vcenter card-table"><thead><tr><th>Código</th><th>Nome</th><th>Endereço</th><th>Bairro</th><th>Telefone</th><th>Rota</th><th>Situação</th><th class="text-end">Em aberto</th><th></th></tr></thead><tbody>${linhas}</tbody></table></div>${r.linhas.length > 50 ? '<div class="card-footer text-secondary">Mais de 50: escreva mais letras para afunilar.</div>' : ''}`
    : '<div class="card-body text-secondary">Ninguém encontrado.</div>';
  return miolo(`<h2 class="mb-3">Pessoa</h2><div class="card"><div class="card-body pb-0">${form}</div>${lista}</div>`);
}
function telaCadastro({ pessoa = null, valores = null, apoio: a, aviso = null, podeSituacao = false }) {
  const v = (id) => esc(valores ? valores[id] : pessoa ? pessoa[id] : '');
  const campo = (c) => {
    let ent;
    if (c.tipo === 'longo') ent = `<textarea class="form-control" name="${c.id}" rows="3">${v(c.id)}</textarea>`;
    else if (c.tipo === 'rota') ent = `<select class="form-select" name="${c.id}"><option value="">—</option>${a.rotas.map((r) => `<option value="${esc(r.codigo)}"${String(valores ? valores[c.id] : pessoa ? pessoa[c.id] : '') === r.codigo ? ' selected' : ''}>${esc(NOMES_ROTA(r))}</option>`).join('')}</select>`;
    else if (c.tipo === 'situacao') ent = `<select class="form-select" name="${podeSituacao ? c.id : ''}"${podeSituacao ? '' : ' disabled title="Só o Gestor muda a situação"'}>${a.situacoes.map((s) => `<option value="${esc(s.codigo)}"${(valores ? valores[c.id] : pessoa ? pessoa[c.id] : 'ativo') === s.codigo ? ' selected' : ''}>${esc(s.descricao)}</option>`).join('')}</select>`;
    else ent = `<input class="form-control" name="${c.id}" value="${c.tipo === 'data' && pessoa && !valores ? v(c.id).slice(0, 10) : v(c.id)}"${c.tipo === 'data' ? ' type="date"' : ''}${c.obrigatorio ? ' required' : ''}${c.tipo === 'uf' ? ' maxlength="2"' : ''}>`;
    return `<div class="col-md-${c.largura} mb-3"><label class="form-label">${esc(c.rotulo)}</label>${ent}</div>`;
  };
  const grupos = [...new Set(CAMPOS.map((c) => c.grupo))].map((g) => `<div class="card mb-3"><div class="card-header"><h3 class="card-title">${esc(g)}</h3></div><div class="card-body"><div class="row">${CAMPOS.filter((c) => c.grupo === g).map(campo).join('')}</div></div></div>`).join('');
  const topo = pessoa ? `<h2 class="mb-1">${esc(pessoa.nome)}</h2><div class="text-secondary mb-3">Código ${esc(pessoa.codigo)} · ${pessoa._vendas.n} venda(s)${Number(pessoa._vendas.aberto) > 0 ? ' · em aberto R$ ' + Number(pessoa._vendas.aberto).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : ''}</div>` : '<h2 class="mb-3">Nova pessoa</h2>';
  const botoes = `<button class="btn btn-primary" type="submit">Salvar</button> <a class="btn" href="/pessoa">Voltar</a>`
    + (pessoa ? ` <a class="btn" href="/ficha?pessoa=${esc(pessoa.codigo)}&amp;caixas=1&amp;naoQuitadas=on">Ver vendas</a> <a class="btn" href="/receber?cliente=${esc(pessoa.codigo)}">Receber</a> <a class="btn" href="/venda/nova?pessoa=${esc(pessoa.codigo)}">Nova venda</a>` : '');
  return miolo(`${topo}${aviso ? `<div class="alert alert-${aviso.ok ? 'success' : 'danger'}">${esc(aviso.texto)}</div>` : ''}<form method="post" action="/pessoa/salvar"><input type="hidden" name="codigo" value="${pessoa ? esc(pessoa.codigo) : ''}">${grupos}<div class="mb-4">${botoes}</div></form>`);
}
module.exports = { CAMPOS, apoio, buscar, ler, salvar, paraBanco, telaBusca, telaCadastro };

},
"escritorio/venda.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const crypto = require('crypto');
const { pagina, esc, dinheiro } = require('../visual/pagina');
const { gravar } = require('../venda/nucleo');
const { explicarErro } = require('../nucleo/lib/comando');
const CONDICOES = [['1', '1x'], ['2', '2x'], ['3', '3x'], ['4', 'À vista']];
const FORMAS = [['1', 'Promissória'], ['0', 'Dinheiro à vista'], ['2', 'Cartão'], ['3', 'Dinheiro e promissória'], ['4', 'Dinheiro e cartão']];
const data = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const centavos = (t) => { const s = String(t ?? '').trim().replace(/\./g, '').replace(',', '.'); return /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : null; };
const inteiro = (t) => (/^\d{1,12}$/.test(String(t || '')) ? Number(t) : null);
const brl = (c) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
async function dados(db, codigoPessoa) {
  const um = async (q, p) => (await db.query(q, p)).rows[0];
  const pessoa = await um('select p.codigo::text, p.nome, coalesce(p.endereco,\'\') endereco, coalesce(p.numero,\'\') numero, coalesce(p.bairro,\'\') bairro, p.rota_codigo::text rota from nucleo.pessoa p where p.codigo = $1 and p.ativo', [codigoPessoa]);
  const hoje = (await um('select nucleo.hoje_br()::text d')).d;
  const vendedores = (await db.query('select codigo::text, nome from nucleo.vendedor where ativo order by nome')).rows;
  const produtos = (await db.query('select codigo::text, descricao, preco::text from relatorio.produto_a_venda order by preco, descricao')).rows;
  const livres = (await db.query(`select l.numero::text, l.vendedor_codigo::text vendedor from nucleo.duplicata_livre l
    where not exists (select 1 from nucleo.duplicata d where d.numero = l.numero) order by l.numero limit 600`)).rows;
  return { pessoa, hoje, vendedores, produtos, livres };
}
const miolo = (corpo) => pagina({ titulo: 'Lançar venda', tipo: 'painel', corpo: `<div class="page-body"><div class="container-xl">${corpo}</div></div>` });
function telaEscolher(achados) {
  const linhas = achados.linhas.slice(0, 50).map((l) => `<tr><td>${esc(l.codigo)}</td><td>${esc(l.nome)}</td><td>${esc(l.endereco)} ${esc(l.numero)}</td><td>${esc(l.bairro)}</td><td>${esc(l.fone)}</td><td><a class="btn btn-sm btn-primary" href="/venda/nova?pessoa=${esc(l.codigo)}">Vender</a></td></tr>`).join('');
  return miolo(`<h2 class="mb-3">Lançar venda</h2><div class="card"><div class="card-body pb-0"><form method="get" action="/venda/nova" class="row g-2 mb-3"><div class="col"><input class="form-control" name="texto" value="${esc(achados.texto)}" placeholder="Cliente: nome, CPF, telefone ou rua" autofocus></div><div class="col-auto"><button class="btn btn-primary">Procurar</button> <a class="btn" href="/pessoa/novo">Nova pessoa</a></div></form></div>`
    + (achados.vazio ? '<div class="card-body text-secondary">Procure o cliente para lançar a venda.</div>' : achados.linhas.length ? `<div class="table-responsive"><table class="table card-table table-vcenter"><thead><tr><th>Código</th><th>Nome</th><th>Endereço</th><th>Bairro</th><th>Telefone</th><th></th></tr></thead><tbody>${linhas}</tbody></table></div>` : '<div class="card-body text-secondary">Ninguém encontrado.</div>') + '</div>');
}
function telaVenda(d, { valores = {}, aviso = null, chave = crypto.randomUUID() } = {}) {
  const v = (k, padrao = '') => esc(valores[k] ?? padrao);
  const sel = (nome, lista, atual, vazio) => `<select class="form-select" name="${nome}">${vazio ? `<option value="">${vazio}</option>` : ''}${lista.map(([val, txt]) => `<option value="${esc(val)}"${String(atual) === String(val) ? ' selected' : ''}>${esc(txt)}</option>`).join('')}</select>`;
  const p = d.pessoa;
  const prod = d.produtos.find((x) => x.codigo === valores.produto) || d.produtos[0];
  const nomeVend = Object.fromEntries(d.vendedores.map((x) => [x.codigo, x.nome]));
  const opDup = d.livres.map((l) => `<option value="${esc(l.numero)}" data-vendedor="${esc(l.vendedor)}"${String(valores.duplicata) === l.numero ? ' selected' : ''}>${esc(l.numero)} — ${esc(nomeVend[l.vendedor] || '')}</option>`).join('');
  const tabela = JSON.stringify(Object.fromEntries(d.produtos.map((x) => [x.codigo, x.preco])));
  return miolo(`<h2 class="mb-1">Lançar venda</h2><div class="text-secondary mb-3">${esc(p.nome)} · código ${esc(p.codigo)} · ${esc(p.endereco)} ${esc(p.numero)} ${esc(p.bairro)}</div>
    ${aviso ? `<div class="alert alert-${aviso.ok ? 'success' : 'danger'}">${esc(aviso.texto)}</div>` : ''}
    <form method="post" action="/venda/lancar"><input type="hidden" name="pessoa" value="${esc(p.codigo)}"><input type="hidden" name="chave" value="${esc(chave)}">
    <div class="card mb-3"><div class="card-body"><div class="row">
      <div class="col-md-3 mb-3"><label class="form-label">Vendedor</label>${sel('vendedor', d.vendedores.map((x) => [x.codigo, x.nome]), valores.vendedor, '— escolha —')}</div>
      <div class="col-md-3 mb-3"><label class="form-label">Data da venda</label><input class="form-control" type="date" name="data" value="${v('data', d.hoje)}" max="${esc(d.hoje)}" required></div>
      <div class="col-md-3 mb-3"><label class="form-label">Duplicata (livre do vendedor)</label><select class="form-select" name="duplicata" id="dup"><option value="">Sem duplicata</option>${opDup}</select></div>
      <div class="col-md-3 mb-3"><label class="form-label">Forma de pagamento</label>${sel('forma', FORMAS, valores.forma || '1')}</div>
      <div class="col-md-4 mb-3"><label class="form-label">Produto</label>${sel('produto', d.produtos.map((x) => [x.codigo, x.descricao]), prod && prod.codigo)}</div>
      <div class="col-md-2 mb-3"><label class="form-label">Quantidade</label><input class="form-control" name="quantidade" value="${v('quantidade', '1')}" required></div>
      <div class="col-md-3 mb-3"><label class="form-label">Preço (tabela ${prod ? 'R$ ' + esc(Number(prod.preco).toLocaleString('pt-BR', { minimumFractionDigits: 2 })) : ''})</label><input class="form-control" name="preco" id="preco" value="${v('preco', prod ? Number(prod.preco).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '')}" required></div>
      <div class="col-md-3 mb-3"><label class="form-label">Juros</label><input class="form-control" name="juros" value="${v('juros', '0,00')}"></div>
      <div class="col-md-3 mb-3"><label class="form-label">Condição</label>${sel('cond', CONDICOES, valores.cond || '2')}</div>
      <div class="col-md-3 mb-3"><label class="form-label">1º vencimento</label><input class="form-control" type="date" name="venc1" value="${v('venc1')}"></div>
      <div class="col-md-3 mb-3"><label class="form-label">Data marcada para visita</label><input class="form-control" type="date" name="visita" value="${v('visita')}"><div class="form-hint">Vazio = o 1º vencimento.</div></div>
    </div></div></div>
    <button class="btn btn-primary" type="submit">Lançar venda</button> <a class="btn" href="/venda/nova">Voltar</a></form>
    <script>(function(){var t=${tabela.replace(/</g, '\\u003c')},p=document.querySelector('select[name=produto]'),pr=document.getElementById('preco'),vd=document.querySelector('select[name=vendedor]'),d=document.getElementById('dup');
      p.addEventListener('change',function(){pr.value=Number(t[p.value]).toLocaleString('pt-BR',{minimumFractionDigits:2})});
      function f(){var s=vd.value,primeiro=null;[].forEach.call(d.options,function(o){if(!o.value)return;var ok=!s||o.dataset.vendedor===s;o.hidden=!ok;o.disabled=!ok;if(ok&&!primeiro)primeiro=o});if(d.selectedOptions[0]&&d.selectedOptions[0].disabled)d.value=''}
      vd.addEventListener('change',function(){f();var s=vd.value;var o=[].find.call(d.options,function(o){return o.value&&o.dataset.vendedor===s});d.value=o?o.value:''});f();})();</script>`);
}
function telaFeita({ numero, total, pessoa, vencimentos, duplicata }) {
  return miolo(`<h2 class="mb-3">Venda lançada</h2><div class="card mb-3"><div class="card-body">
    <p class="h3">Venda ${esc(numero)} · ${esc(pessoa.nome)}</p>
    <p>Valor ${dinheiro((total / 100).toFixed(2))}${vencimentos.length ? ' · vence ' + vencimentos.map(data).join(' e ') : ''}${duplicata ? ' · duplicata ' + esc(duplicata) : ''}</p></div></div>
    <a class="btn btn-primary" href="/receber?cliente=${esc(pessoa.codigo)}&amp;venda=${esc(numero)}">Receber / marcar</a> <a class="btn" href="/ficha?pessoa=${esc(pessoa.codigo)}&amp;caixas=1&amp;naoQuitadas=on">Ver vendas do cliente</a> <a class="btn" href="/venda/nova">Nova venda</a>`);
}
function comandoDe(f) {
  const q = centavos(f.quantidade), preco = centavos(f.preco), juros = centavos(f.juros || '0');
  if (!inteiro(f.pessoa) || !inteiro(f.vendedor) || !inteiro(f.produto)) return { erro: 'Escolha o vendedor e o produto.' };
  if (!q || q <= 0) return { erro: 'Quantidade inválida.' };
  if (!preco || preco <= 0) return { erro: 'Preço inválido. Escreva assim: 640,00' };
  if (juros == null) return { erro: 'Juros inválidos. Escreva assim: 0,00' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(f.data || ''))) return { erro: 'Data da venda inválida.' };
  const venc = /^\d{4}-\d{2}-\d{2}$/.test(String(f.venc1 || '')) ? f.venc1 : null;
  if (f.cond !== '4' && !venc) return { erro: 'Informe o 1º vencimento.' };
  const visita = /^\d{4}-\d{2}-\d{2}$/.test(String(f.visita || '')) ? f.visita : null;
  return { cmd: { acao: 'registrar_venda', pessoa: inteiro(f.pessoa), data: f.data, cond: Number(f.cond), forma: Number(f.forma), vendedor: inteiro(f.vendedor),
    itens: [{ produto: inteiro(f.produto), quantidade: q, valorUnitario: preco }], juros, vencimentos: venc ? [venc] : [], dataVisita: visita || venc, duplicata: inteiro(f.duplicata), local: null, id: String(f.chave || crypto.randomUUID()) },
    total: Math.round(q * preco / 100) + juros };
}
async function lancar(db, usuario, f, { papelBanco = null } = {}) {
  const c = comandoDe(f);
  if (c.erro) return { ok: false, texto: c.erro };
  try {
    const r = await gravar(db, { usuario: usuario.id, origem: 'tela', papel: papelBanco }, c.cmd);
    return { ok: true, numero: String(r.numero), total: c.total, vencimentos: c.cmd.vencimentos, duplicata: c.cmd.duplicata };
  } catch (e) { return { ok: false, texto: e.code === 'AL004' || e.code === 'AL005' ? e.message : explicarErro(e) }; }
}
module.exports = { dados, telaEscolher, telaVenda, telaFeita, lancar, comandoDe };

},
"venda/nucleo.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const { comando, explicarErro } = require('../nucleo/lib/comando');
const { registrarCopias } = require('./copias');
const COND = { 1: '1x', 2: '2x', 3: '3x', 4: 'a_vista' };
const FORMA = { 0: 'dinheiro_a_vista', 1: 'promissoria', 2: 'cartao', 3: 'dinheiro_e_promissoria', 4: 'dinheiro_e_cartao' };
const CONTA = { 1: 'caixa_dinheiro', 2: 'conta_pix_cartao' };
const PORTADOR = { 0: null, 1: 'ALIANCE', 2: 'ALIANÇA', 3: 'PORTADOR', 4: 'OUTROS' };
const n2 = (c) => (c / 100).toFixed(2);
const um = async (tx, sql, p) => (await tx.query(sql, p)).rows[0];
async function anexar(tx, tipo, duplicata, operacao, f) {
  const id = (await um(tx, 'select nucleo.anexar($1,$2,$3,$4,$5,$6,$7) as id', [tipo, duplicata, operacao, f.tipo, f.tamanho, f.sha256, f.caminho])).id;
  await registrarCopias(tx, id, f);
  return id;
}
const ACOES = {
  registrar_venda: async (tx, c) => {
    const v = await ACOES._venda(tx, c);
    if (c.foto && c.foto.caminho && c.duplicata) v.anexo = await anexar(tx, 'promissoria', c.duplicata, null, c.foto);
    else if (c.foto && c.foto.caminho) v.anexo = await anexar(tx, 'comprovante', null, (await um(tx, "select operacao_id from livro.lancamento where venda_numero = $1 and tipo = 'venda' order by id limit 1", [v.numero])).operacao_id, c.foto);
    return v;
  },
  _venda: (tx, c) => um(tx, 'select nucleo.registrar_venda($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,$14) as numero', [
    c.pessoa, c.data, COND[c.cond], FORMA[c.forma], c.vendedor, c.vencimentos[0] || null,
    JSON.stringify(c.itens.map((i) => ({ produto: i.produto, quantidade: n2(i.quantidade), valor_unitario: n2(i.valorUnitario) }))),
    n2(c.juros), c.duplicata, c.dataVisita || null, c.local ? c.local.lat : null, c.local ? c.local.lng : null, c.local ? c.local.precisao : null, c.id || null]),
  gerar_duplicatas: (tx, c) => um(tx, 'select nucleo.gerar_duplicatas($1,$2,$3,$4) as numeros', [c.vendedor, c.data, c.duplicatas.length, c.id || null]),
  vincular_duplicata: (tx, c) => um(tx, 'select nucleo.vincular_duplicata($1,$2) as numero', [c.duplicata, c.venda]),
  lancar_entrega: (tx, c) => um(tx, 'select nucleo.lancar_entrega($1,$2) as numero', [c.duplicata, c.dataEntrega]),
  anexar_promissoria: async (tx, c) => ({ id: await anexar(tx, 'promissoria', c.duplicata, null, c) }),
  anexar_comprovante: async (tx, c) => ({ id: await anexar(tx, c.tipoAnexo || 'despesa', null, c.operacao, c) }),
  mudar_estado_duplicata: (tx, c) => um(tx, 'select nucleo.mudar_estado_duplicata($1,$2,$3) as id', [c.duplicata, c.estado, c.motivo || null]),
  lancar_titulo: (tx, c) => um(tx, 'select nucleo.lancar_titulo($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) as ids', [
    c.tipo === 'P' ? 'pagar' : 'receber', c.pessoa, c.descricao || 'Conta', c.emissao, c.parcelas[0].vencimento, n2(c.parcelas.reduce((a, p) => a + p.valor, 0)), c.parcelas.length,
    c.periodoDias || 30, PORTADOR[c.portador] ?? null, c.notaFiscal, c.serie, c.observacao, c.classificacao || null, c.id || null]),
  pagar_titulo: (tx, c) => um(tx, 'select nucleo.pagar_titulo($1,$2,$3,$4,$5,$6,$7) as operacao', [c.titulo, n2(c.valorPago), c.data, CONTA[c.conta], n2(c.juros || 0), n2(c.desconto || 0), c.id || null]),
  confirmar_telefone: (tx, c) => um(tx, 'select nucleo.confirmar_telefone($1,$2) as id', [c.pessoa, c.telefone]),
  pedir_teste_telefone: (tx, c) => um(tx, 'select nucleo.pedir_teste_telefone($1) as id', [c.pessoa]),
  registrar_resultado_teste: (tx, c) => um(tx, 'select nucleo.registrar_resultado_teste($1,$2) as id', [c.teste, Boolean(c.entregue)]),
  liberar_sem_telefone: (tx, c) => um(tx, 'select nucleo.liberar_sem_telefone($1,$2) as id', [c.pessoa, c.motivo]),
  remarcar: async (tx, c) => {
    await tx.query("select nucleo.exigir_funcao('remarcar')");
    return um(tx, 'select recebimento.remarcar_venda($1,$2,$3,$4) as operacao', [c.venda, c.para, c.motivo || null, c.id || null]);
  },
  pedir_mudanca_cadastro: (tx, c) => um(tx, 'select nucleo.pedir_mudanca($1,$2,$3,$4) as id', [c.pessoa, c.campo, c.valorNovo, c.motivo || null]),
  decidir_mudanca: (tx, c) => um(tx, 'select nucleo.decidir_mudanca($1,$2,$3) as id', [c.pedido, c.aceito, c.motivo || null]),
  lancar_despesa: async (tx, c) => {
    const r = await um(tx, 'select nucleo.lancar_despesa($1,$2,$3,$4) as operacao', [c.tipo, n2(c.valor), c.data, c.id || null]);
    if (c.foto && c.foto.caminho) r.anexo = await anexar(tx, 'despesa', null, r.operacao, c.foto);
    return r;
  },
  fechar_caixa: (tx, c) => um(tx, 'select nucleo.fechar_caixa($1,$2,$3) as id', [c.data, c.contado == null ? null : n2(c.contado), c.id || null]),
  confirmar_caixa: (tx, c) => um(tx, 'select nucleo.confirmar_caixa($1) as id', [c.fechamento]),
  definir_chave: (tx, c) => um(tx, 'select nucleo.definir_chave($1,$2,$3) as id', [c.funcao, c.vendedor == null ? null : c.vendedor, c.ligada]),
  registrar_alerta: (tx, c) => um(tx, 'select nucleo.registrar_alerta($1,$2,$3) as id', [c.nivel, c.vendedor == null ? null : c.vendedor, c.texto]),
  baixar_pagamento: async (tx, c) => {
    await tx.query("select nucleo.exigir_funcao('receber')");
    const p = [c.venda, n2(c.valor), c.forma, CONTA[c.conta] || c.conta, c.data, c.proximaVisita || null, c.recibo || null, c.id || null, Boolean(c.confirmarRepetida), c.distanciaM == null ? null : c.distanciaM, true];
    if (c.cartaoFinal) p.push(c.cartaoFinal, c.foto.caminho);
    const r = await um(tx, 'select recebimento.baixar_pagamento(' + p.map((_, i) => '$' + (i + 1)).join(',') + ') as operacao', p);
    if (c.cartaoFinal) { if (!c.fotoJaAnexada) r.anexo = await anexar(tx, 'comprovante', null, r.operacao, c.foto); }
    else if (c.fotoComprovante && c.fotoComprovante.caminho) {
      r.anexo = await anexar(tx, 'comprovante', null, r.operacao, c.fotoComprovante);
      if ((await um(tx, "select to_regprocedure('recebimento.anexar_comprovante(bigint,bigint,text)') is not null as sim")).sim) await tx.query('select recebimento.anexar_comprovante(null, $1, $2)', [r.operacao, c.fotoComprovante.caminho]);
    }
    if (c.pagadorPix && (await um(tx, "select to_regprocedure('recebimento.informar_pagador_pix(bigint,text)') is not null as sim")).sim) await tx.query('select recebimento.informar_pagador_pix($1,$2)', [r.operacao, c.pagadorPix]);
    return r;
  },
  anexar_foto_venda: async (tx, c) => ({ id: await anexar(tx, 'comprovante', null, (await um(tx, "select operacao_id from livro.lancamento where venda_numero = $1 and tipo = 'venda' order by id limit 1", [c.venda])).operacao_id, c) }),
  pedir_cadastro: async (tx, c) => { const d = { ...c.dados }, f = c.fotos || {}; for (const [k, tipo, col] of [['documento', 'documento', 'documento_id'], ['comprovanteEndereco', 'comprovante_endereco', 'comprovante_endereco_id'], ['comprovanteRenda', 'comprovante_renda', 'comprovante_renda_id']]) if (f[k]) d[col] = await anexoPrivado(tx, tipo, f[k]); return um(tx, 'select nucleo.pedir_cadastro($1::jsonb, $2) as id', [JSON.stringify(d), c.id || null]); },
  pedir_correcao: (tx, c) => um(tx, 'select nucleo.pedir_correcao($1,$2,$3,$4) as id', [c.operacao, c.o, c.texto || null, c.chave || null]),
  decidir_correcao: (tx, c) => um(tx, 'select nucleo.decidir_correcao($1,$2,$3,$4) as id', [c.pedido, c.aceito, c.motivo, Boolean(c.diaFechadoOk)]),
  decidir_cadastro: (tx, c) => um(tx, 'select nucleo.decidir_cadastro($1,$2,$3,$4,$5) as pessoa', [c.pedido, c.aceito, c.rota ?? null, c.resposta || null, c.motivo || null]),
  enviar_recado: (tx, c) => um(tx, 'select recebimento.enviar_recado($1,$2,$3,$4) as id', [c.vendedor, c.tipo || 'aviso', c.texto, c.pessoa ?? null]),
  responder_recado: (tx, c) => um(tx, 'select recebimento.responder_recado($1,$2) as id', [c.recado, c.resposta]),
  assinar_vale: async (tx, c) => um(tx, 'select nucleo.assinar_vale($1,$2,$3,$4,$5,$6) as id', [n2(c.valor), c.data, c.texto, await assinatura(tx, c.assinatura), c.doCaixa !== false, c.id || null]),
  fechar_caixa_assinado: async (tx, c) => um(tx, 'select nucleo.fechar_caixa_assinado($1,$2,$3,$4,$5) as id', [c.data, c.contado == null ? null : n2(c.contado), c.texto, await assinatura(tx, c.assinatura), c.id || null]),
  corrigir_assinado: async (tx, c) => um(tx, 'select nucleo.corrigir_assinado($1,$2,$3,$4,$5,$6) as id', [c.documento, n2(c.valor), c.texto, await assinatura(tx, c.assinatura), c.motivo, c.id || null]),
};
const anexoPrivado = async (tx, tipo, f) => Number((await um(tx, 'select nucleo.anexar_privado($1, $2, $3, $4, $5) as id', [tipo, f.tipo || 'image/png', f.tamanho, f.sha256, f.caminho])).id);
async function assinatura(tx, f) {
  if (!f || !f.caminho) throw Object.assign(new Error('falta a assinatura'), { code: 'AL004' });
  return anexoPrivado(tx, 'assinatura', { ...f, tipo: 'image/png' });
}
async function gravar(db, ctx, cmd) {
  const f = ACOES[cmd.acao];
  if (!f) throw Object.assign(new Error('ação sem ligação com o núcleo: ' + cmd.acao), { code: 'AL004' });
  return comando(db, { origem: 'tela', ...ctx }, (tx) => f(tx, cmd));
}
const refazer = (db, ctx, cmd) => gravar(db, { ...ctx, sombra: true }, cmd);
async function tentar(db, ctx, cmd) {
  try { return { ok: true, resultado: await gravar(db, ctx, cmd) }; }
  catch (e) { return { ok: false, codigo: e.code || null, erros: [e.code === 'AL004' || e.code === 'AL005' ? e.message : explicarErro(e)] }; }
}
module.exports = { refazer, gravar, tentar, ACOES, COND, FORMA, CONTA, PORTADOR };

},
"venda/copias.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const fs = require('fs'), path = require('path');
const anexos = require('../nucleo/lib/anexos');
const base = () => process.env.ALIANCA_ANEXOS || path.join(__dirname, '..', '..', 'anexos-alianca');
const PASTAS = () => ({ pasta: base(), copia_b: process.env.ALIANCA_ANEXOS_B || base() + '-copia-b', copia_c: process.env.ALIANCA_ANEXOS_C || base() + '-copia-c' });
async function guardarEmTres(origem, { extensao } = {}) {
  const lugares = PASTAS(), saidas = {};
  for (const [lugar, pasta] of Object.entries(lugares)) saidas[lugar] = await anexos.guardar(origem, { extensao, pasta });
  const a = saidas.pasta;
  if (saidas.copia_b.sha256 !== a.sha256 || saidas.copia_c.sha256 !== a.sha256) throw new Error('as cópias da foto não batem');
  return a;
}
async function registrarCopias(tx, anexoId, a) {
  const feitas = [];
  for (const [lugar, pasta] of Object.entries(PASTAS())) {
    let ok = false; try { ok = anexos.conferir(a.caminho, pasta); } catch (e) {  }
    if (!ok) continue;
    await tx.query('select nucleo.registrar_copia($1,$2,$3)', [anexoId, lugar, a.sha256]); feitas.push(lugar);
  }
  return feitas;
}
async function conferirTodas(db) {
  const { rows } = await db.query('select id, caminho from nucleo.anexo order by id'), faltando = [];
  for (const r of rows) {
    const ruins = Object.entries(PASTAS()).filter(([, pasta]) => !anexos.conferir(r.caminho, pasta)).map(([l]) => l);
    if (ruins.length) faltando.push({ anexo: Number(r.id), lugares: ruins });
  }
  return { total: rows.length, faltando };
}
module.exports = { guardarEmTres, registrarCopias, conferirTodas, PASTAS };

},
"escritorio/contas.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const crypto = require('crypto');
const { pagina, esc, situacao, dinheiro } = require('../visual/pagina');
const { comando, explicarErro } = require('../nucleo/lib/comando');
const SITUACAO = { vencida: ['critico', 'Vencida'], vence_hoje: ['serio', 'Vence hoje'], a_vencer: ['aberto', 'A vencer'], paga: ['bom', 'Paga'], cancelada: ['aberto', 'Cancelada'] };
const FORMAS = [['pix', 'Pix'], ['dinheiro', 'Dinheiro'], ['cartao_debito', 'Cartão Débito'], ['cartao_credito', 'Cartão Crédito'], ['vale_alimentacao', 'Vale Alimentação']];
const PORTADORES = ['ALIANÇA', 'ALIANCE', 'PORTADOR', 'OUTROS'];
const FILTRO_SITUACAO = { abertas: ['vencida', 'vence_hoje', 'a_vencer'], vencidas: ['vencida'], pagas: ['paga'], todas: ['vencida', 'vence_hoje', 'a_vencer', 'paga', 'cancelada'] };
const dia = (t) => (/^\d{4}-\d{2}-\d{2}$/.test(String(t || '')) ? t : null);
const data = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const reais = (t) => { const s = String(t ?? '').trim().replace(/\./g, '').replace(',', '.'); return /^\d{1,9}(\.\d{1,2})?$/.test(s) && Number(s) > 0 ? Number(s).toFixed(2) : null; };
function lerFiltro(q) {
  const sit = FILTRO_SITUACAO[q.situacao] ? q.situacao : 'abertas';
  return { tipo: ['pagar', 'receber'].includes(q.tipo) ? q.tipo : '', situacao: sit, de: dia(q.de), ate: dia(q.ate), texto: String(q.texto || '').trim().slice(0, 80) };
}
async function ler(db, f) {
  const linhas = (await db.query(`select e.titulo_id::text id, e.tipo, e.descricao, coalesce(e.pessoa_nome, '') pessoa, e.vencimento::text, e.valor::text, e.pago::text, e.saldo::text, e.situacao,
      e.do_sistema_antigo, coalesce(t.parcela, '') parcela, coalesce(t.nota_fiscal, '') nota
    from contas.em_aberto e join nucleo.titulo t on t.id = e.titulo_id
    where e.situacao = any($1) and ($2 = '' or e.tipo = $2) and ($3::date is null or e.vencimento >= $3) and ($4::date is null or e.vencimento <= $4)
      and ($5 = '' or e.descricao ilike '%' || $5 || '%' or coalesce(e.pessoa_nome, '') ilike '%' || $5 || '%' or coalesce(t.nota_fiscal, '') ilike '%' || $5 || '%')
    order by e.vencimento, e.titulo_id limit 301`, [FILTRO_SITUACAO[f.situacao], f.tipo, f.de, f.ate, f.texto.replace(/[%_\\]/g, '\\$&')])).rows;
  const soma = (tipo) => linhas.filter((l) => l.tipo === tipo).reduce((s, l) => s + Math.round(Number(l.saldo) * 100), 0);
  const hoje = (await db.query('select nucleo.hoje_br()::text d')).rows[0].d;
  return { linhas: linhas.slice(0, 300), mais: linhas.length > 300, totalPagar: (soma('pagar') / 100).toFixed(2), totalReceber: (soma('receber') / 100).toFixed(2), hoje };
}
function tela(r, f, { aviso = null, chave = crypto.randomUUID(), valores = {} } = {}) {
  const v = (k, p = '') => esc(valores[k] ?? p);
  const linha = (c) => {
    const [tipoSit, palavra] = SITUACAO[c.situacao];
    const aberta = Number(c.saldo) > 0 && c.situacao !== 'cancelada';
    return `<tr><td>${situacao(tipoSit, palavra)}</td><td>${data(c.vencimento)}</td><td class="text-nowrap">${c.tipo === 'pagar' ? 'A pagar' : 'A receber'}</td>
      <td>${esc(c.descricao)}${c.parcela ? ' <span class="text-secondary">(' + esc(c.parcela) + ')</span>' : ''}${c.pessoa ? '<div class="text-secondary">' + esc(c.pessoa) + (c.nota ? ' · NF ' + esc(c.nota) : '') + '</div>' : ''}${c.do_sistema_antigo ? ' <span class="badge">sistema antigo</span>' : ''}</td>
      <td class="text-end text-nowrap">${dinheiro(c.valor)}</td><td class="text-end text-nowrap">${dinheiro(c.saldo)}</td>
      <td>${aberta ? `<form method="post" action="/contas/pagar" class="d-flex gap-2"><input type="hidden" name="titulo" value="${esc(c.id)}"><input type="hidden" name="volta" value="${esc(f.volta || '')}">
        <input class="form-control" name="valor" inputmode="decimal" value="${esc(c.saldo.replace('.', ','))}" style="width:7rem" aria-label="Valor">
        <select class="form-select" name="forma" style="width:9rem" aria-label="Forma">${FORMAS.map(([a, b]) => `<option value="${a}">${b}</option>`).join('')}</select>
        <button class="btn btn-primary" type="submit">${c.tipo === 'pagar' ? 'Pagar' : 'Receber'}</button></form>` : ''}</td></tr>`;
  };
  const opt = (lista, atual) => lista.map(([a, b]) => `<option value="${a}"${atual === a ? ' selected' : ''}>${b}</option>`).join('');
  const filtro = `<form method="get" action="/contas" class="row g-2 mb-3 align-items-end">
    <div class="col-auto"><label class="form-label">Tipo</label><select class="form-select" name="tipo">${opt([['', 'Todos'], ['pagar', 'A pagar'], ['receber', 'A receber']], f.tipo)}</select></div>
    <div class="col-auto"><label class="form-label">Situação</label><select class="form-select" name="situacao">${opt([['abertas', 'Em aberto'], ['vencidas', 'Vencidas'], ['pagas', 'Pagas'], ['todas', 'Todas']], f.situacao)}</select></div>
    <div class="col-auto"><label class="form-label">Vence de</label><input class="form-control" type="date" name="de" value="${esc(f.de || '')}"></div>
    <div class="col-auto"><label class="form-label">até</label><input class="form-control" type="date" name="ate" value="${esc(f.ate || '')}"></div>
    <div class="col"><label class="form-label">Do que é, fornecedor ou nota</label><input class="form-control" name="texto" value="${esc(f.texto)}"></div>
    <div class="col-auto"><button class="btn btn-primary" type="submit">Pesquisar</button></div></form>`;
  const lancar = `<form method="post" action="/contas/lancar" class="row g-3"><input type="hidden" name="chave" value="${esc(chave)}">
    <div class="col-md-2"><label class="form-label">Tipo</label><select class="form-select" name="tipo">${opt([['pagar', 'A pagar'], ['receber', 'A receber']], valores.tipo)}</select></div>
    <div class="col-md-5"><label class="form-label">Do que é</label><input class="form-control" name="descricao" value="${v('descricao')}" maxlength="200" required></div>
    <div class="col-md-2"><label class="form-label">Fornecedor/cliente (código)</label><input class="form-control" name="pessoa" value="${v('pessoa')}" inputmode="numeric"></div>
    <div class="col-md-3"><label class="form-label">Nota fiscal</label><input class="form-control" name="nota" value="${v('nota')}"></div>
    <div class="col-md-2"><label class="form-label">Valor total</label><input class="form-control" name="valor" value="${v('valor')}" inputmode="decimal" placeholder="0,00" required></div>
    <div class="col-md-2"><label class="form-label">Parcelas</label><input class="form-control" type="number" name="parcelas" min="1" max="60" value="${v('parcelas', '1')}"></div>
    <div class="col-md-2"><label class="form-label">Dias entre parcelas</label><input class="form-control" type="number" name="periodo" min="1" value="${v('periodo', '30')}"></div>
    <div class="col-md-2"><label class="form-label">1º vencimento</label><input class="form-control" type="date" name="venc1" value="${v('venc1')}" required></div>
    <div class="col-md-2"><label class="form-label">Emissão</label><input class="form-control" type="date" name="emissao" value="${v('emissao', r.hoje)}" required></div>
    <div class="col-md-2"><label class="form-label">Portador</label><select class="form-select" name="portador">${PORTADORES.map((p) => `<option${valores.portador === p ? ' selected' : ''}>${p}</option>`).join('')}</select></div>
    <div class="col-12"><button class="btn btn-primary" type="submit">Lançar conta</button></div></form>`;
  const tabela = r.linhas.length ? `<div class="table-responsive"><table class="table table-vcenter card-table" style="--al-t-numero:16px"><thead><tr><th>Situação</th><th>Vence</th><th>Tipo</th><th>Do que é</th><th class="text-end">Valor</th><th class="text-end">Saldo</th><th></th></tr></thead><tbody>${r.linhas.map(linha).join('')}</tbody></table></div>${r.mais ? '<div class="card-footer text-secondary">Mostrando 300. Afunile o filtro.</div>' : ''}` : '<div class="card-body text-secondary">Nenhuma conta com esse filtro.</div>';
  return pagina({ titulo: 'Contas à Pagar/Receber', tipo: 'painel', corpo: `<div class="page-body"><div class="container-xl"><h2 class="mb-3">Contas à Pagar/Receber</h2>
    ${aviso ? `<div class="alert alert-${aviso.ok ? 'success' : 'danger'}">${esc(aviso.texto)}</div>` : ''}
    <div class="row mb-3"><div class="col-md-6"><div class="card"><div class="card-body"><div class="subheader">A pagar (nesta lista)</div>${dinheiro(r.totalPagar)}</div></div></div>
      <div class="col-md-6"><div class="card"><div class="card-body"><div class="subheader">A receber (nesta lista)</div>${dinheiro(r.totalReceber)}</div></div></div></div>
    <div class="card mb-3"><div class="card-body pb-0">${filtro}</div>${tabela}</div>
    <div class="card"><div class="card-header"><h3 class="card-title">Lançar conta</h3></div><div class="card-body">${lancar}</div></div></div></div>` });
}
async function lancar(db, usuario, f, { papelBanco = null } = {}) {
  const valor = reais(f.valor), emissao = dia(f.emissao), venc1 = dia(f.venc1);
  const parcelas = /^\d{1,2}$/.test(String(f.parcelas || '1')) ? Number(f.parcelas || 1) : 0, periodo = /^\d{1,3}$/.test(String(f.periodo || '30')) ? Number(f.periodo || 30) : 0;
  if (!['pagar', 'receber'].includes(f.tipo)) return { ok: false, texto: 'Escolha a pagar ou a receber.' };
  if (!String(f.descricao || '').trim()) return { ok: false, texto: 'Diga do que é a conta.' };
  if (!valor) return { ok: false, texto: 'Valor não entendido. Escreva assim: 1.234,56' };
  if (!emissao || !venc1) return { ok: false, texto: 'Preencha a emissão e o 1º vencimento.' };
  if (parcelas < 1 || parcelas > 60 || periodo < 1) return { ok: false, texto: 'Parcelas de 1 a 60 e dias entre parcelas maior que zero.' };
  const pessoa = /^\d{1,12}$/.test(String(f.pessoa || '')) ? Number(f.pessoa) : null;
  try {
    const ids = await comando(db, { usuario: usuario.id, origem: 'tela', papel: papelBanco, motivo: 'tela de contas' }, async (tx) => (await tx.query(
      'select nucleo.lancar_titulo($1, $2, $3, $4::date, $5::date, $6::numeric, $7, $8, $9, $10, null, null, null, $11) as ids',
      [f.tipo, pessoa, String(f.descricao).trim(), emissao, venc1, valor, parcelas, periodo, PORTADORES.includes(f.portador) ? f.portador : null, String(f.nota || '').trim() || null, String(f.chave || crypto.randomUUID())])).rows[0].ids);
    const n = Array.isArray(ids) ? ids.length : String(ids).split(',').length;
    return { ok: true, texto: n > 1 ? `Conta lançada em ${n} parcelas.` : 'Conta lançada.' };
  } catch (e) { return { ok: false, texto: e.code === 'AL004' || e.code === 'AL005' ? e.message : explicarErro(e) }; }
}
async function pagar(db, usuario, f, { papelBanco = null } = {}) {
  const valor = reais(f.valor);
  if (!valor) return { ok: false, texto: 'Valor não entendido. Escreva assim: 1.234,56' };
  if (!FORMAS.some(([a]) => a === f.forma) || !/^\d{1,12}$/.test(String(f.titulo || ''))) return { ok: false, texto: 'Escolha a forma de pagamento.' };
  try {
    await comando(db, { usuario: usuario.id, origem: 'tela', papel: papelBanco, motivo: 'tela de contas' },
      (tx) => tx.query('select contas.pagar($1::bigint, $2::numeric, null, null, $3)', [f.titulo, valor, f.forma]));
    return { ok: true, texto: 'Pagamento registrado.' };
  } catch (e) { return { ok: false, texto: explicarErro(e) }; }
}
module.exports = { lerFiltro, ler, tela, lancar, pagar, reais };

},
"escritorio/recebimento-emissao.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const { pagina, esc, dinheiro } = require('../visual/pagina');
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const TIPOS_RECEBIMENTO = ['pagamento', 'pagamento_importado'];
async function lerFiltro(db, q) {
  const hoje = (await db.query('select nucleo.hoje_br()::text d')).rows[0].d;
  const ano = /^\d{4}$/.test(String(q.ano || '')) ? Number(q.ano) : Number(hoje.slice(0, 4));
  const mes = /^(1[0-2]|[1-9])$/.test(String(q.mes || '')) ? Number(q.mes) : Number(hoje.slice(5, 7));
  const rotas = (Array.isArray(q.rota) ? q.rota : q.rota ? [q.rota] : []).filter((r) => /^\d{1,4}$/.test(r)).map(Number);
  return { ano, mes, rotas, anoAtual: Number(hoje.slice(0, 4)) };
}
async function ler(db, f) {
  const ini = `${f.ano}-${String(f.mes).padStart(2, '0')}-01`;
  const linhas = (await db.query(`
    with periodo as (select $1::date ini, ($1::date + interval '1 month')::date fim),
    emitido as (
      select coalesce(ro.numero, 0) rota, count(distinct l.venda_numero) vendas, sum(l.valor) valor
      from livro.lancamento l join nucleo.venda v on v.numero = l.venda_numero left join nucleo.rota ro on ro.codigo = v.rota_codigo, periodo p
      where l.tipo = 'venda' and v.data_compra >= p.ini and v.data_compra < p.fim group by 1),
    recebido as (
      select coalesce(ro.numero, 0) rota, -sum(l.valor) valor
      from livro.lancamento l left join livro.lancamento o on o.id = l.estorna_id join nucleo.venda v on v.numero = l.venda_numero left join nucleo.rota ro on ro.codigo = v.rota_codigo, periodo p
      where coalesce(o.tipo, l.tipo) = any($2) and l.data_do_fato >= p.ini and l.data_do_fato < p.fim group by 1)
    select coalesce(e.rota, r.rota) rota, coalesce(e.vendas, 0)::int vendas, coalesce(e.valor, 0)::numeric(14,2)::text emitido, coalesce(r.valor, 0)::numeric(14,2)::text recebido
    from emitido e full join recebido r on r.rota = e.rota
    where $3::int[] = '{}' or coalesce(e.rota, r.rota) = any($3) order by 1`, [ini, TIPOS_RECEBIMENTO, f.rotas])).rows;
  const c = (t) => Math.round(Number(t) * 100);
  const total = linhas.reduce((s, l) => ({ vendas: s.vendas + l.vendas, emitido: s.emitido + c(l.emitido), recebido: s.recebido + c(l.recebido) }), { vendas: 0, emitido: 0, recebido: 0 });
  const rotasTodas = (await db.query('select numero::int n from nucleo.rota order by numero')).rows.map((r) => r.n);
  return { linhas: linhas.map((l) => ({ ...l, pct: c(l.emitido) > 0 ? (c(l.recebido) * 100 / c(l.emitido)).toFixed(1).replace('.', ',') + '%' : '—' })),
    total: { vendas: total.vendas, emitido: (total.emitido / 100).toFixed(2), recebido: (total.recebido / 100).toFixed(2), pct: total.emitido > 0 ? (total.recebido * 100 / total.emitido).toFixed(1).replace('.', ',') + '%' : '—' }, rotasTodas };
}
function tela(r, f) {
  const anos = []; for (let a = f.anoAtual; a >= 2003; a--) anos.push(a);
  const form = `<form method="get" action="/recebimento-emissao" class="mb-3"><div class="row g-2 align-items-end">
    <div class="col-auto"><label class="form-label">Ano</label><select class="form-select" name="ano">${anos.map((a) => `<option${a === f.ano ? ' selected' : ''}>${a}</option>`).join('')}</select></div>
    <div class="col-auto"><label class="form-label">Mês</label><select class="form-select" name="mes">${MESES.map((m, i) => `<option value="${i + 1}"${i + 1 === f.mes ? ' selected' : ''}>${m}</option>`).join('')}</select></div>
    <div class="col-auto"><button class="btn btn-primary" type="submit">Pesquisar</button> <button class="btn" type="button" onclick="window.print()">Imprimir</button></div></div>
    <div class="mt-2"><span class="form-label me-2">Rotas (nenhuma marcada = todas):</span>${r.rotasTodas.map((n) => `<label class="form-check form-check-inline"><input class="form-check-input" type="checkbox" name="rota" value="${n}"${f.rotas.includes(n) ? ' checked' : ''}><span class="form-check-label">${n}</span></label>`).join('')}</div></form>`;
  const corpo = r.linhas.length ? r.linhas.map((l) => `<tr><td>${l.rota ? 'Rota ' + l.rota : 'Sem rota'}</td><td class="text-end">${l.vendas}</td><td class="text-end">${dinheiro(l.emitido)}</td><td class="text-end">${dinheiro(l.recebido)}</td><td class="text-end">${esc(l.pct)}</td></tr>`).join('')
    + `<tr class="fw-bold"><td>Total</td><td class="text-end">${r.total.vendas}</td><td class="text-end">${dinheiro(r.total.emitido)}</td><td class="text-end">${dinheiro(r.total.recebido)}</td><td class="text-end">${esc(r.total.pct)}</td></tr>`
    : '<tr><td colspan="5" class="text-secondary">Nada emitido nem recebido neste mês.</td></tr>';
  return pagina({ titulo: 'Recebimento x Emissão', tipo: 'painel', corpo: `<div class="page-body"><div class="container-xl"><h2 class="mb-1">Recebimento x Emissão — ${MESES[f.mes - 1]} de ${f.ano}</h2>
    <div class="text-secondary mb-3">Emitido = vendido no mês. Recebido = pagamentos que entraram no mês. Layout provisório até conferir com o PDF do sistema antigo.</div>
    <div class="card"><div class="card-body pb-0">${form}</div><div class="table-responsive"><table class="table table-vcenter card-table" style="--al-t-numero:16px"><thead><tr><th>Rota</th><th class="text-end">Vendas</th><th class="text-end">Emitido</th><th class="text-end">Recebido</th><th class="text-end">Recebido ÷ emitido</th></tr></thead><tbody>${corpo}</tbody></table></div></div></div></div>` });
}
module.exports = { lerFiltro, ler, tela };

},
"escritorio/acesso.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const { pagina, esc } = require('../visual/pagina');
const senha = require('../nucleo/lib/senha');
const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const doComputador = (req) => LOCAL.has(req.socket.remoteAddress);
async function precisa(db) {
  return Number((await db.query("select count(*) n from nucleo.usuario where papel = 'gestor' and ativo and senha_hash is not null")).rows[0].n) === 0;
}
function tela({ erro = '', valores = {} } = {}) {
  const v = (k) => esc(valores[k] || '');
  return pagina({ titulo: 'Crie a sua senha', tipo: 'painel', corpo: `<div class="page page-center"><div class="container-tight py-4"><div class="card card-md"><div class="card-body">
    <h2 class="h2 text-center mb-2">Crie a sua senha</h2><p class="text-secondary text-center mb-4">Primeiro acesso. Esta tela só aparece uma vez, neste computador.</p>
    ${erro ? `<div class="alert alert-danger">${esc(erro)}</div>` : ''}
    <form method="post" action="/primeiro-acesso" autocomplete="off">
      <div class="mb-3"><label class="form-label" for="nome">Seu nome</label><input id="nome" class="form-control" name="nome" value="${v('nome')}" required autofocus></div>
      <div class="mb-3"><label class="form-label" for="login">Nome de entrada (sem espaço, tudo minúsculo)</label><input id="login" class="form-control" name="login" value="${v('login')}" required></div>
      <div class="mb-3"><label class="form-label" for="senha">Senha (8 letras ou mais)</label><input id="senha" class="form-control" type="password" name="senha" autocomplete="new-password" required></div>
      <div class="mb-3"><label class="form-label" for="senha2">Senha de novo</label><input id="senha2" class="form-control" type="password" name="senha2" autocomplete="new-password" required></div>
      <button class="btn btn-primary w-100" type="submit">Criar e entrar</button></form></div></div></div></div>` });
}
async function criar(db, f) {
  const nome = String(f.nome || '').trim(), login = String(f.login || '').trim().toLowerCase();
  if (!nome) return { ok: false, erro: 'Escreva o seu nome.' };
  if (!/^[a-z0-9._-]{3,40}$/.test(login)) return { ok: false, erro: 'O nome de entrada tem de ter de 3 a 40 letras minúsculas ou números, sem espaço.' };
  if (String(f.senha || '').length < 8) return { ok: false, erro: 'A senha precisa de 8 letras ou mais.' };
  if (f.senha !== f.senha2) return { ok: false, erro: 'As duas senhas não são iguais.' };
  try {
    await db.transacao(async (tx) => {
      await tx.query('select pg_advisory_xact_lock(8820001)');
      if (Number((await tx.query("select count(*) n from nucleo.usuario where papel = 'gestor' and ativo and senha_hash is not null")).rows[0].n) > 0) throw Object.assign(new Error('já existe'), { ja: true });
      await tx.query("select nucleo.definir_contexto(1, 'tela', 'primeiro acesso')");
      await tx.query("select nucleo.criar_usuario($1, $2, 'gestor', $3, null)", [login, nome, senha.resumir(f.senha)]);
    });
    return { ok: true };
  } catch (e) {
    if (e.ja) return { ok: false, erro: 'Já existe um Gestor. Entre com a sua senha.' };
    if (/unique|duplicate|usuario_login_key/i.test(String(e.message))) return { ok: false, erro: 'Esse nome de entrada já existe. Escolha outro.' };
    throw e;
  }
}
module.exports = { precisa, tela, criar, doComputador };

},
"escritorio/ficha.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const { pagina, esc, situacao, dinheiro } = require('../visual/pagina');
const dig = (t) => String(t || '').replace(/\D/g, '');
const data = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const fone = (t) => { const d = dig(t); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : String(t || ''); };
async function buscar(db, texto) {
  const t = String(texto || '').trim();
  if (!t) return { linhas: [], texto: '', vazio: true };
  const d = dig(t), like = '%' + t.replace(/[%_\\]/g, '\\$&') + '%';
  const nome = 'p.nome ilike $1', rua = "(coalesce(p.endereco,'') || ' ' || coalesce(p.bairro,'')) ilike $1";
  const cpf = d.length >= 3 ? "p.cpf like $2 || '%'" : 'false';
  const tel = d.length >= 4 ? "regexp_replace(coalesce(p.telefone,'') || coalesce(p.telefone2,'') || coalesce(p.celular,'') || coalesce(p.celular2,''), '\\D', '', 'g') like '%' || $2 || '%'" : 'false';
  const num = d && d.length <= 9 ? `(p.codigo = $2::bigint or exists (select 1 from nucleo.venda v where v.numero = $2::bigint and v.pessoa_codigo = p.codigo)
      or exists (select 1 from nucleo.duplicata du join nucleo.venda v on v.numero = du.venda_numero where du.numero = $2::bigint and v.pessoa_codigo = p.codigo))` : 'false';
  const linhas = (await db.query(`select p.codigo::text, p.nome, coalesce(p.endereco,'') endereco, coalesce(p.numero,'') numero, coalesce(p.bairro,'') bairro,
      coalesce(nullif(p.celular,''), nullif(p.telefone,''), '') fone, coalesce('Rota ' || r.numero, '') rota, coalesce(p.situacao,'') situacao, coalesce(a.aberto, 0)::text aberto
    from nucleo.pessoa p left join nucleo.rota r on r.codigo = p.rota_codigo
    left join (select pessoa_codigo, sum(saldo) aberto from relatorio.saldo_venda where saldo > 0 group by 1) a on a.pessoa_codigo = p.codigo
    where p.anonimizado_em is null and $1::text is not null and $2::text is not null and (${nome} or ${cpf} or ${tel} or ${rua} or ${num})
    order by (p.codigo::text = $2), p.nome limit 51`, [like, d || '0'])).rows;
  return { linhas, texto: t, vazio: false };
}
async function ler(db, codigo) {
  const p = (await db.query(`select p.*, coalesce('Rota ' || r.numero, '') rota_nome, coalesce(s.descricao, p.situacao, '') situacao_nome
    from nucleo.pessoa p left join nucleo.rota r on r.codigo = p.rota_codigo left join nucleo.situacao_pessoa s on s.codigo = p.situacao where p.codigo = $1`, [codigo])).rows[0];
  if (!p) return null;
  const compras = (await db.query(`select v.numero::text, v.data_compra::text, s.valor_venda::text valor, s.pago::text pago, s.saldo::text saldo, va.data_visita::text visita,
      coalesce(string_agg(distinct du.numero::text, ', '), '') promissoria, coalesce(ve.nome, '') vendedor
    from nucleo.venda v join relatorio.saldo_venda s on s.venda_numero = v.numero left join relatorio.visita_atual va on va.venda_numero = v.numero
    left join nucleo.duplicata du on du.venda_numero = v.numero left join nucleo.vendedor ve on ve.codigo = v.vendedor_codigo
    where v.pessoa_codigo = $1 group by v.numero, v.data_compra, s.valor_venda, s.pago, s.saldo, va.data_visita, ve.nome order by v.data_compra desc, v.numero desc limit 200`, [codigo])).rows;
  const pagamentos = (await db.query(`select l.data_do_fato::text data, l.venda_numero::text venda, l.tipo, coalesce(l.forma, '') forma, abs(l.valor)::text valor, (l.estorna_id is not null) estorno
    from livro.lancamento l join nucleo.venda v on v.numero = l.venda_numero where v.pessoa_codigo = $1 and l.tipo <> 'venda' and l.afeta = 'venda'
    order by l.data_do_fato desc, l.id desc limit 200`, [codigo])).rows;
  let antigas = [];
  try {
    if ((await db.query("select to_regprocedure('historico.ficha_compras(integer)') f")).rows[0].f) {
      const nossas = new Set(compras.map((c) => c.numero));
      antigas = (await db.query('select venda::text numero, dt_compra::text data_compra, vlr_compra::text valor, vlr_pago::text pago, saldo::text saldo from historico.ficha_compras($1)', [codigo])).rows.filter((c) => !nossas.has(c.numero)).slice(0, 200);
    }
  } catch (_) { antigas = []; }
  const abertas = compras.filter((c) => Number(c.saldo) > 0);
  const centavos = abertas.reduce((s, c) => s + Math.round(Number(c.saldo) * 100), 0) + antigas.reduce((s, c) => s + Math.max(0, Math.round(Number(c.saldo) * 100)), 0);
  const desde = abertas.map((c) => c.data_compra).sort()[0] || null;
  return { p, compras, pagamentos, antigas, deve: (centavos / 100).toFixed(2), desde, abertas: abertas.length };
}
const BARRA = (texto = '') => `<form method="get" action="/cliente" class="mb-3"><div class="input-group input-group-lg">
  <input class="form-control" name="texto" value="${esc(texto)}" placeholder="Nome, CPF, telefone, rua, código, nº da venda ou da promissória" autofocus autocomplete="off" aria-label="Buscar cliente">
  <button class="btn btn-primary" type="submit">Buscar</button><a class="btn" href="/pessoa/novo">Novo cliente</a></div></form>`;
function telaBusca(r) {
  const corpo = r.vazio ? '<div class="card-body text-secondary">Digite o que você sabe do cliente: um pedaço do nome, o CPF, o telefone, a rua, o código, o número da venda ou da promissória.</div>'
    : !r.linhas.length ? '<div class="card-body text-secondary">Ninguém com "' + esc(r.texto) + '". Confira a escrita, ou tente só o sobrenome, só os 4 últimos do telefone ou o número da promissória.</div>'
    : `<div class="table-responsive"><table class="table table-vcenter table-hover card-table" style="--al-t-numero:15px"><thead><tr><th>Cód.</th><th>Nome</th><th>Endereço</th><th>Telefone</th><th>Rota</th><th class="text-end">Deve</th></tr></thead><tbody>${r.linhas.map((l) =>
      `<tr style="cursor:pointer" onclick="location='/cliente?codigo=${esc(l.codigo)}'"><td>${esc(l.codigo)}</td><td><a href="/cliente?codigo=${esc(l.codigo)}">${esc(l.nome)}</a></td><td>${esc([l.endereco, l.numero, l.bairro].filter(Boolean).join(', '))}</td><td>${esc(fone(l.fone))}</td><td>${esc(l.rota)}</td><td class="text-end">${Number(l.aberto) > 0 ? dinheiro(l.aberto) : '<span class="text-secondary">—</span>'}</td></tr>`).join('')}</tbody></table></div>${r.linhas.length > 50 ? '<div class="card-footer text-secondary">Mostrando 50. Escreva mais para afunilar.</div>' : ''}`;
  return pagina({ titulo: 'Clientes', tipo: 'painel', corpo: `<div class="page-body"><div class="container-xl"><h2 class="mb-3">Clientes</h2>${BARRA(r.texto)}<div class="card">${corpo}</div></div></div>` });
}
function tela(f, { quadro = '' } = {}) {
  const p = f.p, cod = esc(p.codigo);
  const ender = [p.endereco, p.numero, p.complemento, p.bairro, p.cidade].filter(Boolean).join(', ');
  const tels = [p.celular, p.celular2, p.telefone, p.telefone2].filter(Boolean).map(fone);
  const primeira = f.abertas ? f.compras.find((c) => Number(c.saldo) > 0) : null;
  const wa = tels.length ? 'https://wa.me/55' + dig(tels[0]) : '';
  const painel = (nome, rotulo, url) => `<button class="btn" type="button" data-quadro="${esc(url)}" onclick="abrirQuadro(this)">${rotulo}</button>`;
  const botoes = [
    primeira ? painel('r', 'Receber', `/receber?cliente=${cod}&venda=${esc(primeira.numero)}`) : '<button class="btn" disabled title="Nada em aberto">Receber</button>',
    primeira ? painel('m', 'Remarcar', `/remarcar?venda=${esc(primeira.numero)}`) : '<button class="btn" disabled title="Nada em aberto">Remarcar</button>',
    painel('v', 'Vender', `/venda/nova?pessoa=${cod}`), painel('a', 'Alterar', `/pessoa/ver?codigo=${cod}`),
    wa ? `<a class="btn" href="${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a>` : '',
  ].join(' ');
  const cmp = f.compras.map((c) => {
    const aberta = Number(c.saldo) > 0;
    return `<tr><td>${esc(c.numero)}</td><td>${data(c.data_compra)}</td><td class="text-end">${dinheiro(c.valor)}</td><td class="text-end">${dinheiro(c.pago)}</td><td class="text-end">${aberta ? '<b>' + dinheiro(c.saldo) + '</b>' : '<span class="text-secondary">quitada</span>'}</td>
      <td>${c.visita ? data(c.visita) : ''}</td><td>${esc(c.promissoria)}</td><td>${esc(c.vendedor)}</td>
      <td class="text-nowrap">${aberta ? `<button class="btn btn-sm" type="button" data-quadro="/receber?cliente=${cod}&venda=${esc(c.numero)}" onclick="abrirQuadro(this)">Receber</button> <button class="btn btn-sm" type="button" data-quadro="/remarcar?venda=${esc(c.numero)}" onclick="abrirQuadro(this)">Remarcar</button>` : ''}</td></tr>`;
  }).join('');
  const ant = f.antigas.length ? `<div class="card mb-3"><div class="card-header"><h3 class="card-title">Compras antigas (histórico desde 2004)</h3></div><div class="table-responsive"><table class="table table-vcenter card-table" style="--al-t-numero:15px"><thead><tr><th>Venda</th><th>Data</th><th class="text-end">Valor</th><th class="text-end">Pago</th><th class="text-end">Saldo</th></tr></thead><tbody>${f.antigas.map((c) => `<tr><td>${esc(c.numero)}</td><td>${data(c.data_compra)}</td><td class="text-end">${dinheiro(c.valor)}</td><td class="text-end">${dinheiro(c.pago || '0')}</td><td class="text-end">${dinheiro(c.saldo)}</td></tr>`).join('')}</tbody></table></div></div>` : '';
  const pag = f.pagamentos.map((x) => `<tr><td>${data(x.data)}</td><td>${esc(x.venda)}</td><td>${esc(x.estorno ? 'estorno' : x.tipo.replace(/_importad[ao]/, '').replace('_', ' '))}${x.forma ? ' · ' + esc(x.forma.replace('_', ' ')) : ''}</td><td class="text-end">${dinheiro(x.valor)}</td></tr>`).join('');
  return pagina({ titulo: 'Ficha de ' + p.nome, tipo: 'painel', corpo: `<div class="page-body"><div class="container-xl">${BARRA('')}
    <div class="card mb-3"><div class="card-body"><div class="row g-3 align-items-center">
      <div class="col-lg-5"><h2 class="mb-1">${esc(p.nome)}</h2><div class="text-secondary">Cód. ${cod}${p.cpf ? ' · CPF ' + esc(p.cpf) : ''}${p.rota_nome ? ' · ' + esc(p.rota_nome) : ''}</div>
        <div class="mt-2">${p.situacao_nome ? situacao(p.situacao === 'ativo' ? 'bom' : 'aberto', p.situacao_nome) : '<span class="text-secondary">situação não informada</span>'}</div>
        <div class="mt-2">${esc(ender) || '<span class="text-secondary">sem endereço</span>'}</div><div>${tels.length ? tels.map(esc).join(' · ') : '<span class="text-secondary">sem telefone</span>'}</div></div>
      <div class="col-lg-3"><div class="subheader">Deve</div><div style="--al-t-numero:30px;color:${Number(f.deve) > 0 ? '#b3261e' : 'inherit'}">${dinheiro(f.deve)}</div><div class="text-secondary">${f.abertas ? f.abertas + ' compra' + (f.abertas > 1 ? 's' : '') + ' em aberto, desde ' + data(f.desde) : 'nada em aberto'}</div></div>
      <div class="col-lg-4 text-lg-end">${botoes}</div></div></div></div>
    <div id="quadro" class="card mb-3" style="display:none"><div class="card-header"><h3 class="card-title" id="quadro-titulo"></h3><div class="card-actions"><button class="btn btn-sm" type="button" onclick="fecharQuadro()">Fechar (Esc)</button></div></div><iframe id="quadro-if" title="Quadro da ficha" style="width:100%;height:680px;border:0"></iframe></div>
    <div class="card mb-3"><div class="card-header"><h3 class="card-title">Compras e promissórias</h3></div>${f.compras.length ? `<div class="table-responsive"><table class="table table-vcenter card-table" style="font-size:15px;--al-t-numero:15px"><thead><tr><th>Venda</th><th>Data</th><th class="text-end">Valor</th><th class="text-end">Pago</th><th class="text-end">Saldo</th><th>Visita</th><th>Promissória</th><th>Vendedor</th><th></th></tr></thead><tbody>${cmp}</tbody></table></div>` : '<div class="card-body text-secondary">Este cliente ainda não comprou. Use <b>Vender</b> para a primeira venda.</div>'}</div>
    ${ant}
    <div class="card"><div class="card-header"><h3 class="card-title">Pagamentos</h3></div>${f.pagamentos.length ? `<div class="table-responsive"><table class="table table-vcenter card-table" style="font-size:15px;--al-t-numero:15px"><thead><tr><th>Dia</th><th>Venda</th><th>O que foi</th><th class="text-end">Valor</th></tr></thead><tbody>${pag}</tbody></table></div>` : '<div class="card-body text-secondary">Nenhum pagamento registrado para este cliente.</div>'}</div>
    </div></div>
    <script>
    function abrirQuadro(b){var q=document.getElementById('quadro');document.getElementById('quadro-titulo').textContent=b.textContent.trim()+' — ${esc(p.nome).replace(/'/g, "\\'")}';document.getElementById('quadro-if').src=b.getAttribute('data-quadro');q.style.display='block';q.scrollIntoView({behavior:'smooth'});}
    function fecharQuadro(){var q=document.getElementById('quadro');q.style.display='none';document.getElementById('quadro-if').src='about:blank';location.reload();}
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&document.getElementById('quadro').style.display==='block')fecharQuadro();});
    ${quadro ? `abrirQuadro({textContent:'',getAttribute:function(){return ${JSON.stringify(quadro)}}});` : ''}
    </script>` });
}
module.exports = { buscar, ler, tela, telaBusca };

},
"telas/cobranca.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const COLUNAS = ['Cliente', 'Nome', 'Telefone', 'Celular', 'Venda', 'Dt. Compra', 'Vlr. Compra', 'Vlr. Restante', 'Dt. Receb.', 'Últ. Pgto.'];
const FORMATO = [['left', 50], ['left', 235], ['left', 100], ['left', 100], ['left', 40], ['center', 80], ['right', 80], ['right', 80], ['center', 80], ['center', 80]];
const ROTAS_EM_COLUNAS = [[0, 1, 2, 3], [4, 5, 6], [7, 8, 9], [10, 11, 12], [13, 14, 15], [16, 17, 18], [19, 20, 21], [22, 23, 24], [25, 26, 27], [28, 29, 30]];
const SITUACOES = ['Cancelado', 'Ativo', 'SPC', 'Cobrança', 'Forum', 'Protestado', 'Descontado', 'Cenprot'];
const CLASSIFICACOES = [['1', 'NORMAL'], ['2', 'FORA DO PADRAO'], ['0', 'Todos']];
const POR_PAGINA = 50;
const { dinheiro, somar, esc } = require('./formato');
function hoje(agora = new Date()) {
  const [d, m, a] = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(agora).split('/');
  return { br: d + '/' + m + '/' + a, iso: a + '-' + m + '-' + d };
}
const isoDe = (br) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br || ''); return m && !Number.isNaN(Date.parse(m[3] + '-' + m[2] + '-' + m[1])) ? m[3] + '-' + m[2] + '-' + m[1] : null; };
function lerFiltro(params, agora = new Date()) {
  const marcadas = (nome, max) => [...new Set(params.getAll(nome).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= max))].sort((a, b) => a - b);
  const dias = (v, padrao) => (/^\d{1,5}$/.test(v || '') ? Number(v) : padrao);
  const de = params.get('de'), ate = params.get('ate');
  const pagina = Number(params.get('pagina'));
  return {
    pesquisar: params.has('pesquisar'), rotas: marcadas('rota', 30), situacoes: marcadas('situacao', 7),
    de: isoDe(de) ? de : '01/01/2009', ate: isoDe(ate) ? ate : hoje(agora).br,
    abertoDe: dias(params.get('abertoDe'), 0), abertoAte: dias(params.get('abertoAte'), 2000),
    classif: ['1', '2', '0'].includes(params.get('classif')) ? params.get('classif') : '0',
    visitaCobranca: params.has('visitaCobranca'), semPaginacao: params.has('semPaginacao'),
    pagina: Number.isInteger(pagina) && pagina > 0 ? pagina : 1, hoje: hoje(agora).iso,
  };
}
const filtroSemDado = (f) => f.classif !== '0' || f.visitaCobranca;
async function relatorioCobranca(db, filtro) {
  const resultado = { colunas: COLUNAS, filtro, linhas: [], total: null };
  if (!filtro.pesquisar) return resultado;
  if (filtroSemDado(filtro)) { resultado.total = { compra: '0,00', restante: '0,00' }; return resultado; }
  const base = (await db.query(`select max(t.lido_em) as desde from bruto.leitura t where t.tela = 'captura.cobrancaDiaria'
    and exists (select 1 from bruto.grade g join bruto.linha l on l.grade_id = g.id where g.leitura_id = t.id and g.nome = 'gridRegistros')`)).rows[0];
  const situacoes = filtro.situacoes.length && filtro.situacoes.length < SITUACOES.length
    ? filtro.situacoes.map((i) => SITUACOES[i].toLowerCase().replace('ç', 'c')) : [];
  const { rows: todas } = await db.query(`
    with sem_venda as (
      select distinct on (pessoa) pessoa, telefone, celular, data_visita from legado.venda_lida
      where tela in ('captura.cobrancaDiaria', 'relatorios.relatorioCobranca') and lido_em >= $1 and venda is null and pessoa is not null
      order by pessoa, lido_em desc, leitura_id desc),
    linha as (
      select p.codigo, p.nome, p.rota, p.situacao, v.numero as venda, p.telefone, p.celular, v.ult_pgto,
             v.data_compra, v.vlr_compra, v.vlr_restante, v.data_visita
      from legado.venda v join legado.pessoa p on p.codigo = v.pessoa_codigo
      where v.em_aberto
      union all
      select p.codigo, p.nome, p.rota, p.situacao, null, r.telefone, r.celular, null, null, null, null, r.data_visita
      from sem_venda r join legado.pessoa p on p.codigo = r.pessoa)
    select codigo::text as cliente, nome, telefone, celular, venda::text as venda, to_char(data_compra, 'DD/MM/YYYY') as compra,
           vlr_compra::text as vlr_compra, vlr_restante::text as vlr_restante, to_char(data_visita, 'DD/MM/YYYY') as visita,
           to_char(ult_pgto, 'DD/MM/YYYY') as ult_pgto, translate(lower(situacao), 'óç', 'oc') as situacao, rota
    from linha
    where data_visita between $2::date and $3::date
      and (data_compra is null or ($6::date - data_compra) between $4 and $5)
    `,
  [base.desde, isoDe(filtro.de), isoDe(filtro.ate), filtro.abertoDe, filtro.abertoAte, filtro.hoje]);
  const rotaDe = new Map((await db.query('select cliente::text as cliente, rota from legado.rota_do_cliente')).rows.map((r) => [r.cliente, r.rota]));
  const noRelatorio = new Map((await db.query(`select distinct on (venda) venda::text as venda, telefone, celular, to_char(ult_pgto, 'DD/MM/YYYY') as ult_pgto from legado.venda_lida
    where tela in ('captura.cobrancaDiaria', 'relatorios.relatorioCobranca') and lido_em >= $1 and venda is not null
    order by venda, lido_em desc, leitura_id desc`, [base.desde])).rows.map((r) => [r.venda, r]));
  const rows = todas.map((r) => ({ ...r, ...(r.venda && noRelatorio.get(r.venda)), rota: rotaDe.get(r.cliente) ?? r.rota })).filter((r) => !filtro.rotas.length || filtro.rotas.includes(r.rota));
  const naVenda = new Map(), semVendaPos = new Map();
  for (const o of (await db.query('select posicao, venda::text as venda, pessoa::text as pessoa from legado.ordem_cobranca')).rows) {
    if (o.venda !== null) { if (!naVenda.has(o.venda)) naVenda.set(o.venda, o.posicao); } else if (o.pessoa !== null && !(semVendaPos.get(o.pessoa) <= o.posicao)) semVendaPos.set(o.pessoa, o.posicao);
  }
  const fim = Number.MAX_SAFE_INTEGER;
  const pos = (r) => (r.venda ? naVenda.get(r.venda) : semVendaPos.get(r.cliente)) ?? fim;
  const num = (t) => (t === null || t === undefined ? -1 : Number(t));
  rows.sort((a, b) => ((a.rota ?? fim) - (b.rota ?? fim)) || (pos(a) - pos(b)) || (num(a.cliente) - num(b.cliente)) || (num(a.venda) - num(b.venda)));
  const semSituacao = situacoes.length ? new Set(rows.filter((r) => !r.situacao).map((r) => r.cliente)).size : 0;
  if (semSituacao) {
    resultado.aviso = 'A situação de ' + semSituacao + ' cliente(s) desta pesquisa ainda não foi lida. Com a Situação marcada a lista sairia errada: desmarque a Situação para ver todos.';
    resultado.total = { compra: '0,00', restante: '0,00' };
    return resultado;
  }
  const vistas = rows.filter((x) => !situacoes.length || situacoes.includes(x.situacao));
  for (const r of vistas) {
    resultado.linhas.push([r.cliente, r.nome || '', r.telefone || '', r.celular || '', r.venda || '', r.compra || '', dinheiro(r.vlr_compra), dinheiro(r.vlr_restante), r.visita || '', r.ult_pgto || '']);
  }
  resultado.total = { compra: somar(vistas.map((r) => r.vlr_compra)), restante: somar(vistas.map((r) => r.vlr_restante)) };
  return resultado;
}
function enderecoDaPagina(f, pagina) {
  const p = new URLSearchParams({ pesquisar: '1' });
  f.rotas.forEach((r) => p.append('rota', r)); f.situacoes.forEach((s) => p.append('situacao', s));
  p.set('de', f.de); p.set('ate', f.ate); p.set('abertoDe', f.abertoDe); p.set('abertoAte', f.abertoAte); p.set('classif', f.classif);
  p.set('pagina', pagina);
  return '/cobranca?' + esc(p.toString());
}
function paginador(f, total) {
  const paginas = Math.ceil(total / POR_PAGINA);
  if (paginas <= 1) return '';
  const atual = Math.min(f.pagina, paginas);
  const inicio = Math.floor((atual - 1) / 10) * 10 + 1, fim = Math.min(inicio + 9, paginas);
  const link = (n, texto) => '<td><a href="' + enderecoDaPagina(f, n) + '">' + texto + '</a></td>';
  let tds = inicio > 1 ? link(inicio - 1, '...') : '';
  for (let n = inicio; n <= fim; n++) tds += n === atual ? '<td><span>' + n + '</span></td>' : link(n, n);
  if (fim < paginas) tds += link(fim + 1, '...');
  return '<tr class="paginagrid"><td colspan="11"><table><tr>' + tds + '</tr></table></td></tr>';
}
function grade(rel) {
  const f = rel.filtro;
  if (!f.pesquisar) return '';
  const paginas = Math.max(1, Math.ceil(rel.linhas.length / POR_PAGINA));
  const atual = Math.min(f.pagina, paginas);
  const visiveis = f.semPaginacao ? rel.linhas : rel.linhas.slice((atual - 1) * POR_PAGINA, atual * POR_PAGINA);
  const celula = (v, i, l) => '<td align="' + FORMATO[i][0] + '" style="width:' + FORMATO[i][1] + 'px;">' + (i < 2 && v ? '<a href="/cliente?codigo=' + encodeURIComponent(l[0]) + '">' + esc(v) + '</a>' : esc(v)) + '</td>';
  if (!rel.linhas.length && !rel.aviso) return '<div class="aviso">Nenhuma venda em aberto com esse filtro. Tente marcar "Todas as rotas", ampliar o Período ou tirar a Situação.</div>';
  return '<div class="linha"><b>' + rel.linhas.length + ' linha(s)</b> · compra ' + rel.total.compra + ' · restante <b>' + rel.total.restante + '</b> <button type="button" onclick="planilhaCobranca()">Planilha</button></div><table class="grade" id="grade-cobranca"><tr>' + COLUNAS.map((c) => '<th>' + esc(c) + '</th>').join('') + '<th>&nbsp;</th></tr>'
    + visiveis.map((l) => '<tr>' + l.map((v, i) => celula(v, i, l)).join('') + '<td></td></tr>').join('')
    + '<tr class="rodape"><td colspan="6"></td><td>' + rel.total.compra + '</td><td>' + rel.total.restante + '</td><td colspan="3"></td></tr>'
    + (f.semPaginacao ? '' : paginador(f, rel.linhas.length)) + '</table>';
}
const SCRIPT = '<script>function marcarRotas(v){document.querySelectorAll("input[name=rota]").forEach(function(c){c.checked=v;});}'
  + 'function planilhaCobranca(){var g=document.getElementById("grade-cobranca");if(!g)return;var l=[];g.querySelectorAll("tr").forEach(function(tr){if(tr.className.indexOf("pagina")===0)return;var c=[];tr.querySelectorAll("th,td").forEach(function(td,i){if(i<10)c.push(\'"\'+td.textContent.replace(/"/g,\'""\')+\'"\');});if(c.length>1)l.push(c.join(";"));});'
  + 'var a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\\ufeff"+l.join("\\n")],{type:"text/csv"}));a.download="cobranca.csv";a.click();}'
  + '(function(){var f=document.querySelector("form[action=\'/cobranca\']");if(!f)return;if(!location.search){var s=localStorage.getItem("cobrancaFiltro");if(s){location.replace("/cobranca?"+s);return;}}'
  + 'f.addEventListener("submit",function(){localStorage.setItem("cobrancaFiltro",new URLSearchParams(new FormData(f)).toString());});})();</script>';
function paginaCobranca(rel) {
  const f = rel.filtro;
  const marca = (lista, n) => (lista.includes(n) ? ' checked' : '');
  const rotas = '<table class="caixas"><tr>' + ROTAS_EM_COLUNAS.map((col) => '<td>' + col.map((r) => '<label><input type="checkbox" name="rota" value="' + r + '"'
    + marca(f.rotas, r) + '>Rota ' + r + '</label>').join('<br>') + '</td>').join('') + '</tr></table>';
  const situacoes = '<table class="caixas"><tr>' + SITUACOES.map((s, i) => '<td><label><input type="checkbox" name="situacao" value="' + i + '"'
    + marca(f.situacoes, i) + '>' + esc(s) + '</label></td>').join('') + '</tr></table>';
  const classif = CLASSIFICACOES.map(([v, t]) => '<option value="' + v + '"' + (f.classif === v ? ' selected' : '') + '>' + t + '</option>').join('');
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório de Cobrança</title><link rel="stylesheet" href="/estilo.css"></head><body>'
    + '<div class="painel"><div class="titulo">Relatório de Cobrança</div>'
    + '<form method="get" action="/cobranca"><input type="hidden" name="pesquisar" value="1"><table class="filtros">'
    + '<tr><td class="rotulo">Rota:</td><td class="moldura">' + rotas + '<div style="padding:4px"><button type="button" onclick="marcarRotas(true)">Todas as rotas</button> <button type="button" onclick="marcarRotas(false)">Limpar</button></div></td></tr>'
    + '<tr><td class="rotulo">Situação:</td><td class="moldura">' + situacoes + '</td></tr></table>'
    + '<div class="linha"><span class="rotulo">Período:</span> <input type="text" name="de" value="' + esc(f.de) + '" size="10"> <span class="rotulo">à</span> '
    + '<input type="text" name="ate" value="' + esc(f.ate) + '" size="10"> <span class="rotulo">Em aberto:</span> <input type="text" name="abertoDe" value="' + f.abertoDe + '" size="5"> '
    + '<span class="rotulo">à</span> <input type="text" name="abertoAte" value="' + f.abertoAte + '" size="5"> <span class="rotulo">dias |</span> '
    + '<span class="rotulo">Classif.:</span> <select name="classif">' + classif + '</select> '
    + '<label class="rotulo"><input type="checkbox" name="visitaCobranca"' + (f.visitaCobranca ? ' checked' : '') + '>Somente Visita de Cobrança</label> '
    + '<label class="rotulo"><input type="checkbox" name="semPaginacao"' + (f.semPaginacao ? ' checked' : '') + '>Sem paginação</label> '
    + '<button type="submit">Pesquisar</button> <button type="button" onclick="window.print()">Imprimir</button></div></form>'
    + (rel.aviso ? '<div class="aviso">' + esc(rel.aviso) + '</div>' : '') + grade(rel) + '</div>' + SCRIPT + '</body></html>';
}
module.exports = { COLUNAS, POR_PAGINA, relatorioCobranca, paginaCobranca, lerFiltro, dinheiro };

},
"telas/formato.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
function dinheiro(texto) {
  if (texto === null || texto === undefined || texto === '') return '';
  const [, sinal, inteiro, dec = ''] = String(texto).match(/^(-?)(\d+)(?:\.(\d+))?$/) || [];
  if (inteiro === undefined) throw new Error('valor fora do formato: ' + texto);
  return sinal + inteiro.replace(/\B(?=(\d{3})+$)/g, '.') + ',' + (dec + '00').slice(0, 2);
}
function centavos(texto) {
  if (!texto) return 0n;
  const [inteiro, dec = ''] = String(texto).split('.');
  const c = BigInt(inteiro.replace('-', '')) * 100n + BigInt((dec + '00').slice(0, 2));
  return inteiro.startsWith('-') ? -c : c;
}
function somar(textos) {
  const c = textos.reduce((s, t) => s + centavos(t), 0n);
  const s = (c < 0n ? -c : c).toString().padStart(3, '0');
  return dinheiro((c < 0n ? '-' : '') + s.slice(0, -2) + '.' + s.slice(-2));
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
module.exports = { dinheiro, somar, esc };

},
"telas/consulta-cliente.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const { dinheiro, somar, esc } = require('./formato');
const CAMPOS = ['Cód. Pessoa', 'Nome', 'Telefone', 'Rua', 'Bairro', 'Cód. Venda', 'Duplicata', 'CPF', 'Recibo'];
const COLUNAS_BUSCA = ['Código', 'Nome', 'Endereço', 'Nº', 'Bairro', 'Cidade', 'Telefone', 'Rota', 'Situação', 'Em Aberto', 'Qt. Venda'];
const COLUNAS_FICHA = ['Pgto', 'Venda', 'Data', 'Vlr. Total', 'Vlr. Desconto', 'Vlr. Juros', 'Vlr. Liquido', 'Cond. Pgto', 'Vlr. Pago', 'Vlr. Restante', 'Data Visita', 'Ult. Pgto.', 'Duplicata'];
const COLUNAS_PGTO = ['Data', 'Vlr. Pago', 'Vlr. Restante', 'Recibo'];
const POR_PAGINA = 10;
const EM_ABERTO = 'v.em_aberto';
function lerBusca(params) {
  const campo = params.get('campo') === null ? 1 : Number(params.get('campo'));
  return { campo: Number.isInteger(campo) && campo >= 0 && campo <= 8 ? campo : 1, texto: (params.get('texto') || '').trim().slice(0, 100) };
}
const SEM_ACENTO = (x) => `translate(lower(${x}), 'áàâãäéêèíïóôõöúüç', 'aaaaaeeeiiooooouuc')`;
function condicaoDaBusca(campo) {
  return [
    'p.codigo = $1::bigint',
    `${SEM_ACENTO('p.nome')} like '%' || ${SEM_ACENTO('$1')} || '%'`,
    `(regexp_replace(coalesce(p.telefone, ''), '\\D', '', 'g') like '%' || $1 || '%' or regexp_replace(coalesce(p.celular, ''), '\\D', '', 'g') like '%' || $1 || '%')`,
    `${SEM_ACENTO('p.endereco')} like '%' || ${SEM_ACENTO('$1')} || '%'`,
    `${SEM_ACENTO('p.bairro')} like '%' || ${SEM_ACENTO('$1')} || '%'`,
    'p.codigo in (select pessoa_codigo from legado.venda where numero = $1::bigint)',
    'p.codigo in (select pessoa_codigo from legado.venda where duplicata = $1::bigint)',
    "regexp_replace(coalesce(p.cpf, ''), '\\D', '', 'g') = $1",
    'p.codigo in (select v.pessoa_codigo from legado.pagamento g join legado.venda v on v.numero = g.venda_numero where g.recibo = $1)',
  ][campo];
}
function valorDaBusca(campo, texto) {
  if ([0, 5, 6].includes(campo)) return /^\d{1,15}$/.test(texto) ? texto : null;
  if ([2, 7].includes(campo)) return texto.replace(/\D/g, '') || null;
  return texto || null;
}
async function buscarClientes(db, busca) {
  const resultado = { busca, linhas: [], pesquisou: Boolean(busca.texto) };
  const valor = valorDaBusca(busca.campo, busca.texto);
  if (valor === null) return resultado;
  const { rows } = await db.query(`
    with achados as (select p.* from legado.pessoa p where ${condicaoDaBusca(busca.campo)}),
    vendas as (
      select v.pessoa_codigo, sum(v.vlr_restante) filter (where ${EM_ABERTO}) as aberto, count(*) as qt
      from legado.venda v where v.pessoa_codigo in (select codigo from achados) group by v.pessoa_codigo)
    select p.codigo::text as codigo, p.nome, p.endereco, p.numero, p.bairro, p.cidade, p.telefone, p.rota::text as rota, p.situacao,
           s.aberto::text as aberto, coalesce(s.qt, 0)::text as qt
    from achados p left join vendas s on s.pessoa_codigo = p.codigo
    order by p.nome, p.codigo`, [valor]);
  resultado.linhas = rows.map((r) => [r.codigo, r.nome || '', r.endereco || '', r.numero || '', r.bairro || '', r.cidade || '', r.telefone || '', r.rota || '', r.situacao || '', dinheiro(r.aberto || '0'), r.qt]);
  return resultado;
}
function lerFicha(params) {
  const codigo = params.get('pessoa');
  const pagina = Number(params.get('pagina'));
  const atualizou = params.has('caixas');
  return {
    codigo: /^\d{1,15}$/.test(codigo || '') ? codigo : null, campo: lerBusca(params).campo, texto: lerBusca(params).texto,
    naoQuitadas: atualizou ? params.has('naoQuitadas') : true, quitadas: atualizou ? params.has('quitadas') : false,
    semPaginacao: atualizou ? params.has('semPaginacao') : false, pagina: Number.isInteger(pagina) && pagina > 0 ? pagina : 1,
  };
}
async function fichaDoCliente(db, ficha) {
  const resultado = { ficha, pessoa: null, vendas: [], total: null, achados: null };
  let codigo = ficha.codigo;
  if (!codigo && ficha.texto) {
    const achados = await buscarClientes(db, { campo: ficha.campo, texto: ficha.texto });
    if (achados.linhas.length === 1) codigo = achados.linhas[0][0];
    else { resultado.achados = achados.linhas; return resultado; }
  }
  if (!codigo) return resultado;
  resultado.pessoa = (await db.query(`select codigo::text as codigo, nome, telefone, celular, endereco, numero, bairro, cidade, telefone2, celular2, complemento, cep, estado, observacao,
           (case when f.cliente is null then p.rota else f.rota end)::text as rota
    from legado.pessoa p left join (select * from legado.rota_da_ficha where cliente = $1::bigint) f on f.cliente = p.codigo where codigo = $1::bigint`, [codigo])).rows[0] || null;
  if (!resultado.pessoa || (!ficha.naoQuitadas && !ficha.quitadas)) { resultado.total = { total: '0,00', desconto: '0,00', juros: '0,00', liquido: '0,00', pago: '0,00', restante: '0,00' }; return resultado; }
  const { rows } = await db.query(`
    select v.numero::text as venda, to_char(v.data_compra, 'DD/MM/YYYY') as data, v.vlr_total::text as total, v.vlr_desconto::text as desconto,
           v.vlr_juros::text as juros, v.vlr_liquido::text as liquido, v.cond_pgto, v.vlr_pago::text as pago, v.vlr_restante::text as restante,
           to_char(v.data_visita, 'DD/MM/YYYY') as visita, to_char(v.ult_pgto, 'DD/MM/YYYY') as ult, v.duplicata::text as duplicata,
           coalesce((select json_agg(json_build_object('data', to_char(g.data, 'DD/MM/YYYY'), 'pago', g.valor::text, 'restante', g.vlr_restante::text, 'recibo', g.recibo) order by g.ordem, g.data, g.seq)
                     from (
                       select g.*, coalesce((select min(pl.n) from legado.pagamento_lido pl
                                             where pl.tela = 'Venda.cadVenda' and pl.venda = g.venda_numero and pl.data = g.data and pl.valor = g.valor and pl.seq = g.seq
                                               and pl.leitura_id = (select l.leitura_id from legado.venda_lida l where l.tela = 'Venda.cadVenda' and l.venda = g.venda_numero
                                                                    order by l.lido_em desc, l.leitura_id desc limit 1)), 1000000) as ordem
                       from legado.pagamento g where g.venda_numero = v.numero) g), '[]') as pagamentos
    from legado.venda v
    where v.pessoa_codigo = $1::bigint and (($2 and ${EM_ABERTO}) or ($3 and not ${EM_ABERTO}))
    order by v.data_compra, v.numero`, [codigo, ficha.naoQuitadas, ficha.quitadas]);
  resultado.vendas = rows.map((r) => ({ ...r, pagamentos: typeof r.pagamentos === 'string' ? JSON.parse(r.pagamentos) : r.pagamentos }));
  resultado.total = Object.fromEntries(['total', 'desconto', 'juros', 'liquido', 'pago', 'restante'].map((k) => [k, somar(rows.map((r) => r[k]))]));
  return resultado;
}
const pagina = (titulo, corpo) => '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + titulo + '</title><link rel="stylesheet" href="/estilo.css"></head><body>'
  + '<div class="painel"><div class="titulo">' + titulo + '</div>' + corpo + '</div></body></html>';
const opcoes = (campo) => CAMPOS.map((t, i) => '<option value="' + i + '"' + (i === campo ? ' selected' : '') + '>' + t + '</option>').join('');
const campoPesquisa = (acao, rotulo, b) => '<form method="get" action="' + acao + '" class="linha"><span class="rotulo">' + rotulo + '</span> <select name="campo">' + opcoes(b.campo)
  + '</select> <input type="text" name="texto" value="' + esc(b.texto) + '" size="40"> <button type="submit">Pesquisar</button></form>';
const td = (v, alinha, largura) => '<td' + (alinha ? ' align="' + alinha + '"' : '') + (largura ? ' style="width:' + largura + 'px;"' : '') + '>' + esc(v) + '</td>';
function paginaBusca(res) {
  let grade = '';
  if (res.pesquisou) {
    grade = '<table class="grade"><tr>' + COLUNAS_BUSCA.map((c) => '<th>' + c + '</th>').join('') + '<th>&nbsp;</th></tr>'
      + res.linhas.map((l) => '<tr>' + l.map((v, i) => td(v, i >= 9 ? 'right' : '', i === 6 ? 110 : i >= 9 ? 80 : 0)).join('')
        + '<td><a href="/ficha?pessoa=' + esc(l[0]) + '">Detalhes</a></td></tr>').join('')
      + '<tr class="rodape">' + '<td></td>'.repeat(12) + '</tr></table>';
  }
  return pagina('Vendas', campoPesquisa('/venda', 'Campo Pesquisa:', res.busca) + grade);
}
const ALINHA_FICHA = [['center', 30], ['right', 50], ['center', 80], ['right', 70], ['right', 70], ['right', 70], ['right', 80], ['center', 60], ['right', 80], ['right', 80], ['center', 80], ['center', 80], ['right', 60]];
function linhaDaVenda(v, cliente) {
  const pgtos = '<div class="pgto">Detalhes<div class="pgto-lista"><table class="grade"><tr>' + COLUNAS_PGTO.map((c) => '<th>' + c + '</th>').join('') + '</tr>'
    + v.pagamentos.map((g) => '<tr>' + td(g.data, 'center', 70) + td(dinheiro(g.pago), 'right', 50) + td(dinheiro(g.restante), 'right', 50) + td(g.recibo || '', 'center', 50) + '</tr>').join('')
    + '</table></div></div>';
  const valores = [v.venda, v.data, dinheiro(v.total), dinheiro(v.desconto), dinheiro(v.juros), dinheiro(v.liquido), v.cond_pgto, dinheiro(v.pago), dinheiro(v.restante), v.visita, v.ult, v.duplicata];
  return '<tr><td align="center" style="width:30px;">' + pgtos + '</td>' + valores.map((x, i) => td(x || '', ...ALINHA_FICHA[i + 1])).join('') + '<td>' + acoesDaVenda(v, cliente) + '</td></tr>';
}
const acoesDaVenda = (v, cliente) => (parseFloat(String(v.restante)) > 0
  ? '<a class="acao" href="/receber?cliente=' + esc(cliente) + '&amp;venda=' + esc(v.venda) + '">Receber</a> <a class="acao" href="/remarcar?venda=' + esc(v.venda) + '">Remarcar</a>' : '');
function enderecoDaFicha(f, n) {
  const p = new URLSearchParams({ pessoa: f.codigo || '', caixas: '1' });
  if (f.naoQuitadas) p.set('naoQuitadas', 'on'); if (f.quitadas) p.set('quitadas', 'on');
  p.set('pagina', n);
  return '/ficha?' + esc(p.toString());
}
function paginadorDaFicha(f, total) {
  const paginas = Math.ceil(total / POR_PAGINA);
  if (paginas <= 1 || f.semPaginacao) return '';
  const atual = Math.min(f.pagina, paginas);
  let tds = '';
  for (let n = 1; n <= paginas; n++) tds += n === atual ? '<td><span>' + n + '</span></td>' : '<td><a href="' + enderecoDaFicha(f, n) + '">' + n + '</a></td>';
  return '<tr class="paginagrid"><td colspan="14"><table><tr>' + tds + '</tr></table></td></tr>';
}
function paginaFicha(res) {
  const f = res.ficha, p = res.pessoa || {};
  const campo = (rotulo, valor, largura, colspan) => ({ rotulo, valor: valor || '', largura, colspan });
  const linhas = [
    [campo('Código:', p.codigo, 80), campo('Nome:', p.nome, 280), campo('Telefone 1:', p.telefone, 100), campo('Telefone 2:', p.telefone2, 100), campo('Celular 1:', p.celular, 100), campo('Celular 2:', p.celular2, 100)],
    [campo('Endereço:', p.endereco, 388, 2), campo('Numero:', p.numero, 100), campo('Complemento:', p.complemento, 313, 4)],
    [campo('Cep:', p.cep, 80), campo('Bairro:', p.bairro, 300), campo('Cidade:', p.cidade, 210, 2), campo('Estado:', p.estado, 100), campo('Rota:', p.rota ? 'Rota ' + p.rota : '', 100)],
    [campo('Observação:', p.observacao, 820, 6)],
  ];
  const cabecalho = '<table class="cabecalho">' + linhas.map((l) => '<tr>' + l.map((c) => '<td' + (c.colspan ? ' colspan="' + c.colspan + '"' : '') + '><span class="rotulo">' + c.rotulo + '</span></td>').join('') + '</tr>'
    + '<tr>' + l.map((c) => '<td' + (c.colspan ? ' colspan="' + c.colspan + '"' : '') + '><input type="text" readonly value="' + esc(c.valor) + '" style="width:' + c.largura + 'px;"></td>').join('') + '</tr>').join('') + '</table>';
  let corpo = campoPesquisa('/ficha', 'Pesquisa:', f);
  if (res.achados) {
    corpo += '<div class="caixa-pesquisa"><div class="rotulo">Pesquisa...</div><table class="grade">'
      + res.achados.map((l) => '<tr><td><a href="/ficha?pessoa=' + esc(l[0]) + '">' + esc(l[0]) + '</a></td><td>' + esc(l[1]) + '</td></tr>').join('') + '</table></div>';
    return pagina('Vendas', corpo);
  }
  corpo += cabecalho;
  if (!res.pessoa) return pagina('Vendas', corpo);
  const marca = (v) => (v ? ' checked' : '');
  const caixas = '<form method="get" action="/ficha" class="linha"><input type="hidden" name="pessoa" value="' + esc(f.codigo || p.codigo) + '"><input type="hidden" name="caixas" value="1">'
    + '<button type="submit">Atualizar</button> <label class="rotulo"><input type="checkbox" name="naoQuitadas"' + marca(f.naoQuitadas) + ' onchange="this.form.submit()">Vendas NÃO quitadas</label> '
    + '<label class="rotulo"><input type="checkbox" name="quitadas"' + marca(f.quitadas) + ' onchange="this.form.submit()">Vendas quitadas</label> '
    + '<label class="rotulo"><input type="checkbox" name="semPaginacao"' + marca(f.semPaginacao) + ' onchange="this.form.submit()">Sem paginação</label></form>';
  const fp = { ...f, codigo: f.codigo || p.codigo };
  const paginas = Math.max(1, Math.ceil(res.vendas.length / POR_PAGINA));
  const atual = Math.min(f.pagina, paginas);
  const visiveis = f.semPaginacao ? res.vendas : res.vendas.slice((atual - 1) * POR_PAGINA, atual * POR_PAGINA);
  const t = res.total;
  const grade = '<table class="grade"><tr>' + COLUNAS_FICHA.map((c) => '<th>' + c + '</th>').join('') + '<th>&nbsp;</th></tr>'
    + visiveis.map((v) => linhaDaVenda(v, fp.codigo)).join('')
    + '<tr class="rodape"><td></td><td></td><td></td><td>' + t.total + '</td><td>' + t.desconto + '</td><td>' + t.juros + '</td><td>' + t.liquido + '</td><td></td><td>'
    + t.pago + '</td><td>' + t.restante + '</td><td></td><td></td><td></td><td></td></tr>' + paginadorDaFicha(fp, res.vendas.length) + '</table>';
  return pagina('Vendas', corpo + '<div class="aba"><div class="aba-titulo">Vendas</div>' + caixas + grade + '</div>');
}
module.exports = { CAMPOS, COLUNAS_BUSCA, COLUNAS_FICHA, lerBusca, buscarClientes, paginaBusca, lerFicha, fichaDoCliente, paginaFicha };

},
"telas/conferencia.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const { dinheiro, somar, esc } = require('./formato');
const COLUNAS = ['Dia', 'Rota', 'O que houve', 'Cliente', 'Nome', 'Venda', 'Valor', 'Conta do caixa', 'Lançamento'];
const O_QUE_HOUVE = { caixa: 'Entrou no caixa sem pagamento na ficha', ficha: 'Pagamento na ficha sem entrada no caixa', pix: 'Pix caiu no banco e não entrou no caixa',
  'pix conta': 'Pix lançado no caixa em outra conta' };
const ITENS = `(select lado, dia, rota, conta, valor, venda, pessoa, lancamento, null::text as pagador, situacao, nota from conferencia.item
  union all select lado, dia, rota, conta, valor, venda, pessoa, lancamento, pagador, situacao, nota from conferencia.pix)`;
const dataBR = /^(\d{2})\/(\d{2})\/(\d{4})$/;
function lerFiltroConferencia(params) {
  const rota = params.get('rota');
  const dia = (params.get('dia') || '').trim();
  return { rota: /^\d{1,2}$/.test(rota || '') ? Number(rota) : null, dia: dataBR.test(dia) ? dia : '' };
}
const isoDe = (br) => br.replace(dataBR, '$3-$2-$1');
async function conferencia(db, filtro) {
  const periodo = (await db.query(`select to_char(de, 'DD/MM/YYYY') as de, to_char(ate, 'DD/MM/YYYY') as ate, contas from conferencia.dias_lidos`)).rows[0];
  const itens = (await db.query(`
    select to_char(i.dia, 'DD/MM/YYYY') as dia, i.rota, i.lado, i.situacao, i.pessoa::text as cliente, coalesce(p.nome, i.pagador) as nome, i.venda::text as venda,
           i.valor::text as valor, i.conta, i.lancamento::text as lancamento, i.nota
    from ${ITENS} i left join legado.pessoa p on p.codigo = i.pessoa
    where ($1::int is null or i.rota = $1) and ($2::date is null or i.dia = $2)
    order by i.dia, i.rota nulls last, i.pessoa, i.venda, i.lado, i.pagador`, [filtro.rota, filtro.dia ? isoDe(filtro.dia) : null])).rows;
  const contagem = [];
  for (const i of itens) {
    const c = contagem.find((x) => x.lado === i.lado && x.situacao === i.situacao);
    if (c) c.n++; else contagem.push({ lado: i.lado, situacao: i.situacao, n: 1 });
  }
  const rows = itens.filter((i) => i.situacao === 'não bate' || i.situacao === 'conta errada').map(({ situacao, ...resto }) => resto);
  const lidoEm = (await db.query(`select to_char(max(vista_em) at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as h from legado.caixa_lancamento`)).rows[0].h;
  const pixLido = (await db.query("select to_char(min(dia), 'DD/MM/YYYY') as de, to_char(max(dia), 'DD/MM/YYYY') as ate, count(*)::int as n from pix.recebido")).rows[0];
  const conta = (lado, situacao) => (contagem.find((c) => c.lado === lado && c.situacao === situacao) || { n: 0 }).n;
  return {
    filtro, periodo, lidoEm, linhas: rows,
    caixa: { bate: conta('caixa', 'bate'), naoBate: conta('caixa', 'não bate'), semFicha: conta('caixa', 'sem ficha') },
    ficha: { bate: conta('ficha', 'bate'), naoBate: conta('ficha', 'não bate'), noPrazo: conta('ficha', 'no prazo') },
    pix: { lido: pixLido.n ? pixLido : null, bate: conta('pix', 'bate'), naoBate: conta('pix', 'não bate'), noPrazo: conta('pix', 'no prazo'), contaErrada: conta('pix conta', 'conta errada'), semPix: conta('caixa pix', 'sem pix') },
    total: somar(rows.map((r) => r.valor)),
  };
}
function paginaConferencia(r) {
  const p = r.periodo || {};
  const quadro = (titulo, linhas) => '<td class="quadro"><div class="rotulo">' + titulo + '</div>' + linhas.join('<br>') + '</td>';
  const resumo = '<table class="resumo"><tr>'
    + quadro('Caixa (créditos com venda)', [r.caixa.bate + ' batem', '<b>' + r.caixa.naoBate + ' não batem</b>', r.caixa.semFicha + ' sem ficha lida'])
    + quadro('Ficha (pagamentos dos dias lidos)', [r.ficha.bate + ' batem', '<b>' + r.ficha.naoBate + ' não batem</b>', r.ficha.noPrazo + ' ainda no prazo do acerto'])
    + quadro('Pix do banco (e-mail)', r.pix.lido ? [r.pix.bate + ' batem', '<b>' + r.pix.naoBate + ' não batem</b>', r.pix.noPrazo + ' ainda no prazo do acerto',
      '<b>' + r.pix.contaErrada + ' lançado(s) em outra conta</b>',
      r.pix.semPix + ' entrada(s) da Conta PIX/Cartão sem Pix no banco (pode ser cartão)'] : ['sem leitura para estes dias'])
    + quadro('Cartão', ['ainda não ligado'])
    + '</tr></table>';
  const filtros = '<form method="get" action="/conferencia" class="linha"><span class="rotulo">Rota:</span> <input type="text" name="rota" size="3" value="'
    + (r.filtro.rota ?? '') + '"> <span class="rotulo">Dia:</span> <input type="text" name="dia" size="10" value="' + esc(r.filtro.dia) + '"> '
    + '<button type="submit">Filtrar</button> <a href="/conferencia">Limpar</a></form>';
  const corpo = r.linhas.length
    ? '<table class="grade"><tr>' + COLUNAS.map((c) => '<th>' + c + '</th>').join('') + '</tr>'
      + r.linhas.map((l) => '<tr title="' + esc(l.nota) + '"><td>' + esc(l.dia) + '</td><td>' + esc(l.rota ?? '') + '</td><td>' + O_QUE_HOUVE[l.lado]
        + '</td><td>' + esc(l.cliente) + '</td><td>' + esc(l.nome || '') + '</td><td>' + esc(l.venda) + '</td><td class="valor">' + dinheiro(l.valor)
        + '</td><td>' + esc(l.conta || '') + '</td><td>' + esc(l.lancamento || '') + '</td></tr>').join('')
      + '<tr class="rodapegrid"><td colspan="6">' + r.linhas.length + ' item(ns)</td><td class="valor">' + r.total + '</td><td colspan="2"></td></tr></table>'
    : '<p class="vazio">Nada fora do lugar' + (r.filtro.rota !== null || r.filtro.dia ? ' neste filtro' : '') + ': tudo o que entrou no caixa tem o pagamento na ficha, e o contrário; todo Pix do banco entrou no caixa.</p>';
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Conferência da manhã</title><link rel="stylesheet" href="/estilo.css"></head><body>'
    + '<div class="painel"><div class="titulo">Conferência da manhã</div>'
    + '<div class="linha">Caixa lido de <b>' + esc(p.de || '?') + '</b> a <b>' + esc(p.ate || '?') + '</b> (' + (p.contas || 0) + ' conta(s)). '
    + (r.pix.lido ? 'Pix do banco lido de <b>' + esc(r.pix.lido.de) + '</b> a <b>' + esc(r.pix.lido.ate) + '</b>. ' : '')
    + 'O caixa lança no dia do acerto: um pagamento bate com a entrada de até 3 dias depois. Dados de ' + esc(r.lidoEm || '?') + '.</div>'
    + resumo + filtros + '<div class="titulo">O que não bate</div>' + corpo + '</div></body></html>';
}
module.exports = { COLUNAS, conferencia, paginaConferencia, lerFiltroConferencia };

},
"telas/caixa.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const COLUNAS = ['Código', 'Tipo', 'Data', 'Descrição', 'Classificação', 'Valor', 'Saldo', 'Rota', 'Venda', 'Cód. Pgto'];
const ALINHAMENTO = ['left', 'center', 'center', 'left', 'left', 'right', 'right', 'left', 'left', 'left'];
const CONTAS = ['Caixa Dinheiro', 'Conta PIX/Cartão'];
const { dinheiro, somar, esc } = require('./formato');
function hoje(agora = new Date()) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(agora);
}
const isoDe = (br) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br || ''); return m && !Number.isNaN(Date.parse(m[3] + '-' + m[2] + '-' + m[1])) ? m[3] + '-' + m[2] + '-' + m[1] : null; };
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function lerFiltroCaixa(params, agora = new Date()) {
  const de = params.get('de'), ate = params.get('ate');
  return {
    pesquisar: params.has('pesquisar'), conta: CONTAS.includes(params.get('conta')) ? params.get('conta') : CONTAS[0],
    de: isoDe(de) ? de : hoje(agora), ate: isoDe(ate) ? ate : hoje(agora), descricao: (params.get('descricao') || '').trim().slice(0, 100),
  };
}
async function movimentoCaixa(db, filtro) {
  const mov = { colunas: COLUNAS, filtro, linhas: [], quadros: { anterior: '', entrada: '', saida: '', atual: '' } };
  if (!filtro.pesquisar) return mov;
  const de = isoDe(filtro.de), ate = isoDe(filtro.ate);
  const { rows } = await db.query(`
    select codigo::text as codigo, tipo, to_char(data, 'DD/MM/YYYY') as data, descricao, classificacao, valor::text as valor,
           case when tipo = 'C' then valor else -valor end::text as sinal, saldo::text as saldo, rota, venda::text as venda, cod_pgto::text as cod_pgto
    from legado.caixa_lancamento where conta = $1 and data between $2::date and $3::date order by data, codigo`, [filtro.conta, de, ate]);
  mov.ultimo = (await db.query("select to_char(max(data), 'DD/MM/YYYY') d from legado.caixa_lancamento where conta = $1", [filtro.conta])).rows[0].d;
  const antes = (await db.query(`select saldo::text as saldo from legado.caixa_lancamento where conta = $1 and data < $2::date and saldo is not null
    order by data desc, codigo desc limit 1`, [filtro.conta, de])).rows[0];
  const primeira = rows.find((r) => r.saldo !== null);
  let anterior = antes ? antes.saldo : null;
  if (anterior === null && primeira) {
    const ate1 = rows.indexOf(primeira);
    anterior = somar([primeira.saldo, ...rows.slice(0, ate1 + 1).map((r) => neg(r.sinal))]).replace(/\./g, '').replace(',', '.');
  }
  const procura = semAcento(filtro.descricao);
  const visiveis = procura ? rows.filter((r) => semAcento(r.descricao).includes(procura)) : rows;
  let saldo = anterior;
  for (const r of rows) {
    if (saldo !== null) saldo = paraBanco(somar([saldo, r.sinal]));
    if (visiveis.includes(r)) {
      mov.linhas.push([r.codigo, r.tipo, r.data, r.descricao || '', r.classificacao || '', dinheiro(r.valor), saldo === null ? '' : dinheiro(saldo),
        r.rota === null ? '' : 'Rota ' + r.rota, r.venda || '', r.cod_pgto || '']);
    }
  }
  const entrada = somar(visiveis.filter((r) => r.tipo === 'C').map((r) => r.valor));
  const saida = somar(visiveis.filter((r) => r.tipo === 'D').map((r) => r.valor));
  if (anterior !== null) {
    mov.quadros = { anterior: dinheiro(anterior), entrada, saida, atual: somar([anterior, paraBanco(entrada), neg(paraBanco(saida))]) };
  } else mov.quadros = { anterior: '', entrada, saida, atual: '' };
  return mov;
}
const paraBanco = (tela) => tela.replace(/\./g, '').replace(',', '.');
const neg = (v) => (String(v).startsWith('-') ? String(v).slice(1) : '-' + v);
function grade(mov) {
  if (!mov.filtro.pesquisar) return '';
  if (!mov.linhas.length) return '<div class="aviso">' + (mov.ultimo ? 'Nada lançado nesta conta neste período. O último lançamento é de ' + esc(mov.ultimo) + ': mude o Período.' : 'Esta conta ainda não tem nenhum lançamento carregado no sistema. Não é filtro errado: falta trazer o caixa do sistema antigo.') + '</div>';
  return '<table class="grade"><tr>' + COLUNAS.map((c) => '<th>' + esc(c) + '</th>').join('') + '<th>&nbsp;</th></tr>'
    + mov.linhas.map((l) => '<tr>' + l.map((v, i) => '<td align="' + ALINHAMENTO[i] + '">' + esc(v) + '</td>').join('') + '<td></td></tr>').join('')
    + '</table>';
}
function paginaCaixa(mov) {
  const f = mov.filtro, q = mov.quadros;
  const contas = CONTAS.map((c) => '<option' + (f.conta === c ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
  const quadro = (rotulo, v) => '<span class="rotulo">' + rotulo + '</span> <input type="text" value="' + esc(v) + '" size="10" readonly> ';
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Movimentação de Conta/Caixa</title><link rel="stylesheet" href="/estilo.css"></head><body>'
    + '<div class="painel"><div class="titulo">Movimentação de Conta/Caixa</div>'
    + '<form method="get" action="/caixa"><input type="hidden" name="pesquisar" value="1"><div class="linha">'
    + '<span class="rotulo">Conta:</span> <select name="conta">' + contas + '</select> '
    + '<span class="rotulo">Período:</span> <input type="text" name="de" value="' + esc(f.de) + '" size="10"> <span class="rotulo">à</span> '
    + '<input type="text" name="ate" value="' + esc(f.ate) + '" size="10"> '
    + '<span class="rotulo">Descrição:</span> <input type="text" name="descricao" value="' + esc(f.descricao) + '" size="25"> '
    + '<button type="submit">Pesquisar</button> <button type="button" onclick="window.print()">Imprimir</button></div>'
    + '<div class="linha">' + quadro('Saldo Anterior:', q.anterior) + quadro('Entrada:', q.entrada) + quadro('Saída:', q.saida) + quadro('Saldo Atual:', q.atual) + '</div></form>'
    + grade(mov) + '</div></body></html>';
}
module.exports = { COLUNAS, CONTAS, movimentoCaixa, paginaCaixa, lerFiltroCaixa };

},
"telas/recebimento.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const COLUNAS = ['Cliente', 'Nome', 'Telefone', 'Venda', 'Dt. Compra', 'Vlr. Recebido', 'Forma Rec.', 'Dt. Receb.', 'Dt. Visita', 'Vlr. Restante'];
const FORMATO = [['left', 50], ['left', 250], ['left', 100], ['left', 50], ['center', 80], ['right', 80], ['center', 130], ['center', 80], ['center', 80], ['right', 80]];
const ROTAS_EM_COLUNAS = [[0, 1, 2, 3], [4, 5, 6], [7, 8, 9], [10, 11, 12], [13, 14, 15], [16, 17, 18], [19, 20, 21], [22, 23, 24], [25, 26, 27], [28, 29, 30]];
const POR_PAGINA = 10;
const { dinheiro, somar, esc } = require('./formato');
function hoje(agora = new Date()) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(agora);
}
const isoDe = (br) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br || ''); return m && !Number.isNaN(Date.parse(m[3] + '-' + m[2] + '-' + m[1])) ? m[3] + '-' + m[2] + '-' + m[1] : null; };
function lerFiltroRecebimento(params, agora = new Date()) {
  const rotas = params.has('todas') ? Array.from({ length: 31 }, (_, i) => i)
    : [...new Set(params.getAll('rota').map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 30))].sort((a, b) => a - b);
  const de = params.get('de'), ate = params.get('ate'), pagina = Number(params.get('pagina'));
  return {
    pesquisar: params.has('pesquisar'), rotas, todas: params.has('todas'), de: isoDe(de) ? de : hoje(agora), ate: isoDe(ate) ? ate : hoje(agora),
    semPaginacao: params.has('semPaginacao'), pagina: Number.isInteger(pagina) && pagina > 0 ? pagina : 1,
  };
}
async function relatorioRecebimento(db, filtro) {
  const rel = { colunas: COLUNAS, filtro, linhas: [], total: null };
  if (!filtro.pesquisar) return rel;
  const { rows } = await db.query(`
    with lido as (
      select distinct on (venda, data, valor) venda, data, valor, data_visita from legado.recebimento_lido
      order by venda, data, valor, lido_em desc, leitura_id desc, n),
    tel as (
      select distinct on (pessoa) pessoa, telefone from legado.recebimento_lido where pessoa is not null order by pessoa, lido_em desc, leitura_id desc)
    select pe.codigo::text as cliente, pe.nome, coalesce(t.telefone, pe.telefone) as telefone, p.venda_numero::text as venda,
           to_char(v.data_compra, 'DD/MM/YYYY') as compra, p.valor::text as valor, p.forma_rec, to_char(p.data, 'DD/MM/YYYY') as receb,
           to_char(l.data_visita, 'DD/MM/YYYY') as visita, p.vlr_restante::text as restante
    from legado.pagamento p join legado.venda v on v.numero = p.venda_numero join legado.pessoa pe on pe.codigo = v.pessoa_codigo
      left join lido l on l.venda = p.venda_numero and l.data = p.data and l.valor = p.valor and p.seq = 1
      left join tel t on t.pessoa = pe.codigo left join legado.rota_do_cliente rv on rv.cliente = pe.codigo
    where p.data between $1::date and $2::date and (cardinality($3::int[]) = 0 or coalesce(rv.rota, pe.rota) = any($3::int[]))
    order by p.data, p.venda_numero, p.seq`, [isoDe(filtro.de), isoDe(filtro.ate), filtro.rotas]);
  for (const r of rows) {
    rel.linhas.push([r.cliente, r.nome || '', r.telefone || '', r.venda, r.compra || '', dinheiro(r.valor), r.forma_rec || '', r.receb, r.visita || '', dinheiro(r.restante)]);
  }
  rel.total = { quantidade: String(rows.length), recebido: somar(rows.map((r) => r.valor)), restante: somar(rows.map((r) => r.restante)) };
  return rel;
}
function enderecoDaPagina(f, pagina) {
  const p = new URLSearchParams({ pesquisar: '1' });
  if (f.todas) p.set('todas', 'on'); else f.rotas.forEach((r) => p.append('rota', r));
  p.set('de', f.de); p.set('ate', f.ate); p.set('pagina', pagina);
  return '/recebimento?' + esc(p.toString());
}
function paginador(f, total) {
  const paginas = Math.ceil(total / POR_PAGINA);
  if (paginas <= 1) return '';
  const atual = Math.min(f.pagina, paginas);
  const inicio = Math.floor((atual - 1) / 10) * 10 + 1, fim = Math.min(inicio + 9, paginas);
  const link = (n, texto) => '<td><a href="' + enderecoDaPagina(f, n) + '">' + texto + '</a></td>';
  let tds = inicio > 1 ? link(inicio - 1, '...') : '';
  for (let n = inicio; n <= fim; n++) tds += n === atual ? '<td><span>' + n + '</span></td>' : link(n, n);
  if (fim < paginas) tds += link(fim + 1, '...');
  return '<tr class="paginagrid"><td colspan="10"><table><tr>' + tds + '</tr></table></td></tr>';
}
function grade(rel) {
  const f = rel.filtro;
  if (!f.pesquisar) return '';
  if (!rel.linhas.length) return '<table class="grade"><tr><td colspan="10">Sem registro</td></tr></table>';
  const paginas = Math.max(1, Math.ceil(rel.linhas.length / POR_PAGINA));
  const atual = Math.min(f.pagina, paginas);
  const visiveis = f.semPaginacao ? rel.linhas : rel.linhas.slice((atual - 1) * POR_PAGINA, atual * POR_PAGINA);
  const celula = (v, i) => '<td align="' + FORMATO[i][0] + '" style="width:' + FORMATO[i][1] + 'px;">' + esc(v) + '</td>';
  return '<table class="grade"><tr>' + COLUNAS.map((c) => '<th>' + esc(c) + '</th>').join('') + '</tr>'
    + visiveis.map((l) => '<tr>' + l.map(celula).join('') + '</tr>').join('')
    + '<tr class="rodape"><td>' + rel.total.quantidade + '</td><td colspan="4"></td><td>' + rel.total.recebido + '</td><td colspan="2"></td><td>'
    + rel.total.restante + '</td><td></td></tr>'
    + (f.semPaginacao ? '' : paginador(f, rel.linhas.length)) + '</table>';
}
function paginaRecebimento(rel) {
  const f = rel.filtro;
  const rotas = '<table class="caixas"><tr>' + ROTAS_EM_COLUNAS.map((col) => '<td>' + col.map((r) => '<label><input type="checkbox" name="rota" value="' + r + '"'
    + (f.rotas.includes(r) ? ' checked' : '') + '>Rota ' + r + '</label>').join('<br>') + '</td>').join('')
    + '<td><label><input type="checkbox" name="todas"' + (f.todas ? ' checked' : '') + '>Todas</label></td></tr></table>';
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório de Recebimentos</title><link rel="stylesheet" href="/estilo.css"></head><body>'
    + '<div class="painel"><div class="titulo">Relatório de Recebimentos</div>'
    + '<form method="get" action="/recebimento"><input type="hidden" name="pesquisar" value="1"><table class="filtros">'
    + '<tr><td class="rotulo">Rota:</td><td class="moldura">' + rotas + '</td></tr></table>'
    + '<div class="linha"><span class="rotulo">Período:</span> <input type="text" name="de" value="' + esc(f.de) + '" size="10"> <span class="rotulo">à</span> '
    + '<input type="text" name="ate" value="' + esc(f.ate) + '" size="10"> '
    + '<label class="rotulo"><input type="checkbox" name="semPaginacao"' + (f.semPaginacao ? ' checked' : '') + '>Sem paginação</label> '
    + '<button type="submit">Pesquisar</button> <button type="button" onclick="window.print()">Imprimir</button></div></form>'
    + grade(rel) + '</div></body></html>';
}
module.exports = { COLUNAS, POR_PAGINA, relatorioRecebimento, paginaRecebimento, lerFiltroRecebimento };

},
"telas/venda-periodo.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const COLUNAS = ['Cliente', 'Nome', 'Telefone', 'Venda', 'Dt. Compra', 'Vlr. Compra', 'Vlr. Pago', 'Vlr. Restante', 'Dt. Receb.', 'Últ. Pgto.'];
const FORMATO = [['left', 50], ['left', 250], ['left', 100], ['left', 50], ['center', 80], ['right', 80], ['right', 80], ['right', 80], ['center', 80], ['center', 80]];
const PRODUTOS = [['1', 'CESTA BÁSICA'], ['12', 'INATIVO 01'], ['11', 'INATIVO 02'], ['13', 'INATIVO 03'], ['14', 'INATIVO 04'], ['0', 'Todos']];
const ROTAS_EM_COLUNAS = [[0, 1, 2, 3], [4, 5, 6], [7, 8, 9], [10, 11, 12], [13, 14, 15], [16, 17, 18], [19, 20, 21], [22, 23, 24], [25, 26, 27], [28, 29, 30]];
const POR_PAGINA = 10;
const { dinheiro, somar, esc } = require('./formato');
function hoje(agora = new Date()) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(agora);
}
const isoDe = (br) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br || ''); return m && !Number.isNaN(Date.parse(m[3] + '-' + m[2] + '-' + m[1])) ? m[3] + '-' + m[2] + '-' + m[1] : null; };
function lerFiltroVendaPeriodo(params, agora = new Date()) {
  const rotas = params.has('todas') ? Array.from({ length: 31 }, (_, i) => i)
    : [...new Set(params.getAll('rota').map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 30))].sort((a, b) => a - b);
  const de = params.get('de'), ate = params.get('ate'), pagina = Number(params.get('pagina'));
  const produto = PRODUTOS.some(([v]) => v === params.get('produto')) ? params.get('produto') : '0';
  return {
    pesquisar: params.has('pesquisar'), rotas, todas: params.has('todas'), produto, de: isoDe(de) ? de : hoje(agora), ate: isoDe(ate) ? ate : hoje(agora),
    semPaginacao: params.has('semPaginacao'), pagina: Number.isInteger(pagina) && pagina > 0 ? pagina : 1,
  };
}
async function relatorioVendaPeriodo(db, filtro) {
  const rel = { colunas: COLUNAS, filtro, linhas: [], total: null };
  if (!filtro.pesquisar) return rel;
  const nomeProduto = filtro.produto === '0' ? null : PRODUTOS.find(([v]) => v === filtro.produto)[1];
  const { rows } = await db.query(`
    with tel as (
      select distinct on (pessoa) pessoa, telefone from legado.venda_lida where tela = 'relatorios.relatorioVendaPeriodo' and pessoa is not null
      order by pessoa, lido_em desc, leitura_id desc)
    select pe.codigo::text as cliente, pe.nome, coalesce(t.telefone, pe.telefone) as telefone, v.numero::text as venda,
           to_char(v.data_compra, 'DD/MM/YYYY') as compra, v.vlr_compra::text as vlr_compra, v.vlr_pago::text as vlr_pago,
           v.vlr_restante::text as vlr_restante, to_char(v.data_visita, 'DD/MM/YYYY') as visita, to_char(v.ult_pgto, 'DD/MM/YYYY') as ult_pgto
    from legado.venda v join legado.pessoa pe on pe.codigo = v.pessoa_codigo
      left join tel t on t.pessoa = pe.codigo left join legado.rota_do_cliente rv on rv.cliente = pe.codigo
    where v.data_compra between $1::date and $2::date and (cardinality($3::int[]) = 0 or coalesce(rv.rota, pe.rota) = any($3::int[]))
      and ($4::text is null or exists (select 1 from legado.venda_item i where i.venda_numero = v.numero and i.produto = $4::text))
    order by v.data_compra, v.numero`, [isoDe(filtro.de), isoDe(filtro.ate), filtro.rotas, nomeProduto]);
  for (const r of rows) {
    rel.linhas.push([r.cliente, r.nome || '', r.telefone || '', r.venda, r.compra || '', dinheiro(r.vlr_compra), dinheiro(r.vlr_pago),
      dinheiro(r.vlr_restante), r.visita || '', r.ult_pgto || '']);
  }
  const pago = somar(rows.map((r) => r.vlr_pago));
  rel.total = { quantidade: String(rows.length), compra: somar(rows.map((r) => r.vlr_compra)), pago, restante: pago === '0,00' ? '0,00' : somar(rows.map((r) => r.vlr_restante)) };
  return rel;
}
function enderecoDaPagina(f, pagina) {
  const p = new URLSearchParams({ pesquisar: '1' });
  if (f.todas) p.set('todas', 'on'); else f.rotas.forEach((r) => p.append('rota', r));
  p.set('produto', f.produto); p.set('de', f.de); p.set('ate', f.ate); p.set('pagina', pagina);
  return '/venda-periodo?' + esc(p.toString());
}
function paginador(f, total) {
  const paginas = Math.ceil(total / POR_PAGINA);
  if (paginas <= 1) return '';
  const atual = Math.min(f.pagina, paginas);
  const inicio = Math.floor((atual - 1) / 10) * 10 + 1, fim = Math.min(inicio + 9, paginas);
  const link = (n, texto) => '<td><a href="' + enderecoDaPagina(f, n) + '">' + texto + '</a></td>';
  let tds = inicio > 1 ? link(inicio - 1, '...') : '';
  for (let n = inicio; n <= fim; n++) tds += n === atual ? '<td><span>' + n + '</span></td>' : link(n, n);
  if (fim < paginas) tds += link(fim + 1, '...');
  return '<tr class="paginagrid"><td colspan="10"><table><tr>' + tds + '</tr></table></td></tr>';
}
function grade(rel) {
  const f = rel.filtro;
  if (!f.pesquisar) return '';
  if (!rel.linhas.length) return '<table class="grade"><tr><td colspan="10">Sem registro</td></tr></table>';
  const paginas = Math.max(1, Math.ceil(rel.linhas.length / POR_PAGINA));
  const atual = Math.min(f.pagina, paginas);
  const visiveis = f.semPaginacao ? rel.linhas : rel.linhas.slice((atual - 1) * POR_PAGINA, atual * POR_PAGINA);
  const celula = (v, i) => '<td align="' + FORMATO[i][0] + '" style="width:' + FORMATO[i][1] + 'px;">' + esc(v) + '</td>';
  return '<table class="grade"><tr>' + COLUNAS.map((c) => '<th>' + esc(c) + '</th>').join('') + '</tr>'
    + visiveis.map((l) => '<tr>' + l.map(celula).join('') + '</tr>').join('')
    + '<tr class="rodape"><td>' + rel.total.quantidade + '</td><td colspan="4"></td><td>' + rel.total.compra + '</td><td>' + rel.total.pago + '</td><td>'
    + rel.total.restante + '</td><td colspan="2"></td></tr>'
    + (f.semPaginacao ? '' : paginador(f, rel.linhas.length)) + '</table>';
}
function paginaVendaPeriodo(rel) {
  const f = rel.filtro;
  const rotas = '<table class="caixas"><tr>' + ROTAS_EM_COLUNAS.map((col) => '<td>' + col.map((r) => '<label><input type="checkbox" name="rota" value="' + r + '"'
    + (f.rotas.includes(r) ? ' checked' : '') + '>Rota ' + r + '</label>').join('<br>') + '</td>').join('')
    + '<td><label><input type="checkbox" name="todas"' + (f.todas ? ' checked' : '') + '>Todas</label></td></tr></table>';
  const produtos = '<select name="produto">' + PRODUTOS.map(([v, t]) => '<option value="' + v + '"' + (v === f.produto ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select>';
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório de Vendas por Período</title><link rel="stylesheet" href="/estilo.css"></head><body>'
    + '<div class="painel"><div class="titulo">Relatório de Vendas por Período</div>'
    + '<form method="get" action="/venda-periodo"><input type="hidden" name="pesquisar" value="1"><table class="filtros">'
    + '<tr><td class="rotulo">Rota:</td><td class="moldura">' + rotas + '</td></tr></table>'
    + '<div class="linha"><span class="rotulo">Produto:</span> ' + produtos + '</div>'
    + '<div class="linha"><span class="rotulo">Período:</span> <input type="text" name="de" value="' + esc(f.de) + '" size="10"> <span class="rotulo">à</span> '
    + '<input type="text" name="ate" value="' + esc(f.ate) + '" size="10"> '
    + '<label class="rotulo"><input type="checkbox" name="semPaginacao"' + (f.semPaginacao ? ' checked' : '') + '>Sem paginação</label> '
    + '<button type="submit">Pesquisar</button> <button type="button" onclick="window.print()">Imprimir</button></div></form>'
    + grade(rel) + '</div></body></html>';
}
module.exports = { COLUNAS, PRODUTOS, POR_PAGINA, relatorioVendaPeriodo, paginaVendaPeriodo, lerFiltroVendaPeriodo };

},
"telas/cadastros.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const { dinheiro, esc } = require('./formato');
const NOME = new Intl.Collator('pt-BR');
const CADASTROS = {
  rota: { titulo: 'Rotas', tela: 'cadastro.rota.rota', colunas: ['Código', 'Descrição', 'Telefone'], campos: ['Código', 'Descrição'], padrao: 'Código', ordem: 'codigo',
    sql: `select codigo::text as c0, descricao as c1, telefone as c2, codigo, descricao from legado.rota` },
  bairro: { titulo: 'Bairros', tela: 'cadastro.rota.bairro', colunas: ['Cidade', 'Bairro', 'Ordem', 'Rota'], campos: ['Código', 'Descrição', 'Rota'], padrao: 'Código', ordem: 'n',
    sql: `select cidade as c0, bairro as c1, ordem::text as c2, case when rota is null then '' else 'Rota ' || rota end as c3, null::bigint as codigo, bairro as descricao, rota, n from legado.bairro` },
  cidade: { titulo: 'Cidades', tela: 'cadastro.rota.cidade', colunas: ['Código', 'Descrição'], campos: ['Código', 'Descrição'], padrao: 'Código', ordem: 'lida',
    sql: `select codigo::text as c0, descricao as c1, codigo, descricao from legado.cidade` },
  atividade: { titulo: 'Atividade', tela: 'cadastro.atividade.atividade', colunas: ['Código', 'Descrição'], campos: ['Código', 'Descrição'], padrao: 'Descrição', ordem: 'descricao',
    sql: `select codigo::text as c0, descricao as c1, codigo, descricao from legado.atividade` },
  produto: { titulo: 'Produtos', tela: 'cadastro.produto.produto', colunas: ['Código', 'Descrição', 'Unidade', 'Valor'], campos: ['Código', 'Descrição'], padrao: 'Descrição', ordem: 'descricao',
    sql: `select codigo::text as c0, descricao as c1, unidade as c2, valor::text as c3, codigo, descricao from legado.produto`, dinheiro: [3] },
  unidade: { titulo: 'Unidades', tela: 'cadastro.unidade.unidade', colunas: ['Código', 'Descrição'], campos: ['Código', 'Descrição'], padrao: 'Descrição', ordem: 'lida',
    sql: `select distinct on (bruto.inteiro(dados->>'Código')) dados->>'Código' as c0, dados->>'Descrição' as c1, bruto.inteiro(dados->>'Código') as codigo, dados->>'Descrição' as descricao
          from bruto.linha_lida where tela = 'cadastro.unidade.unidade' and grade = 'gridRegistros' and dados->>'Código' is not null
          order by bruto.inteiro(dados->>'Código'), lido_em desc, leitura_id desc` },
  conta: { titulo: 'Contas Bancárias e Caixas', tela: 'cadastro.conta.conta', colunas: ['Código', 'Descrição', 'Banco', 'Agência', 'Conta'], campos: ['Código', 'Descrição'], padrao: 'Descrição', ordem: 'lida',
    sql: `select codigo::text as c0, descricao as c1, banco as c2, agencia as c3, conta as c4, codigo, descricao from legado.conta` },
  condpagamento: { titulo: 'Condições de Pagamento', tela: 'cadastro.condpagamento.condpagamento', colunas: ['Código', 'Descrição', 'Parcelas'], campos: ['Código', 'Descrição'], padrao: 'Descrição', ordem: 'lida',
    sql: `select codigo::text as c0, descricao as c1, parcelas::text as c2, codigo, descricao from legado.cond_pagamento` },
};
function lerFiltroCadastro(params) {
  const tipo = CADASTROS[params.get('tipo')] ? params.get('tipo') : 'rota';
  const cad = CADASTROS[tipo];
  const campo = cad.campos.includes(params.get('campo')) ? params.get('campo') : cad.padrao;
  return { tipo, campo, texto: (params.get('texto') || '').trim(), pesquisar: params.has('pesquisar') };
}
const ORDEM_LIDA = (tela) => `left join (select bruto.inteiro(dados->>'Código') as cod, min(n) as pos from bruto.linha_lida
    where grade = 'gridRegistros' and leitura_id = (select id from bruto.leitura where tela = '${tela}' and tipo = 'resultado' order by lido_em desc, id desc limit 1)
    group by 1) o on o.cod = x.codigo`;
async function cadastroDeApoio(db, filtro) {
  const cad = CADASTROS[filtro.tipo];
  const rel = { cadastro: cad, filtro, linhas: [] };
  if (!filtro.pesquisar) return rel;
  if (filtro.campo === 'Código' && !/^\d+$/.test(filtro.texto)) return rel;
  if (filtro.campo === 'Rota' && !/^\d+$/.test(filtro.texto.replace(/^rota\s*/i, ''))) return rel;
  const onde = filtro.campo === 'Código' ? 'x.codigo = $1::bigint'
    : filtro.campo === 'Rota' ? 'x.rota = $1::int'
    : "($1 = '' or x.descricao ilike '%' || $1 || '%')";
  const valor = filtro.campo === 'Rota' ? filtro.texto.replace(/^rota\s*/i, '') : filtro.texto;
  const ordem = { codigo: 'x.codigo', descricao: 'x.codigo', n: 'x.n', lida: 'o.pos nulls last, x.codigo' }[cad.ordem];
  const { rows } = await db.query(`select x.* from (${cad.sql}) x ${cad.ordem === 'lida' ? ORDEM_LIDA(cad.tela) : ''} where ${onde} order by ${ordem}`, [valor]);
  if (cad.ordem === 'descricao') rows.sort((a, b) => NOME.compare(a.descricao || '', b.descricao || '') || Number(a.codigo) - Number(b.codigo));
  rel.linhas = rows.map((r) => cad.colunas.map((_, i) => ((cad.dinheiro || []).includes(i) ? dinheiro(r['c' + i]) : r['c' + i] == null ? '' : String(r['c' + i]))));
  return rel;
}
function paginaCadastro(rel) {
  const { cadastro: cad, filtro: f } = rel;
  const abas = Object.entries(CADASTROS).map(([k, c]) => (k === f.tipo ? '<b>' + esc(c.titulo) + '</b>' : '<a href="/cadastros?tipo=' + k + '">' + esc(c.titulo) + '</a>')).join(' | ');
  const opcoes = cad.campos.map((c) => '<option' + (c === f.campo ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
  const grade = !f.pesquisar ? '' : !rel.linhas.length ? '<table class="grade"><tr><td>Sem registro</td></tr></table>'
    : '<table class="grade"><tr>' + cad.colunas.map((c) => '<th>' + esc(c) + '</th>').join('') + '</tr>'
      + rel.linhas.map((l) => '<tr>' + l.map((v) => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') + '</table>';
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + esc(cad.titulo) + '</title><link rel="stylesheet" href="/estilo.css"></head><body>'
    + '<div class="painel"><div class="linha">' + abas + '</div><div class="titulo">' + esc(cad.titulo) + '</div>'
    + '<form method="get" action="/cadastros"><input type="hidden" name="tipo" value="' + esc(f.tipo) + '"><input type="hidden" name="pesquisar" value="1">'
    + '<div class="linha"><span class="rotulo">Campo Pesquisa:</span> <select name="campo">' + opcoes + '</select> '
    + '<input type="text" name="texto" value="' + esc(f.texto) + '"> <button type="submit">Pesquisar</button></div></form>'
    + grade + '</div></body></html>';
}
module.exports = { CADASTROS, lerFiltroCadastro, cadastroDeApoio, paginaCadastro };

},
"telas/confere-pagamento.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const COLUNAS = ['Cliente', 'Nome', 'Venda', 'Dt. Compra', 'Vlr. Compra', '1º Venc.', 'Vlr. Pago', '% Pago', '2º Venc.', 'Vlr. Pago', '% Pago'];
const FORMATO = [['left', 50], ['left', 250], ['left', 50], ['center', 80], ['right', 80], ['center', 80], ['right', 80], ['right', 70], ['center', 80], ['right', 80], ['right', 70]];
const ROTAS_EM_COLUNAS = [[0, 1, 2, 3], [4, 5, 6], [7, 8, 9], [10, 11, 12], [13, 14, 15], [16, 17, 18], [19, 20, 21], [22, 23, 24], [25, 26, 27], [28, 29, 30]];
const POR_PAGINA = 10;
const { dinheiro, esc } = require('./formato');
function hoje(agora = new Date()) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(agora);
}
const isoDe = (br) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br || ''); return m && !Number.isNaN(Date.parse(m[3] + '-' + m[2] + '-' + m[1])) ? m[3] + '-' + m[2] + '-' + m[1] : null; };
const centavos = (v) => (v === null || v === undefined || v === '' ? 0 : Math.round(Number(v) * 100));
const reais = (c) => dinheiro((c / 100).toFixed(2));
const pct = (pago, compra) => (compra > 0 ? (Math.round((pago * 10000) / compra) / 100).toFixed(2).replace('.', ',') + ' %' : '');
function lerFiltroConferePagamento(params, agora = new Date()) {
  const rotas = [...new Set(params.getAll('rota').map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 30))].sort((a, b) => a - b);
  const de = params.get('de'), ate = params.get('ate'), pagina = Number(params.get('pagina'));
  return {
    pesquisar: params.has('pesquisar'), rotas, de: isoDe(de) ? de : hoje(agora), ate: isoDe(ate) ? ate : hoje(agora),
    semPaginacao: params.has('semPaginacao'), pagina: Number.isInteger(pagina) && pagina > 0 ? pagina : 1,
  };
}
async function relatorioConferePagamento(db, filtro) {
  const rel = { colunas: COLUNAS, filtro, linhas: [], total: null };
  if (!filtro.pesquisar) return rel;
  const { rows } = await db.query(`
    select pe.codigo::text as cliente, pe.nome, v.numero::text as venda, to_char(v.data_compra, 'DD/MM/YYYY') as compra,
           coalesce(v.vlr_compra, v.vlr_liquido)::text as vlr_compra,
           to_char(v.venc_1, 'DD/MM/YYYY') as venc_1, to_char(v.venc_2, 'DD/MM/YYYY') as venc_2,
           (select sum(p.valor) from legado.pagamento p where p.venda_numero = v.numero and p.data <= v.venc_1)::text as pago_1,
           (select sum(p.valor) from legado.pagamento p where p.venda_numero = v.numero and p.data > v.venc_1 and p.data <= v.venc_2)::text as pago_2
    from legado.venda v join legado.pessoa pe on pe.codigo = v.pessoa_codigo
      left join legado.rota_do_cliente rv on rv.cliente = pe.codigo
    where v.data_compra between $1::date and $2::date and (cardinality($3::int[]) = 0 or coalesce(rv.rota, pe.rota) = any($3::int[]))
    order by v.data_compra, v.numero`, [isoDe(filtro.de), isoDe(filtro.ate), filtro.rotas]);
  const soma = { compra: 0, p1: 0, p2: 0 };
  for (const r of rows) {
    const compra = centavos(r.vlr_compra), p1 = centavos(r.pago_1), p2 = centavos(r.pago_2);
    soma.compra += compra; soma.p1 += p1; soma.p2 += p2;
    rel.linhas.push([r.cliente, r.nome || '', r.venda, r.compra || '', dinheiro(r.vlr_compra), r.venc_1 || '',
      p1 ? reais(p1) : '', p1 ? pct(p1, compra) : '', r.venc_2 || '', p2 ? reais(p2) : '', p1 + p2 ? pct(p1 + p2, compra) : '']);
  }
  rel.total = { quantidade: String(rows.length), compra: reais(soma.compra), pago1: reais(soma.p1), pct1: pct(soma.p1, soma.compra) || '0,00 %',
    pago2: reais(soma.p2), pct2: pct(soma.p1 + soma.p2, soma.compra) || '0,00 %' };
  return rel;
}
function enderecoDaPagina(f, pagina) {
  const p = new URLSearchParams({ pesquisar: '1' });
  f.rotas.forEach((r) => p.append('rota', r));
  p.set('de', f.de); p.set('ate', f.ate); p.set('pagina', pagina);
  return '/confere-pagamento?' + esc(p.toString());
}
function paginador(f, total) {
  const paginas = Math.ceil(total / POR_PAGINA);
  if (paginas <= 1) return '';
  const atual = Math.min(f.pagina, paginas);
  const inicio = Math.floor((atual - 1) / 10) * 10 + 1, fim = Math.min(inicio + 9, paginas);
  const link = (n, texto) => '<td><a href="' + enderecoDaPagina(f, n) + '">' + texto + '</a></td>';
  let tds = inicio > 1 ? link(inicio - 1, '...') : '';
  for (let n = inicio; n <= fim; n++) tds += n === atual ? '<td><span>' + n + '</span></td>' : link(n, n);
  if (fim < paginas) tds += link(fim + 1, '...');
  return '<tr class="paginagrid"><td colspan="11"><table><tr>' + tds + '</tr></table></td></tr>';
}
function grade(rel) {
  const f = rel.filtro;
  if (!f.pesquisar) return '';
  if (!rel.linhas.length) return '<table class="grade"><tr><td colspan="11">Sem registro</td></tr></table>';
  const paginas = Math.max(1, Math.ceil(rel.linhas.length / POR_PAGINA));
  const atual = Math.min(f.pagina, paginas);
  const visiveis = f.semPaginacao ? rel.linhas : rel.linhas.slice((atual - 1) * POR_PAGINA, atual * POR_PAGINA);
  const celula = (v, i) => '<td align="' + FORMATO[i][0] + '" style="width:' + FORMATO[i][1] + 'px;">' + esc(v) + '</td>';
  const t = rel.total;
  return '<table class="grade"><tr>' + COLUNAS.map((c) => '<th>' + esc(c) + '</th>').join('') + '</tr>'
    + visiveis.map((l) => '<tr>' + l.map(celula).join('') + '</tr>').join('')
    + '<tr class="rodape"><td>' + t.quantidade + '</td><td colspan="3"></td><td>' + t.compra + '</td><td></td><td>' + t.pago1 + '</td><td>' + t.pct1
    + '</td><td></td><td>' + t.pago2 + '</td><td>' + t.pct2 + '</td></tr>'
    + (f.semPaginacao ? '' : paginador(f, rel.linhas.length)) + '</table>';
}
function paginaConferePagamento(rel) {
  const f = rel.filtro;
  const rotas = '<table class="caixas"><tr>' + ROTAS_EM_COLUNAS.map((col) => '<td>' + col.map((r) => '<label><input type="checkbox" name="rota" value="' + r + '"'
    + (f.rotas.includes(r) ? ' checked' : '') + '>Rota ' + r + '</label>').join('<br>') + '</td>').join('') + '</tr></table>';
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Conferência de Pagamento</title><link rel="stylesheet" href="/estilo.css"></head><body>'
    + '<div class="painel"><div class="titulo">Conferência de Pagamento</div>'
    + '<form method="get" action="/confere-pagamento"><input type="hidden" name="pesquisar" value="1"><table class="filtros">'
    + '<tr><td class="rotulo">Rota:</td><td class="moldura">' + rotas + '</td></tr></table>'
    + '<div class="linha"><span class="rotulo">Período:</span> <input type="text" name="de" value="' + esc(f.de) + '" size="10"> <span class="rotulo">à</span> '
    + '<input type="text" name="ate" value="' + esc(f.ate) + '" size="10"> '
    + '<label class="rotulo"><input type="checkbox" name="semPaginacao"' + (f.semPaginacao ? ' checked' : '') + '>Sem paginação</label> '
    + '<button type="submit">Pesquisar</button> <button type="button" onclick="window.print()">Imprimir</button></div></form>'
    + grade(rel) + '</div></body></html>';
}
module.exports = { COLUNAS, POR_PAGINA, relatorioConferePagamento, paginaConferePagamento, lerFiltroConferePagamento };

},
"telas/remonte.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const COLUNAS = ['Cliente', 'Nome', 'Bairro', 'Telefone', 'Celular', 'Vlr.Restante', 'Vlr.Remonte', 'Qt. Compra'];
const FORMATO = ['left', 'left', 'left', 'left', 'left', 'right', 'right', 'right'];
const ROTAS = Array.from({ length: 31 }, (_, i) => i).sort((a, b) => String(a).localeCompare(String(b)));
const SITUACOES = [['0', 'Cancelado'], ['1', 'Ativo'], ['2', 'SPC'], ['3', 'Cobrança'], ['4', 'Forum'], ['5', 'Protestado'], ['6', 'Descontado'], ['7', 'Cenprot']];
const VALOR_CESTA = 64000;
const POR_PAGINA = 10;
const { dinheiro, esc } = require('./formato');
const hoje = (agora) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(agora);
const haDias = (agora, n) => hoje(new Date(agora.getTime() - n * 864e5));
const isoDe = (br) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br || ''); return m && !Number.isNaN(Date.parse(m[3] + '-' + m[2] + '-' + m[1])) ? m[3] + '-' + m[2] + '-' + m[1] : null; };
const centavos = (v) => (v === null || v === undefined || v === '' ? 0 : Math.round(Number(v) * 100));
const reais = (c) => dinheiro((c < 0 ? '-' : '') + (Math.abs(c) / 100).toFixed(2));
function lerFiltroRemonte(params, agora = new Date()) {
  const rota = params.get('rota'), qt = Number(params.get('qtCompra')), pagina = Number(params.get('pagina'));
  const de = params.get('de'), ate = params.get('ate');
  const situacoes = params.has('pesquisar') ? params.getAll('situacao').filter((s) => SITUACOES.some(([v]) => v === s)) : ['1'];
  return {
    pesquisar: params.has('pesquisar'),
    rota: rota === 'todas' ? 'todas' : ROTAS.includes(Number(rota)) && rota !== '' && rota !== null ? Number(rota) : ROTAS[0],
    qtCompra: Number.isInteger(qt) && qt > 0 ? qt : null,
    de: isoDe(de) ? de : haDias(agora, 90), ate: isoDe(ate) ? ate : hoje(agora), situacoes,
    semPaginacao: params.has('semPaginacao'), pagina: Number.isInteger(pagina) && pagina > 0 ? pagina : 1,
  };
}
async function relatorioRemonte(db, filtro) {
  const rel = { colunas: COLUNAS, filtro, linhas: [], total: null };
  if (!filtro.pesquisar) return rel;
  const nomes = SITUACOES.filter(([v]) => filtro.situacoes.includes(v)).map(([, n]) => n);
  const { rows } = await db.query(`
    with ultima as materialized (select id, bruto.dia(lido_em) as dia from bruto.leitura
                                 where tela = 'captura.cobrancaDiaria' order by lido_em desc, id desc limit 1),
    na_captura as materialized (select distinct bruto.inteiro(l.dados->>'Venda') as venda from bruto.linha_lida l
                                join ultima u on u.id = l.leitura_id where l.dados->>'Venda' <> ''),
    aberta as (select v.pessoa_codigo as cliente, v.vlr_restante from legado.venda v
               where v.data_compra between $1::date and $2::date and v.em_aberto and v.vlr_restante > 0
                 and (v.numero in (select venda from na_captura) or v.data_compra >= (select dia from ultima))),
    remonte as materialized (select cliente, count(*) as qt, sum(vlr_restante) as restante from aberta group by cliente
                             having count(*) >= greatest(2, coalesce($3::int, 2))),
    posicao as (select pessoa, min(posicao) as p from legado.ordem_cobranca group by pessoa)
    select pe.codigo::text as cliente, pe.nome, pe.bairro, pe.telefone, pe.celular, m.restante::text as restante, m.qt
    from remonte m join legado.pessoa pe on pe.codigo = m.cliente
      left join legado.rota_do_cliente rv on rv.cliente = m.cliente left join posicao po on po.pessoa = m.cliente
    where ($4::int is null or coalesce(rv.rota, pe.rota) = $4::int)
      and (pe.situacao is null or pe.situacao = any($5::text[]))
    order by po.p nulls last, pe.codigo`,
  [isoDe(filtro.de), isoDe(filtro.ate), filtro.qtCompra, filtro.rota === 'todas' ? null : filtro.rota, nomes]);
  let restante = 0, qt = 0;
  for (const r of rows) {
    const c = centavos(r.restante);
    restante += c; qt += Number(r.qt);
    rel.linhas.push([r.cliente, r.nome || '', r.bairro || '', r.telefone || '', r.celular || '', reais(c), reais(c - VALOR_CESTA), String(r.qt)]);
  }
  rel.total = { quantidade: String(rows.length), restante: reais(restante), qtCompra: dinheiro(String(qt)) };
  return rel;
}
function enderecoDaPagina(f, pagina) {
  const p = new URLSearchParams({ pesquisar: '1', rota: String(f.rota) });
  if (f.qtCompra) p.set('qtCompra', f.qtCompra);
  p.set('de', f.de); p.set('ate', f.ate);
  f.situacoes.forEach((s) => p.append('situacao', s));
  p.set('pagina', pagina);
  return '/remonte?' + esc(p.toString());
}
function paginador(f, total) {
  const paginas = Math.ceil(total / POR_PAGINA);
  if (paginas <= 1) return '';
  const atual = Math.min(f.pagina, paginas);
  const inicio = Math.floor((atual - 1) / 10) * 10 + 1, fim = Math.min(inicio + 9, paginas);
  const link = (n, texto) => '<td><a href="' + enderecoDaPagina(f, n) + '">' + texto + '</a></td>';
  let tds = inicio > 1 ? link(inicio - 1, '...') : '';
  for (let n = inicio; n <= fim; n++) tds += n === atual ? '<td><span>' + n + '</span></td>' : link(n, n);
  if (fim < paginas) tds += link(fim + 1, '...');
  return '<tr class="paginagrid"><td colspan="8"><table><tr>' + tds + '</tr></table></td></tr>';
}
function grade(rel) {
  const f = rel.filtro;
  if (!f.pesquisar) return '';
  if (!rel.linhas.length) return '<table class="grade"><tr><td colspan="8">Sem registro</td></tr></table>';
  const paginas = Math.max(1, Math.ceil(rel.linhas.length / POR_PAGINA));
  const atual = Math.min(f.pagina, paginas);
  const visiveis = f.semPaginacao ? rel.linhas : rel.linhas.slice((atual - 1) * POR_PAGINA, atual * POR_PAGINA);
  const t = rel.total;
  return '<table class="grade"><tr>' + COLUNAS.map((c) => '<th>' + esc(c) + '</th>').join('') + '</tr>'
    + visiveis.map((l) => '<tr>' + l.map((v, i) => '<td align="' + FORMATO[i] + '">' + esc(v) + '</td>').join('') + '</tr>').join('')
    + '<tr class="rodape"><td>' + t.quantidade + '</td><td colspan="4"></td><td>' + t.restante + '</td><td>' + t.qtCompra + '</td><td></td></tr>'
    + (f.semPaginacao ? '' : paginador(f, rel.linhas.length)) + '</table>';
}
function paginaRemonte(rel) {
  const f = rel.filtro;
  const opcoes = ROTAS.map((r) => '<option value="' + r + '"' + (f.rota === r ? ' selected' : '') + '>Rota ' + r + '</option>').join('')
    + '<option value="todas"' + (f.rota === 'todas' ? ' selected' : '') + '>Todas</option>';
  const situacoes = SITUACOES.map(([v, n]) => '<label><input type="checkbox" name="situacao" value="' + v + '"' + (f.situacoes.includes(v) ? ' checked' : '') + '>' + n + '</label>').join(' ');
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório de Remonte</title><link rel="stylesheet" href="/estilo.css"></head><body>'
    + '<div class="painel"><div class="titulo">Relatório de Remonte</div>'
    + '<form method="get" action="/remonte"><input type="hidden" name="pesquisar" value="1">'
    + '<div class="linha"><span class="rotulo">Rota:</span> <select name="rota">' + opcoes + '</select> '
    + '<span class="rotulo">Qt. Compra:</span> <input type="text" name="qtCompra" value="' + esc(f.qtCompra || '') + '" size="4"> '
    + '<span class="rotulo">Período:</span> <input type="text" name="de" value="' + esc(f.de) + '" size="10"> <span class="rotulo">à</span> '
    + '<input type="text" name="ate" value="' + esc(f.ate) + '" size="10"></div>'
    + '<div class="linha"><span class="rotulo">Situação:</span> ' + situacoes + '</div>'
    + '<div class="linha"><label class="rotulo"><input type="checkbox" name="semPaginacao"' + (f.semPaginacao ? ' checked' : '') + '>Sem paginação</label> '
    + '<button type="submit">Pesquisar</button> <button type="button" onclick="window.print()">Imprimir</button></div></form>'
    + grade(rel) + '</div></body></html>';
}
module.exports = { COLUNAS, POR_PAGINA, VALOR_CESTA, relatorioRemonte, paginaRemonte, lerFiltroRemonte };

},
"telas/sem-compra.js": function (module, exports, require, __dirname, __filename, Buffer, process) {
const COLUNAS = ['', 'Pessoa', 'Nome', 'Telefone', 'Celular', 'Bairro', 'Valor Compra', 'Valor Pago', 'Dias Quitação', 'Qt.Pgto.', 'Qt.Compra', 'Dt. Carta', ''];
const FORMATO = ['center', 'left', 'left', 'left', 'left', 'left', 'right', 'right', 'right', 'right', 'right', 'center', 'center'];
const ROTAS = Array.from({ length: 31 }, (_, i) => i).sort((a, b) => String(a).localeCompare(String(b)));
const POR_PAGINA = 10;
const { dinheiro, esc } = require('./formato');
const hoje = (agora) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(agora);
const haDias = (agora, n) => hoje(new Date(agora.getTime() - n * 864e5));
const isoDe = (br) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br || ''); return m && !Number.isNaN(Date.parse(m[3] + '-' + m[2] + '-' + m[1])) ? m[3] + '-' + m[2] + '-' + m[1] : null; };
const inteiroOu = (v, padrao) => (v === null || v === undefined ? padrao : /^\d+$/.test(String(v).trim()) ? Number(v) : v === '' ? null : padrao);
function lerFiltroSemCompra(params, agora = new Date()) {
  const data = (nome, padrao) => (isoDe(params.get(nome)) ? params.get(nome) : padrao);
  const rota = params.get('rota'), pagina = Number(params.get('pagina'));
  return {
    pesquisar: params.has('pesquisar'),
    diasQuitacao: inteiroOu(params.get('diasQuitacao'), 70), qtPgto: inteiroOu(params.get('qtPgto'), 2), qtCompra: inteiroOu(params.get('qtCompra'), 0),
    compraDe: data('compraDe', haDias(agora, 180)), compraAte: data('compraAte', haDias(agora, 91)),
    semDe: data('semDe', haDias(agora, 90)), semAte: data('semAte', haDias(agora, 30)),
    rota: rota === 'todas' ? 'todas' : rota !== null && rota !== '' && ROTAS.includes(Number(rota)) ? Number(rota) : ROTAS[0],
    semPaginacao: params.has('semPaginacao'), pagina: Number.isInteger(pagina) && pagina > 0 ? pagina : 1,
  };
}
async function relatorioSemCompra(db, f) {
  const rel = { colunas: COLUNAS, filtro: f, linhas: [] };
  if (!f.pesquisar) return rel;
  const { rows } = await db.query(`
    with em_aberto as materialized (select distinct pessoa_codigo as cliente from legado.venda where em_aberto and pessoa_codigo is not null),
    cliente as materialized (select pessoa_codigo as cliente, count(*) as qt_compra, max(data_compra) as ultima_compra
                             from legado.venda group by pessoa_codigo
                             having max(data_compra) between $1::date and $2::date
                                and count(*) filter (where data_compra between $3::date and $4::date) = 0),
    ultima_venda as materialized (select distinct on (v.pessoa_codigo) v.pessoa_codigo as cliente, v.numero, v.data_compra,
                                    coalesce(v.vlr_liquido, v.vlr_compra) as liquido, v.vlr_restante
                                  from legado.venda v join cliente c on c.cliente = v.pessoa_codigo
                                  where c.cliente not in (select cliente from em_aberto)
                                  order by v.pessoa_codigo, v.data_compra desc, v.numero desc),
    pago as (select u.*, (select count(*) from legado.pagamento p where p.venda_numero = u.numero) as qt_pgto,
                    (select sum(p.valor) from legado.pagamento p where p.venda_numero = u.numero) as soma,
                    (select max(p.data) from legado.pagamento p where p.venda_numero = u.numero) as ultimo
             from ultima_venda u)
    select pe.codigo::text as pessoa, pe.nome, pe.telefone, pe.celular, pe.bairro,
           (case when p.soma > 0 then greatest(p.soma, p.liquido) when p.liquido > p.vlr_restante then p.liquido - p.vlr_restante end)::text as valor_pago,
           (p.ultimo - p.data_compra) as dias, p.qt_pgto, c.qt_compra
    from pago p join cliente c on c.cliente = p.cliente join legado.pessoa pe on pe.codigo = p.cliente
      left join legado.rota_do_cliente rv on rv.cliente = p.cliente
    where ($5::int is null or coalesce(rv.rota, pe.rota) = $5::int)
      and ($6::int is null or p.qt_pgto <= $6::int)
      and ($7::int is null or p.ultimo is null or p.ultimo - p.data_compra <= $7::int)
      and ($8::int is null or c.qt_compra >= $8::int)
    order by pe.codigo`,
  [isoDe(f.compraDe), isoDe(f.compraAte), isoDe(f.semDe), isoDe(f.semAte), f.rota === 'todas' ? null : f.rota, f.qtPgto, f.diasQuitacao, f.qtCompra || null]);
  rel.linhas = rows.map((r) => ['', r.pessoa, r.nome || '', r.telefone || '', r.celular || '', r.bairro || '', '',
    r.valor_pago ? dinheiro(r.valor_pago) : '', r.dias === null ? '' : String(r.dias), String(r.qt_pgto), String(r.qt_compra), '', '']);
  return rel;
}
function enderecoDaPagina(f, pagina) {
  const p = new URLSearchParams({ pesquisar: '1', diasQuitacao: f.diasQuitacao ?? '', qtPgto: f.qtPgto ?? '', qtCompra: f.qtCompra ?? '',
    compraDe: f.compraDe, compraAte: f.compraAte, semDe: f.semDe, semAte: f.semAte, rota: String(f.rota), pagina });
  return '/sem-compra?' + esc(p.toString());
}
function paginador(f, total) {
  const paginas = Math.ceil(total / POR_PAGINA);
  if (paginas <= 1) return '';
  const atual = Math.min(f.pagina, paginas);
  const inicio = Math.floor((atual - 1) / 10) * 10 + 1, fim = Math.min(inicio + 9, paginas);
  const link = (n, texto) => '<td><a href="' + enderecoDaPagina(f, n) + '">' + texto + '</a></td>';
  let tds = inicio > 1 ? link(inicio - 1, '...') : '';
  for (let n = inicio; n <= fim; n++) tds += n === atual ? '<td><span>' + n + '</span></td>' : link(n, n);
  if (fim < paginas) tds += link(fim + 1, '...');
  return '<tr class="paginagrid"><td colspan="13"><table><tr>' + tds + '</tr></table></td></tr>';
}
function grade(rel) {
  const f = rel.filtro;
  if (!f.pesquisar) return '';
  if (!rel.linhas.length) return '<table class="grade"><tr><td colspan="13">Sem registro</td></tr></table>';
  const paginas = Math.max(1, Math.ceil(rel.linhas.length / POR_PAGINA));
  const atual = Math.min(f.pagina, paginas);
  const visiveis = f.semPaginacao ? rel.linhas : rel.linhas.slice((atual - 1) * POR_PAGINA, atual * POR_PAGINA);
  const celula = (v, i, l) => '<td align="' + FORMATO[i] + '">' + (i === 0 ? '<input type="checkbox" disabled>'
    : i === 12 ? '<a href="/ficha?pessoa=' + esc(l[1]) + '">Detalhes</a>' : esc(v)) + '</td>';
  return '<table class="grade"><tr>' + COLUNAS.map((c) => '<th>' + esc(c) + '</th>').join('') + '</tr>'
    + visiveis.map((l) => '<tr>' + l.map((v, i) => celula(v, i, l)).join('') + '</tr>').join('')
    + (f.semPaginacao ? '' : paginador(f, rel.linhas.length)) + '</table>';
}
function paginaSemCompra(rel) {
  const f = rel.filtro;
  const campo = (rotulo, nome, valor, tam) => '<span class="rotulo">' + rotulo + '</span> <input type="text" name="' + nome + '" value="' + esc(valor ?? '') + '" size="' + tam + '"> ';
  const opcoes = ROTAS.map((r) => '<option value="' + r + '"' + (f.rota === r ? ' selected' : '') + '>Rota ' + r + '</option>').join('')
    + '<option value="todas"' + (f.rota === 'todas' ? ' selected' : '') + '>Todas</option>';
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Clientes sem Compra</title><link rel="stylesheet" href="/estilo.css"></head><body>'
    + '<div class="painel"><div class="titulo">Clientes sem Compra</div>'
    + '<form method="get" action="/sem-compra"><input type="hidden" name="pesquisar" value="1">'
    + '<div class="linha">' + campo('Dias Quitação:', 'diasQuitacao', f.diasQuitacao, 4) + campo('Qt.Pgto:', 'qtPgto', f.qtPgto, 4) + campo('Qt.Compra:', 'qtCompra', f.qtCompra, 4) + '</div>'
    + '<div class="linha">' + campo('Compra:', 'compraDe', f.compraDe, 10) + campo('à', 'compraAte', f.compraAte, 10)
    + campo('Sem Compra:', 'semDe', f.semDe, 10) + campo('à', 'semAte', f.semAte, 10) + '</div>'
    + '<div class="linha"><span class="rotulo">Rota:</span> <select name="rota">' + opcoes + '</select> '
    + '<label class="rotulo"><input type="checkbox" name="semPaginacao"' + (f.semPaginacao ? ' checked' : '') + '>Sem paginação</label> '
    + '<button type="submit">Pesquisar</button></div></form>'
    + grade(rel) + '</div></body></html>';
}
module.exports = { COLUNAS, POR_PAGINA, relatorioSemCompra, paginaSemCompra, lerFiltroSemCompra };

}
};
NodeDaDemo.arquivos['/telas/estilo.css'] = "body { margin: 0; padding: 12px; background: #f6f8fb; color: #1d273b; font: 13px/1.4 system-ui, \"Segoe UI\", Roboto, Arial, sans-serif; }\r\n.painel { background: #fff; border: 1px solid #dce1e7; border-radius: 4px; }\r\n.titulo { padding: 6px 10px; font-weight: 700; background: #eef2f7; border-bottom: 1px solid #dce1e7; }\r\nform { padding: 10px; }\r\n.filtros { border-collapse: separate; border-spacing: 0 4px; }\r\n.rotulo { font-weight: 600; font-size: 12px; white-space: nowrap; }\r\ntd.rotulo { padding-right: 6px; vertical-align: middle; }\r\n.moldura { border: 1px solid #dce1e7; padding: 2px 4px; }\r\n.caixas td { padding: 1px 14px 1px 0; vertical-align: top; white-space: nowrap; }\r\n.linha { margin-top: 6px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }\r\ninput[type=\"text\"], select { font: inherit; padding: 1px 4px; border: 1px solid #c7ced8; border-radius: 2px; }\r\nbutton { font: inherit; padding: 2px 10px; border: 1px solid #c7ced8; border-radius: 3px; background: #f6f8fb; cursor: pointer; }\r\n.grade { border-collapse: collapse; margin: 0 10px 10px; }\r\n.grade th, .grade td { padding: 3px 6px; border-bottom: 1px solid #eef1f4; white-space: nowrap; }\r\n.grade th { background: #eef2f7; font-size: 12px; text-align: left; }\r\n.grade tr:nth-child(odd) td { background: #fafbfc; }\r\n.grade .rodape td { font-weight: 700; text-align: right; background: #eef2f7; }\r\n.grade .paginagrid td { background: #fff; border: 0; }\r\n.grade .paginagrid table td { padding: 2px 5px; }\r\n.cabecalho td { padding: 1px 6px 1px 0; }\r\ninput[readonly] { background: #f6f8fb; }\r\n.aba { margin: 10px; border: 1px solid #dce1e7; border-radius: 4px; }\r\n.aba-titulo { display: inline-block; padding: 4px 12px; font-weight: 600; border-bottom: 2px solid #206bc4; }\r\n.aba .grade { margin: 0 6px 6px; }\r\n.pgto { position: relative; cursor: default; font-size: 11px; color: #206bc4; }\r\n.pgto-lista { display: none; position: absolute; left: 0; top: 100%; z-index: 2; background: #fff; border: 1px solid #c7ced8; box-shadow: 0 2px 6px rgba(0,0,0,.15); }\r\n.pgto:hover .pgto-lista { display: block; }\r\n.caixa-pesquisa { margin: 0 10px 10px; }\r\n@media print { body { background: #fff; padding: 0; } form { display: none; } .painel { border: 0; } }\r\n\r\n\r\n.resumo { border-collapse: separate; border-spacing: 8px; margin: 6px 0; }\r\n.resumo .quadro { border: 1px solid #ccc; padding: 6px 10px; vertical-align: top; min-width: 170px; }\r\n.vazio { padding: 10px; color: #2a6e2a; }\r\n\r\n\r\n.aviso { margin: 6px 0; padding: 6px 8px; border: 1px solid #c9a227; background: #fff8e1; color: #5a4500; }\r\n\r\n.acao { display: inline-block; margin: 0 2px; padding: 1px 8px; border: 1px solid #0d1b40; border-radius: 4px; background: #fff; color: #0d1b40; text-decoration: none; font-size: 12px; }\r\n.acao:hover { background: #0d1b40; color: #fff; }\r\n";
