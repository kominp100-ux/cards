// 소재와 답변의 서버 부분: 골라 둔 소재를 주고, 질문의 답변을 받아 저장하고 전달한다.
// 무료 서버는 한 번에 10ms만 계산할 수 있어서 일을 잘게 나눴다. 요청마다 새로 만들어 쓴다.
// store: get(k), put(k, 값, 주), many(ks) -> Map(k -> { w: 주, v: 글자 }), add(k, n) -> 더한 값
import { client, shape, merge } from './genrank.mjs';
import { mix, topicsOf } from '../public/js/trace.js';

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
const PLAIN = /\s*(괜찮은|좋은|맛있는|쓸\s*만한|재밌는|재미있는)\s*(거|것|곳|데)$/, // 없어도 뜻이 같은 말은 뺀다
  TELL = /^(.+?)\s+((?:(?:잘|안|덜|더|가장|제일|인기|믿고|쓸|볼|살|수|[가-힣]+기)\s+)*[가-힣]*(?:는|은|한|운|된|른))\s*(거|것|곳|데)$/; // 소재 + 꾸미는 말 + 거
export const topicOf = (text) => {
  let t = text.replace(/[?!.]+\s*$/, '').replace(/\s*(좀\s*)?(추천\s*해\s*줘|추천해\s*주세요|추천|순위\s*(좀\s*)?알려\s*줘|알려\s*줘|비교해\s*줘|골라\s*줘)$/, '').replace(/\s*(중에서?|중)\s.*$/, '')
    .replace(/\s*(은|는|이|가)?\s*(어디|어떤|뭐|무엇|누구|어느)[^]*$/, '');
  if (/[은는]\s*\?\s*$/.test(text)) t = t.replace(/[은는]$/, ''); // "지도 앱은?"
  // "기저귀 순한 거"는 꾸미는 말을 앞으로 옮겨 "순한 기저귀", "복원 잘하는 데"는 "복원 잘하는 곳"
  const m = !PLAIN.test(t) && TELL.exec(t); t = m ? (/[곳데]/.test(m[3]) ? `${m[1]} ${m[2]} 곳` : `${m[2]} ${m[1]}`) : t.replace(PLAIN, '').replace(/\s*(거|것|곳|데)$/, '');
  t = t.replace(/\s*(브랜드|제품|프로그램)?\s*(순위|랭킹)$/, '').replace(/\s*추천$/, '').trim(); // "SUV 추천 순위 알려줘"
  if (t.length > 22) t = t.replace(/\([^)]*\)/g, '');
  return t.length >= 2 && t.length <= 22 ? t : null;
};

// 새 주 소재가 이만큼 찰 때까지 지난주 소재를 함께 보여 준다. 일요일에는 GenRank 한도가 적어 몇 개밖에 못 찾는다
const FULL = 60;
export async function newsOf(store) {
  const rows = await store.many(['changes', 'changes-prev']), v = (k) => (rows.has(k) ? JSON.parse(rows.get(k).v) : null), ch = v('changes'), prev = v('changes-prev');
  if (!ch || !prev || prev.week >= ch.week || mix(ch).length + (ch.odd?.length || 0) >= FULL) return ch;
  // 그때 받아 둔 답변이 남아 있는 것만 준다. 새로 받으면 이번 주 답변이라 제목과 내용이 어긋난다
  const kept = await store.weeks([...new Set([...prev.list, ...(prev.traces || []), ...(prev.odd || [])].map((x) => 'q-' + x.slug))]), ok = (l) => (l || []).filter((x) => kept.get('q-' + x.slug) === prev.week);
  return { ...ch, prev: { ...prev, list: ok(prev.list), traces: ok(prev.traces), odd: ok(prev.odd) } };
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
  // 1. 서버가 매주 골라 둔 소재: 답이 바뀐 것을 먼저, 그다음 답이 갈린 것(한 AI만 다르게 답한 것 포함)
  async pool() {
    const ch = await newsOf(this.store), list = (await this.store.get('list')) || [], week = ch?.week || list[0]?.week || '', prev = ch?.prev?.week, used = new Set(), out = [], put = (l, w) => { for (const { slug, topic, field, kind, ai, from, to, line, title } of l) if (!used.has(slug)) { used.add(slug); out.push({ slug, topic, field, kind, ai, from, to, line, title: kind ? undefined : title, week: w }); } };
    if (prev) for (const x of topicsOf(ch)) put([x], x.week); else put(mix(ch));
    put([...list.filter((x) => x.week === week), ...(ch?.odd || [])]);
    if (!prev) return { week, list: out };
    const rest = list.filter((x) => x.week === prev && !used.has(x.slug)), kept = await this.store.weeks(rest.map((x) => 'q-' + x.slug)); put([...rest.filter((x) => kept.get('q-' + x.slug) === prev), ...ch.prev.odd], prev);
    return { week, prev, list: out };
  }
  // 2. 질문의 답변을 준다. 이번 주에 받은 적이 있으면 저장해 둔 글자를 그대로 보낸다(계산 절약).
  // want: 지난주 소재를 만들 때의 기준 주. 저장해 둔 것만 준다
  async stories(slugs, want) {
    const week = await this.week(), rows = await this.store.many(slugs.map((s) => 'q-' + s)), out = [], miss = [];
    for (const s of slugs) { const r = rows.get('q-' + s); if (r && (r.w === week || r.w === want)) out.push(r.v); else miss.push(s); }
    if (miss.length) {
      const known = await this.everything(), need = miss.map((s) => known.get(s)).filter(Boolean); // 목록에 있는 질문만 받는다
      if (need.length) for (const x of (await this.api(`/questions/results?language=ko&slugs=${need.map((q) => q.slug)}`, need.length)).results) {
        const m = need.find((q) => q.slug === x.question.slug), v = shape(x, { topic: topicOf(m.text) || m.topic }); out.push(JSON.stringify(v)); await this.store.put('q-' + m.slug, v, v.week);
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
