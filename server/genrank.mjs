// GenRank API 호출과 데이터 모양 정리. 키는 서버에서만 쓴다.
import { splitNames } from '../public/js/pick.js';
import { CATS } from './cats.mjs';
export const client = (key, onCall = () => {}) => async (path, cost = 1) => {
  await onCall(cost);
  const r = await fetch('https://www.genrank.com/api/v2' + path, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(40000) });
  if (!r.ok) { const e = new Error(`GenRank ${r.status}`); e.status = r.status; e.wait = +r.headers.get('retry-after') || 0; throw e; }
  return r.json();
};
export const shape = (q, extra = {}) => {
  const name = Object.fromEntries(q.entities.map((e) => [e.id, e.name])), cat = (q.question.categories || []).find((k) => CATS[k]);
  return {
    slug: q.question.slug, ...extra, text: q.question.text, week: q.week_start,
    models: q.models.map((m) => ({ id: m.model_id, name: m.name })),
    answers: q.responses.filter((r) => r.status === 'ok' && r.week_start === q.week_start).map((r) => ({ model: r.model_id, text: r.response_text, entities: r.entities.map((e) => ({ rank: e.rank, name: e.name })), domains: [...new Set(r.citations.map((c) => c.domain))], cites: r.citations.slice(0, 20).map((c) => ({ d: c.domain, t: String(c.title || '').slice(0, 120), u: c.url, ...(c.type && c.type !== 'other' && { k: c.type }) })) })), // k: GenRank가 나눈 사이트 종류
    cells: q.cells_4w.cells.filter((c) => name[c.entity_id]).map((c) => ({ model: c.model_id, name: name[c.entity_id], id: c.entity_id, trials: c.trials, mentions: c.mentions })),
    from: q.cells_4w.from_week, to: q.cells_4w.to_week, merged: {},
    ent: Object.fromEntries(q.entities.filter((e) => e.slug).map((e) => [e.name, e.slug])), ...(cat && { cat: [cat, CATS[cat]] }), // GenRank.com의 브랜드 페이지와 분야 페이지 주소
  };
};
// 한 브랜드가 여러 이름으로 나뉘어 있으면, 주별 기록에서 "그 주 그 AI의 답변에 하나라도 나왔는지"로 다시 센다.
// only: 카드에 나오는 이름만 다시 셀 때 쓴다(호출 절약)
export async function merge(api, q, only) {
  const ids = new Set(q.models.map((m) => m.id));
  for (const [name, list] of Object.entries(splitNames(q, only))) {
    const hit = new Set();
    for (const id of list) for (const p of (await api(`/questions/${q.slug}/history?language=ko&weeks=4&entity=${id}`)).points) if (p.mentioned && ids.has(p.model_id) && p.week_start >= q.from && p.week_start <= q.to) hit.add(p.week_start + p.model_id);
    q.merged[name] = hit.size;
  }
  return q;
}
