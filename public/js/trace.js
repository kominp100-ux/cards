// 추천의 근거 따라가기: AI가 답하면서 무엇을 읽었는지 센다. AI를 쓰지 않는다. 서버, 브라우저, 준비 스크립트가 함께 쓴다.
import { iga, arrange } from './change.js';
// 답변의 cites: [{ d: 사이트, t: 제목, u: 주소 }]. 예전에 저장한 답변에는 없을 수 있다.
const KINDS = [
  ['네이버 블로그', /(^|\.)blog\.naver\.com$/], ['유튜브', /(^|\.)(youtube\.com|youtu\.be)$/],
  ['쇼핑몰', /(^|\.)shopping\.|coupang\.com$|11st\.co\.kr$|gmarket\.co\.kr$|ssg\.com$|oliveyoung\.co\.kr$|danawa\.com$|kurly\.com$|gsshop\.com$|lotteon\.com$|cjonstyle\.com$|costco\.co\.kr$/],
  ['질문, 커뮤니티', /(^|\.)(cafe|kin)\.naver\.com$|(^|\.)(a-ha\.io|reddit\.com|dcinside\.com|ruliweb\.com|clien\.net|fmkorea\.com|theqoo\.net)$/],
  ['다른 블로그', /(^|\.)(tistory\.com|brunch\.co\.kr|velog\.io|medium\.com)$/],
];
export const kindOf = (d) => KINDS.find(([, re]) => re.test(d))?.[0] || '그 밖의 사이트';
// 글 주소에 적힌 날짜. 언론사처럼 주소에 올린 날을 적는 곳만 읽고, 상품 번호나 첨부 파일처럼 날짜로 잘못 볼 수 있는 것은 읽지 않는다
const DAY = /(?:^|[^\d])(20[012]\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{3,12}(?!\d)/, PATH = /\/(20[012]\d)\/(0[1-9]|1[0-2])(?:\/(0[1-9]|[12]\d|3[01]))?\//;
export function dayOf({ d, t = '', u }, week) {
  if (kindOf(d) !== '그 밖의 사이트' || /\.(go|or)\.kr$/.test(d) || /\.pdf|upload|camps|\/shop|product|goods/i.test(u) || /updated/i.test(t)) return null;
  const m = u.match(PATH) || u.match(DAY); if (!m) return null; const [, y, mo, day] = m, iso = `${y}-${mo}-${day || '01'}`;
  if (iso > week || (t.match(/20[012]\d/g) || []).some((x) => x > y)) return null; // 제목에 더 나중 해가 있으면 고쳐 쓴 글이다
  return { iso, age: Math.floor((Date.parse(week) - Date.parse(iso)) / 31557600000), label: `${y}년 ${+mo}월` }; // 올린 날과 주소의 날짜가 며칠 다른 글이 있어 달까지만 적는다
}
const OLD = 5; // 이만큼 오래된 글부터 이야기로 고른다(년)
const clean = (s) => String(s || '').replace(/^#+\s*/, '').split('\n')[0].replace(/\s*[:|-]\s*네이버\s*블로그\s*$/, '').replace(/\s+/g, ' ').trim();
// 같은 글을 두 번 세지 않는다. 데이터를 준 GenRank 자신은 뺀다
export function readsOf(cites) {
  const m = new Map(); for (const { d, t, u } of cites || []) { const k = String(u).split('#')[0]; if (!m.has(k) && !/(^|\.)genrank\.com$/.test(d)) m.set(k, { d, t: clean(t) || d, u: k }); }
  return [...m.values()];
}

// answers: [{ ai, brands, cites }]. 이야기가 될 만한 것이 있으면 하나만 돌려준다
export function traceOf(answers, week = '') {
  const all = answers.map((a) => ({ ...a, reads: readsOf(a.cites) })), page = new Map(), kinds = {}; let total = 0;
  for (const a of all) for (const r of a.reads) { total++; const k = kindOf(r.d); kinds[k] = (kinds[k] || 0) + 1; const p = page.get(r.u) || { ...r, ais: [] }; p.ais.push(a.ai); page.set(r.u, p); }
  const by = Object.entries(kinds).sort((x, y) => (x[0] === '그 밖의 사이트') - (y[0] === '그 밖의 사이트') || y[1] - x[1]).map(([name, n]) => ({ name, n })), base = { total, kinds: by };
  // 0. 오래된 글을 보고 추천했다. 주소에 적힌 날짜로만 판단한다
  const old = week ? all.filter((a) => a.brands.length).flatMap((a) => a.reads.map((r) => ({ a, r, day: dayOf(r, week) }))).filter((x) => x.day?.age >= OLD).sort((x, y) => (x.day.iso < y.day.iso ? -1 : 1))[0] : null;
  if (old) return { ...base, kind: 'old', who: old.a.ai, brand: old.a.brands[0], n: 1, reads: [old.r], d: old.r.d, t: /^[\w-]+(\.[\w-]+)+$/.test(old.r.t) ? old.r.d : old.r.t, day: old.day, of: old.a.reads.length, score: 100 + Math.min(old.day.age, 12) * 5 };
  // 1. 여러 AI가 같은 글 하나를 봤다
  const same = [...page.values()].filter((p) => p.ais.length >= 3 && p.t !== p.d).sort((x, y) => y.ais.length - x.ais.length)[0];
  if (same) return { ...base, kind: 'same', ...same, n: same.ais.length, who: same.ais[0], score: 80 + same.ais.length * 5 };
  // 2. 한 AI가 본 것이 모두 블로그 글이다
  const only = all.filter((a) => a.brands.length && a.reads.length >= 4 && a.reads.every((r) => kindOf(r.d) === '네이버 블로그')).sort((x, y) => y.reads.length - x.reads.length)[0];
  if (only) return { ...base, kind: 'blog', who: only.ai, brand: only.brands[0], n: only.reads.length, reads: only.reads, score: 50 + only.reads.length * 3 };
  // 3. 한 AI가 딱 한 곳만 보고 답했다
  const one = all.filter((a) => a.brands.length === 1 && a.reads.length === 1 && a.reads[0].t !== a.reads[0].d)[0];
  if (one) return { ...base, kind: 'one', who: one.ai, brand: one.brands[0], n: 1, reads: one.reads, d: one.reads[0].d, t: one.reads[0].t, score: 45 };
  return null;
}

const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
export const traceTitle = (t, topic = '') => (t.kind === 'old' ? `${iga(t.who)} 본 글,\n${t.day.age}년 전 것이었다` : t.kind === 'same' ? `${topic && topic.length <= 6 ? `${topic} 추천한 AI ${t.n}곳,` : `AI ${t.n}곳이`}\n같은 글을 봤다` : t.kind === 'blog' ? `${iga(t.who)} 본 건\n블로그 글 ${t.n}개` : `${iga(t.who)} 본 건\n딱 한 페이지`);
export const traceSub = (t, topic) => `${topic} 추천, 근거를 따라가 봤다`;
export const traceLine = (t) => (t.kind === 'old' ? `${iga(t.who)} 근거로 든 글은 ${t.day.label}에 올라온 것` : t.kind === 'same' ? `AI ${t.n}곳의 근거에 같은 글이 있었다` : t.kind === 'blog' ? `${iga(t.who)} 든 근거는 블로그 글 ${t.n}개` : `${iga(t.who)} 든 근거는 딱 한 페이지`);
// 한 줄로 쓸 때(검색 제목, 목록)
export const flatTitle = (t, topic) => traceTitle(t, topic).replace('\n', ' ');
export const NOTE = '블로그 글을 근거로 들었다고 해서 광고이거나 틀린 답이라는 뜻은 아닙니다. AI가 답에 함께 적은 출처만 셌고, 적지 않은 자료는 알 수 없습니다.';

export const noteOf = (t) => (t.kind === 'old' ? '오래된 글을 근거로 들었다고 해서 틀린 답이라는 뜻은 아닙니다. 올라온 때는 글 주소에 적힌 날짜이고, 그 뒤에 내용을 고쳤을 수 있습니다.' : NOTE);

// 장마다 들어갈 이야기. 자리는 바뀐 답, 첫 답 이야기와 같다
export function traceStory(t, f) {
  const top = t.kinds.slice(0, 5), names = (a, n) => (a.length > n ? `${a.slice(0, n).join(', ')} 외 ${a.length - n}곳` : a.join(', '));
  const saw = t.kind === 'old' ? [`올라온 때는 ${t.day.label}`, `올라온 곳은 ${t.d}`, ...(t.t === t.d ? [] : [`글 제목은 "${cut(t.t, 44)}"`]), t.of > 1 ? `${iga(t.who)} 적은 근거 ${t.of}개 가운데 하나` : `${iga(t.who)} 적은 근거는 이것 하나`] : t.kind === 'same' ? [`${names(t.ais, 4)}의 근거에 모두 나온 글`, `글 제목은 "${cut(t.t, 44)}"`, `올라온 곳은 ${t.d}`] : t.kind === 'blog' ? t.reads.slice(0, 4).map((r) => `"${cut(r.t, 40)}"`) : [`근거로 적은 곳은 ${t.d} 하나`, `제목은 "${cut(t.t, 44)}"`, `먼저 꼽은 이름은 ${t.brand}`];
  return {
    cover: { tag: '추천의 근거', head: f.topic, points: [traceLine(t), `AI ${f.M}곳이 답에 적은 근거는 모두 ${t.total}개`, `질문은 "${f.question}"`] },
    first: { tag: '무엇을 봤나', head: t.kind === 'same' ? `AI ${t.n}곳이 함께 본 글` : t.kind === 'blog' ? `${iga(t.who)} 본 글` : t.kind === 'old' ? `${iga(t.who)} 본 ${t.day.age}년 전 글` : `${iga(t.who)} 본 페이지`, points: saw },
    top: { tag: '근거의 종류', head: `근거 ${t.total}개를 나눠 보니`, points: top.slice(0, 4).map((k) => `${k.name} ${k.n}개`) },
    close: { tag: '여러분은 어떠세요?', head: '여러분은 무엇을\n보고 고르나요?', points: ['댓글로 알려 주세요'] },
  };
}
// 템플릿에 직접 적힌 제목을 이 이야기에 맞게 바꾼다. 사용자가 고친 글은 그대로 둔다
export const SWAP = (t) => {
  const s = traceStory(t, { topic: '', M: '', question: '' });
  return new Map([['AI가 가장 먼저 꼽은 이름', s.first.head], ['AI마다 가장 먼저 꼽은 이름', s.first.head], ['가장 먼저 꼽은 이름은?', '무엇을 보고 답했어?'], ['최근 4주, 가장 자주 나온 이름', s.top.head], ['4주 동안 가장 자주 나온 이름은?', '근거는 어떤 곳이야?'], ['답변 {total}개 가운데 이름이 나온 횟수', 'AI {M}곳이 답에 적은 근거를 종류별로 셌다'], ['여러분의 첫 번째 답은?', '무엇을 보고 고르나요?']]);
};
export const CHOICES = ['블로그 후기', '영상 리뷰', '주변 사람의 추천'];

// 찾아 둔 소재에 넣을 한 줄. 카드 내용은 답변에서 다시 계산하므로 여기에는 이야기의 종류만 담는다
export const traceItem = (t, m) => ({ slug: m.slug, topic: m.topic, field: m.field, kind: 'trace', line: traceLine(t), title: flatTitle(t, m.topic), score: t.score - (t.kind === 'old' && ['fun', 'study'].includes(m.field) ? 45 : 0) }); // 영화나 책은 오래된 글을 봐도 놀랍지 않아 뒤로 보낸다
// 찾은 이야기에서 목록에 넣을 것을 고른다. 답이 바뀐 소재는 그 이야기를 남기고, 여러 AI가 같은 글을 본 것만 근거 이야기를 앞세운다
const MAX = { old: 24, same: 40, one: 8, blog: 16 }, FIRST = 'restaurant-brands-best-general';
export function pickTraces(found, changed) {
  const n = {}, l = arrange(found.filter((x) => ['old', 'same'].includes(x.how) || !changed.has(x.slug))).filter((x) => (n[x.how] = (n[x.how] || 0) + 1) <= MAX[x.how]), i = l.findIndex((x) => x.slug === FIRST);
  if (i >= 0 && i < 6) l.splice(6, 0, ...l.splice(i, 1)); // 처음 열 때 이미 보이는 소재는 뒤로
  return l.map(({ score, how, ready, ...x }) => x);
}
// 근거를 따라간 소재와 답이 바뀐 소재를 번갈아 놓는다
export function mix(ch) {
  const a = ch?.traces || [], used = new Set(a.map((x) => x.slug)), b = (ch?.list || []).filter((x) => !used.has(x.slug)), out = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) { if (a[i]) out.push(a[i]); if (b[i]) out.push(b[i]); }
  return out;
}
// 새 주를 다 살피기 전에는 지난주 소재와 번갈아 놓는다. 일요일에는 바뀐 답만 먼저 나오므로 지난주의 근거 이야기를 앞에 둔다
// 지난주 소재에는 기준 주(week)를 달아 둔다. 서버의 첫 화면과 소재 목록이 같은 순서를 쓴다
export function topicsOf(ch) {
  const now = mix(ch); if (!ch?.prev) return now; const old = mix(ch.prev).map((x) => ({ ...x, week: ch.prev.week })), out = new Map();
  for (let i = 0; i < Math.max(now.length, old.length); i++) for (const x of [old[i], now[i]]) if (x && !out.has(x.slug)) out.set(x.slug, x);
  return [...out.values()];
}
