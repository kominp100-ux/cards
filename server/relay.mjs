// 폰과 PC 사이에서 말을 전달한다. 그림과 문구는 저장하지 않고 지나가기만 한다.
// 방 하나 = PC 한 대. 방 번호(token)는 QR에만 들어 있고, PC만 아는 열쇠(key)가 있어야 PC 자리에 앉을 수 있다.
import { DurableObject } from 'cloudflare:workers';
const DAY = 864e5, PHONES = 3, hex = (s) => /^[0-9a-f]{32}$/.test(s || '');

export async function relay(req, env, allow) {
  const url = new URL(req.url), [name, role, token, key] = (req.headers.get('sec-websocket-protocol') || '').split(',').map((s) => s.trim());
  if (req.headers.get('upgrade') !== 'websocket') return new Response('WebSocket만 됩니다', { status: 426 });
  if (req.headers.get('origin') !== url.origin) return new Response('다른 사이트에서는 쓸 수 없습니다', { status: 403 });
  if (name !== 'cards' || !['pc', 'phone'].includes(role) || !hex(token) || (role === 'pc' && !hex(key))) return new Response('형식이 맞지 않습니다', { status: 400 });
  if (!(await allow())) return new Response('요청이 몰렸습니다', { status: 429 });
  return env.RELAY.get(env.RELAY.idFromName(token)).fetch(req);
}

export class Relay extends DurableObject {
  constructor(ctx, env) { super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  send(ws, m) { try { ws.send(JSON.stringify(m)); } catch { /* 이미 끊긴 연결 */ } }
  // 닫히는 중인 연결은 빼고 센다
  of(role, not) { return this.ctx.getWebSockets(role).filter((w) => w !== not && w.readyState === 1); }
  tell(not) { const on = this.of('pc', not).length > 0, phones = this.of('phone', not); for (const w of phones) this.send(w, { t: 'pc', on }); for (const w of this.of('pc', not)) this.send(w, { t: 'phones', n: phones.length }); }

  async fetch(req) {
    const [, role, , key] = req.headers.get('sec-websocket-protocol').split(',').map((s) => s.trim()), [client, server] = Object.values(new WebSocketPair()), owner = await this.ctx.storage.get('key');
    const no = (code, why) => { server.accept(); server.close(code, why); return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': 'cards' } }); };
    if (role === 'pc') {
      if (owner && owner !== key) return no(4403, '다른 PC의 연결입니다');
      if (!owner) await this.ctx.storage.put('key', key);
      for (const w of this.of('pc')) w.close(4001, '다른 창에서 연결했습니다');
      await this.ctx.storage.setAlarm(Date.now() + 30 * DAY); // 30일 동안 쓰지 않으면 방을 지운다
    } else { if (!owner) return no(4404, '끊긴 QR입니다'); if (this.of('phone').length >= PHONES) return no(4429, `폰은 ${PHONES}대까지 연결할 수 있습니다`); }
    this.ctx.acceptWebSocket(server, [role]); server.serializeAttachment({ role, id: crypto.randomUUID() }); this.tell();
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': 'cards' } });
  }
  async webSocketMessage(ws, raw) {
    const { role, id } = ws.deserializeAttachment(); if (typeof raw !== 'string' || raw.length > (role === 'pc' ? 4e6 : 1e4)) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (role === 'phone') {
      // 폰이 보낼 수 있는 것은 "이 글로 문구나 그림을 만들어 줘"뿐이다
      if (m?.t !== 'job' || !['text', 'image'].includes(m.kind) || typeof m.id !== 'string' || m.id.length > 40 || typeof m.prompt !== 'string') return;
      const [pc] = this.of('pc'); if (!pc) return this.send(ws, { t: 'pc', on: false });
      return this.send(pc, { t: 'job', from: id, id: m.id, kind: m.kind, prompt: m.prompt.slice(0, 6000), system: String(m.system || '').slice(0, 1000) });
    }
    if (m?.t === 'bye') { for (const w of this.of('phone')) this.send(w, { t: 'over' }); for (const w of this.ctx.getWebSockets()) w.close(4000, 'PC에서 연결을 끊었습니다'); await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); return; }
    if (['tick', 'done', 'fail'].includes(m?.t)) { const to = this.of('phone').find((w) => w.deserializeAttachment().id === m.to); if (to) { delete m.to; this.send(to, m); } }
  }
  webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* 이미 닫힘 */ } this.tell(ws); }
  webSocketError(ws) { this.tell(ws); }
  async alarm() { if (this.of('pc').length) return this.ctx.storage.setAlarm(Date.now() + 30 * DAY); await this.ctx.storage.deleteAll(); }
}
