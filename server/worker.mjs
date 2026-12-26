// Cloudflare에서 도는 서버. 화면 파일은 ASSETS가, 데이터 저장은 D1이 맡는다.
import { api, BAT, batFor } from './api.mjs';
import { page, sitemap } from './page.mjs';
import { Collector } from './collector.mjs';
import { watch } from './watch.mjs';
import { relay } from './relay.mjs';
import { ig, shot, shotId } from './ig.mjs';
import { shotsOf } from './shot.mjs';
export { Relay } from './relay.mjs';
export { Shot } from './shot.mjs';
// 방문자 주소는 저장하지 않는다. 날마다 달라지는 짧은 표식으로 바꿔 횟수만 센다.
const whoOf = async (req, env) => { const ip = req.headers.get('cf-connecting-ip') || '', h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(new Date().toISOString().slice(0, 10) + ip + env.GENRANK_API_KEY)); return [...new Uint8Array(h).slice(0, 8)].map((x) => x.toString(16).padStart(2, '0')).join(''); };
const d1 = (db) => ({
  get: (k) => db.prepare('SELECT v FROM kv WHERE k = ?').bind(k).first('v').then((v) => (v ? JSON.parse(v) : null)),
  put: (k, v, w = '') => db.prepare('INSERT INTO kv (k, v, w) VALUES (?1, ?2, ?3) ON CONFLICT (k) DO UPDATE SET v = ?2, w = ?3').bind(k, JSON.stringify(v), w).run(),
  many: async (ks) => new Map((await db.prepare(`SELECT k, v, w FROM kv WHERE k IN (${ks.map(() => '?')})`).bind(...ks).all()).results.map((r) => [r.k, r])),
  add: (k, n) => db.prepare('INSERT INTO counts (k, n) VALUES (?1, ?2) ON CONFLICT (k) DO UPDATE SET n = n + ?2 RETURNING n').bind(k, n).first('n'),
});
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/shot/')) return shot(shotId(url.pathname), shotsOf(env.SHOT));
    if (url.pathname.startsWith('/api/ig/')) return ig(req, { env, shots: shotsOf(env.SHOT), allow: async () => !env.RATE || (await env.RATE.limit({ key: 'ig-' + await whoOf(req, env) })).success });
    if (url.pathname.startsWith('/api/')) {
      const who = await whoOf(req, env);
      return api(req, { key: env.GENRANK_API_KEY, store: d1(env.DB), who, allow: env.RATE && (async () => (await env.RATE.limit({ key: who })).success) });
    }
    if (url.pathname === '/relay') return relay(req, env, async () => !env.RATE || (await env.RATE.limit({ key: 'relay-' + await whoOf(req, env) })).success);
    if (url.pathname === '/sitemap.xml') return sitemap(url.origin, d1(env.DB));
    if (url.pathname === '/' || url.pathname.startsWith('/q/')) {
      const base = await env.ASSETS.fetch(new Request(url.origin + '/')); if (!base.ok) return base;
      const html = await base.text(), type = { 'Content-Type': 'text/html; charset=utf-8' };
      // 저장소에 문제가 있어도 사이트는 열리게 한다
      return page(url, d1(env.DB), html, env.GENRANK_API_KEY).catch((e) => { console.error('페이지 만들기 실패:', e.message); return new Response(html, { headers: type }); });
    }
    const r = await env.ASSETS.fetch(req);
    if (url.pathname !== BAT || r.status !== 200 || req.method !== 'GET') return r;
    return new Response(batFor(await r.arrayBuffer(), url.origin), { headers: { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="start-local-ai.bat"', 'Cache-Control': 'no-store' } });
  },
  async scheduled(e, env) {
    // 10분마다: 새 주 답이 나왔으면 지난 3주와 견줘 바뀐 답을 찾는다
    if (e.cron !== '0 18 * * *') { const store = d1(env.DB), key = env.GENRANK_API_KEY, week = await new Collector({ key, store, who: 'cron' }).week(); return void console.log('바뀐 답 찾기', week, await watch({ key, store, week })); }
    // 하루 한 번: 지난 횟수 기록을 지운다
    await env.DB.prepare("DELETE FROM counts WHERE k LIKE 'who-%' AND k < ?").bind('who-' + new Date(Date.now() - 864e5).toISOString().slice(0, 10)).run();
  },
};
