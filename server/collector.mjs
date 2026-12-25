// 소재 모으기와 검색의 서버 부분: 질문 목록과 답변을 받아 저장하고 전달한다. 고르는 일은 브라우저(pick.js)가 한다.
// 무료 서버는 한 번에 10ms만 계산할 수 있어서 일을 잘게 나눴다. 요청마다 새로 만들어 쓴다.
// store: get(k), put(k, 값, 주), many(ks) -> Map(k -> { w: 주, v: 글자 }), add(k, n) -> 더한 값
import { client, shape, merge } from './genrank.mjs';

// 의료, 건강식품, 금융, 법률은 광고 규정이 까다로워 넣지 않는다
export const FIELDS = {
  eat: ['맛집, 카페', ['services-restaurant-brands', 'places-cafes', 'services-food']], food: ['식품, 간식', ['products-food']],
  beauty: ['뷰티', ['products-beauty']], fashion: ['패션', ['products-fashion']], home: ['살림, 가전', ['products-home']], tech: ['전자기기', ['products-electronics']],
  travel: ['여행', ['services-travel', 'places-travel']], baby: ['육아', ['products-baby']], pets: ['반려동물', ['products-pets']], sports: ['운동, 캠핑', ['products-sports']],
  fun: ['영화, 게임, 웹툰', ['content-film', 'content-tv', 'content-gaming', 'content-webtoons']], app: ['앱, AI', ['software-ai', 'software-lifestyle', 'software-creative']],
  car: ['자동차', ['products-vehicles', 'services-auto']], study: ['책, 공부', ['content-books', 'services-education', 'software-education']],
};
// 효능을 말하게 되거나 술처럼 광고 제한이 있는 주제
const AVOID = /지루성|두피염|아토피|질환|여드름|탈모|미백|효과|주름|다이어트|저칼로리|콜라겐|영양제|유산균|비타민|홍삼|치료|통증|생리|피임|와인|맥주|소주|위스키|막걸리|하이볼|전통주|칵테일|담배|성인/;
// 한 달 한도 10,000회를 넘지 않게 하루 300회, 한 사람은 하루 100회까지만 쓴다
const LOOK = 14, DAY_BUDGET = 300, WHO_BUDGET = 100, DAY = 864e5;
const kst = (t) => new Date(t + 9 * 36e5).toISOString().slice(0, 10);

// "맛있는 캡슐 커피 추천해 줘" -> "맛있는 캡슐 커피"
export const topicOf = (text) => {
  const t = text.replace(/[?!.]+\s*$/, '').replace(/\s*(좀\s*)?(추천\s*해\s*줘|추천해\s*주세요|추천|순위\s*(좀\s*)?알려\s*줘|알려\s*줘|비교해\s*줘|골라\s*줘)$/, '').replace(/\s*(중에서?|중)\s.*$/, '')
    .replace(/\s*(은|는|이|가)?\s*(어디|어떤|뭐|무엇|누구|어느)[^]*$/, '').replace(/\s*(괜찮은|좋은|맛있는|쓸\s*만한|재밌는|재미있는)?\s*(거|것|곳|데)$/, '').replace(/\s*(브랜드|제품|프로그램)?\s*(순위|랭킹)$/, '').trim();
  return t.length >= 2 && t.length <= 22 ? t : null;
};

// 검색: 띄어쓰기를 무시하고 찾고, 없으면 같은 뜻의 말과 비슷한 글자로 찾는다
const SAME = [['운동화', '러닝화', '스니커즈'], ['핸드폰', '휴대폰', '스마트폰'], ['카페', '커피숍', '커피'], ['치킨', '통닭'], ['버거', '햄버거'], ['에어팟', '이어폰'], ['랩탑', '노트북'], ['청소기', '로봇청소기'], ['화장품', '스킨케어', '코스메틱'], ['강아지', '반려견', '애견'], ['고양이', '반려묘'], ['아기', '유아', '신생아', '육아'], ['게임', '겜'], ['티비', 'tv', '텔레비전'], ['에이아이', 'ai', '인공지능'], ['호텔', '숙박', '숙소'], ['가방', '백팩', '명품백', '캐리어']];
const flat = (s) => s.toLowerCase().replace(/[^0-9a-z가-힣]/g, ''), pairs = (s) => new Set([...s].slice(1).map((c, i) => s[i] + c));
const IN_FIELD = 20; // 소재가 아니라 분야 이름에만 맞은 것
export function match(query, list) {
  const q = flat(query), words = query.toLowerCase().split(/\s+/).map(flat).filter((w) => w && !/^(추천|순위|브랜드|인기|좋은|제일|해줘|알려줘)$/.test(w)); if (!q) return { hits: [], close: false };
  const alike = (w) => SAME.find((g) => g.includes(w)) || [], score = (x) => {
    const t = flat(x.text), name = flat(x.fieldName), topic = flat(x.topic); if (topic === q) return 200; if (t.includes(q)) return 150 - topic.length;
    if (words.length && words.every((w) => t.includes(w))) return 120 - topic.length; if (words.length && words.every((w) => t.includes(w) || alike(w).some((s) => t.includes(s)))) return 80 - topic.length / 2; return x.fieldName.split(', ').includes(query.trim()) ? IN_FIELD : q.length > 1 && name.includes(q) ? IN_FIELD - 1 : 0; };
  let hits = list.map((x) => ({ x, s: score(x) })).filter((h) => h.s > 0), close = false;
  // 딱 맞는 것이 없으면 낱말 하나라도 맞는 것, 그다음은 글자가 비슷한 것
  if (!hits.length && words.length > 1) { close = true; hits = list.map((x) => ({ x, s: words.filter((w) => w.length > 1 && [w, ...alike(w)].some((s) => flat(x.text).includes(s))).length })).filter((h) => h.s); }
  if (!hits.length && q.length > 1) { close = true; const p = pairs(q); hits = list.map((x) => { const t = pairs(flat(x.topic)); return { x, s: [...p].filter((g) => t.has(g)).length / p.size }; }).filter((h) => h.s > .5); }
  hits.sort((a, b) => b.s - a.s || b.x.pop - a.x.pop); const top = hits[0];
  return { hits: hits.slice(0, 8).map((h) => h.x), close, ...(!close && top?.s <= IN_FIELD && { group: top.x.fieldName }) };
}

export class Collector {
  constructor({ key, store, who = 'me', now = Date.now }) { Object.assign(this, { store, who, now }); this.api = client(key, (n) => this.spend(n)); }
  async spend(n) {
    const day = kst(this.now()), stop = () => { const e = new Error('budget'); e.status = 429; throw e; };
    if (this.who === 'me') { if ((await this.store.add('budget-' + day, n)) > 600) stop(); return; } // 이 PC에서 혼자 개발할 때
    if ((await this.store.add(`who-${day}-${this.who}`, n)) > WHO_BUDGET) stop();
    if ((await this.store.add('budget-' + day, n)) > DAY_BUDGET) stop();
  }
  // 측정이 끝난 가장 최근 주. 6시간마다 확인한다.
  async week() {
    const c = await this.store.get('week'); if (c && this.now() - c.at < 216e5) return c.week;
    try {
      const { runs } = await this.api('/runs?language=ko&weeks=3'), week = runs.filter((r) => r.status === 'completed' && r.scope === 'national').map((r) => r.week_start).sort().at(-1);
      await this.store.put('week', { at: this.now(), week }); return week;
    } catch (e) { if (c) return c.week; throw e; }
  }
  async fetchIndex(field) {
    const all = new Map();
    for (const cat of FIELDS[field][1]) for (const q of (await this.api(`/categories/${cat}/questions?language=ko&limit=200`)).questions) {
      const topic = topicOf(q.text);
      if (q.status === 'active' && !q.region_id && ['best', 'compare'].includes(q.intent) && q.weeks_measured >= 4 && topic) all.set(q.slug, { slug: q.slug, text: q.text, topic, pop: q.rank?.score || 0 });
    }
    const v = { at: this.now(), list: [...all.values()].sort((a, b) => b.pop - a.pop) }; await this.store.put('index-' + field, v); return v;
  }
  // 분야별 질문 목록. 한 달마다 새로 받되, 한 요청에서 두 분야까지만 받는다.
  async indexes(fields) {
    const rows = await this.store.many(fields.map((f) => 'index-' + f)), out = {}; let room = 2;
    for (const f of fields) {
      const r = rows.get('index-' + f); let v = r && JSON.parse(r.v);
      if ((!v || this.now() - v.at > 30 * DAY) && room > 0) { room--; try { v = await this.fetchIndex(f); } catch (e) { if (!v) throw e; } }
      out[f] = (v?.list || []).filter((q) => !AVOID.test(q.text)).map((q) => ({ ...q, field: f, fieldName: FIELDS[f][0] }));
    }
    return out;
  }
  async everything() { const m = new Map(); for (const l of Object.values(await this.indexes(Object.keys(FIELDS)))) for (const q of l) if (!m.has(q.slug)) m.set(q.slug, q); return m; }
  // 1. 이번에 살펴볼 질문을 정한다. 이미 본 것은 뺀다.
  async plan({ fields, seen }) {
    const week = await this.week(), skip = new Set(seen), lists = Object.values(await this.indexes(fields)).map((l) => l.filter((q) => !skip.has(q.slug))), look = new Map();
    for (let i = 0; look.size < LOOK && lists.some((l) => l[i]); i++) for (const l of lists) if (l[i] && look.size < LOOK && !look.has(l[i].slug)) look.set(l[i].slug, { slug: l[i].slug, field: l[i].field });
    return { week, look: [...look.values()] };
  }
  // 2. 질문의 답변을 준다. 이번 주에 받은 적이 있으면 저장해 둔 글자를 그대로 보낸다(계산 절약).
  async stories(slugs) {
    const week = await this.week(), rows = await this.store.many(slugs.map((s) => 'q-' + s)), out = [], miss = [];
    for (const s of slugs) { const r = rows.get('q-' + s); if (r?.w === week) out.push(r.v); else miss.push(s); }
    if (miss.length) {
      const known = await this.everything(), need = miss.map((s) => known.get(s)).filter(Boolean); // 목록에 있는 질문만 받는다
      if (need.length) for (const x of (await this.api(`/questions/results?language=ko&slugs=${need.map((q) => q.slug)}`, need.length)).results) {
        const m = need.find((q) => q.slug === x.question.slug), v = shape(x, { topic: m.topic }); out.push(JSON.stringify(v)); await this.store.put('q-' + m.slug, v, v.week);
      }
    }
    return `{"week":${JSON.stringify(week)},"list":[${out}]}`;
  }
  // 3. 카드에 나올 이름의 언급 횟수를 정확히 다시 센다
  async recount(slug, names) {
    const q = await this.store.get('q-' + slug); if (!q) return { merged: {} };
    const had = Object.keys(q.merged).length; await merge(this.api, q, names); if (Object.keys(q.merged).length > had) await this.store.put('q-' + slug, q, q.week); return { merged: q.merged };
  }
  // 저장해 둔 질문 목록에서 찾는다. 목록 전체는 밖으로 내보내지 않고 최대 8개만 준다.
  async search(query) { const { hits, close, group } = match(query, [...(await this.everything()).values()]); return { close, group, hits: hits.map(({ slug, text, topic, field }) => ({ slug, text, topic, field })) }; }
}
