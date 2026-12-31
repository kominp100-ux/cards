// 휴대폰 화면을 재고, 느리거나 안 될 때의 화면을 일부러 띄워 찍는다. README의 "휴대폰 화면"과 "느리거나 결과가 없을 때"에 적은 값이 여기서 나온다
//   node tests/phone.mjs           모두 (1분쯤)
//   node tests/phone.mjs size      값만 재기
//   node tests/phone.mjs states    안내 화면만 찍기
// Node.js 22 이상과 크롬만 있으면 된다. 공개 사이트를 열어 잰다. 내 컴퓨터에서 켠 사이트를 재려면 SITE=http://localhost:8787 을 앞에 붙인다
// 막은 요청은 이 컴퓨터 안에서 끝나고 서버로 가지 않는다. 사진은 tests/out/에 남고, 하나라도 어긋나면 "실패"로 끝난다
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NOTICE } from '../public/js/notice.js';

const SITE = process.env.SITE || 'https://cards.holahalo.workers.dev', what = process.argv[2] || 'all';
const OUT = new URL('out/', import.meta.url); mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
if (!CHROME) { console.error('크롬을 찾지 못했습니다. CHROME=크롬 경로 를 앞에 붙여 주세요.'); process.exit(1); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0; const check = (name, ok, more = '') => { if (!ok) failed++; console.log(ok ? '통과' : '실패', name, more); };

// --- 크롬을 화면 없이 켜고 명령을 보낸다 ---
async function open(width, height, scale = 1) {
  const dir = mkdtempSync(join(tmpdir(), 'phone-')), chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--hide-scrollbars', '--lang=ko-KR', 'about:blank'], { stdio: 'ignore' });
  let port; for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = readFileSync(join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { /* 아직 켜지는 중 */ } }
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'), ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0, rule = null; const waiting = new Map();
  const send = (method, params = {}) => new Promise((ok, no) => { waiting.set(++id, (m) => (m.error ? no(new Error(`${method}: ${m.error.message}`)) : ok(m.result))); ws.send(JSON.stringify({ id, method, params })); });
  ws.onmessage = async ({ data }) => {
    const m = JSON.parse(data); if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); return; } if (m.method !== 'Fetch.requestPaused') return;
    const { requestId, request } = m.params, act = rule?.(request.url); if (act === 'hang') return; // 답이 영영 오지 않는 것처럼 둔다
    if (act === 'cut') return send('Fetch.failRequest', { requestId, errorReason: 'InternetDisconnected' }).catch(() => {});
    if (act) return send('Fetch.fulfillRequest', { requestId, responseCode: act.status, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(JSON.stringify(act.body)).toString('base64') }).catch(() => {});
    send('Fetch.continueRequest', { requestId }).catch(() => {});
  };
  const run = async (code) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  const until = async (test, seconds = 25) => { for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(100)) if (await run(`return !!(${test})`).catch(() => false)) return true; return false; };
  const size = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile: w < 960 });
  await send('Page.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true }); await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }); await send('Emulation.setTouchEmulationEnabled', { enabled: true }); await size(width, height);
  return {
    run, until, size, rule: (f) => { rule = f; }, go: async (path) => { await send('Page.navigate', { url: SITE + path }).catch(() => {}); await sleep(300); },
    shot: async (name) => writeFileSync(new URL(`${name}.png`, OUT), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')),
    close: async () => { ws.close(); chrome.kill(); await sleep(400); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* 크롬이 아직 닫히는 중이면 임시 폴더에 남는다 */ } },
  };
}
const DRAWN = "document.querySelectorAll('#cards canvas').length===5&&document.querySelector('#wait').hidden"; // 카드 5장이 다 그려졌을 때

// --- 재기: 보이는 글자의 크기와 대비, 누르는 칸의 높이, 옆으로 넘침 ---
const MEASURE = `
  const seen = (e) => { const b = e.getBoundingClientRect(), c = getComputedStyle(e); return b.width > 1 && b.height > 1 && c.visibility === 'visible' && +c.opacity > 0.05 && e.checkVisibility({ opacityProperty: true, contentVisibilityAuto: true }) ? b : null; };
  const rgb = (s) => (s.match(/[\\d.]+/g) || []).map(Number), light = ([r, g, b]) => [r, g, b].map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const over = (top, under) => { const a = top[3] ?? 1; return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)); };
  const solid = (c) => c.length < 4 || c[3] === 1, mark = (x, e) => { const c = getComputedStyle(x, '::before'), k = rgb(c.backgroundColor); if (c.content === 'none' || c.position !== 'absolute' || !solid(k)) return null; const o = x.getBoundingClientRect(), b = e.getBoundingClientRect(), l = o.left + x.clientLeft + parseFloat(c.left), m = b.left + b.width / 2; return m > l && m < l + parseFloat(c.width) ? k : null; }; // 고른 칸 뒤에 ::before로 깔린 바탕
  const ground = (e) => { const stack = []; for (let x = e; x; x = x.parentElement) { const k = x !== e && mark(x, e); if (k) { stack.push(k); break; } const c = rgb(getComputedStyle(x).backgroundColor); if (solid(c) || c[3] > 0) stack.push(c); if (solid(c)) break; } return stack.reverse().reduce((u, c) => over(c, u), [255, 255, 255]); };
  let small = [99, ''], faint = [99, ''], low = [999, ''], link = [999, '']; const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const t = texts.currentNode.textContent.trim(), e = texts.currentNode.parentElement; if (!t || e.closest('script,style,noscript,template,option,:disabled') || !seen(e)) continue; const c = getComputedStyle(e), px = parseFloat(c.fontSize); if (px === 0) continue;
    if (px < small[0]) small = [px, t.slice(0, 24)]; const g = ground(e), a = light(over(rgb(c.color), g)), b = light(g), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (r < faint[0]) faint = [Math.floor(r * 10) / 10, t.slice(0, 24)];
  }
  for (const e of root.querySelectorAll('button,summary,select,.btn,.file,input:not([type=file],[type=radio],[type=checkbox])')) { const b = seen(e); if (b && !e.disabled && !e.matches('.grab') && b.height < low[0]) low = [Math.round(b.height), (e.innerText || e.ariaLabel || e.id).trim().slice(0, 24)]; }
  for (const e of root.querySelectorAll('a[href]')) { const b = seen(e); if (b && b.height < link[0]) link = [Math.round(b.height), e.innerText.trim().slice(0, 24)]; }
  const g = [...root.querySelectorAll('.grab')].find(seen), i = g && getComputedStyle(g, '::before'), grab = g ? Math.round(parseFloat(i.width)) + '×' + Math.round(parseFloat(i.height)) : ''; // 소재 순서를 바꾸는 손잡이는 보이는 것보다 넓게 눌린다
  return { small, faint, low, link, grab, side: document.documentElement.scrollWidth - innerWidth, tall: document.documentElement.scrollHeight };`;

async function sizes() {
  const p = await open(390, 844); const rows = [];
  await p.go('/'); check('첫 화면의 카드가 그려짐', await p.until(DRAWN)); await sleep(800);
  const at = await p.run(`const q = (s) => { const b = document.querySelector(s)?.getBoundingClientRect(); return b ? [Math.round(b.top), Math.round(b.bottom), Math.round(b.width) + '×' + Math.round(b.height)] : null; };
    return { '사이트 이름': q('h1'), '만들 소재 한 줄': q('#now'), '"제작"': q('#now .go'), '템플릿 네 개': q('#templates'), '첫 카드': q('#cards figure'), '"카드 5장 저장"': q('#save') };`);
  console.log('\n| 390×844 첫 화면 | 위 | 아래 | 크기 |\n|---|---|---|---|'); for (const [k, v] of Object.entries(at)) if (v?.[1]) console.log(`| ${k} | ${v.join(' | ')} |`);
  check('첫 카드가 스크롤 없이 다 보임', at['첫 카드'][1] <= 844, `${at['첫 카드'][1]}px`);
  rows.push(['첫 화면', await p.run(`const root = document.body;${MEASURE}`)]);
  await p.run("for (const d of document.querySelectorAll('details')) if (!d.open) d.querySelector('summary').click();"); await sleep(1500);
  rows.push(['접힌 칸을 모두 폈을 때', await p.run(`const root = document.body;${MEASURE}`)]);
  await p.run("[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '디자인 고치기').click()"); check('"디자인 고치기"가 열림', await p.until("document.querySelector('#editor').open", 8)); await sleep(1500);
  rows.push(['디자인 고치기', await p.run(`const root = document.querySelector('#editor');${MEASURE}`)]);
  console.log('\n| 화면 | 옆으로 넘침 | 가장 작은 글자 | 가장 낮은 글자 대비 | 가장 낮은 버튼 | 가장 낮은 글 속 링크 | 길이 |\n|---|---|---|---|---|---|---|');
  for (const [k, m] of rows) console.log(`| ${k} | ${m.side}px | ${m.small[0]}px (${m.small[1]}) | ${m.faint[0]}:1 (${m.faint[1]}) | ${m.low[0]}px (${m.low[1]}) | ${m.link[0] < 999 ? `${m.link[0]}px (${m.link[1]})` : '없음'} | ${m.tall}px |`);
  console.log(`소재 순서를 바꾸는 손잡이(⠿)의 누를 수 있는 칸: ${rows[0][1].grab}`);
  for (const [k, m] of rows) { check(`${k}: 옆으로 넘치지 않음`, m.side <= 0); check(`${k}: 글자 대비 4.5:1 이상`, m.faint[0] >= 4.5); check(`${k}: 버튼 높이 44px 이상(손잡이 ⠿ 빼고)`, m.low[0] >= 44); }
  const wide = []; for (const w of [320, 360, 390, 430, 600, 768, 960, 1440]) { await p.size(w, 844); await p.go('/'); await p.until(DRAWN); await sleep(500); wide.push([w, await p.run('return document.documentElement.scrollWidth - innerWidth')]); }
  check('폭 320~1440에서 옆으로 넘치지 않음', wide.every(([, o]) => o <= 0), wide.map(([w, o]) => `${w}:${o}`).join(' ')); await p.close();
}

// --- 느리거나 안 될 때: 요청을 일부러 막고, 화면에 정말로 그 안내가 보이는지 본 뒤 찍는다 ---
async function states() {
  const said = "[...document.querySelectorAll('#wait,#done,#inNote')].filter((e) => { const b = e.getBoundingClientRect(); return !e.hidden && b.height > 1 && b.top >= 0 && b.bottom <= innerHeight; }).map((e) => e.textContent).join(' ')"; // 지금 화면 안에 보이는 안내
  const press = "document.querySelector('#now a[data-slug]').click()", api = (act) => (url) => (url.includes('/api/stories') ? act : null), app = (url) => (url.includes('/js/app.js') ? 'hang' : null), topic = '/q/food-coffee-best-capsule-coffee';
  const one = async (name, text, { rule, path = '/', click, seconds = 12 }) => {
    if (path === '/q/no-such-topic' && (await fetch(SITE + path)).status !== 404) return console.log('건너뜀', name, 'API 키가 없어 소재 주소를 가리지 못하는 사이트입니다');
    const p = await open(390, 844, 2); if (path !== '/' || !click) p.rule(rule); await p.go(path); if (click) {
      await p.until(DRAWN); await sleep(1200); if (!await p.run("return !!document.querySelector('#now a[data-slug]')")) { console.log('건너뜀', name, '찾아 둔 소재가 없는 사이트라 "제작"을 누를 수 없습니다'); return p.close(); }
      p.rule(rule); await p.run(click);
    }
    const ok = await p.until(`(${said}).includes(${JSON.stringify(text)})`, seconds); await sleep(900); check(name, ok, ok ? '' : `보인 글: ${await p.run(`return ${said}`).catch(() => '')}`); await p.shot(name); await p.close();
  };
  await Promise.all([
    one('1-느림', '인터넷이 느려', { rule: app, path: topic }),
    one('2-30초', '30초가 지나도', { rule: app, path: topic, seconds: 36 }),
    one('3-끊김', NOTICE.offline, { rule: api('cut'), click: press }),
    one('4-모자람', '이번 주 답변이 모자라', { rule: api({ status: 200, body: { list: [] } }), click: press }),
    one('5-오류', NOTICE.genrank, { rule: api({ status: 502, body: { error: NOTICE.genrank } }), click: press }),
    one('6-없는주소', NOTICE.noTopic, { path: '/q/no-such-topic' }),
  ]);
}
if (what !== 'states') await sizes();
if (what !== 'size') await states();
console.log(failed ? `\n실패 ${failed}개` : '\n모두 통과'); process.exit(failed ? 1 : 0);
