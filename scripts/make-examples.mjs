// 켜져 있는 로컬 AI로 예시(문구 + 그림)를 실제로 만든다. 사이트와 같은 코드를 쓴다.
// 사용: node scripts/make-examples.mjs copy|image [질문 slug ...]   (copy를 먼저)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { computeFacts } from '../public/js/facts.js'; import { LocalAI } from '../public/js/comfy.js'; import { baseCopy, parseCopy, promptFor, SYSTEM } from '../public/js/copy.js'; import { imagePrompt } from '../public/js/scene.js';
mkdirSync(new URL('../.local/examples/', import.meta.url), { recursive: true });
const at = (p) => new URL('../public/' + p, import.meta.url), qs = JSON.parse(readFileSync(at('data/questions.json'), 'utf8')), file = at('examples/examples.json');
const [what, ...only] = process.argv.slice(2);
const ai = new LocalAI(), c = await ai.connect(); if (c.state !== 'ok') throw new Error('로컬 AI 연결 실패: ' + JSON.stringify(c));
const ex = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}, todo = qs.filter((q) => !only.length || only.includes(q.slug));
if (what === 'copy') for (const q of todo) { // 글을 먼저 모두 써서 모델을 번갈아 올리는 시간을 줄인다
  const f = computeFacts(q); let r;
  for (let i = 0; i < 6; i++) { r = parseCopy(await ai.text(promptFor(f), SYSTEM), f); console.log(q.topic, i + 1, JSON.stringify(r)); if (!r.error) break; }
  const base = baseCopy(f); // 검사를 통과하지 못하면 코드가 만든 기본 문구를 쓴다
  ex[q.slug] = r.error ? { week: q.week, title: base.title, sub: base.sub, image: f.thing[0], model: null } : { week: q.week, ...r, image: f.thing[0], model: ai.m.text };
}
writeFileSync(file, JSON.stringify(ex, null, 1));
if (what === 'image') for (const q of todo) if (ex[q.slug]) { const t = Date.now(), b = await ai.image(imagePrompt(ex[q.slug].image)); writeFileSync(at(`../.local/examples/${q.slug}.png`), Buffer.from(await b.arrayBuffer())); console.log(q.topic, '그림', Math.round((Date.now() - t) / 1000) + '초'); }
