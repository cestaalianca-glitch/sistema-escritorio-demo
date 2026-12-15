(function (g) {
  const texto = new TextEncoder();
  const bytesDe = (v, cod) => {
    if (v instanceof Uint8Array) return v;
    if (v instanceof ArrayBuffer) return new Uint8Array(v);
    if (Array.isArray(v)) return Uint8Array.from(v);
    const s = String(v);
    if (cod === 'hex') return Uint8Array.from(s.match(/../g) || [], (x) => parseInt(x, 16));
    if (cod === 'base64' || cod === 'base64url') return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    if (cod === 'latin1' || cod === 'binary') return Uint8Array.from(s, (c) => c.charCodeAt(0));
    return texto.encode(s);
  };
  class Buffer extends Uint8Array {
    static from(v, cod) { const b = bytesDe(v, cod); const n = new Buffer(b.length); n.set(b); return n; }
    static alloc(n) { return new Buffer(n); }
    static isBuffer(v) { return v instanceof Buffer; }
    static byteLength(v) { return bytesDe(v).length; }
    static concat(l) { const n = new Buffer(l.reduce((s, b) => s + b.length, 0)); let i = 0; for (const b of l) { n.set(b, i); i += b.length; } return n; }
    toString(cod = 'utf8', de = 0, ate = this.length) {
      const b = Uint8Array.prototype.slice.call(this, de, ate);
      if (cod === 'hex') return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
      if (cod === 'utf8' || cod === 'utf-8') return new TextDecoder().decode(b);
      let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
      if (cod === 'latin1' || cod === 'binary') return s;
      const b64 = btoa(s);
      return cod === 'base64url' ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b64;
    }
    indexOf(v, de = 0) {
      if (typeof v === 'number') return super.indexOf(v, de);
      const p = bytesDe(v);
      fora: for (let i = de; i <= this.length - p.length; i++) { for (let j = 0; j < p.length; j++) if (this[i + j] !== p[j]) continue fora; return i; }
      return -1;
    }
    equals(o) { return this.length === o.length && this.every((x, i) => x === o[i]); }
  }
  const K = Uint32Array.from({ length: 64 }, (_, i) => { let n = 0, c = 2; for (; ; c++) { let primo = true; for (let d = 2; d * d <= c; d++) if (c % d === 0) { primo = false; break; } if (primo && n++ === i) break; } return (Math.cbrt(c) % 1) * 4294967296; });
  function sha256(dados) {
    const H = Uint32Array.of(0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19);
    const n = dados.length, total = ((n + 8) >> 6) + 1, m = new Uint8Array(total * 64), w = new Uint32Array(64), vista = new DataView(m.buffer);
    m.set(dados); m[n] = 0x80; vista.setUint32(m.length - 8, Math.floor(n / 536870912)); vista.setUint32(m.length - 4, (n << 3) >>> 0);
    const gira = (x, k) => (x >>> k) | (x << (32 - k));
    for (let b = 0; b < total; b++) {
      for (let i = 0; i < 16; i++) w[i] = vista.getUint32(b * 64 + i * 4);
      for (let i = 16; i < 64; i++) { const x = w[i - 15], y = w[i - 2]; w[i] = w[i - 16] + (gira(x, 7) ^ gira(x, 18) ^ (x >>> 3)) + w[i - 7] + (gira(y, 17) ^ gira(y, 19) ^ (y >>> 10)); }
      let [a, b1, c, d, e, f, h1, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (gira(e, 6) ^ gira(e, 11) ^ gira(e, 25)) + ((e & f) ^ (~e & h1)) + K[i] + w[i]) | 0;
        const t2 = ((gira(a, 2) ^ gira(a, 13) ^ gira(a, 22)) + ((a & b1) ^ (a & c) ^ (b1 & c))) | 0;
        h = h1; h1 = f; f = e; e = (d + t1) | 0; d = c; c = b1; b1 = a; a = (t1 + t2) | 0;
      }
      [a, b1, c, d, e, f, h1, h].forEach((x, i) => { H[i] += x; });
    }
    const r = new Buffer(32), rv = new DataView(r.buffer);
    H.forEach((x, i) => rv.setUint32(i * 4, x));
    return r;
  }
  const randomBytes = (n) => g.crypto.getRandomValues(new Buffer(n));
  const crypto = {
    createHash() { const p = []; const h = { update(v, cod) { p.push(Buffer.from(v, cod)); return h; }, digest(cod) { const r = sha256(Buffer.concat(p)); return cod ? r.toString(cod) : r; } }; return h; },
    randomBytes,
    randomUUID() { const b = randomBytes(16); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; return b.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'); },
    timingSafeEqual: (a, b) => a.length === b.length && a.every((x, i) => x === b[i]),
  };
  const arrumar = (p) => { const s = []; for (const x of p.split('/')) { if (x === '..') s.pop(); else if (x && x !== '.') s.push(x); } return (p.startsWith('/') ? '/' : '') + s.join('/'); };
  const path = {
    sep: '/', join: (...p) => arrumar(p.filter(Boolean).join('/')) || '.', resolve: (...p) => arrumar(p.reduce((a, x) => (x.startsWith('/') ? x : a + '/' + x), '/')),
    dirname: (p) => p.replace(/\/[^/]*$/, '') || '/', basename: (p, e = '') => { const b = p.replace(/.*\//, ''); return e && b.endsWith(e) ? b.slice(0, -e.length) : b; }, extname: (p) => (/[^/.](\.[^./]*)$/.exec(p) || ['', ''])[1],
  };
  path.posix = path;
  const arquivos = {};
  const naoTem = (p) => Object.assign(new Error('ENOENT: ' + p), { code: 'ENOENT' });
  const fs = {
    existsSync: (p) => p in arquivos, mkdirSync() {}, writeFileSync(p, d) { arquivos[p] = Buffer.from(d); },
    renameSync(a, b) { if (!(a in arquivos)) throw naoTem(a); arquivos[b] = arquivos[a]; delete arquivos[a]; },
    readFileSync(p, o) { if (!(p in arquivos)) throw naoTem(p); const b = Buffer.from(arquivos[p]); return o ? b.toString(typeof o === 'string' ? o : o.encoding) : b; },
    readdirSync: () => [], statSync: (p) => ({ isFile: () => p in arquivos }), unlinkSync(p) { delete arquivos[p]; },
  };
  const process = { env: { ALIANCA_ANEXOS: '/anexos' }, pid: 1, platform: 'linux', argv: [], exit() {} };
  const nada = {};
  const proprios = { fs, path, crypto, http: { createServer: (tratador) => ({ tratador }) }, os: nada, net: nada, https: nada, child_process: nada, pg: nada, url: { URL, URLSearchParams }, util: nada };
  const prontos = {};
  function exigir(nome) {
    if (prontos[nome]) return prontos[nome].exports;
    const fn = g.modulosDoSistema[nome];
    if (!fn) throw new Error('módulo não embutido: ' + nome);
    const modulo = prontos[nome] = { exports: {} };
    const pasta = '/' + path.dirname('/' + nome).slice(1);
    const require = (alvo) => {
      const puro = alvo.replace(/^node:/, '');
      if (!alvo.startsWith('.')) { if (puro in proprios) return proprios[puro]; throw new Error('sem ' + alvo + ' no navegador'); }
      const p = path.join(pasta, alvo).slice(1);
      return exigir(g.modulosDoSistema[p] ? p : p + '.js');
    };
    require.main = null;
    fn.call(modulo.exports, modulo, modulo.exports, require, pasta, pasta + '/' + path.basename(nome), Buffer, process);
    return modulo.exports;
  }
  function pedir(tratador, { metodo = 'GET', url, cabecalhos = {}, corpo = null }) {
    return new Promise((ok, falhou) => {
      const ouvintes = {}; let entregue = false;
      const entregar = () => { if (entregue) return; entregue = true; if (corpo && corpo.length) (ouvintes.data || []).forEach((f) => f(Buffer.from(corpo))); (ouvintes.end || []).forEach((f) => f()); };
      const req = { method: metodo, url, headers: cabecalhos, socket: { remoteAddress: '127.0.0.1' }, setEncoding() {}, destroy() {}, resume() {},
        on(nome, f) { (ouvintes[nome] = ouvintes[nome] || []).push(f); if (nome === 'data' || nome === 'end') setTimeout(entregar, 0); return req; } };
      req.once = req.on;
      const pedacos = [], cab = {};
      const res = {
        headersSent: false, statusCode: 200, on: () => res, once: () => res,
        setHeader(k, v) { cab[k.toLowerCase()] = v; }, getHeader: (k) => cab[k.toLowerCase()],
        writeHead(c, a, b) { res.statusCode = c; res.headersSent = true; for (const [k, v] of Object.entries((typeof a === 'object' && a) || b || {})) cab[k.toLowerCase()] = v; return res; },
        write(c) { pedacos.push(Buffer.from(c)); return true; },
        end(c) { if (c) pedacos.push(Buffer.from(c)); res.headersSent = true; ok({ codigo: res.statusCode, cabecalhos: cab, corpo: Buffer.concat(pedacos) }); return res; },
      };
      Promise.resolve(tratador(req, res)).catch(falhou);
    });
  }
  g.NodeDaDemo = { exigir, pedir, arquivos, Buffer };
})(globalThis);
