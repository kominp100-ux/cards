// 폰에서 PC의 로컬 AI를 쓴다. 검은 창(로컬 AI 켜기)이 폰의 주문을 받아 로컬 AI에 시키고 결과를 돌려준다.
// 예전 켜기 파일이라 검은 창이 그 일을 못 하면, PC에 열린 사이트가 대신 한다.
import { sleep } from './comfy.js';
const KEY = 'cardnews:relay', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, write = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* 저장 못 해도 이번에는 쓸 수 있다 */ } };
const code = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
const open = (...who) => new WebSocket(`${location.protocol.replace('http', 'ws')}//${location.host}/relay`, ['cards', ...who]);
export const OVER = [4000, 4403, 4404]; // 다시 걸어도 소용없는 끊김
const ROOM = 'cardnews-phone.json', NOW = 'cardnews-phone-now.json'; // 검은 창과 주고받는 쪽지: 연결 정보(사이트가 쓴다), 지금 상태(검은 창이 쓴다)

// --- PC 쪽 ---
export class Host {
  constructor(ai, show) { Object.assign(this, { ai, show, jobs: new Map(), on: false }); }
  get saved() { return !!read().key; }
  get link() { return `${location.origin}/#pc=${this.room.token}`; }
  async start() {
    if (this.on) return; this.on = true; const old = read(); this.room = old.key ? old : { token: code(), key: code() }; write(this.room);
    if (await this.window()) return this.hand(); if (this.on) this.byTab();
  }
  // 검은 창이 켜져 있으면 그 창이 마지막으로 적은 상태, 아니면 null
  async window() { const n = this.ai.base && (await this.ai.readNote(NOW).catch(() => null)); return n && Date.now() - n.at < 25000 ? n : null; }
  // 검은 창에 맡긴다. 이 창은 상태만 보여 주므로 닫아도 된다
  async hand() {
    this.away = true; try { await this.ai.writeNote(ROOM, { ...this.room, graphs: this.ai.graphs() }); } catch { this.away = false; if (this.on && !(this.ws?.readyState < 2)) this.byTab(); return; }
    this.ws?.close(); this.free(); this.show({ state: 'prep', window: true }); let was = '', kind = '', lost = 0;
    for (const t0 = Date.now(); this.on; await sleep(2000)) {
      const n = await this.window(); if (!this.on) return;
      if (!n) { if (++lost < 3) continue; this.away = false; return this.byTab(); } lost = 0;
      if (n.over === this.room.token && Date.now() - t0 > 6000) { write({}); this.stop(false); return this.show({ state: 'off' }); }
      const now = `${n.on}${n.phones}`; if (now !== was && (n.on || was || Date.now() - t0 > 12000)) { was = now; this.show({ state: n.on ? 'on' : 'retry', phones: n.phones, window: true }); }
      if (n.work !== kind) { kind = n.work; this.show(kind ? { state: 'work', kind } : { state: 'idle', why: n.why }); }
    }
  }
  // 이 창이 잇고 있는데 검은 창이 새로 켜졌으면 넘긴다
  async offer() { if (this.on && !this.away && ![...this.jobs.values()].some((j) => !j.end) && (await this.window()) && this.on && !this.away) this.hand(); }
  byTab() {
    this.dial();
    // 뒤로 숨긴 탭을 브라우저가 얼리지 않게 하고, 보이는 동안은 PC 화면이 꺼지지 않게 한다
    navigator.locks?.request('cardnews-relay', () => new Promise((ok) => (this.unlock = ok))); this.awake(); document.addEventListener('visibilitychange', this.awake);
  }
  free() { this.unlock?.(); this.unlock = null; this.wake?.release().catch(() => {}); this.wake = null; document.removeEventListener('visibilitychange', this.awake); }
  awake = async () => { if (this.on && !this.away && !document.hidden) this.wake = await navigator.wakeLock?.request('screen').catch(() => null); };
  async dial() {
    for (let n = 0; this.on && !this.away; n++) {
      const why = await new Promise((end) => {
        const ws = (this.ws = open('pc', this.room.token, this.room.key)); let heard = Date.now();
        const beat = async () => { while (ws.readyState < 2) { await sleep(20000); if (ws.readyState !== 1) continue; if (Date.now() - heard > 65000) return ws.close(); ws.send('ping'); } };
        ws.onopen = () => { n = 0; heard = Date.now(); this.show({ state: 'on', phones: 0 }); beat(); };
        ws.onmessage = (e) => { heard = Date.now(); if (e.data === 'pong') return; const m = JSON.parse(e.data); if (m.t === 'phones') this.show({ state: 'on', phones: m.n }); if (m.t === 'job') this.work(m); };
        ws.onclose = (e) => end(e.code);
      });
      if (!this.on || this.away) return;
      if (why === 4001) { // 검은 창이 켜지며 이어받았거나, 다른 사이트 창이 가져갔다
        for (let i = 0; i < 4; i++) { if (!this.ai.base) await this.ai.connect().catch(() => {}); const n = await this.window(); if (!this.on) return; if (n?.on) return this.hand(); await sleep(1000); }
        this.stop(false); return this.show({ state: 'moved' });
      } if (OVER.includes(why)) { write({}); this.stop(false); return this.show({ state: 'off' }); }
      this.show({ state: 'retry' }); await sleep(Math.min(30000, 1000 * 2 ** n));
    }
  }
  say(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  // 같은 주문이 다시 오면(폰 화면이 꺼졌다 켜진 경우) 새로 만들지 않고 이어서 알려 주거나 만든 것을 다시 보낸다
  async work({ from, id, kind, prompt, system }) {
    const had = this.jobs.get(id); if (had) { had.to = from; if (had.end) this.say({ ...had.end, to: from }); return; }
    if ([...this.jobs.values()].filter((x) => !x.end).length >= 3) return this.say({ t: 'fail', to: from, id, why: 'PC가 다른 폰의 그림을 만들고 있습니다. 잠시 뒤 다시 눌러 주세요.' });
    const j = { to: from, at: 0 }; this.jobs.set(id, j); for (const [k, x] of this.jobs) if (this.jobs.size > 6 && x.end) this.jobs.delete(k);
    const tick = (s) => { if (Date.now() - j.at > 1900) { j.at = Date.now(); this.say({ t: 'tick', to: j.to, id, s }); } };
    this.show({ state: 'work', kind });
    try { if (!this.ai.base && (await this.ai.connect()).state !== 'ok') throw new Error('PC의 로컬 AI가 꺼져 있습니다. PC에서 켜고 "연결하기"를 눌러 주세요.'); j.end = { t: 'done', id, v: kind === 'text' ? await this.ai.text(prompt, system, tick) : await jpeg(await this.ai.image(prompt, tick)) }; }
    catch (e) { j.end = { t: 'fail', id, why: e instanceof TypeError ? (this.ai.base = null, 'PC의 로컬 AI가 꺼졌습니다. PC에서 다시 켜고 "연결하기"를 눌러 주세요.') : e.name === 'TimeoutError' ? 'PC의 로컬 AI가 1분 동안 응답하지 않습니다.' : e.message }; }
    this.say({ ...j.end, to: j.to }); this.show({ state: 'idle', why: j.end.why });
  }
  stop(forget = true) { if (!this.on) return; this.on = false; if (forget) { if (this.away) this.ai.writeNote(ROOM, { ...this.room, graphs: {}, off: true }).catch(() => {}); else this.say({ t: 'bye' }); write({}); } this.away = false; this.ws?.close(); this.free(); }
}
// PNG 그대로 보내면 커서 JPG로 줄인다. 숨은 탭에서도 되도록 화면 밖 캔버스를 쓴다
async function jpeg(blob) {
  const i = await createImageBitmap(blob), c = new OffscreenCanvas(i.width, i.height); c.getContext('2d').drawImage(i, 0, 0); const b = await c.convertToBlob({ type: 'image/jpeg', quality: .92 });
  return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
}

// --- 폰 쪽 --- LocalAI와 같은 모양(connect, text, image)이라 카드 만드는 코드가 그대로 쓴다
export const paired = () => { const m = location.hash.match(/^#pc=([0-9a-f]{32})$/), old = read(); if (m) { history.replaceState(null, '', location.pathname); if (!old.key) write({ phone: m[1] }); } return { now: !!m, own: !!(m && old.key), token: read().phone }; };
export const forget = () => write({});
export class RemoteAI {
  constructor(token, show) {
    Object.assign(this, { token, show, live: true, pc: false, wait: new Map() });
    // 폰 화면을 껐다 켜면 연결이 죽어 있을 수 있다. 4초 안에 대답이 없으면 새로 잇는다
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !this.live) return; const ws = this.ws; if (ws?.readyState !== 1) return void this.dial();
      const t = this.heard; ws.send('ping'); setTimeout(() => { if (this.ws === ws && this.heard === t) { this.ws = null; ws.close(); this.pc = false; this.show('wait'); this.dial(); } }, 4000);
    });
  }
  get base() { return this.pc ? 'pc' : null; }
  dial() {
    if (this.ws && this.ws.readyState < 2) return; clearTimeout(this.again); const ws = (this.ws = open('phone', this.token)); let beat; const t = setTimeout(() => ws.close(), 15000);
    ws.onopen = () => { this.heard = Date.now(); beat = setInterval(() => ws.readyState === 1 && ws.send('ping'), 25000); };
    ws.onmessage = (e) => {
      this.heard = Date.now(); if (e.data === 'pong' || ws !== this.ws) return; const m = JSON.parse(e.data), w = this.wait.get(m.id);
      if (m.t === 'pc') { clearTimeout(t); const was = this.pc; this.pc = m.on; if (m.on && !was) for (const x of this.wait.values()) ws.send(x.order); this.show(m.on ? 'on' : 'pcoff'); } // 다시 이어지면 기다리던 주문을 다시 알린다
      else if (m.t === 'over') this.over();
      else if (w) { w.idle = 0; if (m.t === 'tick') w.tick(m.s); if (m.t === 'done') w.ok(m.v); if (m.t === 'fail') w.no(new Error(m.why)); }
    };
    ws.onclose = (e) => {
      clearTimeout(t); clearInterval(beat); if (ws !== this.ws) return; this.pc = false;
      if (OVER.includes(e.code)) return this.over(); if (!this.live) return; this.show(e.code === 4429 ? 'full' : 'wait'); this.again = setTimeout(() => this.dial(), e.code === 4429 ? 15000 : 2000);
    };
  }
  over() { if (!this.live) return; this.live = this.pc = false; forget(); this.show('over'); for (const w of this.wait.values()) w.no(new Error('PC에서 연결을 끊었습니다. 다시 쓰려면 PC의 QR을 찍어 주세요.')); }
  stop() { this.live = false; this.pc = false; clearTimeout(this.again); forget(); this.ws?.close(); for (const w of this.wait.values()) w.no(new Error('연결을 끊었습니다.')); }
  async run(kind, prompt, system, tick = () => {}) {
    const id = crypto.randomUUID(), order = JSON.stringify({ t: 'job', id, kind, prompt, system }); let timer, wake; navigator.wakeLock?.request('screen').then((w) => (wake = w)).catch(() => {}); // 만드는 동안 폰 화면이 꺼지지 않게 한다
    try {
      return await new Promise((ok, no) => {
        const w = { order, tick, ok, no, idle: 0 }; this.wait.set(id, w); if (this.pc) this.ws.send(order); else this.dial();
        // 화면이 꺼진 동안은 시계도 멈추므로, 켜져 있는 시간으로 90초 동안 소식이 없을 때만 멈춘다
        timer = setInterval(() => { w.idle += 3; if (w.idle > this.patience) no(new Error('PC에서 답이 없습니다. PC와 검은 창(로컬 AI 켜기)이 켜져 있는지 확인해 주세요.')); }, 3000);
      });
    } finally { clearInterval(timer); this.wait.delete(id); wake?.release().catch(() => {}); }
  }
  patience = 90;
  text(prompt, system, tick) { return this.run('text', prompt, system, tick); }
  async image(prompt, tick) { return (await fetch(await this.run('image', prompt, '', tick))).blob(); }
}
