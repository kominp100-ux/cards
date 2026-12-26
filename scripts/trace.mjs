// 받아 둔 답변(.local/cites)에서 근거를 따라갈 소재를 고른다: node scripts/trace.mjs  (GenRank API를 부르지 않는다)
// 결과는 .local/preview에 넣는다. 보기: STORE=.local/preview/ node scripts/serve.mjs
import { readFileSync, writeFileSync, readdirSync, cpSync, existsSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { shape } from '../server/genrank.mjs'; import { usable } from '../public/js/pick.js'; import { traceItem, pickTraces } from '../public/js/trace.js'; import { digest } from '../server/page.mjs'; 
const at = (p) => fileURLToPath(new URL('../' + p, import.meta.url)), json = (f) => JSON.parse(readFileSync(f, 'utf8')), P = at('.local/preview/'), C = at('.local/cites/');
if (!existsSync(P)) cpSync(at('.local/server/'), P, { recursive: true });
const save = (k, v) => writeFileSync(`${P}${k}.json`, JSON.stringify(v)), info = new Map(json(P + 'watch-list.json').map((x) => [x.slug, x])), pics = new Set(json(at('public/pictures/list.json')));
const readyFile = at('public/data/questions.json'), ready = json(readyFile), ch = json(P + 'changes.json'), changed = new Set(ch.list.map((x) => x.slug)), found = [], qs = new Map(); let seen = 0;
for (const f of readdirSync(C)) {
  const d = json(C + f), x = d.data || d, slug = x.question.slug, m = info.get(slug); if (!m || x.week_start !== ch.week) continue; seen++;
  const own = ready.find((q) => q.slug === slug), q = shape(x, { topic: m.topic });
  if (own) { for (const a of own.answers) a.cites = q.answers.find((y) => y.model === a.model)?.cites || []; } else { const old = existsSync(`${P}q-${slug}.json`) && json(`${P}q-${slug}.json`); if (old?.week === q.week) q.merged = old.merged; save('q-' + slug, q); }
  const u = usable(own || q); qs.set(slug, own || q); if (u?.f.clue) found.push({ ...traceItem(u.f.clue, m), how: u.f.clue.kind, ready: !!own });
}
writeFileSync(readyFile, JSON.stringify(ready));
ch.traces = pickTraces(found, changed); save('changes', ch);
for (const t of ch.traces) { const own = ready.some((q) => q.slug === t.slug), p = digest(qs.get(t.slug), { field: t.field, pic: own ? `examples/${t.slug}.jpg` : `pictures/${pics.has(t.slug) ? t.slug : 'field-' + t.field}.jpg` }); save('p-' + t.slug, p); }
const l = json(P + 'list.json'); for (const x of l) { const p = ch.traces.find((t) => t.slug === x.slug); if (p) x.title = p.title; } save('list', l);
console.log(`살펴본 소재 ${seen}개, 이야기 ${found.length}개, 고른 것 ${ch.traces.length}개`); console.log(ch.traces.slice(0, 12).map((x) => `${x.topic} | ${x.line}`).join('\n'));
