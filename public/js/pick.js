// 답변이 카드로 만들 만한지 본다. AI를 쓰지 않는다.
import { computeFacts, brand } from './facts.js';

const reasonOf = (f) => (f.kind === 'all' ? 'AI가 모두 같은 답' : f.others.length === 1 ? `${f.others[0].ai}만 다른 답` : f.kind === 'most' ? `${f.M}곳 중 ${f.leaderVotes}곳이 같은 답` : `첫 답이 ${f.distinct}개로 갈림`);
// 카드 칸을 다 채울 수 있는지 본다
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

// 한 브랜드가 여러 이름으로 나뉘어 있어 다시 세야 하는 것: { 이름: [번호들] }
export function splitNames(q, names) {
  const ids = new Set(q.models.map((m) => m.id)), groups = {};
  for (const c of q.cells) if (ids.has(c.model) && c.mentions) (groups[brand(c.name)] ??= new Set()).add(c.id);
  return Object.fromEntries(Object.entries(groups).filter(([n, g]) => g.size > 1 && (!names || names.includes(n)) && !(n in q.merged)).map(([n, g]) => [n, [...g]]));
}
export const cardNames = (f) => [...new Set([...f.top.map((t) => t.name), f.leader])];
