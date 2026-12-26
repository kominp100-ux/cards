// 소재별 최근 4주 기록을 이 PC에 받는다: node --env-file=.env scripts/history.mjs  (소재 하나에 API 1회, 1분에 26회)
// 이미 받은 것은 건너뛰므로 멈췄다가 다시 돌려도 된다. 평소에는 서버가 스스로 하고(server/watch.mjs), 이것은 처음 채울 때만 쓴다.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import { client } from '../server/genrank.mjs';
const at = (p) => fileURLToPath(new URL('../' + p, import.meta.url)), D = at('.local/history/'), api = client(process.env.GENRANK_API_KEY); mkdirSync(D, { recursive: true });
const { runs } = await api('/runs?language=ko&weeks=3'), week = runs.filter((r) => r.status === 'completed' && r.scope === 'national').map((r) => r.week_start).sort().at(-1);
const slugs = [...new Set([...JSON.parse(readFileSync(at('public/data/questions.json'), 'utf8')).map((q) => q.slug), ...JSON.parse(readFileSync(at('public/pictures/list.json'), 'utf8')).filter((s) => !/^field-|_\d$/.test(s))])].filter((s) => !existsSync(`${D}${week}_${s}.json`));
console.log(week, '받을 소재', slugs.length); let ok = 0, bad = 0;
for (const s of slugs) {
  const t = Date.now(); try { const r = await api(`/questions/${s}/history?language=ko&weeks=4`); writeFileSync(`${D}${week}_${s}.json`, JSON.stringify(r)); ok++; } catch (e) { bad++; console.log(s, e.message); if (e.status === 429) await new Promise((r) => setTimeout(r, Math.min(65, e.wait || 60) * 1000)); if (bad > 15) break; }
  if (ok % 50 === 0) console.log(ok); await new Promise((r) => setTimeout(r, Math.max(0, 2300 - (Date.now() - t))));
}
console.log('끝', ok, '실패', bad);
