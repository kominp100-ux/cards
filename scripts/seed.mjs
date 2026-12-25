// 처음 올릴 때 질문 목록이 비어 있지 않도록, 이 PC에 받아 둔 목록을 D1에 넣을 SQL로 만든다: node scripts/seed.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const at = (p) => fileURLToPath(new URL('../' + p, import.meta.url)), D = at('.local/server/'), q = (s) => `'${s.replace(/'/g, "''")}'`;
const rows = readdirSync(D).filter((f) => /^(index-\w+|week)\.json$/.test(f)).map((f) => [f.slice(0, -5), readFileSync(D + f, 'utf8')]);
writeFileSync(at('.local/seed.sql'), readFileSync(at('server/schema.sql'), 'utf8') + rows.map(([k, v]) => `INSERT INTO kv (k, v) VALUES (${q(k)}, ${q(v)}) ON CONFLICT (k) DO UPDATE SET v = excluded.v;`).join('\n') + '\n');
console.log('넣을 항목', rows.length, '가장 긴 것', Math.max(...rows.map((r) => Buffer.byteLength(r[1]))), '바이트');
