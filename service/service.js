// Pequeno proxy local que corre na TV (serviço Node do TizenBrew).
// - Contorna CORS nos pedidos à API Xtream e nos streams (mpegts.js / hls.js precisam de CORS)
// - Reescreve playlists HLS (.m3u8) para que os segmentos também passem pelo proxy
// Uso: http://127.0.0.1:8092/?url=<url codificado>
const http = require('http');
const https = require('https');
const { URL } = require('url');

const PORT = 8092;
const SELF = 'http://127.0.0.1:' + PORT + '/?url=';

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

function forward(target, req, res, redirects) {
  let u;
  try { u = new URL(target); } catch (e) {
    res.writeHead(400, cors()); return res.end('bad url');
  }
  const lib = u.protocol === 'https:' ? https : http;
  const headers = { 'User-Agent': 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) Version/6.0 TV Safari/537.36' };
  if (req.headers.range) headers.Range = req.headers.range;
  const up = lib.get(u, { headers }, (r) => {
    if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && redirects < 8) {
      r.resume();
      return forward(new URL(r.headers.location, u).toString(), req, res, redirects + 1);
    }
    const ct = r.headers['content-type'] || '';
    if (isPlaylist(u, ct) && (r.statusCode || 200) < 400) {
      let body = '';
      r.setEncoding('utf8');
      r.on('data', (c) => { body += c; });
      r.on('end', () => {
        res.writeHead(200, cors({ 'Content-Type': 'application/vnd.apple.mpegurl', 'Cache-Control': 'no-cache' }));
        res.end(rewritePlaylist(body, u.toString()));
      });
      return;
    }
    const h = cors();
    ['content-type', 'content-length', 'content-range', 'accept-ranges'].forEach((k) => {
      if (r.headers[k]) h[k] = r.headers[k];
    });
    res.writeHead(r.statusCode || 200, h);
    r.pipe(res);
  });
  up.on('error', (e) => {
    if (!res.headersSent) res.writeHead(502, cors());
    res.end('proxy error: ' + e.message);
  });
  up.setTimeout(20000, () => up.destroy(new Error('timeout')));
  // se a app fechar a ligação (mudança de canal), corta o stream a montante
  res.on('close', () => { try { up.destroy(); } catch (e) {} });
}

http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, cors()); return res.end(); }
  const q = new URL(req.url, 'http://127.0.0.1').searchParams;
  if (q.has('ping')) { res.writeHead(200, cors()); return res.end('ok'); }
  const target = q.get('url');
  if (!target) { res.writeHead(400, cors()); return res.end('missing url'); }
  forward(target, req, res, 0);
}).listen(PORT, '127.0.0.1');
