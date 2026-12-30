// 추천의 근거 따라가기: AI가 답하면서 무엇을 읽었는지 센다. AI를 쓰지 않는다. 서버, 브라우저, 준비 스크립트가 함께 쓴다.
import { iga, arrange } from './change.js'; import { brand } from './facts.js';
// 답변의 cites: [{ d: 사이트, t: 제목, u: 주소 }]. 예전에 저장한 답변에는 없을 수 있다.
const KINDS = [
  ['네이버 블로그', /(^|\.)blog\.naver\.com$/], ['유튜브', /(^|\.)(youtube\.com|youtu\.be)$/],
  ['쇼핑몰', /(^|\.)shopping\.|coupang\.com$|11st\.co\.kr$|gmarket\.co\.kr$|ssg\.com$|oliveyoung\.co\.kr$|danawa\.com$|kurly\.com$|gsshop\.com$|lotteon\.com$|cjonstyle\.com$|costco\.co\.kr$/],
  ['질문, 커뮤니티', /(^|\.)(cafe|kin)\.naver\.com$|(^|\.)(a-ha\.io|reddit\.com|dcinside\.com|ruliweb\.com|clien\.net|fmkorea\.com|theqoo\.net)$/],
  ['다른 블로그', /(^|\.)(tistory\.com|brunch\.co\.kr|velog\.io|medium\.com)$/],
];
export const kindOf = (d) => KINDS.find(([, re]) => re.test(d))?.[0] || '그 밖의 사이트';
// 성분표에 쓰는 종류. 우리가 따로 떼지 않은 사이트는 GenRank가 나눈 종류(cites의 k)를 따른다
const TYPES = { shopping: '쇼핑몰', media: '언론, 잡지', community: '질문, 커뮤니티', directory: '후기, 예약 사이트', portal: '포털', social: 'SNS', reference: '백과사전', public: '공공기관' };
export const typeOf = (r) => { const k = kindOf(r.d); return k !== '그 밖의 사이트' ? k : /^(apps\.apple|play\.google)\.com$/.test(r.d) ? '앱 장터' : TYPES[r.k] || k; };
// 추천의 성분표: 종류마다 개수와 비율. 개수가 같으면 비율도 같게 반올림만 한다. 줄이 많으면 적은 것부터 "나머지"로 합친다
export function partsOf({ kinds, total, sites = [] }, max = 6) {
  const etc = '그 밖의 사이트', l = kinds.filter((k) => k.name !== etc).sort((a, b) => b.n - a.n); let other = kinds.find((k) => k.name === etc)?.n || 0;
  // 종류를 모르는 곳이 절반을 넘고 자리가 남으면, 여러 번 나온 사이트는 이름을 따로 적는다
  if (other / total > .5) for (const [name, n] of sites) if (l.length < 5) { l.push({ name, n }); other -= n; }
  l.sort((a, b) => b.n - a.n); const few = l.splice(other || l.length > max ? max - 1 : max), rest = few.reduce((s, k) => s + k.n, other);
  return [...l, ...(rest ? [{ name: few.length ? '나머지' : etc, n: rest }] : [])].map(({ name, n }) => ({ name, n, p: Math.max(1, Math.round(n / total * 100)) }));
}
// 글 주소에 적힌 날짜. 언론사처럼 주소에 올린 날을 적는 곳만 읽고, 상품 번호나 첨부 파일처럼 날짜로 잘못 볼 수 있는 것은 읽지 않는다
const DAY = /(?:^|[^\d])(20[012]\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{3,12}(?!\d)/, PATH = /\/(20[012]\d)\/(0[1-9]|1[0-2])(?:\/(0[1-9]|[12]\d|3[01]))?\//;
export function dayOf({ d, t = '', u }, week) {
  if (kindOf(d) !== '그 밖의 사이트' || /\.(go|or)\.kr$/.test(d) || /\.pdf|upload|camps|\/shop|product|goods/i.test(u) || /updated/i.test(t)) return null;
  const m = u.match(PATH) || u.match(DAY); if (!m) return null; const [, y, mo, day] = m, iso = `${y}-${mo}-${day || '01'}`;
  if (iso > week || (t.match(/20[012]\d/g) || []).some((x) => x > y)) return null; // 제목에 더 나중 해가 있으면 고쳐 쓴 글이다
  return { iso, age: Math.floor((Date.parse(week) - Date.parse(iso)) / 31557600000), label: `${y}년 ${+mo}월` }; // 올린 날과 주소의 날짜가 며칠 다른 글이 있어 달까지만 적는다
}
const OLD = 5; // 이만큼 오래된 글부터 이야기로 고른다(년)
// 제목이 스스로 광고라고 밝힌 글. 제목 맨 앞이나 괄호 안에 적힌 것만 세고 "광고 없는", "협찬 아님" 같은 말은 뺀다. "광고❌"처럼 그림 문자로 아니라고 적은 것도 뺀다
const AD = /^[^0-9A-Za-z가-힣]*(유료 ?광고|광고|협찬|체험단)(?![0-9A-Za-z가-힣])|^[^0-9A-Za-z가-힣]*(협찬|체험단) ?후기|[[(（【] ?(유료 ?광고|광고|협찬|체험단)(?: ?(?:후기|포함))? ?[\])）】]/, NOT_AD = /(광고|협찬|체험단)(?:[^가-힣]{0,2}|[은는이가을를도]) ?(?:절대 |전혀 |일절 )?(없|아님|아닌|아니|안 |받지|차단|제거|대행|문의|X|x|NO|No|no|0 ?%)|X ?(광고|협찬|체험단)|^[^0-9A-Za-z가-힣]*광고 ?(보고|보다|보면|본 |속 |모델|말고|때문|좀 |많)|내돈내산/, CROSS = /[❌❎✖✕✗✘☓×🚫⛔🙅🆖]\uFE0F?/gu;
export const adOf = (title) => { const t = title.replace(CROSS, 'X'), m = !NOT_AD.test(t) && t.match(AD); return m ? (m[1] || m[2] || m[3]).replace('유료 ', '').replace('유료', '') : ''; };
// 먼저 꼽은 회사의 자기 홈페이지. 이름의 영어 낱말과 사이트 이름이 똑같을 때만 인정한다(Red Bull과 redbull.com). 누구나 글을 올리는 곳은 뺀다
const SHARED = /(^|\.)(google|youtube|naver|daum|kakao|instagram|facebook|tiktok|x|twitter|amazon|wikipedia|pinterest)\.|^(apps|play)\./, plain = (s) => s.toLowerCase().replace(/[^0-9a-z]/g, '');
export const rootOf = (d) => { const p = d.toLowerCase().split('.'); let i = p.length - 2; if (i > 0 && /^(co|com|or|ne|org|net)$/.test(p[i])) i--; return p.slice(Math.max(0, i)).join('.'); }; // kr.sidiz.com은 sidiz.com
const KO = { 'Red Bull': '레드불', Sidiz: '시디즈', Gillette: '질레트', Bose: '보스', Samsung: '삼성', IKEA: '이케아', 'K Car': '케이카' }; // 그 회사 페이지 제목에 한글로 적힌 것을 확인한 이름
export function ownerOf(names, d) {
  const l = kindOf(d) === '그 밖의 사이트' && !SHARED.test(d) ? plain(rootOf(d).split('.')[0]) : ''; if (l.length < 3) return null;
  for (const s of names || []) for (const part of s.match(/[A-Za-z0-9][A-Za-z0-9 .&'’+-]*/g) || []) { const w = part.trim().split(/ +/); for (let n = 1; n <= Math.min(3, w.length); n++) { const en = w.slice(0, n).join(' '); if (plain(en) === l) return { co: s.match(/^([가-힣][가-힣 ]*?) ?\(/)?.[1] || KO[en] || brand(en), brand: brand(s) }; } }
  return null;
}
// 네이버 쇼핑의 상품 페이지. 네이버 AI 탭은 답에 상품 링크를 붙이는 일이 많다
export const isGoods = (r) => r.d === 'product.shopping.naver.com';
const clean = (s) => String(s || '').replace(/^#+\s*/, '').split('\n')[0].replace(/\s*[:|-]\s*네이버\s*블로그\s*$/, '').replace(/\s+/g, ' ').trim();
// 같은 글을 두 번 세지 않는다. 데이터를 준 GenRank 자신은 뺀다
export function readsOf(cites) {
  const m = new Map(); for (const { d, t, u, k: type } of cites || []) { const k = String(u).split('#')[0]; if (!m.has(k) && !/(^|\.)genrank\.com$/.test(d)) m.set(k, { d, t: clean(t) || d, u: k, ...(type && { k: type }) }); }
  return [...m.values()];
}

// 첫 화면의 숫자. 근거를 적은 AI가 3곳 이상인 질문에서, 그 AI들이 모두 함께 든 글이 몇 개인지 센다. 3곳이 안 되면 null
export function sharedOf(answers) {
  const l = answers.map((a) => new Set(readsOf(a.cites).map((r) => r.u.replace(/[?&](utm_[^&]*|t=\d+)/g, '').replace(/\/$/, '')))).filter((s) => s.size);
  return l.length < 3 ? null : [...l[0]].filter((u) => l.every((s) => s.has(u))).length;
}
export const factHtml = ({ asked, all, week }) => `질문 ${asked}개, AI 6곳이 모두 함께 본 글 <b>${all}개</b> <small>${+week.slice(5, 7)}월 ${+week.slice(8, 10)}일 주</small>`;

// 답에 적은 근거를 종류별로 센다. 같은 글을 여러 AI가 들면 AI마다 센다
export function mixOf(list) {
  const kinds = {}, at = {}, split = new Set(); let total = 0; for (const reads of list) for (const r of reads) { total++; const k = typeOf(r); kinds[k] = (kinds[k] || 0) + 1; if (k === '그 밖의 사이트') at[rootOf(r.d)] = (at[rootOf(r.d)] || 0) + 1; else split.add(rootOf(r.d)); }
  return { total, sites: Object.entries(at).filter(([d, n]) => n > 1 && !split.has(d)).sort((x, y) => y[1] - x[1]).slice(0, 4), kinds: Object.entries(kinds).sort((x, y) => (x[0] === '그 밖의 사이트') - (y[0] === '그 밖의 사이트') || y[1] - x[1]).map(([name, n]) => ({ name, n })) };
}
// answers: [{ ai, brands, raw, cites }]. raw는 정리하기 전의 1순위 이름. 이야기가 될 만한 것이 있으면 하나만 돌려준다
export function traceOf(answers, week = '') {
  const all = answers.map((a) => ({ ...a, reads: readsOf(a.cites) })), page = new Map();
  for (const a of all) for (const r of a.reads) { const p = page.get(r.u) || { ...r, ais: [] }; p.ais.push(a.ai); page.set(r.u, p); }
  const base = mixOf(all.map((a) => a.reads));
  const each = all.filter((a) => a.brands.length).flatMap((a) => a.reads.map((r) => ({ a, r }))), tell = ({ a, r }, more) => ({ ...base, who: a.ai, brand: a.brands[0], n: 1, reads: [r], d: r.d, t: /^[\w-]+(\.[\w-]+)+$/.test(r.t) || !/[0-9A-Za-z가-힣]{2}/.test(r.t) ? r.d : r.t, of: a.reads.length, ...more });
  // 제목에 광고라고 적힌 글을 보고 추천했다. 드물고 가장 놀라운 이야기라 맨 앞에 둔다
  const ad = each.map((x) => ({ ...x, word: adOf(x.r.t) })).filter((x) => x.word).sort((x, y) => (y.word === '광고') - (x.word === '광고') || x.a.reads.length - y.a.reads.length)[0];
  if (ad) return tell(ad, { kind: 'ad', word: ad.word, ads: new Set(each.filter((x) => adOf(x.r.t) === ad.word).map((x) => x.r.u)).size, score: (ad.word === '광고' ? 174 : 168) + (/추천/.test(ad.r.t) ? 8 : 0) });
  // 먼저 꼽은 회사의 자기 홈페이지를 보고 추천했다. 근거가 적을수록 앞에 둔다
  const own = each.map((x) => ({ ...x, own: ownerOf(x.a.raw, x.r.d) })).filter((x) => x.own).sort((x, y) => x.a.reads.length - y.a.reads.length)[0];
  // 0. 오래된 글을 보고 추천했다. 주소에 적힌 날짜로만 판단한다
  const old = week ? all.filter((a) => a.brands.length).flatMap((a) => a.reads.map((r) => ({ a, r, day: dayOf(r, week) }))).filter((x) => x.day?.age >= OLD).sort((x, y) => (x.day.iso < y.day.iso ? -1 : 1))[0] : null;
  if (own && !(old?.day.age >= 8)) return tell(own, { kind: 'own', ...own.own, score: 125 + Math.max(0, 8 - own.a.reads.length) * 4 });
  if (old) return { ...base, kind: 'old', who: old.a.ai, brand: old.a.brands[0], n: 1, reads: [old.r], d: old.r.d, t: /^[\w-]+(\.[\w-]+)+$/.test(old.r.t) ? old.r.d : old.r.t, day: old.day, of: old.a.reads.length, score: 100 + Math.min(old.day.age, 12) * 5 };
  // 한 AI가 근거로 적은 링크가 모두 네이버 쇼핑의 상품 페이지다. 다른 AI는 몇 개인지도 함께 센다
  const shop = all.filter((a) => a.brands.length && a.reads.length >= 3 && a.reads.every(isGoods)).sort((x, y) => y.reads.length - x.reads.length)[0];
  if (shop) return { ...base, kind: 'shop', who: shop.ai, brand: shop.brands[0], n: shop.reads.length, of: shop.reads.length, reads: shop.reads, per: [shop, ...all.filter((a) => a !== shop && a.reads.length)].map((a) => ({ name: a.ai, n: a.reads.filter(isGoods).length, of: a.reads.length })), score: 140 + Math.min(shop.reads.length, 10) * 2 };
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
const ra = (s) => ((s.charCodeAt(s.length - 1) - 0xac00) % 28 ? '이라고' : '라고');
export const traceTitle = (t, topic = '') => (t.kind === 'official' ? t.flat : t.kind === 'shop' ? `${iga(t.who)} 든 근거,\n${t.n}개 모두 쇼핑 상품` : t.kind === 'ad' ? `${iga(t.who)} 본 글,\n제목에 '${t.word}'${ra(t.word)} 써 있었다` : t.kind === 'own' ? `${iga(t.who)} 먼저 꼽은 ${t.co},\n${t.of > 1 ? '근거에 그 회사 홈페이지' : '근거는 그 회사 홈페이지뿐'}` : t.kind === 'old' ? `${iga(t.who)} 본 글,\n${t.day.age}년 전 것이었다` : t.kind === 'same' ? `${topic && topic.length <= 6 ? `${topic} 추천한 AI ${t.n}곳,` : `AI ${t.n}곳이`}\n같은 글을 봤다` : t.kind === 'blog' ? `${iga(t.who)} 본 건\n블로그 글 ${t.n}개` : `${iga(t.who)} 본 건\n딱 한 페이지`);
// 카드 표지의 제목. 답은 다 말하지 않고 물어보기만 한다. 답은 2장에 크게 나온다
export const coverTitle = (t, topic = '') => { if (t.kind === 'official') return t.ask; const why = '\n뭘 보고 골랐을까?', pick = topic && topic.length <= 6 ? `${topic} 추천한 AI,` : t.brand && t.brand.length <= 6 ? `${t.brand} 꼽은 AI,` : iga(t.who).replace(/이$/, '은').replace(/가$/, '는');
  return t.kind === 'ad' ? `${iga(t.who)} 본 글,\n제목에 뭐라고 적혔을까?` : t.kind === 'own' ? `${iga(t.who)} 먼저 꼽은 ${t.co},\n근거는 누가 쓴 글일까?` : t.kind === 'old' ? `${iga(t.who)} 본 글,\n언제 올라온 글일까?` : t.kind === 'same' ? (topic && topic.length <= 6 ? `${topic} 추천한 AI ${t.n}곳,${why}` : `AI ${t.n}곳이 함께 본 글,\n어떤 글이었을까?`) : t.kind === 'one' ? `${iga(t.who)} 본 건\n몇 페이지였을까?` : pick + why; };
// "문구만 다시"를 누를 때마다 돌아가며 쓰는 표지 문구. 센 숫자와 이름은 그대로 두고 묻는 말만 바꾼다. 맨 앞은 처음 나오는 것과 같다
export function coversOf(t, topic = '') {
  const first = coverTitle(t, topic), head = first.split('\n')[0], who = iga(t.who || ''), all = `AI의 ${topic} 추천,\n`, wide = topic && topic.length <= 8;
  const tails = t.kind === 'official' ? ['진짜 숫자는 얼마일까?', '실제 기록은 어땠을까?', '공공 자료를 찾아봤더니']
    : t.kind === 'ad' ? ['제목을 다시 읽어 봤다', '제목에서 눈에 띈 한마디'] : t.kind === 'own' ? ['근거 글의 주인은?', '어디에 적힌 말이었을까?', '근거를 열어 봤더니']
    : t.kind === 'old' ? ['몇 년 전 글이었을까?', '올라온 날짜를 봤더니'] : t.kind === 'one' ? ['모두 몇 개였을까?', '과연 몇 곳이었을까?'] : t.kind === 'same' && /본 글,$/.test(head) ? ['뭐라고 적혀 있을까?', '열어 보니 이랬다', '어디에 올라온 글일까?'] : /[은는]$/.test(head) ? ['무엇을 읽고 답했을까?', '어떤 링크를 적었을까?', '어디서 보고 골랐을까?'] : ['근거를 열어 봤더니', '무엇을 읽고 답했을까?', '출처를 따라가 봤다'];
  return [...new Set([first, ...tails.map((x) => `${head}\n${x}`), ...(t.kind !== 'official' && wide ? [`${all}근거는 뭐였을까?`, `${all}어디서 나온 말일까?`] : []), ...(t.kind === 'ad' || t.kind === 'old' ? [`${who} 든 근거,\n${t.kind === 'ad' ? '제목을 읽어 봤다' : '언제 적 이야기일까?'}`] : [])])];
}
export const subsOf = (t, topic) => (t.kind === 'official' ? [traceSub(t, topic), `${t.by} 기록을 찾아봤다`, `${t.by} 숫자와 견줘 봤다`] : [traceSub(t, topic), `${topic}, AI가 적은 출처를 열어 봤다`, `${topic} 추천에 적힌 링크를 봤다`]);
export const traceSub = (t, topic) => (t.kind === 'official' ? `${t.by} 자료로 확인해 봤다` : `${topic} 추천, 근거를 따라가 봤다`);
export const traceLine = (t) => (t.kind === 'official' ? t.line : t.kind === 'shop' ? `${iga(t.who)} 근거로 적은 링크 ${t.n}개가 모두 네이버 쇼핑 상품` : t.kind === 'ad' ? `${t.who}, '${t.word}'${ra(t.word)} 적힌 글을 근거로 들었다` : t.kind === 'own' ? `${iga(t.who)} 먼저 꼽은 ${t.co}, ${t.of > 1 ? `근거 ${t.of}개 가운데 하나가` : '근거 하나가'} 그 회사 홈페이지` : t.kind === 'old' ? `${iga(t.who)} 근거로 든 글은 ${t.day.label}에 올라온 것` : t.kind === 'same' ? `AI ${t.n}곳의 근거에 같은 글이 있었다` : t.kind === 'blog' ? `${iga(t.who)} 든 근거는 블로그 글 ${t.n}개` : `${iga(t.who)} 든 근거는 딱 한 페이지`);
// 한 줄로 쓸 때(검색 제목, 목록)
export const flatTitle = (t, topic) => traceTitle(t, topic).replace('\n', ' ');
const neun = (s) => iga(s).replace(/이$/, '은').replace(/가$/, '는');
// 성분표 맨 아래의 한 줄. 과자 봉지의 "우유 함유"처럼 눈여겨볼 것을 적는다
export const hasOf = (t) => (t.kind === 'ad' ? `제목에 '${t.word}'${ra(t.word)} 적힌 글 ${t.ads || 1}개 함유` : t.kind === 'own' ? `먼저 꼽힌 ${t.co}의 홈페이지 함유` : t.kind === 'old' ? `${t.day.label}에 올라온 글 함유` : t.kind === 'same' ? `AI ${t.n}곳이 함께 본 글 함유` : t.kind === 'shop' ? `${neun(t.who)} 쇼핑 상품만 ${t.n}개` : t.kind === 'blog' ? `${neun(t.who)} 블로그 글만 ${t.n}개` : t.kind === 'one' ? `${iga(t.who)} 본 것은 한 페이지뿐` : '');
export const LABEL_HEAD = 'AI 추천 성분표';
export const labelPoints = (t) => [...partsOf(t).slice(0, 3).map((k) => `${k.name} ${k.p}%, ${k.n}개`), hasOf(t)];
export const NOTE = '블로그 글을 근거로 들었다고 해서 광고이거나 틀린 답이라는 뜻은 아닙니다. AI가 답에 함께 적은 출처만 셌고, 적지 않은 자료는 알 수 없습니다.';

export const noteOf = (t) => (t.kind === 'official' ? t.note : t.kind === 'shop' ? '근거로 적은 링크가 상품 페이지라고 해서 광고이거나 틀린 답이라는 뜻은 아닙니다. AI가 답에 상품 링크를 붙인 것일 수 있고, 적지 않은 자료는 알 수 없습니다.' : t.kind === 'ad' ? '광고라고 적힌 글을 근거로 들었다고 해서 틀린 답이라는 뜻은 아닙니다. 제목에 적힌 글자만 보고 골랐고, 적지 않은 글은 알 수 없습니다.' : t.kind === 'own' ? '회사 홈페이지를 근거로 들었다고 해서 틀린 답이거나 대가를 받은 답이라는 뜻은 아닙니다. 회사 이름과 사이트 이름이 똑같은 것만 골랐습니다.' : t.kind === 'old' ? '오래된 글을 근거로 들었다고 해서 틀린 답이라는 뜻은 아닙니다. 올라온 때는 글 주소에 적힌 날짜이고, 그 뒤에 내용을 고쳤을 수 있습니다.' : NOTE);

// 장마다 들어갈 이야기. 자리는 바뀐 답, 첫 답 이야기와 같다
export function traceStory(t, f) {
  if (t.kind === 'official') return {
    cover: { tag: '공공 데이터로 확인', head: f.topic, points: [t.ask.split('\n')[1], `${t.by}에 등록된 숫자를 찾아봤다`, `질문은 "${f.question}"`] },
    first: { tag: '찾아보니', head: '실제 숫자는 이렇다', points: [`${t.under} ${t.big}`, ...t.facts] },
    top: { tag: '견줘 보면', head: t.more, points: t.per.map((x) => `${x.name} ${x.v}`) },
    close: { tag: '여러분은 어떠세요?', head: '이 숫자,\n알고 있었나요?', points: ['댓글로 알려 주세요'] },
  };
  const names = (a, n) => (a.length > n ? `${a.slice(0, n).join(', ')} 외 ${a.length - n}곳` : a.join(', '));
  const part = t.of > 1 ? `${iga(t.who)} 적은 근거 ${t.of}개 가운데 하나` : `${iga(t.who)} 적은 근거는 이것 하나`, place = kindOf(t.d || '') === '그 밖의 사이트' ? t.d : kindOf(t.d || '');
  const saw = t.kind === 'shop' ? [`링크 ${t.n}개가 모두 네이버 쇼핑 상품`, `먼저 꼽은 이름은 ${t.brand}`, ...t.reads.slice(0, 2).map((r) => `"${cut(r.t, 40)}"`)] : t.kind === 'ad' ? [`글 제목은 "${cut(t.t, 44)}"`, `올라온 곳은 ${place}`, part, `먼저 꼽은 이름은 ${t.brand}`] : t.kind === 'own' ? [`먼저 꼽은 이름은 ${t.brand}`, `근거로 적은 곳은 ${t.d}`, ...(t.t === t.d ? [] : [`페이지 제목은 "${cut(t.t, 44)}"`]), part] : t.kind === 'old' ? [`올라온 때는 ${t.day.label}`, `올라온 곳은 ${t.d}`, ...(t.t === t.d ? [] : [`글 제목은 "${cut(t.t, 44)}"`]), t.of > 1 ? `${iga(t.who)} 적은 근거 ${t.of}개 가운데 하나` : `${iga(t.who)} 적은 근거는 이것 하나`] : t.kind === 'same' ? [`${names(t.ais, 4)}의 근거에 모두 나온 글`, `글 제목은 "${cut(t.t, 44)}"`, `올라온 곳은 ${t.d}`] : t.kind === 'blog' ? t.reads.slice(0, 4).map((r) => `"${cut(r.t, 40)}"`) : [`근거로 적은 곳은 ${t.d} 하나`, `제목은 "${cut(t.t, 44)}"`, `먼저 꼽은 이름은 ${t.brand}`];
  return {
    cover: { tag: '추천의 근거', head: f.topic, points: [traceLine(t), `AI ${f.M}곳이 답에 적은 근거는 모두 ${t.total}개`, `질문은 "${f.question}"`] },
    first: { tag: '무엇을 봤나', head: t.kind === 'shop' ? `${iga(t.who)} 적은 근거` : t.kind === 'same' ? `AI ${t.n}곳이 함께 본 글` : t.kind === 'blog' ? `${iga(t.who)} 본 글` : t.kind === 'old' ? `${iga(t.who)} 본 ${t.day.age}년 전 글` : t.kind === 'ad' ? `${iga(t.who)} 본 글` : t.kind === 'own' ? `${iga(t.who)} 본 홈페이지` : `${iga(t.who)} 본 페이지`, points: saw },
    top: { tag: `근거 ${t.total}개를 나눠 보니`, head: LABEL_HEAD, points: labelPoints(t) },
    close: { tag: '여러분은 어떠세요?', head: '여러분은 무엇을\n보고 고르나요?', points: ['댓글로 알려 주세요'] },
  };
}
// 템플릿에 직접 적힌 제목을 이 이야기에 맞게 바꾼다. 사용자가 고친 글은 그대로 둔다
export const SWAP = (t) => {
  const s = traceStory(t, { topic: '', M: '', question: '' }), real = t.kind === 'official';
  return new Map([['AI가 가장 먼저 꼽은 이름', s.first.head], ['AI마다 가장 먼저 꼽은 이름', s.first.head], ['가장 먼저 꼽은 이름은?', real ? '실제 숫자는 어때?' : '무엇을 보고 답했어?'], ['최근 4주, 가장 자주 나온 이름', s.top.head], ['4주 동안 가장 자주 나온 이름은?', real ? '다른 곳과 견주면?' : '이 추천의 성분은?'], ['답변 {total}개 가운데 이름이 나온 횟수', real ? t.src : 'AI {M}곳이 답에 적은 근거를 종류별로 셌다'], ['여러분의 첫 번째 답은?', real ? '이 숫자, 알고 있었나요?' : '무엇을 보고 고르나요?']]);
};
export const choicesOf = (t) => (t.kind === 'official' ? ['알고 있었다', '처음 알았다', '생각과 달랐다'] : ['블로그 후기', '영상 리뷰', '주변 사람의 추천']);

// 찾아 둔 소재에 넣을 한 줄. 카드 내용은 답변에서 다시 계산하므로 여기에는 이야기의 종류만 담는다
export const traceItem = (t, m) => ({ slug: m.slug, topic: m.topic, field: m.field, kind: 'trace', line: traceLine(t), title: flatTitle(t, m.topic), score: t.score - (t.kind === 'old' && ['fun', 'study'].includes(m.field) ? 45 : 0) }); // 영화나 책은 오래된 글을 봐도 놀랍지 않아 뒤로 보낸다
// 찾은 이야기에서 목록에 넣을 것을 고른다. 답이 바뀐 소재는 그 이야기를 남기고, 여러 AI가 같은 글을 본 것만 근거 이야기를 앞세운다
// 앱이나 강의는 자기 홈페이지를 보는 것이 당연해 넣지 않는다
// 처음 연 사람에게 바로 보이는 소재. 그림 네 장이 모두 준비된 것으로 고른다
export const FIRST = 'food-coffee-best-capsule-coffee';
const MAX = { official: 24, ad: 20, own: 24, old: 24, shop: 24, same: 40, one: 8, blog: 16 };
export function pickTraces(found, changed) {
  const n = {}, l = arrange(found.filter((x) => !(x.how === 'own' && ['app', 'study', 'fun'].includes(x.field)) && (['official', 'ad', 'own', 'old', 'shop', 'same'].includes(x.how) || !changed.has(x.slug)))).filter((x) => (n[x.how] = (n[x.how] || 0) + 1) <= MAX[x.how]), i = l.findIndex((x) => x.slug === FIRST);
  if (i >= 0 && i < 6) l.splice(6, 0, ...l.splice(i, 1)); // 처음 열 때 이미 보이는 소재는 뒤로
  return l.map(({ score, how, ready, ...x }) => x);
}
// 앞의 것을 n개 놓을 때마다 뒤의 것을 하나 놓는다
const weave = (a, b, n) => { const out = [], x = [...a], y = [...b]; while (x.length || y.length) out.push(...x.splice(0, n), ...y.splice(0, 1)); return out; };
// 근거를 따라간 소재 셋마다 답이 바뀐 소재를 하나 놓는다
export function mix(ch) {
  const a = ch?.traces || [], used = new Set(a.map((x) => x.slug)), b = (ch?.list || []).filter((x) => !used.has(x.slug));
  return weave(a, b, 3);
}
// 새 주를 다 살피기 전에는 지난주 소재와 섞는다. 일요일에는 바뀐 답만 먼저 나오므로 지난주의 근거 이야기를 앞에 둔다
// 지난주 소재에는 기준 주(week)를 달아 둔다. 서버의 첫 화면과 소재 목록이 같은 순서를 쓴다
export function topicsOf(ch) {
  if (!ch?.prev) return mix(ch); const old = (l) => (l || []).map((x) => ({ ...x, week: ch.prev.week })), out = new Map(), t = weave(ch.traces || [], old(ch.prev.traces), 1), has = new Set(t.map((x) => x.slug));
  for (const x of weave(t, weave(ch.list || [], old(ch.prev.list), 1).filter((x) => !has.has(x.slug)), 3)) if (!out.has(x.slug)) out.set(x.slug, x);
  return [...out.values()];
}
