// 인스타그램에 게시하기 화면. app: { cards() -> JPEG 여러 장, caption(), ai(), key() -> 지금 보는 소재, busy() }
const $ = (id) => document.getElementById(id), AUTO = 'cardnews:ig-auto', POSTED = 'cardnews:posted', WAIT = 10, nap = (ms) => new Promise((r) => setTimeout(r, ms));
const load = (k, no) => { try { return JSON.parse(localStorage.getItem(k)) ?? no; } catch { return no; } }, store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 못 해도 동작은 한다 */ } };
const done = load(POSTED, {}); export const posted = (key) => !!done[key];

export async function startInsta(app) {
  let user = null, running = false, stop = false; const note = (m, bad, link) => { $('igNote').textContent = m; $('igNote').classList.toggle('bad', !!bad); if (link) $('igNote').append(' ', Object.assign(document.createElement('a'), { href: link, target: '_blank', rel: 'noopener', textContent: '게시물 보기' })); };
  const hash = location.hash.match(/^#ig=(\w+)$/)?.[1]; if (hash) history.replaceState(null, '', location.pathname);
  const me = await fetch('/api/ig/me').then((r) => (r.ok ? r.json() : {})).catch(() => ({})); if (!me.on) return { auto() {} }; // 서버에 앱이 등록돼 있을 때만 보인다
  function show() { for (const [id, on] of [['ig', true], ['igOn', !user], ['igPost', user], ['igAutoBox', user], ['igOff', user], ['igStop', running]]) $(id).hidden = !on; $('igPost').disabled = $('igOff').disabled = running; if (user) $('igPost').textContent = `@${user}에 게시`; }
  user = me.user; $('igAuto').checked = load(AUTO, true); show();
  if (hash) note({ ok: user ? `@${user} 계정을 연결했습니다.` : '연결하지 못했습니다. 다시 해 주세요.', no: '연결을 취소했습니다. 게시하려면 게시 권한을 허용해야 합니다.', none: '연결된 인스타그램 계정이 없습니다. 프로페셔널 계정인지, 고른 비즈니스 포트폴리오에 들어 있는지 확인해 주세요.', many: '계정을 하나만 골라 다시 연결해 주세요.' }[hash] || '연결하지 못했습니다. 잠시 뒤 다시 해 주세요.', hash !== 'ok' || !user);
  $('igOn').onclick = () => { $('igOn').href = '/api/ig/login?back=' + encodeURIComponent(/^\/q\/[\w-]+$/.test(location.pathname) ? location.pathname : '/'); };
  $('igAuto').onchange = () => store(AUTO, $('igAuto').checked); $('igStop').onclick = () => { stop = true; };

  const ask = async (path, body, raw) => {
    let r, d; try { r = await fetch('/api/ig/' + path, { method: 'POST', body: raw ? body : JSON.stringify(body), headers: { 'Content-Type': raw ? 'image/jpeg' : 'application/json' }, signal: AbortSignal.timeout(90000) }); d = await r.json().catch(() => ({})); } catch { throw new Error(path === 'publish' ? '게시됐는지 확인하지 못했습니다. 다시 누르기 전에 인스타그램에서 확인해 주세요.' : '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.'); }
    if (d.out) { user = null; } if (!r.ok) throw new Error(d.error || '게시하지 못했습니다. 잠시 뒤 다시 해 주세요.'); return d;
  };
  const halt = (key) => { if (stop) throw new Error('게시를 멈췄습니다. 인스타그램에 올라가지 않았습니다.'); if (key !== app.key()) throw new Error('다른 소재로 바꿔서 게시를 멈췄습니다. 인스타그램에 올라가지 않았습니다.'); };
  async function post(auto) {
    if (running || !user) return; const key = app.key(); if (app.busy()) return note('지금 만드는 카드가 끝나면 다시 눌러 주세요.', true);
    if (posted(key)) { if (auto) return note('이미 게시한 소재라 자동으로 올리지 않았습니다.'); if (!confirm('이미 게시한 소재입니다. 한 번 더 올릴까요?')) return; }
    running = true; stop = false; show();
    try {
      for (let s = auto ? WAIT : 0; s > 0; s--) { note(`${s}초 뒤 @${user}에 게시합니다.`); await nap(1000); halt(key); }
      note('카드를 보내는 중입니다.'); const cards = await app.cards(), caption = app.caption(), ai = app.ai(); halt(key);
      const shots = (await Promise.all(cards.map((b) => ask('shot', b, true)))).map((x) => x.id); halt(key); note('인스타그램이 카드를 받는 중입니다.'); const { id } = await ask('post', { shots, caption, ai });
      let state = ''; for (const s of [1, 2, 3, 5, 10, 20, 30, 60]) { await nap(s * 1000); halt(key); ({ state } = await ask('status', { id })); if (state !== 'IN_PROGRESS') break; }
      if (state !== 'FINISHED') throw new Error('인스타그램이 카드를 받지 못했습니다. 잠시 뒤 다시 해 주세요.'); halt(key);
      $('igStop').hidden = true; note('게시하는 중입니다.'); const r = await ask('publish', { id, shots }); done[key] = Date.now(); store(POSTED, done); note(`@${user}에 게시했습니다.`, false, r.link); app.posted();
    } catch (e) { note(e.message, true); } finally { running = false; show(); }
  }
  $('igPost').onclick = () => post(false);
  $('igOff').onclick = async () => { try { await ask('logout', {}); user = null; show(); note('연결을 끊었습니다.'); } catch (e) { note(e.message, true); } };
  return { auto() { if (user && $('igAuto').checked) post(true); } };
}
