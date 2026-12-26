// 인스타그램이 가져갈 카드 그림을 잠시 맡아 둔다. 게시가 끝나면 지우고, 늦어도 한 시간 뒤에는 스스로 지운다.
import { DurableObject } from 'cloudflare:workers';
export class Shot extends DurableObject {
  async put(b) { await this.ctx.storage.put('b', b); await this.ctx.storage.setAlarm(Date.now() + 36e5); }
  async get() { return (await this.ctx.storage.get('b')) || null; }
  async drop() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }
  async alarm() { await this.ctx.storage.deleteAll(); }
}
export const shotsOf = (ns) => { const at = (id) => ns.get(ns.idFromName(id)); return { put: (id, b) => at(id).put(b), get: (id) => at(id).get(), drop: (id) => at(id).drop() }; };
