// 모은 답변 중 카드로 만들 만한 것을 고른다. 계산이 많아 서버가 아니라 방문자 브라우저에서 한다. AI를 쓰지 않는다.
import { computeFacts, brand } from './facts.js';

const reasonOf = (f) => (f.kind === 'all' ? 'AI가 모두 같은 답' : f.others.length === 1 ? `${f.others[0].ai}만 다른 답` : f.kind === 'most' ? `${f.M}곳 중 ${f.leaderVotes}곳이 같은 답` : `첫 답이 ${f.distinct}개로 갈림`);
// 직접 검색해서 고른 소재는 재미를 따지지 않고, 카드 칸을 채울 수 있는지만 본다
export function usable(q) { try { const f = computeFacts(q); return f.M >= 3 && f.top.length >= 3 && f.quote && f.domains.length ? { f, reason: reasonOf(f) } : null; } catch { return null; } }

// 카드로 만들 만한지 점수를 매긴다. null이면 버린다.
export function judge(q) {
  let f; try { f = computeFacts(q); } catch { return null; }
  if (f.M < 5 || f.top.length < 5 || !f.quote || f.domains.length < 2) return null;
  const agree = f.top.reduce((s, x) => s + x.n, 0) / 5 / f.total; // 답변들이 같은 대상을 말하고 있는지
  if (agree < .34 || f.top[0].n < 8) return null; // "캐리어"가 여행가방과 에어컨으로 섞이는 경우를 거른다
  if (f.distinct > 7 || f.firsts.some((x) => x.brands.length > 4) || f.names.slice(0, 5).some((n) => n.length > 28)) return null;
  const one = f.others.length === 1;
  return { f, reason: reasonOf(f), kind: f.kind, score: (one ? 45 : f.kind === 'all' ? 32 : f.kind === 'most' ? 28 : 15 + f.distinct * 4) + agree * 40 };
}

// 점수가 높은 것부터 고르되, 같은 이야기만 나오지 않게 비슷한 유형은 뒤로 미룬다. list: [{ q, field }]
export function choose(list, max = 5) {
  const good = list.map((x) => ({ ...x, ...judge(x.q) })).filter((x) => x.score), picks = [];
  while (picks.length < max && good.length) { const n = (g) => picks.filter((p) => p.kind === g.kind).length * 8 + picks.filter((p) => p.field === g.field).length * 5; good.sort((a, b) => b.score - n(b) - (a.score - n(a))); picks.push(good.shift()); }
  return picks;
}

// 한 브랜드가 여러 이름으로 나뉘어 있어 다시 세야 하는 것: { 이름: [번호들] }
export function splitNames(q, names) {
  const ids = new Set(q.models.map((m) => m.id)), groups = {};
  for (const c of q.cells) if (ids.has(c.model) && c.mentions) (groups[brand(c.name)] ??= new Set()).add(c.id);
  return Object.fromEntries(Object.entries(groups).filter(([n, g]) => g.size > 1 && (!names || names.includes(n)) && !(n in q.merged)).map(([n, g]) => [n, [...g]]));
}
export const cardNames = (f) => [...new Set([...f.top.map((t) => t.name), f.leader])];
