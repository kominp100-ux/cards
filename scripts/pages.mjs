// 이 PC에 받아 둔 답변으로 소재별 페이지 자료를 만든다: node scripts/pages.mjs  (GenRank API를 부르지 않는다)
// 결과는 .local/pages.sql. 올리기: npx wrangler d1 execute cardnews-lab --remote --file .local/pages.sql
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { hook } from '../public/js/read.js'; import { digest } from '../server/page.mjs'; import { judge } from '../public/js/pick.js'; import { FIELDS } from '../server/collector.mjs'; import { findChange, findOdd } from '../public/js/change.js'; import { publish } from '../server/watch.mjs';
const at = (p) => fileURLToPath(new URL('../' + p, import.meta.url)), D = at('.local/server/'), json = (f) => JSON.parse(readFileSync(f, 'utf8')), str = (s) => `'${s.replace(/'/g, "''")}'`;
const pics = new Set(json(at('public/pictures/list.json'))), ex = json(at('public/examples/examples.json')), field = {};
for (const f of Object.keys(FIELDS)) try { for (const x of json(`${D}index-${f}.json`).list) field[x.slug] ??= f; } catch { /* 아직 받지 않은 분야 */ }
const ready = json(at('public/data/questions.json')), slugs = new Set(ready.map((q) => q.slug)), got = readdirSync(D).filter((f) => f.startsWith('q-')).map((f) => json(D + f)).filter((q) => !slugs.has(q.slug));
const all = [...ready, ...got], week = all.map((q) => q.week).sort().at(-1), rows = [], list = [];
for (const q of all) {
  if (q.week !== week) continue; const own = slugs.has(q.slug), fd = field[q.slug] || 'eat', d = digest(q, { field: fd }); if (!d || !d.exact) continue;
  if (own && ex[q.slug]?.week === q.week) { d.title = ex[q.slug].title; d.own = true; }
  d.pic = own ? `examples/${q.slug}.jpg` : `pictures/${pics.has(q.slug) ? q.slug : 'field-' + fd}.jpg`; rows.push(['p-' + q.slug, d, q.week]);
  const j = judge(q); if (j) list.push({ slug: q.slug, topic: d.f.topic, title: hook(d.f), reason: d.reason, week: q.week, field: fd, score: j.score + (pics.has(q.slug) || own ? 6 : 0) });
}
// 점수 순서로 두되, 같은 분야가 이어지지 않게 한 분야씩 돌아가며 놓는다
list.sort((a, b) => b.score - a.score); const by = Object.values(Object.groupBy(list, (x) => x.field)), out = []; for (let i = 0; out.length < list.length; i++) for (const l of by) if (l[i]) out.push(l[i]);
rows.push(['list', out.map(({ score, ...x }) => x), week]);
// 매주 지켜볼 소재: 준비된 예시와 전용 그림이 있는 것을 인기 순서로
const info = {}; for (const f of Object.keys(FIELDS)) try { for (const x of json(`${D}index-${f}.json`).list) info[x.slug] ??= { slug: x.slug, topic: x.topic, field: f, text: x.text, pop: x.pop }; } catch { /* 아직 받지 않은 분야 */ }
for (const q of ready) info[q.slug] = { slug: q.slug, topic: q.topic, field: field[q.slug] || 'eat', text: q.text, pop: 1e6, ready: true };
const look = Object.values(info).filter((x) => slugs.has(x.slug) || pics.has(x.slug)).sort((a, b) => b.pop - a.pop).map(({ pop, ...x }) => x); rows.push(['watch-list', look, '']);
// 이 PC에 받아 둔 주별 기록(scripts/history.mjs)이 있으면 이번 주 바뀐 답까지 채운다
const H = at('.local/history/'), found = [], odd = []; let checked = 0;
for (const m of look) try { const h = json(`${H}${week}_${m.slug}.json`), c = findChange(h, m, week), o = c ? null : findOdd(h, m, week); checked++; if (c) found.push(c); if (o) odd.push(o); } catch { /* 아직 받지 않은 소재 */ }
if (checked) { const st = { week, i: look.length, checked, found, odd, done: true }; rows.push(['watch', st, ''], ['changes', publish(st), week]); console.log(`견준 소재 ${checked}개, 바뀐 답 ${found.length}개, 한 곳만 다른 답 ${odd.length}개`); console.log(publish(st).list.slice(0, 16).map((c) => `${c.kind} ${c.score} | ${c.topic} | ${c.ai || c.fromN + '→' + c.toN} | ${c.from} → ${c.to}`).join('\n')); }
for (const [k, v] of rows) writeFileSync(`${D}${k}.json`, JSON.stringify(v));
writeFileSync(at('.local/pages.sql'), rows.map(([k, v, w]) => `INSERT INTO kv (k, v, w) VALUES (${str(k)}, ${str(JSON.stringify(v))}, ${str(w)}) ON CONFLICT (k) DO UPDATE SET v = excluded.v, w = excluded.w;`).join('\n') + '\n');
console.log(`${week} 주, 소재 페이지 ${rows.filter(([k]) => k.startsWith('p-')).length}개, 골라 둔 소재 ${out.length}개, 가장 긴 줄 ${Math.max(...rows.map((r) => Buffer.byteLength(JSON.stringify(r[1]))))}바이트`); console.log(out.slice(0, 14).map((x) => `${x.reason} | ${x.title} | ${x.topic}`).join('\n'));
