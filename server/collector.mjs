// 소재와 답변의 서버 부분: 골라 둔 소재를 주고, 질문의 답변을 받아 저장하고 전달한다.
// 무료 서버는 한 번에 10ms만 계산할 수 있어서 일을 잘게 나눴다. 요청마다 새로 만들어 쓴다.
// store: get(k), put(k, 값, 주), many(ks) -> Map(k -> { w: 주, v: 글자 }), add(k, n) -> 더한 값
import { client, shape, merge } from './genrank.mjs';
import { mix } from '../public/js/trace.js';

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
// 한 달 한도 10,000회를 넘지 않게 하루 250회, 한 사람은 하루 100회까지만 쓴다
const DAY_BUDGET = 250, WHO_BUDGET = 100, DAY = 864e5;
const kst = (t) => new Date(t + 9 * 36e5).toISOString().slice(0, 10);

// "맛있는 캡슐 커피 추천해 줘" -> "맛있는 캡슐 커피"
export const topicOf = (text) => {
  const t = text.replace(/[?!.]+\s*$/, '').replace(/\s*(좀\s*)?(추천\s*해\s*줘|추천해\s*주세요|추천|순위\s*(좀\s*)?알려\s*줘|알려\s*줘|비교해\s*줘|골라\s*줘)$/, '').replace(/\s*(중에서?|중)\s.*$/, '')
    .replace(/\s*(은|는|이|가)?\s*(어디|어떤|뭐|무엇|누구|어느)[^]*$/, '').replace(/\s*(괜찮은|좋은|맛있는|쓸\s*만한|재밌는|재미있는)?\s*(거|것|곳|데)$/, '').replace(/\s*(브랜드|제품|프로그램)?\s*(순위|랭킹)$/, '').trim();
  return t.length >= 2 && t.length <= 22 ? t : null;
};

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
  // 1. 서버가 매주 골라 둔 소재: 답이 바뀐 것을 먼저, 그다음 답이 갈린 것(한 AI만 다르게 답한 것 포함)
  async pool() {
    const rows = await this.store.many(['changes', 'list']), v = (k) => (rows.has(k) ? JSON.parse(rows.get(k).v) : null), ch = v('changes'), list = v('list') || [], week = ch?.week || list[0]?.week || '', a = mix(ch).map(({ slug, topic, field, kind, ai, from, to, line }) => ({ slug, topic, field, kind, ai, from, to, line })), used = new Set(a.map((x) => x.slug)), out = [...a];
    for (const { slug, topic, field, title } of [...list.filter((x) => x.week === week), ...(ch?.odd || [])]) if (!used.has(slug)) { used.add(slug); out.push({ slug, topic, field, title }); }
    return { week, list: out };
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
}
