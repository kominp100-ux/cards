// 개발용 서버: http://localhost:8787  (사이트 파일 + 소재 모으기 API)
import { createServer } from 'node:http'; import { readFile, writeFile, mkdir } from 'node:fs/promises'; import { extname, normalize, join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { api, BAT, batFor } from '../server/api.mjs';
import { page, sitemap } from '../server/page.mjs';
const at = (p) => fileURLToPath(new URL('../' + p, import.meta.url)), root = at('public/'), dir = at(process.env.STORE || '.local/server/'), PORT = +process.env.PORT || 8787;
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.bat': 'application/octet-stream' };
await mkdir(dir, { recursive: true });
const file = (k) => join(dir, k.replace(/[^\w-]/g, '_') + '.json'), read = (k) => readFile(file(k), 'utf8').catch(() => null); let line = Promise.resolve();
const store = {
  get: (k) => read(k).then((s) => s && JSON.parse(s)), put: (k, v) => writeFile(file(k), JSON.stringify(v)),
  many: async (ks) => new Map((await Promise.all(ks.map(async (k) => { const v = await read(k); return v && [k, { v, w: k.startsWith('q-') ? JSON.parse(v).week : '' }]; }))).filter(Boolean)),
  weeks: async (ks) => new Map((await Promise.all(ks.map(async (k) => { const v = await read(k); return v && [k, JSON.parse(v).week]; }))).filter(Boolean)),
  add: (k, n) => (line = line.then(async () => { const t = ((await store.get(k)) || 0) + n; await store.put(k, t); return t; })),
};
const key = await readFile(at('.env'), 'utf8').then((s) => s.match(/^GENRANK_API_KEY=(.+)$/m)?.[1].trim()).catch(() => null);
async function handle(q, r) {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  // 이 PC의 로컬 AI로 전달한다. 공개 사이트에는 없는 길이다
  if (path.startsWith('/comfy/')) {
    const o = q.headers.origin; if (!/^localhost(:\d+)?$/.test(q.headers.host || '') || (o && o !== `http://${q.headers.host}`)) return r.writeHead(403).end();
    const parts = []; for await (const c of q) parts.push(c);
    try { const a = await fetch(`http://127.0.0.1:${process.env.COMFY || 8189}${q.url.slice(6)}`, { method: q.method, headers: q.headers['content-type'] ? { 'Content-Type': q.headers['content-type'] } : {}, body: parts.length ? Buffer.concat(parts) : undefined }); return r.writeHead(a.status, { 'Content-Type': a.headers.get('content-type') || 'application/octet-stream' }).end(Buffer.from(await a.arrayBuffer())); } catch { return r.writeHead(502).end(); }
  }
  if (path.startsWith('/api/')) {
    let size = 0; const parts = []; for await (const c of q) { size += c.length; if (size > 3e5) return r.writeHead(413).end(); parts.push(c); }
    const ask = new Request(`http://${q.headers.host}${q.url}`, { method: q.method, headers: q.headers, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(parts) }), a = await api(ask, { key, store });
    return r.writeHead(a.status, Object.fromEntries(a.headers)).end(Buffer.from(await a.arrayBuffer()));
  }
  if (path === '/' || path.startsWith('/q/') || path === '/sitemap.xml') {
    const url = new URL(`http://${q.headers.host}${path}`), html = await readFile(join(root, 'index.html'), 'utf8');
    const a = path === '/sitemap.xml' ? await sitemap(url.origin, store) : await page(url, store, html, key).catch((e) => { console.error('페이지 만들기 실패:', e.message); return new Response(html, { headers: { 'Content-Type': T['.html'] } }); });
    return r.writeHead(a.status, { ...Object.fromEntries(a.headers), 'Cache-Control': 'no-store' }).end(await a.text());
  }
  const p = normalize(path).replace(/^[\\/]+/, '') || 'index.html', f = join(root, p);
  if (!f.startsWith(root)) return r.writeHead(403).end();
  try { let b = await readFile(f); if (path === BAT) b = batFor(b, `http://${q.headers.host}`); r.writeHead(200, { 'Content-Type': T[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(b); } catch { r.writeHead(404).end('없음'); }
}
// 이상한 요청 하나 때문에 서버가 꺼지지 않게 한다
createServer((q, r) => handle(q, r).catch((e) => { console.error('요청 처리 실패:', e.message); if (!r.headersSent) r.writeHead(400); r.end(); })).listen(PORT, '127.0.0.1', () => console.log('http://localhost:' + PORT));
