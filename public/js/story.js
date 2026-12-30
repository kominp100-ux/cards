// 장마다 들어갈 이름표, 제목, 요점을 사실에서 계산한다. AI를 쓰지 않으므로 숫자와 이름이 틀리지 않는다.
import { changeStory, alike } from './change.js';
import { traceStory } from './trace.js';
export const SAY = { cover: '표지', first: 'AI별 첫 답', top: '자주 나온 이름', quote: '실제 답변', sources: '참고한 곳', close: '마무리 질문' };
const list = (a, n = 3) => (a.length > n ? `${a.slice(0, n).join(', ')} 외 ${a.length - n}개` : a.join(', '));

export function storyOf(f) {
  const votes = {}; for (const x of f.firsts) for (const b of x.brands) votes[b] = (votes[b] || 0) + 1;
  // 표가 같으면 4주 동안 더 자주 나온 이름을 앞에 둔다
  const better = (x, y) => votes[y] - votes[x] || f.names.indexOf(x) - f.names.indexOf(y), ranked = Object.keys(votes).sort(better), rival = [...f.others.flatMap((x) => x.brands).sort(better), ...f.top.map((t) => t.name)].find((n) => !alike(n, f.leader)), pair = f.change ? [f.change.from, f.change.to] : rival && [f.leader, rival]; // 답이 바뀐 소재는 표지에 나온 두 이름을 그대로 묻는다
  const kind = f.kind === 'all' ? '모두 같은 답' : f.others.length === 1 ? '한 곳만 다른 답' : f.kind === 'most' ? `${f.leaderVotes}곳이 같은 답` : '답이 갈렸다';
  const [a, b, c, ...rest] = f.top, line = (t) => `${t.name}, 답변 ${f.total}개 중 ${t.n}번`;
  const base = {
    cover: { tag: f.change ? '이번 주 바뀐 답' : kind, head: f.topic, points: [`최근 4주 답변 ${f.total}개를 모았다`, `가장 자주 나온 이름은 ${list(f.most)}`, `첫 답에 나온 이름은 모두 ${f.distinct}개`] },
    first: f.change ? changeStory(f.change) : {
      tag: 'AI별 첫 답', head: f.kind === 'all' ? `${f.M}곳 모두 같은 첫 답` : f.kind === 'most' ? `${f.M}곳 중 ${f.leaderVotes}곳이 같은 답` : `첫 답에 나온 이름만 ${f.distinct}개`,
      points: [`AI ${f.M}곳에 똑같이 물은 질문은 "${f.question}"`, ...(f.kind === 'split' ? ranked.slice(0, 3).map((n) => `${n} 먼저 꼽은 AI는 ${votes[n]}곳`) : [`${f.leader} 먼저 꼽은 AI는 ${f.leaderVotes}곳`, ...f.others.slice(0, 2).map((x) => `${x.ai}의 첫 답은 ${list(x.brands, 2)}`), ...(f.kind === 'all' ? [`최근 4주로 넓혀도 ${line(f.top.find((t) => t.name === f.leader) || a)}`] : [])])],
    },
    top: { tag: '최근 4주', head: f.most.length > 1 ? '4주 동안 가장 자주 나온 이름' : `4주 동안 ${a.n}번 나온 이름`, points: [...[a, b, c].filter(Boolean).map(line), ...(rest.length ? [`이어서 ${rest.map((t) => `${t.name} ${t.n}번`).join(', ')}`] : [])] },
    // 답변 원문은 고치지 않고 문장 단위로만 나눈다
    quote: { tag: '실제 답변', head: `${f.quote?.ai || 'AI'}의 실제 답변`, points: (f.quote?.text || '').split(/(?<=[.!?])\s+(?=\S)/).filter((s) => s && !/^\([^)]*\)$/.test(s)).slice(0, 4) },
    sources: { tag: '참고한 곳', head: 'AI가 답하며 참고한 사이트', points: f.domains.slice(0, 4).map((d) => `${d.name}, AI ${d.n}곳이 참고`) },
    close: { tag: `AI ${f.M}곳의 답, 어떠세요?`, head: pair ? `여러분의 첫 답은?\n${pair.join(' vs ')}` : '여러분의 첫 답은?', points: ['댓글로 알려 주세요'] },
  };
  return f.trace ? { ...base, ...traceStory(f.trace, f) } : base;
}
// 마지막 장에서 고르게 할 이름 세 개: 표지에 나온 바뀐 답, AI가 먼저 꼽은 순서대로, 모자라면 4주 동안 자주 나온 이름.
// "컬리"와 "마켓컬리"처럼 한쪽이 다른 쪽에 들어 있는 이름은 하나만 둔다
export function picksOf(f) {
  const votes = {}; for (const x of f.firsts) for (const b of x.brands) votes[b] = (votes[b] || 0) + 1;
  const all = [...(f.change ? [f.change.to, f.change.from] : []), ...Object.keys(votes).sort((x, y) => votes[y] - votes[x] || f.names.indexOf(x) - f.names.indexOf(y)), ...f.top.map((t) => t.name), ...f.names], out = [];
  for (const n of all) if (out.length < 3 && !out.some((x) => alike(x, n))) out.push(n);
  return out;
}
// 장에 이야기를 정해 두지 않았으면 순서대로 채운다
export const sayOf = (pages, i) => (SAY[pages[i].say] ? pages[i].say : i === 0 ? 'cover' : i === pages.length - 1 ? 'close' : ['first', 'top', 'quote', 'sources'][(i - 1) % 4]);

// 보조 문장 칸이 여러 개면 칸마다 다른 문장을 넣는다. 템플릿의 첫 칸은 표지의 보조 문장이고, 나머지는 그 장의 요점이 위에서부터 들어간다.
export function subLines(pages, i, d) {
  const subs = (p) => p.els.filter((e) => e.t === 'text' && e.str.includes('{sub}')).sort((a, b) => a.y - b.y || a.x - b.x);
  const firstPage = pages.findIndex((p) => subs(p).length), key = sayOf(pages, i), pool = [...d.story[key].points, ...Object.entries(d.story).filter(([k]) => k !== key).flatMap(([, s]) => s.points)];
  return new Map(subs(pages[i]).map((e, n) => [e, i === firstPage && !n ? d.sub : pool[n - (i === firstPage ? 1 : 0)] || '']));
}
// 이 템플릿이 쓰는 그림 번호
export const picsOf = (t) => [...new Set([1, ...t.pages.flatMap((p) => p.els.filter((e) => e.t === 'image').map((e) => e.pic || 1))])].sort();
