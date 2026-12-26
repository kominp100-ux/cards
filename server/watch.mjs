// 매주 스스로 바뀐 답을 찾는다. 10분마다 조금씩 살펴본다(무료 서버는 한 번에 10ms만 계산할 수 있다).
import { client } from './genrank.mjs'; import { findChange, findOdd, arrange } from '../public/js/change.js';
const STEP = 8, EARLY = 56, KEEP = 40, ODD = 60, kst = (t) => new Date(t + 9 * 36e5);
export const publish = (st) => ({ week: st.week, checked: st.checked, list: arrange(st.found).slice(0, KEEP), odd: arrange(st.odd || []).slice(0, ODD).map(({ score, ...x }) => x) });

export async function watch({ key, store, week, now = Date.now() }) {
  let st = await store.get('watch'); if (st?.week === week && st.done) return 'done';
  const all = await store.get('watch-list'); if (!all?.length) return 'empty';
  if (st?.week !== week) st = { week, i: 0, checked: 0, found: [], done: false };
  // 일요일은 GenRank 하루 한도가 100회라 인기 소재 일부만 먼저 보고, 나머지는 월요일에 이어서 본다. 방문자가 쓸 몫을 남긴다.
  const day = kst(now), room = (day.getUTCDay() === 0 ? EARLY : 400) - await store.add('watch-' + day.toISOString().slice(0, 10), 0), list = all.slice(st.i, st.i + Math.min(STEP, room)); if (!list.length) return 'wait';
  await store.add('watch-' + day.toISOString().slice(0, 10), list.length); const api = client(key);
  const got = await Promise.all(list.map((m) => api(`/questions/${m.slug}/history?language=ko&weeks=4`).catch((e) => e)));
  if (got.some((r) => r.status === 429)) return 'limit'; // 한도에 걸리면 다음 차례에 같은 곳부터 다시 본다
  got.forEach((r, n) => { if (r instanceof Error) return; st.checked++; const c = findChange(r, list[n], week); if (c) return void st.found.push(c); const o = findOdd(r, list[n], week); if (o) (st.odd ??= []).push(o); });
  st.i += list.length; st.done = st.i >= all.length; await store.put('watch', st);
  if ((st.checked >= EARLY - STEP && st.found.length >= 3) || st.done) await store.put('changes', publish(st)); // 새 소식이 모이기 전에는 지난 소식을 그대로 둔다
  return `${st.i}/${all.length}`;
}
