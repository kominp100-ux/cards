// AI가 먼저 꼽은 이름을 공공 데이터에서 찾아 실제 숫자를 붙인다. AI를 쓰지 않는다. 서버, 브라우저, 준비 스크립트가 함께 쓴다.
// 이름이 똑같은 것만 맞춘다. 비슷한 이름은 다른 회사나 다른 제품일 수 있어 쓰지 않는다.
import { YEAR, BRANDS, GRANOLA, SOY, RAMEN } from './official-data.js'; import { iga } from './change.js';
const flat = (s) => String(s).toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^0-9a-z가-힣.]/g, '');
// 사람들이 부르는 이름과 등록된 이름이 다른 곳. 하나씩 확인해 적었다
const CALLED = { bbq: '비비큐', bbq치킨: '비비큐', bhc: '비에이치씨', bhc치킨: '비에이치씨', 메가커피: '메가엠지씨커피', 메가mgc커피: '메가엠지씨커피', 투썸: '투썸플레이스', 이디야: '이디야커피', 한솥도시락: '한솥', 파파존스: '파파존스피자', 도미노: '도미노피자', 동대문엽기떡볶이: '불닭발땡초동대문엽기떡볶이', 엽기떡볶이: '불닭발땡초동대문엽기떡볶이', 원할머니보쌈족발: '원할머니', 원할머니보쌈: '원할머니', 처갓집양념통닭: '처갓집양념치킨' };
const FOOD = { 켈로그저당그래놀라: '저당그래놀라|농심켈로그', 켈로그프로틴그래놀라제로슈거: '프로틴그래놀라제로슈거|농심켈로그', 삼양불닭볶음면: '불닭볶음면', 삼양불닭볶음면오리지널: '불닭볶음면', 불닭볶음면오리지널: '불닭볶음면', 농심신라면: '신라면', '매일두유99.9플레인': '매일두유99.9' };
const shop = new Map(BRANDS.map((r) => [flat(r[0]), { kind: r[1], n: r[2], was: r[3], opened: r[4], ended: r[5], sales: r[6], rank: r[7] }]));
const won = (k) => { const t = Math.round(k / 1e4), e = Math.floor(t / 10), m = t % 10; return `${[e && `${e}억`, m && `${m}천만`].filter(Boolean).join(' ')} 원`; }, com = (n) => n.toLocaleString('ko-KR');
const near = (s) => (s.length > 8 ? s.split(' ').at(-1) : s); // 표지에 쓸 짧은 이름: 동대문 엽기떡볶이는 엽기떡볶이
const FTC = { src: `공정거래위원회 가맹정보, ${YEAR}년 말 기준`, by: '공정거래위원회', url: 'https://www.data.go.kr/data/15110241/openapi.do', data: '브랜드별 가맹점 현황', note: `공정거래위원회에 등록된 ${YEAR}년 말 숫자라 지금과 다를 수 있습니다. 가맹점만 세고 직영점은 뺐습니다. 계약이 끝난 이유는 알 수 없습니다.` };
const MFDS = { src: '식품의약품안전처 식품영양성분DB', by: '식품의약품안전처', url: 'https://www.data.go.kr/data/15127578/openapi.do', data: '식품영양성분DB', note: '식품의약품안전처 식품영양성분DB에 등록된 숫자입니다. 이름이 똑같은 제품만 맞췄고, 제품이 바뀌면 숫자도 달라질 수 있습니다.' };

// 소재 한 줄에 공공 자료의 숫자가 적혀 있으면 어느 기관의 자료인지 알려 준다. 숫자가 없는 줄에는 붙이지 않는다
export const agencyOf = (line) => (/계약이 끝난 가맹점은 [\d,]+곳|가맹점 한 곳의 매출은 \d+위/.test(line) ? FTC : /(나트륨|당류).*\d(mg|g)$/.test(line) ? MFDS : null);
// firsts: [{ ai, brands }], named: 4주 동안 나온 이름. 맞는 것이 없으면 null
export function officialOf(topic, firsts, named) {
  const votes = {}; for (const f of firsts) for (const b of f.brands) (votes[b] ??= []).push(f.ai);
  const order = Object.entries(votes).sort((a, b) => b[1].length - a[1].length), say = (n) => (n > 1 ? `AI ${n}곳이` : 'AI가');
  const food = /당 적은 그래놀라/.test(topic) ? GRANOLA : /무가당 두유/.test(topic) ? SOY : /매운 라면/.test(topic) ? RAMEN : null;
  if (food) {
    const find = (s) => { const [k, by] = (FOOD[flat(s)] || flat(s)).split('|'); return food.find((r) => flat(r[0]) === k && (!by || r[1].includes(by))); }, hit = order.map(([b, ais]) => ({ b, ais, r: find(b) })).find((x) => x.r); if (!hit) return null;
    const { b, ais, r } = hit, base = { ...MFDS, kind: 'official', who: ais[0], ais, brand: b, score: 190 + ais.length * 2 }, all = food.map((x) => x[3]).sort((x, y) => x - y), mid = all[all.length >> 1], high = all[Math.floor(all.length * .8)], g = (n, d = 1) => `${+n.toFixed(d)}g`;
    if (food === RAMEN) {
      const mg = (x) => Math.round(x[3] * x[2] / 1000) * 10, seen = new Set(), others = named.map((n) => ({ n, r: find(n) })).filter((x) => x.r && x.r !== r && !seen.has(x.r) && seen.add(x.r)).slice(0, 3);
      return { ...base, ask: `${say(ais.length)} 꼽은 매운 라면,\n한 봉지에 나트륨은 얼마?`, big: `${com(mg(r))}mg`, under: `한 봉지(${r[2]}g)에 든 나트륨`, facts: [`먼저 꼽힌 라면은 ${b}`, `하루 기준치 2,000mg의 ${Math.round(mg(r) / 20)}%`], line: `${say(ais.length)} 먼저 꼽은 ${b}, 한 봉지에 나트륨 ${com(mg(r))}mg`, flat: `${b} 한 봉지에 나트륨 ${com(mg(r))}mg`, more: '한 봉지에 든 나트륨', per: [{ name: b, v: `${com(mg(r))}mg`, s: mg(r) / 2000 }, ...others.map((x) => ({ name: x.n, v: `${com(mg(x.r))}mg`, s: mg(x.r) / 2000 })), { name: '하루 기준치', v: '2,000mg', s: 1 }] };
    }
    if (food === SOY) { const pack = r[3] * r[2] / 100; return { ...base, ask: `${say(ais.length)} 꼽은 무가당 두유,\n당은 정말 0일까?`, big: g(pack), under: `한 팩(${r[2]}mL)에 든 당류`, facts: [`먼저 꼽힌 두유는 ${b}`, '무가당은 당을 넣지 않았다는 뜻', '콩에 원래 든 당은 남는다'], line: `${say(ais.length)} 먼저 꼽은 ${b}, 한 팩에 든 당류는 ${g(pack)}`, flat: `${b} 한 팩에 든 당류는 ${g(pack)}`, more: '100mL에 든 당류', per: [{ name: b, v: g(r[3], 2), s: r[3] / high }, { name: '시중 두유 중간값', v: g(mid), s: mid / high }, { name: '당 많은 쪽 20%', v: `${g(high)} 이상`, s: 1 }] }; }
    const low = Math.ceil((all.filter((x) => x < r[3]).length + 1) / all.length * 100);
    return { ...base, ask: `AI가 '당 적다'고 꼽은 그래놀라,\n진짜 당은 몇 g?`, big: g(r[3]), under: '100g에 든 당류', facts: [`${ais[0]}의 첫 답은 ${b}`, `그래놀라 ${all.length}개 가운데 당이 적은 쪽 ${low}%`], line: `${iga(ais[0])} 먼저 꼽은 ${b}, 당류는 100g에 ${g(r[3])}`, flat: `${b}, 진짜 당류는 100g에 ${g(r[3])}`, more: '시중 그래놀라는 100g에 몇 g?', per: [{ name: b, v: g(r[3]), s: r[3] / high }, { name: '시중 그래놀라 중간값', v: g(mid), s: mid / high }, { name: '당 많은 쪽 20%', v: `${g(high)} 이상`, s: 1 }] };
  }
  const find = (b) => shop.get(flat(CALLED[flat(b)] || b)), [b, ais] = order[0] || [], r = b && find(b); if (!r || order[1]?.[1].length === ais.length) return null;
  const seen = new Set([r]), found = named.map((n) => ({ n, r: find(n) })).filter((x) => x.r && !seen.has(x.r) && seen.add(x.r)), kin = found.filter((x) => x.r.kind === r.kind), others = kin.length > 1 ? kin : found; if (others.length < 2) return null;
  const base = { ...FTC, kind: 'official', who: ais[0], ais, brand: b, score: 192 + ais.length * 2 }, s = near(b), head = `${say(ais.length)} 꼽은 ${s},`, gone = r.ended / Math.max(1, r.was ?? r.n + r.ended - r.opened), sales = r.sales ? [`한 곳의 1년 평균 매출은 ${won(r.sales)}`] : [];
  // AI의 순위는 가맹점 수를 보고 매긴 것이 많다. 그래서 가맹점 수가 아니라 AI가 잘 말하지 않는 숫자를 보여 준다
  const rich = [{ n: b, r }, ...others].filter((x) => x.r.kind === r.kind && x.r.sales).sort((x, y) => y.r.sales - x.r.sales), place = rich.findIndex((x) => x.r === r) + 1;
  if (gone > .01 && place > 1 && rich.length > 2) {
    const l = rich.slice(0, 4); if (place > 4) l[3] = rich[place - 1];
    return { ...base, ask: `${head}\n한 곳 매출도 1위일까?`, big: `${place}위`, under: '가맹점 한 곳의 1년 평균 매출', facts: [`${b}, 한 곳에 ${won(r.sales)}`, `1위 ${iga(rich[0].n).slice(rich[0].n.length) === '이' ? `${rich[0].n}은` : `${rich[0].n}는`} ${won(rich[0].r.sales)}`, `AI가 말한 ${r.kind} 브랜드 ${rich.length}곳 가운데`], line: `${say(ais.length)} 먼저 꼽은 ${b}, 가맹점 한 곳의 매출은 ${place}위`, flat: `${b}, 가맹점 한 곳의 매출은 ${place}위`, more: '한 곳의 1년 평균 매출', per: l.map((x) => ({ name: x.r === r && place > 4 ? `${place}위 ${x.n}` : x.n, v: won(x.r.sales), s: x.r.sales / rich[0].r.sales })) };
  }
  if (gone > .01 && gone < .08) return null; // 많지도 적지도 않으면 이야기가 되지 않는다
  const l = [{ n: b, r }, ...others.slice(0, 3)], max = Math.max(1, ...l.map((x) => x.r.ended));
  return { ...base, ask: `${head}\n1년 새 계약 끝난 가맹점은?`, big: `${com(r.ended)}곳`, under: `${YEAR}년에 계약이 끝난 가맹점`, facts: [`그해 말 가맹점은 ${com(r.n)}곳`, `그해 새로 연 가맹점은 ${com(r.opened)}곳`, ...sales], line: `${say(ais.length)} 먼저 꼽은 ${b}, ${YEAR}년에 계약이 끝난 가맹점은 ${com(r.ended)}곳`, flat: `${s}, ${YEAR}년에 계약이 끝난 가맹점은 ${com(r.ended)}곳`, more: `${YEAR}년에 계약이 끝난 가맹점`, per: l.map((x) => ({ name: x.n, v: `${com(x.r.ended)}곳`, s: x.r.ended / max })) };
}
