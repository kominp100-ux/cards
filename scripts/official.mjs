// 공공 데이터를 받아 카드에 쓸 것만 public/js/official-data.js로 줄여 적는다. 1년에 한 번쯤 바뀌는 자료라 미리 받아 둔다
// 쓰는 법: node --env-file=.env.public-data scripts/official.mjs  (키는 공공데이터포털에서 받은 DATA_GO_KR_KEY)
import { writeFileSync, readFileSync, existsSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const YEAR = 2025, OUT = fileURLToPath(new URL('../public/js/official-data.js', import.meta.url)), CACHE = process.env.OFFICIAL_CACHE, key = encodeURIComponent(process.env.DATA_GO_KR_KEY || '');
async function all(name, path, params, size, items) {
  if (CACHE && existsSync(`${CACHE}/${name}.json`)) return JSON.parse(readFileSync(`${CACHE}/${name}.json`, 'utf8'));
  const page = async (p) => { const r = await fetch(`https://apis.data.go.kr${path}?serviceKey=${key}&${new URLSearchParams({ ...params, pageNo: p, numOfRows: size })}`, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`${name} ${r.status}`); return items(await r.json()); };
  const a = await page(1), out = [...a.list]; for (let p = 2; p <= Math.ceil(a.total / size); p++) out.push(...(await page(p)).list); return out;
}
const shops = (yr) => all(`가맹-${yr}`, '/1130000/FftcBrandFrcsStatsService/getBrandFrcsStats', { resultType: 'json', yr }, 1000, (j) => ({ list: j.items || [], total: j.totalCount }));
const foods = (w) => all(`식품-${w}`, '/1471000/FoodNtrCpntDbInfo03/getFoodNtrCpntDbInq03', { type: 'json', FOOD_NM_KR: w }, 100, (j) => ({ list: j.body.items || [], total: j.body.totalCount }));
const [now, was] = await Promise.all([shops(YEAR), shops(YEAR - 1)]);
// 이름이 같은 브랜드가 둘이면 어느 쪽인지 알 수 없어 뺀다
const eat = now.filter((x) => x.indutyLclasNm === '외식' && x.frcsCnt >= 90), same = {}; for (const x of eat) same[x.brandNm] = (same[x.brandNm] || 0) + 1;
const brands = eat.sort((a, b) => b.frcsCnt - a.frcsCnt).map((x) => [x.brandNm, x.indutyMlsfcNm, x.frcsCnt, was.find((y) => y.brandNm === x.brandNm && y.corpNm === x.corpNm)?.frcsCnt ?? null, x.newFrcsRgsCnt, x.ctrtEndCnt + x.ctrtCncltnCnt, x.avrgSlsAmt, eat.filter((y) => y.indutyMlsfcNm === x.indutyMlsfcNm && y.frcsCnt > x.frcsCnt).length + 1]).filter((r) => same[r[0]] === 1);
// 먹거리는 AI의 말을 숫자로 확인할 수 있는 것만: [제품, 만든 곳, 한 봉지 양, 100에 든 양]
const num = (s) => +String(s).replace(/[^0-9.]/g, ''), kind = async (words, type, col) => {
  const rows = (await Promise.all(words.map(foods))).flat().filter((x) => type.test(x.FOOD_REF_NM) && x.DB_GRP_NM === '가공식품' && /^100(g|mL)$/.test(x.SERVING_SIZE) && x[col] !== '' && x[col] != null && !/업소용/.test(x.FOOD_NM_KR)), best = new Map();
  for (const x of rows) { const k = x.FOOD_NM_KR.replace(/\s/g, ''), o = best.get(k); if (!o || x.RESEARCH_YMD > o.RESEARCH_YMD || (x.RESEARCH_YMD === o.RESEARCH_YMD && num(x.Z10500) < num(o.Z10500))) best.set(k, x); }
  return [...best.values()].map((x) => [x.FOOD_NM_KR, (x.MAKER_NM || '').replace(/\(주\)|㈜|주식회사|농업회사법인|\s+\S*공장$/g, '').trim(), num(x.Z10500), num(x[col])]);
};
const granola = await kind(['그래놀라'], /^시리얼$|농산가공품/, 'AMT_NUM7'), soy = await kind(['매일두유', '두유'], /^두유$/, 'AMT_NUM7'), ramen = await kind(['불닭볶음면', '신라면', '틈새라면', '진라면'], /라면/, 'AMT_NUM13');
const rows = (l) => '[\n' + l.map((r) => '  ' + JSON.stringify(r)).join(',\n') + '\n]';
writeFileSync(OUT, `// scripts/official.mjs가 만든 파일. 손으로 고치지 않는다
// 출처: 공정거래위원회_가맹정보_브랜드별 가맹점 현황(${YEAR}년 자료, ${YEAR - 1}년 말 기준), 식품의약품안전처_식품영양성분DB정보. 공공데이터포털(data.go.kr), 이용허락범위 제한 없음
export const YEAR = ${YEAR - 1};
// [브랜드, 업종, 가맹점, 한 해 전 가맹점, 새로 연 곳, 계약이 끝난 곳, 평균 매출(천 원), 업종 안 순위]
export const BRANDS = ${rows(brands)};
// [제품, 만든 곳, 한 봉지 양, 100g(mL)에 든 양]. 당류는 g, 나트륨은 mg
export const GRANOLA = ${rows(granola)};
export const SOY = ${rows(soy)};
export const RAMEN = ${rows(ramen)};
`);
console.log('브랜드', brands.length, '그래놀라', granola.length, '두유', soy.length, '라면', ramen.length);
