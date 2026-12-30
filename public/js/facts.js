// GenRank 답변에서 "사실"만 계산한다. 여기에는 AI가 쓰이지 않는다.
import { traceOf, mixOf, readsOf } from './trace.js'; import { officialOf } from './official.js';
export const LABEL = {
  'openai/gpt-6-luna': 'GPT', 'anthropic/claude-haiku-5.5': 'Claude', 'google/gemini-3.5-flash-lite': 'Gemini',
  'serpapi/google-ai-overview': '구글 AI 개요', 'serpapi/naver-ai-mode': '네이버 AI 탭', 'serpapi/naver-ai-overview': '네이버 AI 브리핑',
};
const ORDER = Object.keys(LABEL);
// 같은 브랜드가 다른 이름으로 나뉜 경우. 직접 확인한 것만 적는다.
const ALIAS = { '메가엠지씨커피': '메가커피', '야놀자': 'NOL', '틈새라면': '팔도 틈새라면 빨계떡', '삼양 불닭볶음면 시리즈': '불닭볶음면', '스타벅스 하우스': '스타벅스 하우스 블렌드', 'Dreame X60 series': '드리미 X60 시리즈',
  // 실제 답변에는 한글로 나오지만 데이터에는 영어로 정리된 이름
  Osulloc: '오설록', Twinings: '트와이닝', Gucci: '구찌', Cetaphil: '세타필', Aestura: '에스트라', Romand: '롬앤', Mediheal: '메디힐', 'Patek Philippe': '파텍 필립', 'Audemars Piguet': '오데마 피게', Cartier: '까르띠에', 'Vacheron Constantin': '바쉐론 콘스탄틴',
  'Samsung Electronics': '삼성전자', Valorant: '발로란트', Gatorade: '게토레이', Vivien: '비비안', 'Litter Robot 4': '리터로봇 4' };

export const brand = (n) => { const s = n.replace(/\s*\([^)]*\)\s*$/, '').trim(); return ALIAS[s] || s; };
export const label = (id, name) => LABEL[id] || name || id;
const uniq = (a) => [...new Set(a)];

export function computeFacts(q) {
  const ids = new Set(q.models.map((m) => m.id));
  const nameOf = Object.fromEntries(q.models.map((m) => [m.id, m.name]));
  // 언급 횟수: 지금 측정하는 AI만. 이름이 나뉜 브랜드는 build-data가 주별 기록으로 정확히 합쳐 둔 값(merged)을 쓴다.
  const count = {}, trials = {}, parts = {};
  for (const c of q.cells) {
    if (!ids.has(c.model)) continue;
    trials[c.model] = Math.max(trials[c.model] || 0, c.trials);
    const b = brand(c.name); (count[b] ??= {})[c.model] = Math.max(count[b][c.model] || 0, c.mentions); if (c.mentions) (parts[b] ??= {})[c.name] = (parts[b][c.name] || 0) + c.mentions;
  }
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const total = sum(trials);
  const mentions = Object.entries(count).map(([name, o]) => ({ name, n: q.merged[name] ?? sum(o), ...(name in q.merged && { parts: Object.entries(parts[name] || {}).sort((a, b) => b[1] - a[1]) }) })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'ko'));
  const pop = Object.fromEntries(mentions.map((m) => [m.name, m.n]));
  // GenRank.com 브랜드 페이지의 주소. 이름이 나뉜 브랜드는 더 자주 나온 쪽으로 간다
  const page = {}, seen = {}; for (const c of q.cells) if (q.ent?.[c.name]) seen[c.name] = (seen[c.name] || 0) + c.mentions;
  for (const [n] of Object.entries(seen).sort((a, b) => b[1] - a[1])) page[brand(n)] ??= q.ent[n];

  // 1순위: 같은 1순위가 여럿이면 모두 남긴다(공동 1순위).
  const firsts = q.answers.filter((a) => ids.has(a.model)).map((a) => ({
    model: a.model, ai: label(a.model, nameOf[a.model]),
    brands: uniq(a.entities.filter((e) => e.rank === 1).map((e) => brand(e.name))).sort((x, y) => (pop[y] || 0) - (pop[x] || 0)),
  })).filter((f) => f.brands.length).sort((a, b) => (ORDER.indexOf(a.model) + 99) % 99 - (ORDER.indexOf(b.model) + 99) % 99);

  const votes = {};
  for (const f of firsts) for (const b of f.brands) votes[b] = (votes[b] || 0) + 1;
  const rank = Object.entries(votes).sort((a, b) => b[1] - a[1] || (pop[b[0]] || 0) - (pop[a[0]] || 0));
  const [leader, leaderVotes] = rank[0];
  const M = firsts.length;
  const others = firsts.filter((f) => !f.brands.includes(leader));
  mentions.sort((a, b) => b.n - a.n || (votes[b.name] || 0) - (votes[a.name] || 0) || a.name.localeCompare(b.name, 'ko'));
  const kind = leaderVotes === M ? 'all' : leaderVotes > M / 2 ? 'most' : 'split';
  const domains = {};
  for (const a of q.answers) if (ids.has(a.model)) for (const d of uniq(a.domains)) domains[d] = (domains[d] || 0) + 1;

  // 이 답들의 근거에서 나온 이야기. 찾아 둔 소재로 골랐을 때만 카드에 쓴다(change.js의 attach)
  const at = (ai) => firsts.find((f) => f.ai === ai), names = uniq([...mentions.map((m) => m.name), ...Object.keys(votes)]), real = officialOf(q.topic, firsts, names), clue = real ? { total: 0, kinds: [], reads: [], n: real.ais.length, ...real } : q.answers.some((a) => a.cites) ? traceOf(firsts.map((x) => { const a = q.answers.find((y) => y.model === x.model); return { ai: x.ai, brands: x.brands, raw: a.entities.filter((e) => e.rank === 1).map((e) => e.name), cites: a.cites }; }), q.week) : null;
  if (clue) clue.quote = pickQuote(q, [at(clue.who)], real ? clue.brand : at(clue.who).brands[0]) || firstLine(q, at(clue.who));
  return {
    clue, mix: mixOf(firsts.map((x) => readsOf(q.answers.find((y) => y.model === x.model).cites))), slug: q.slug, question: q.text, topic: q.topic, thing: q.thing, week: q.week, M, firsts, leader, leaderVotes, others, kind,
    distinct: rank.length, top: mentions.slice(0, 5), most: mentions.filter((m) => m.n === mentions[0].n).map((m) => m.name), total, tie: firsts.some((f) => f.brands.length > 1),
    names, ent: Object.fromEntries(uniq([...Object.keys(votes), ...names.slice(0, 40)]).filter((n) => page[n]).map((n) => [n, page[n]])), cat: q.cat,
    domains: Object.entries(domains).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, n]) => ({ name, n })),
    quote: pickQuote(q, firsts, leader),
  };
}

// 답변 원문은 고치지 않는다. 마크다운 기호와 각주 번호만 떼고, 줄이면 "…"를 붙인다.
function pickQuote(q, firsts, leader, loose) {
  const order = [...firsts.filter((f) => f.brands.includes(leader)), ...firsts];
  for (const f of order) {
    const raw = q.answers.find((a) => a.model === f.model).text;
    const lines = raw.split(/\n+/).map((l) => l.replace(/\[([^\]]+)\]\(https?:[^)]*\)/g, '$1').replace(/\[\d+(?:\s*,\s*\d+)*\]/g, '').replace(/\*\*|__|`/g, '').replace(/^[#>\s]*(?:[-*•]|\d+[.)])?\s*/, '').trim());
    // 다른 브랜드를 설명하는 문장이 뽑히지 않게, 문장 앞쪽에 이 AI의 1순위가 나와야 한다.
    const hit = lines.find((l) => l.length > (loose ? 20 : 35) && l.length < 400 && !l.includes('|') && !/https?:/.test(l) && f.brands.some((b) => { const i = l.indexOf(b); return i >= 0 && (loose || i < 20); }));
    if (hit) return { ai: f.ai, text: hit.length > 170 ? hit.slice(0, 168).replace(/\s+\S*$/, '') + '…' : hit };
  }
  if (!loose) return pickQuote(q, firsts, leader, true); // 앞쪽에 없으면 문장 어디든 1순위가 나오는 줄을 쓴다
  return null;
}

// 1순위 이름이 든 문장이 없으면 그 AI의 답에서 첫 문장을 쓴다
function firstLine(q, f) {
  const l = q.answers.find((a) => a.model === f.model).text.split(/\n+/).map((s) => s.replace(/\[([^\]]+)\]\(https?:[^)]*\)/g, '$1').replace(/\[\d+(?:\s*,\s*\d+)*\]/g, '').replace(/\*\*|__|`/g, '').replace(/^[#>\s]*(?:[-*•]|\d+[.)])?\s*/, '').trim()).find((s) => s.length > 20 && !s.includes('|') && !/https?:/.test(s));
  return l ? { ai: f.ai, text: l.length > 170 ? l.slice(0, 168).replace(/\s+\S*$/, '') + '…' : l } : null;
}

export const weekLabel = (w) => { const [y, m, d] = w.split('-'); return `${y}년 ${+m}월 ${+d}일 주 기준`; };
