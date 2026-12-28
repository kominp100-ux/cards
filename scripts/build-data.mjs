// GenRank API에서 실험용 소재를 받아 public/data/questions.json을 만든다.
// API를 약 18회 쓴다(질문 6 + 나뉜 이름 합치기 12). 한국 데이터는 일주일에 한 번만 바뀌므로 새 주가 나왔을 때만 실행한다.
// 사용: node scripts/build-data.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { client, shape, merge } from '../server/genrank.mjs';
const TOPICS = { 'food-coffee-best-capsule-coffee': '캡슐 커피', 'restaurant-brands-best-general': '치킨', 'cafes-best-general': '카페', 'travel-booking-best-general': '숙박 예약 앱', 'food-instant-best-spicy-ramen': '매운 라면', 'home-vacuums-best-robot-vacuum': '로봇청소기' };
// 표지 그림의 기본 장면
const THING = {"restaurant-brands-best-general": ["crispy golden Korean fried chicken pieces on a plate"], "cafes-best-general": ["a tall iced americano in a clear plastic cup with a straw"], "travel-booking-best-general": ["a neatly made hotel bed with white pillows and a small suitcase beside it"], "food-instant-best-spicy-ramen": ["a steaming bowl of spicy red ramen noodles with chopsticks"], "food-coffee-best-capsule-coffee": ["small aluminium coffee capsules next to a cup of espresso"], "home-vacuums-best-robot-vacuum": ["a round white robot vacuum cleaner on a wooden floor"]};
const key = readFileSync(new URL('../.env', import.meta.url), 'utf8').match(/^GENRANK_API_KEY=(.+)$/m)[1].trim();
const api = client(key), raw = await api(`/questions/results?language=ko&slugs=${Object.keys(TOPICS)}`), out = [];
for (const slug of Object.keys(TOPICS)) {
  const x = raw.results.find((r) => r.question.slug === slug); if (!x) throw new Error('없는 질문 ' + slug);
  const q = await merge(api, shape(x, { topic: TOPICS[slug], thing: THING[slug] })); for (const c of q.cells) delete c.id; out.push(q);
}
writeFileSync(new URL('../public/data/questions.json', import.meta.url), JSON.stringify(out));
console.log(out.map((q) => `${q.topic}: 답변 ${q.answers.length}, 합친 이름 ${JSON.stringify(q.merged)}`).join('\n'));
