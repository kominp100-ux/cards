// /api/* 요청 처리. 이 PC의 개발 서버와 Cloudflare가 같은 코드를 쓴다.
import { Collector, newsOf } from './collector.mjs';
import { NOTICE } from '../public/js/notice.js';
const send = (v, status = 200) => new Response(typeof v === 'string' ? v : JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const bad = (error, status = 400) => send({ error }, status), slugOk = (s) => typeof s === 'string' && /^[\w-]{1,120}$/.test(s);

export async function api(req, { key, store, who, allow }) {
  const url = new URL(req.url), path = url.pathname, origin = req.headers.get('origin');
  if (path === '/api/pool') return send(await new Collector({ key, store, who }).pool());
  if (path === '/api/changes') return send((await newsOf(store)) || { list: [] });
  if (!['/api/stories', '/api/recount'].includes(path)) return bad('없는 주소입니다', 404);
  if (req.method !== 'POST') return bad('POST만 됩니다', 405);
  if (origin && origin !== url.origin) return bad('다른 사이트에서는 쓸 수 없습니다', 403);
  if (!/^application\/json/.test(req.headers.get('content-type') || '')) return bad('형식이 맞지 않습니다', 415);
  if (+req.headers.get('content-length') > 2e5) return bad('요청이 너무 큽니다', 413);
  if (!key) return bad(NOTICE.noKey, 503);
  if (allow && !(await allow())) return bad(NOTICE.busy, 429);
  let d; try { const t = await req.text(); if (t.length > 2e5) return bad('요청이 너무 큽니다', 413); d = JSON.parse(t); } catch { return bad('형식이 맞지 않습니다'); }
  const c = new Collector({ key, store, who });
  try {
    if (path === '/api/stories') { const s = [...new Set(Array.isArray(d?.slugs) ? d.slugs : [])]; return s.length && s.length <= 4 && s.every(slugOk) ? send(await c.stories(s, /^\d{4}-\d\d-\d\d$/.test(d.week) ? d.week : undefined)) : bad('형식이 맞지 않습니다'); }
    return slugOk(d?.slug) && Array.isArray(d.names) && d.names.length <= 8 && d.names.every((n) => typeof n === 'string') ? send(await c.recount(d.slug, d.names)) : bad('형식이 맞지 않습니다');
  } catch (e) {
    console.error('요청 실패:', path, e.message);
    return e.message === 'budget' ? bad(NOTICE.budget, 429) : e.status === 429 ? bad(NOTICE.busy, 429) : bad(NOTICE.genrank, 502);
  }
}
// 내려받는 "로컬 AI 켜기 파일"에 지금 사이트 주소를 넣는다. 그 주소만 로컬 AI에 접속할 수 있게 된다.
export const BAT = '/local-ai/start-local-ai.bat';
export const batFor = (buf, origin) => new TextEncoder().encode(new TextDecoder('utf-8', { ignoreBOM: true }).decode(buf).replaceAll('http://localhost:8787', origin));
