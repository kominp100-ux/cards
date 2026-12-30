// 지난 3주와 이번 주의 첫 답을 비교해 바뀐 답을 찾는다. AI를 쓰지 않는다. 서버, 브라우저, 준비 스크립트가 함께 쓴다.
import { brand, LABEL } from './facts.js'; import { FIRST } from './trace.js';
const flat = (s) => s.toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
export const alike = (a, b) => flat(a).includes(flat(b)) || flat(b).includes(flat(a)); // 이름만 조금 다른 것은 바뀐 것으로 보지 않는다
// 받침이 있으면 "이", 없으면 "가"
export const iga = (s) => { const c = s.charCodeAt(s.length - 1) - 0xac00; return s + (/^(GPT|Claude|Gemini)$/.test(s) || !(c >= 0 && c % 28) ? '가' : '이'); };

// h: /questions/{slug}/history 응답, meta: { slug, topic, field, text }
export function findChange(h, meta, week) {
  const name = Object.fromEntries(h.entities.map((e) => [e.id, brand(e.name)])), at = [3, 2, 1, 0].map((n) => new Date(Date.parse(week) - n * 6048e5).toISOString().slice(0, 10));
  const first = {}; for (const p of h.points) if (p.rank === 1 && LABEL[p.model_id] && name[p.entity_id]) { const l = ((first[p.model_id] ??= {})[p.week_start] ??= []); if (!l.includes(name[p.entity_id])) l.push(name[p.entity_id]); }
  const ids = Object.keys(LABEL).filter((m) => first[m]?.[at[3]] && first[m][at[2]]); if (ids.length < 4) return null; // 두 주 모두 답한 AI끼리만 견준다
  const skip = Object.keys(LABEL).filter((m) => !ids.includes(m) && h.points.some((p) => p.model_id === m && p.week_start === week)).map((m) => LABEL[m]);
  const lead = (w) => { const v = {}; for (const m of ids) for (const b of first[m][w]) v[b] = (v[b] || 0) + 1; const r = Object.entries(v).sort((a, b) => b[1] - a[1]); return r[0][1] - (r[1]?.[1] || 0) > skip.length ? r[0] : null; }; // 표에서 빠진 AI가 어느 쪽을 꼽았어도 1위가 그대로일 때만
  const rows = ids.map((m) => ({ ai: LABEL[m], b: at.map((w) => first[m][w] || []) })), base = { ...meta, week, weeks: at, rows, skip }, fit = (n) => n.length <= 22;
  const a = lead(at[2]), b = lead(at[3]);
  if (a && b && a[1] >= 3 && b[1] >= 3 && !alike(a[0], b[0]) && fit(a[0]) && fit(b[0])) return { ...base, kind: 'lead', from: a[0], to: b[0], fromN: a[1], toN: b[1], score: 60 + a[1] + b[1] };
  const one = rows.filter(({ b: l }) => l.every((x) => x.length === 1) && l[0][0] === l[1][0] && l[1][0] === l[2][0] && !alike(l[0][0], l[3][0]) && fit(l[0][0]) && fit(l[3][0])).map((r) => ({ ai: r.ai, from: r.b[0][0], to: r.b[3][0], stay: rows.filter((x) => x !== r && x.b[3].includes(r.b[0][0])).length })).sort((x, y) => y.stay - x.stay)[0];
  return one ? { ...base, kind: 'one', ...one, score: 30 + one.stay * 5 } : null;
}
// 바뀌지 않았어도 한 AI만 다르게 답했으면 소재로 골라 둔다. 표에서 빠진 AI가 있으면 틀릴 수 있어 고르지 않는다
export function findOdd(h, meta, week) {
  const name = Object.fromEntries(h.entities.map((e) => [e.id, brand(e.name)])), by = {}, all = new Set();
  for (const p of h.points) if (p.week_start === week && LABEL[p.model_id] && name[p.entity_id]) { all.add(p.model_id); if (p.rank === 1) (by[p.model_id] ??= new Set()).add(name[p.entity_id]); }
  const ids = Object.keys(by); if (ids.length < 5 || all.size > ids.length || ids.some((m) => by[m].size > 1)) return null;
  const v = {}; for (const m of ids) (v[[...by[m]][0]] ??= []).push(LABEL[m]);
  const [[a, l], [b, one] = [], ...rest] = Object.entries(v).sort((x, y) => y[1].length - x[1].length); if (rest.length || one?.length !== 1 || alike(a, b) || a.length > 22 || b.length > 22) return null;
  return { slug: meta.slug, topic: meta.topic, field: meta.field, title: `AI ${l.length}곳은 ${a}, ${one[0]}만 ${b}`, score: l.length };
}
// 같은 분야가 이어지지 않게 놓는다. 그림이 장마다 준비된 예시(ready)는 앞에 둔다
export function arrange(list) { const l = [...list].sort((a, b) => b.score - a.score), out = [], seen = {}, how = {}; while (l.length) { const cost = (x) => x.score + (x.ready ? 15 : 0) - (seen[x.field] || 0) * 9 - (how[x.how] || 0) * 14; l.sort((a, b) => cost(b) - cost(a)); const x = l.shift(); seen[x.field] = (seen[x.field] || 0) + 1; if (x.how) how[x.how] = (how[x.how] || 0) + 1; out.push(x); } return out; }

// 이번 주 답변 전체(f)와 맞을 때만 카드에 쓴다
export function attach(f, news) {
  const ch = news?.prev?.week === f.week ? news.prev : news; // 지난주 소재를 함께 보여 주는 동안에는 답변의 주에 맞는 소식을 쓴다
  // 처음 보이는 소재는 이번 주 목록에 없어도 근거 이야기를 보여 준다. 공공 데이터로 확인한 이야기는 목록과 상관없이 늘 쓴다
  if (f.clue && (f.slug === FIRST || f.clue.kind === 'official' || (ch?.week === f.week && ch.traces?.some((x) => x.slug === f.slug)))) return Object.assign(f, { trace: f.clue, quote: f.clue.quote || f.quote });
  const c = ch?.week === f.week && ch.list?.find((x) => x.slug === f.slug); if (!c) return f;
  const now = f.firsts.find((x) => x.ai === c.ai)?.brands || [], ok = c.kind === 'lead' ? f.leader === c.to : now.includes(c.to) && !now.includes(c.from);
  return ok ? Object.assign(f, { change: { ...c, stay: f.firsts.filter((x) => x.brands.includes(c.from)).length, toN: f.firsts.filter((x) => x.brands.includes(c.to)).length } }) : f;
}
export const changeTitle = (c) => (c.kind === 'lead' ? `지난주 ${c.from}, 이번 주 ${c.to}` : `3주 동안 ${c.from}, 이번 주 ${c.to}`);
export const changeSub = (c) => (c.kind === 'lead' ? `${c.topic}, AI들의 답이 바뀌었다` : `${c.topic}, ${iga(c.ai)} 답을 바꿨다`);
// 카드 2장에 들어갈 이야기
export function changeStory(c) {
  if (c.kind === 'one') return { tag: '이번 주 바뀐 답', head: `${iga(c.ai)} 답을 바꿨다`, points: [`지난 3주의 첫 답은 모두 ${c.from}`, `이번 주 첫 답은 ${c.to}`, c.stay ? `이번 주 첫 답이 ${c.from}인 AI는 ${c.stay}곳` : `이번 주 첫 답에 ${c.from} 이름은 없다`] };
  const moved = c.rows.filter((r) => r.b[2].join() !== r.b[3].join()).map((r) => r.ai);
  return { tag: '이번 주 바뀐 답', head: '가장 많이 꼽힌 이름이 바뀌었다', points: [`지난주에는 ${c.from}, AI ${c.fromN}곳이 먼저 꼽았다`, `이번 주에는 ${c.to}, AI ${c.toN}곳이 먼저 꼽았다`, `지난주와 첫 답이 다른 AI는 ${moved.join(', ')}`] };
}
