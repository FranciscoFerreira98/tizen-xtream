// Pequeno proxy local que corre na TV (serviço Node do TizenBrew).
// - Contorna CORS nos pedidos à API Xtream e nos streams (mpegts.js / hls.js precisam de CORS)
// - Reescreve playlists HLS (.m3u8) para que os segmentos também passem pelo proxy
// - Mantém as ligações abertas (keep-alive): os segmentos HLS seguintes não pagam outra vez DNS + TCP
// Uso: http://127.0.0.1:8092/?url=<url codificado>
const http = require('http');
const https = require('https');
const { URL } = require('url');

const PORT = 8092;
const SELF = 'http://127.0.0.1:' + PORT + '/?url=';
const UA = 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) Version/6.0 TV Safari/537.36';
const CONNECT_MS = 10000;   // sem resposta do servidor
const IDLE_MS = 20000;      // stream parado a meio

const agents = {
  'http:': new http.Agent({ keepAlive: true, keepAliveMsecs: 15000, maxSockets: 8, maxFreeSockets: 4 }),
  'https:': new https.Agent({ keepAlive: true, keepAliveMsecs: 15000, maxSockets: 8, maxFreeSockets: 4 })
};

function cors(extra) {
  return Object.assign({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Expose-Headers': '*'
  }, extra || {});
}

function isPlaylist(u, ct) {
  return /mpegurl/i.test(ct || '') || /\.m3u8?(\?|$)/i.test(u.pathname + u.search);
}

function rewritePlaylist(text, base) {
  const abs = (s) => { try { return SELF + encodeURIComponent(new URL(s, base).toString()); } catch (e) { return s; } };
  return text.split(/\r?\n/).map((line) => {
    const t = line.trim();
    if (!t) return line;
    if (t[0] === '#') return line.replace(/URI="([^"]+)"/g, (m, u) => 'URI="' + abs(u) + '"');
    return abs(t);
  }).join('\n');
}

function fail(res, code, msg) {
  if (!res.headersSent) res.writeHead(code, cors({ 'Content-Type': 'text/plain' }));
  res.end(msg);
}

function forward(target, req, res, redirects, tries) {
  let u;
  try { u = new URL(target); } catch (e) { return fail(res, 400, 'bad url'); }
  if (res.writableEnded || res.destroyed) return;
  const lib = u.protocol === 'https:' ? https : http;
  const headers = { 'User-Agent': UA, 'Accept': '*/*', 'Connection': 'keep-alive' };
  if (req.headers.range) headers.Range = req.headers.range;
  let answered = false;
  const up = lib.get(u, { headers, agent: agents[u.protocol] }, (r) => {
    answered = true;
    if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && redirects < 8) {
      r.resume();
      return forward(new URL(r.headers.location, u).toString(), req, res, redirects + 1, tries);
    }
    up.setTimeout(IDLE_MS);
    const ct = r.headers['content-type'] || '';
    if (isPlaylist(u, ct) && (r.statusCode || 200) < 400) {
      let body = '';
      r.setEncoding('utf8');
      r.on('data', (c) => { body += c; });
      r.on('end', () => {
        if (res.writableEnded) return;
        res.writeHead(200, cors({ 'Content-Type': 'application/vnd.apple.mpegurl', 'Cache-Control': 'no-cache' }));
        res.end(rewritePlaylist(body, u.toString()));
      });
      r.on('error', () => fail(res, 502, 'playlist error'));
      return;
    }
    const h = cors({ 'Cache-Control': 'no-cache' });
    ['content-type', 'content-length', 'content-range', 'accept-ranges'].forEach((k) => {
      if (r.headers[k]) h[k] = r.headers[k];
    });
    res.writeHead(r.statusCode || 200, h);
    if (res.socket) res.socket.setNoDelay(true);
    r.pipe(res);
    r.on('error', () => { try { res.destroy(); } catch (e) {} });
  });
  up.on('socket', (s) => { s.setNoDelay(true); });
  up.on('error', (e) => {
    // ligação keep-alive que o servidor já tinha fechado: tenta uma vez com uma nova
    if (!answered && !res.headersSent && tries < 1 && /ECONNRESET|EPIPE|socket hang up/i.test(e.message)) {
      return forward(target, req, res, redirects, tries + 1);
    }
    fail(res, 502, 'proxy error: ' + e.message);
  });
  up.setTimeout(CONNECT_MS, () => up.destroy(new Error('timeout')));
  // se a app fechar a ligação (mudança de canal), corta o stream a montante
  res.on('close', () => { try { up.destroy(); } catch (e) {} });
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, cors()); return res.end(); }
  const q = new URL(req.url, 'http://127.0.0.1').searchParams;
  if (q.has('ping')) { res.writeHead(200, cors()); return res.end('ok'); }
  const target = q.get('url');
  if (!target) return fail(res, 400, 'missing url');
  forward(target, req, res, 0, 0);
});
server.keepAliveTimeout = 30000;
server.on('clientError', (e, socket) => { try { socket.destroy(); } catch (x) {} });
server.listen(PORT, '127.0.0.1');

// um erro inesperado num pedido não pode deitar abaixo o proxy inteiro
process.on('uncaughtException', (e) => { try { console.error('[xtream-proxy]', e && e.message); } catch (x) {} });
