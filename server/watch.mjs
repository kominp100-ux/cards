// 매주 스스로 바뀐 답을 찾는다. 10분마다 조금씩 살펴본다(무료 서버는 한 번에 10ms만 계산할 수 있다).
import { client, shape } from './genrank.mjs'; import { findChange, findOdd, arrange } from '../public/js/change.js'; import { usable } from '../public/js/pick.js'; import { traceItem, pickTraces, sharedOf } from '../public/js/trace.js'; import { topicOf } from './collector.mjs';
const STEP = 8, EARLY = 56, KEEP = 40, ODD = 60, READ = 2, DEEP = 200, DAILY = 500, // READ: 답변 원문은 커서 한 번에 두 개만, DEEP: 인기 소재 200개의 근거만 살핀다
  kst = (t) => new Date(t + 9 * 36e5);
// 새 주 소식을 처음 낼 때 지난주 것을 남긴다. 새 소재가 찰 때까지 함께 보여 준다
async function release(store, v) { const old = await store.get('changes'); if (old && old.week !== v.week) await store.put('changes-prev', old); await store.put('changes', { ...v, fact: old?.fact }); } // 첫 화면의 숫자는 새 주 것을 다 셀 때까지 지난 것을 둔다
// 이름은 질문에서 늘 새로 뽑는다. 저장해 둔 이름을 쓰면 규칙을 고쳐도 옛 이름이 남는다. 준비된 예시(ready)의 이름은 사람이 정했다
const named = (m) => (m.ready ? m : { ...m, topic: topicOf(m.text) || m.topic });
export const publish = (st) => ({ week: st.week, checked: st.checked, list: arrange(st.found).slice(0, KEEP), odd: arrange(st.odd || []).slice(0, ODD).map(({ score, ...x }) => x) });

export async function watch({ key, store, week, now = Date.now() }) {
  let st = await store.get('watch'); if (st?.week === week && st.done) return traces({ key, store, week, now });
  const all = await store.get('watch-list'); if (!all?.length) return 'empty';
  if (st?.week !== week) st = { week, i: 0, checked: 0, found: [], done: false };
  // 일요일은 GenRank 하루 한도가 100회라 인기 소재 일부만 먼저 보고, 나머지는 월요일에 이어서 본다. 방문자가 쓸 몫을 남긴다.
  const day = kst(now), room = (day.getUTCDay() === 0 ? EARLY : DAILY) - await store.add('watch-' + day.toISOString().slice(0, 10), 0), list = all.slice(st.i, st.i + Math.min(STEP, room)).map(named); if (!list.length) return 'wait';
  await store.add('watch-' + day.toISOString().slice(0, 10), list.length); const api = client(key);
  const got = await Promise.all(list.map((m) => api(`/questions/${m.slug}/history?language=ko&weeks=4`).catch((e) => e)));
  if (got.some((r) => r.status === 429)) return 'limit'; // 한도에 걸리면 다음 차례에 같은 곳부터 다시 본다
  got.forEach((r, n) => { if (r instanceof Error) return; st.checked++; const c = findChange(r, list[n], week); if (c) return void st.found.push(c); const o = findOdd(r, list[n], week); if (o) (st.odd ??= []).push(o); });
  st.i += list.length; st.done = st.i >= all.length; await store.put('watch', st);
  if ((st.checked >= EARLY - STEP && st.found.length >= 3) || st.done) await release(store, publish(st)); // 새 소식이 모이기 전에는 지난 소식을 그대로 둔다
  return `${st.i}/${all.length}`;
}

// 바뀐 답을 다 찾은 뒤에 답변 원문을 받아, AI가 무엇을 보고 추천했는지 살핀다. 받은 답변은 저장해 방문자가 제작을 누를 때 그대로 쓴다.
async function traces({ key, store, week, now }) {
  let st = await store.get('trace'); if (st?.week === week && st.done) return 'done';
  if (st?.week !== week) st = { week, i: 0, found: [], done: false };
  // 200개 밖이라도 목록에 넣은 소재는 답변이 카드를 채울 만큼 있는지 본다. 근거는 앞의 200개에서만 찾는다
  const every = await store.get('watch-list'), news = await store.get('changes'), shown = new Set(news?.week === week ? [...news.list, ...(news.odd || [])].map((x) => x.slug) : []), all = [...every.slice(0, DEEP), ...every.slice(DEEP).filter((m) => shown.has(m.slug) || st.bad?.includes(m.slug))], near = Math.min(DEEP, every.length), day = kst(now), count = 'watch-' + day.toISOString().slice(0, 10); if (day.getUTCDay() === 0) return 'wait';
  // 계산 한도에 걸려 도중에 끊기면 여기 적어 둔 횟수만 남는다. 세 번 끊긴 소재는 건너뛴다
  const list = all.slice(st.i, Math.min(st.i + READ, st.i < near ? near : all.length)).map(named), tries = st.tries || 0, skip = tries >= 3; if (!skip) await store.put('trace', { ...st, tries: tries + 1 });
  const rows = skip ? new Map() : await store.many(list.map((m) => 'q-' + m.slug)), qs = new Map(), miss = [];
  for (const m of list) { const r = rows.get('q-' + m.slug); if (r?.w === week) qs.set(m.slug, JSON.parse(r.v)); else miss.push(m); }
  if (miss.length && !skip) {
    if (DAILY - await store.add(count, 0) < miss.length) { await store.put('trace', st); return 'wait'; } await store.add(count, miss.length);
    let got; try { got = await client(key)(`/questions/results?language=ko&slugs=${miss.map((m) => m.slug)}`); } catch (e) { if (e.status === 429) await store.put('trace', st); return 'limit'; } // 한도에 걸린 것은 실패로 세지 않는다
    for (const x of got.results) { const m = miss.find((y) => y.slug === x.question.slug); if (!m || x.week_start !== week) continue; const q = shape(x, { topic: m.topic }); qs.set(m.slug, q); await store.put('q-' + m.slug, q, week); }
  }
  if (st.i < near) for (const q of qs.values()) { const n = sharedOf(q.answers); if (n !== null) { st.asked = (st.asked || 0) + 1; st.all = (st.all || 0) + n; } }
  for (const m of list) { if (!qs.has(m.slug)) continue; const u = usable(qs.get(m.slug)); if (!u) (st.bad ??= []).push(m.slug); else if (u.f.clue && st.i < near) st.found.push({ ...traceItem(u.f.clue, m), how: u.f.clue.kind }); }
  st.tries = 0; st.i += list.length; st.done = st.i >= all.length;
  // 카드로 만들 수 없는 소재는 목록에서 뺀다
  const ok = (l) => (st.bad ? l?.filter((x) => !st.bad.includes(x.slug)) : l), ch = news && { ...news, list: ok(news.list), odd: ok(news.odd) }; if (ch?.week === week) await store.put('changes', { ...ch, traces: pickTraces(st.found, new Set(ch.list.map((x) => x.slug))), ...(st.i >= near && st.asked && { fact: { week, asked: st.asked, all: st.all } }) });
  await store.put('trace', st); return `근거 ${st.i}/${all.length}`;
}
