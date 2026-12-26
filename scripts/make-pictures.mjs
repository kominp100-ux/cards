// 소재마다 쓸 그림을 로컬 AI로 미리 그린다. 멈춰도 다시 실행하면 이어서 그린다.
// 사용: node scripts/make-pictures.mjs [몇 분 동안, 기본 180]
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync, openSync, renameSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { LocalAI } from '../public/js/comfy.js';
const at = (p) => fileURLToPath(new URL('../' + p, import.meta.url)), OUT = at('.local/pictures/'), end = Date.now() + (+process.argv[2] || 180) * 6e4, wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
mkdirSync(OUT, { recursive: true });
const say = (m) => { const s = `${new Date().toLocaleTimeString('ko-KR', { hour12: false })} ${m}`; console.log(s); appendFileSync(OUT + 'log.txt', s + '\n'); };
const heat = () => { try { return +execFileSync('nvidia-smi', ['--query-gpu=temperature.gpu', '--format=csv,noheader'], { windowsHide: true }).toString(); } catch { return NaN; } };
const prompt = (s) => `${s}. Editorial magazine photograph, soft natural light, shallow depth of field, rich colour, the subject is centred slightly below the middle with calm empty space above, realistic detail, plain unbranded objects, no text, no letters, no logo, no people`;

// 그리는 동안만 절전을 막는다. 이 프로그램이 끝나면 저절로 풀린다.
spawn('powershell', ['-NoProfile', '-Command', `$t=Add-Type -PassThru -Name P -Namespace W -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'; while(Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue){[void]$t::SetThreadExecutionState(1);Start-Sleep 30}`], { stdio: 'ignore', windowsHide: true });

const ai = new LocalAI(); let comfy = null;
async function start() {
  if ((await ai.connect()).state === 'ok') return;
  const app = process.env.APPDATA + '/Comfy Desktop/', root = JSON.parse(readFileSync(app + 'installations.json', 'utf8')).map((x) => x.installPath).find((p) => p && existsSync(p + '/ComfyUI/main.py')), dir = root + '/ComfyUI', work = at('.local/');
  const yaml = existsSync(app + 'instance-model-paths') ? (await import('node:fs')).readdirSync(app + 'instance-model-paths').filter((f) => f.endsWith('.yaml')).map((f) => `${app}instance-model-paths/${f}`) : [], log = openSync(OUT + 'comfy.log', 'a');
  comfy = spawn(dir + '/.venv/Scripts/python.exe', ['-s', 'main.py', '--listen', '127.0.0.1', '--port', '8189', '--user-directory', work + 'user', '--output-directory', work + 'output', '--temp-directory', work, '--disable-all-custom-nodes', '--offline', ...(yaml.length ? ['--extra-model-paths-config', ...yaml] : [])], { cwd: dir, stdio: ['ignore', log, log], windowsHide: true });
  for (let i = 0; i < 120; i++) { await wait(2); if (comfy.exitCode !== null) break; if ((await ai.connect().catch(() => ({}))).state === 'ok') return say('로컬 AI를 켰습니다'); }
  throw new Error('로컬 AI를 켜지 못했습니다');
}
const stop = () => { if (comfy && comfy.exitCode === null) comfy.kill(); comfy = null; };
process.on('exit', stop); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit());

let made = 0, sum = 0, fails = 0, hot = 0;
try {
  await start(); const read = (f) => Object.entries(JSON.parse(readFileSync(at(f), 'utf8')));
  // 첫 그림은 scenes.json, 두 번째부터는 scenes-more.json에 장면이 있다
  const todo = [...read('scripts/scenes.json').map(([k, s]) => [`${k}-1`, s]), ...read('scripts/scenes-more.json').flatMap(([k, l]) => l.map((s, i) => [`${k}-${i + 2}`, s]))].filter(([k]) => !existsSync(`${OUT}${k}.png`)); say(`그릴 것 ${todo.length}장, ${new Date(end).toLocaleTimeString('ko-KR', { hour12: false })}까지`);
  for (const [k, s] of todo) {
    if (Date.now() > end) { say('정한 시간이 됐습니다'); break; }
    for (let c = heat(); c >= 80 && Date.now() < end; c = heat()) { say(`${c}도라서 1분 쉽니다`); hot++; await wait(60); }
    const t = Date.now();
    try {
      const b = Buffer.from(await (await ai.image(prompt(s))).arrayBuffer()), f = `${OUT}${k}.png`; if (b.length < 5e4) throw new Error('그림이 비었습니다');
      writeFileSync(f + '.tmp', b); renameSync(f + '.tmp', f); made++; fails = 0; const sec = (Date.now() - t) / 1000; sum += sec; say(`${made} ${k} ${sec.toFixed(0)}초 ${heat()}도`);
    } catch (e) {
      say(`실패 ${k}: ${e.message}`); if (++fails >= 4) throw new Error('계속 실패해서 멈춥니다');
      if ((await ai.connect().catch(() => ({}))).state !== 'ok') { stop(); await wait(5); await start(); }
    }
  }
} catch (e) { say('멈춤: ' + e.message); process.exitCode = 1; }
say(`끝. ${made}장, 평균 ${(sum / (made || 1)).toFixed(0)}초, 쉰 횟수 ${hot}`); stop(); process.exit();
