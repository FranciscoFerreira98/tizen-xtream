// Pequeno proxy local que corre na TV (serviço Node do TizenBrew).
// Serve para contornar CORS nos pedidos à API Xtream.
// Uso: http://127.0.0.1:8092/?url=<url codificado>
const http = require('http');
const https = require('https');
const { URL } = require('url');

const PORT = 8092;

function forward(target, res, redirects) {
  let u;
  try { u = new URL(target); } catch (e) {
    res.writeHead(400, cors()); return res.end('bad url');
  }
  const lib = u.protocol === 'https:' ? https : http;
  const req = lib.get(u, { headers: { 'User-Agent': 'Mozilla/5.0 (SMART-TV; Tizen)' } }, (r) => {
    if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && redirects < 5) {
      r.resume();
      return forward(new URL(r.headers.location, u).toString(), res, redirects + 1);
    }
    const h = cors();
    if (r.headers['content-type']) h['Content-Type'] = r.headers['content-type'];
    res.writeHead(r.statusCode || 200, h);
    r.pipe(res);
  });
  req.on('error', (e) => {
    if (!res.headersSent) res.writeHead(502, cors());
    res.end('proxy error: ' + e.message);
  });
  req.setTimeout(20000, () => req.destroy(new Error('timeout')));
}

function cors() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS'
  };
}

http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, cors()); return res.end(); }
  const q = new URL(req.url, 'http://127.0.0.1').searchParams;
  if (q.has('ping')) { res.writeHead(200, cors()); return res.end('ok'); }
  const target = q.get('url');
  if (!target) { res.writeHead(400, cors()); return res.end('missing url'); }
  forward(target, res, 0);
}).listen(PORT, '127.0.0.1');
