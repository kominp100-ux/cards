// 인스타그램에 바로 게시하기. Meta의 통합 로그인(인스타그램이나 페이스북으로 로그인)과 콘텐츠 게시 API를 쓴다.
// 토큰은 서버에 저장하지 않는다. 앱 비밀값으로 잠가 방문자의 쿠키(HttpOnly)에만 둔다. 카드 그림은 게시하는 동안만 /shot/ 주소에 두고 지운다.
// env: IG_APP_ID(Meta 앱 ID), IG_APP_SECRET(Meta 앱 시크릿), IG_CONFIG_ID(로그인 구성 ID). shots: put(id, 바이트), get(id), drop(id)
const V = 'v27.0', DAY = 864e5, LONG = 180 * 86400, HOME = /^\/(q\/[\w-]{1,120})?$/, MAX = 19e5, KEEP = '__Host-ig', STATE = '__Host-igs';
const send = (v, status = 200, cookies = []) => { const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); for (const c of cookies) h.append('Set-Cookie', c); return new Response(JSON.stringify(v), { status, headers: h }); };
const go = (to, cookies) => { const h = new Headers({ Location: to, 'Cache-Control': 'no-store' }); for (const c of cookies) h.append('Set-Cookie', c); return new Response(null, { status: 302, headers: h }); };
const cookie = (n, v, age) => `${n}=${v}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${Math.round(age)}`, clear = (n) => cookie(n, '', 0), pick = (req, n) => (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(n + '='))?.slice(n.length + 1);
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, '0')).join('');
const b64 = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const keyOf = async (secret) => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ig-cookie ' + secret)), 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function seal(v, secret) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(secret), new TextEncoder().encode(JSON.stringify(v)))); return b64(iv) + '.' + b64(c); }
export async function unseal(s, secret) { try { const [iv, c] = s.split('.').map(un64); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await keyOf(secret), c))); } catch { return null; } }

export const shotId = (path) => path.match(/^\/shot\/([0-9a-f]{32})\.jpg$/)?.[1];
export async function shot(id, shots) { const b = id && await shots.get(id); return b ? new Response(b, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' } }) : new Response('없는 그림입니다', { status: 404 }); }

class Fail extends Error { constructor(m, status = 502, out) { super(m); this.status = status; this.out = out; } }
export async function ig(req, { env, shots, allow }) {
  const url = new URL(req.url), path = url.pathname.slice('/api/ig/'.length), secret = env.IG_APP_SECRET, on = !!(env.IG_APP_ID && secret && env.IG_CONFIG_ID);
  if (!on) return path === 'me' ? send({ on: false }) : send({ error: '인스타그램 연결이 아직 준비되지 않았습니다' }, 503);
  // 시험할 때만 가짜 서버로 바꾼다
  const graph = env.IG_GRAPH || 'https://graph.facebook.com', back = url.origin + '/api/ig/callback';
  const call = async (u, form) => {
    let r, d; try { r = await fetch(u, { ...(form && { method: 'POST', body: new URLSearchParams(form) }), signal: AbortSignal.timeout(25000) }); d = await r.json(); } catch { throw new Fail('인스타그램에서 답이 오지 않습니다. 잠시 뒤 다시 해 주세요.'); }
    if (r.ok && !d.error) return d; const e = d.error || {}; console.error('인스타그램 실패:', path, r.status, e.code, e.error_subcode); // 토큰이 든 주소는 남기지 않는다
    if (e.code === 190 || e.code === 102) throw new Fail('인스타그램 연결이 끝났습니다. 다시 연결해 주세요.', 401, true);
    if (e.error_subcode === 2207042 || e.code === 9) throw new Fail('인스타그램이 하루에 받아 주는 게시 수를 다 썼습니다. 내일 다시 해 주세요.', 429);
    if (e.code === 10 || e.code === 200) throw new Fail('게시 권한이 없습니다. 연결을 끊고 다시 연결하면서 게시 권한을 허용해 주세요.', 403);
    throw new Fail('인스타그램이 받지 않았습니다' + (e.error_user_msg ? `: ${String(e.error_user_msg).slice(0, 200)}` : '. 잠시 뒤 다시 해 주세요.'));
  };
  const get = (p, q) => call(`${graph}/${p}?${new URLSearchParams(q)}`);

  if (path === 'login' && req.method === 'GET') {
    const state = hex(16), q = url.searchParams.get('back') || '', from = HOME.test(q) ? q : '/';
    return go(`${env.IG_LOGIN || 'https://www.facebook.com'}/dialog/oauth?${new URLSearchParams({ client_id: env.IG_APP_ID, config_id: env.IG_CONFIG_ID, redirect_uri: back, response_type: 'code', state, prompt: 'login' })}`, [cookie(STATE, `${state}.${b64(new TextEncoder().encode(from))}`, 1800)]);
  }
  if (path === 'callback' && req.method === 'GET') {
    const [state, from] = (pick(req, STATE) || '').split('.'), code = url.searchParams.get('code'); let home = '/'; try { const h = new TextDecoder().decode(un64(from)); if (HOME.test(h)) home = h; } catch { /* 첫 화면으로 */ }
    const end = (how, more = []) => go(`${url.origin}${home}#ig=${how}`, [clear(STATE), ...more]);
    if (!state || state !== url.searchParams.get('state')) return end('fail'); if (!code) return end('no');
    try {
      const swap = { client_id: env.IG_APP_ID, client_secret: secret, code }, a = await get(`${V}/oauth/access_token`, swap).catch(() => get(`${V}/oauth/access_token`, { ...swap, redirect_uri: back })); // 통합 로그인 문서에는 redirect_uri가 없지만, 요구하는 경우도 있어 한 번 더 해 본다
      const l = (await get(`${V}/me/assigned_instagram_accounts`, { fields: 'id,username', access_token: a.access_token })).data || []; if (!l.length) return end('none'); if (l.length > 1) return end('many'); // 엉뚱한 계정에 올리지 않게 하나만 받는다
      if (!/^\d+$/.test(l[0].id)) return end('fail'); const life = +a.expires_in || 0, s = { t: a.access_token, id: l[0].id, name: l[0].username, at: Date.now(), x: life ? Date.now() + life * 1000 : 0 }, sealed = await seal(s, secret);
      return sealed.length > 3900 ? end('fail') : end('ok', [cookie(KEEP, sealed, life || LONG)]);
    } catch (e) { console.error('인스타그램 연결 실패:', e.message); return end('fail'); }
  }

  let me = await unseal(pick(req, KEEP) || '', secret);
  if (path === 'me' && req.method === 'GET') {
    // 기한이 없는 토큰이면 쿠키 기한만 늘려 둔다. 기한이 있으면 끝날 때 다시 연결한다
    if (me && !me.x && Date.now() - me.at > 7 * DAY) { me = { ...me, at: Date.now() }; return send({ on: true, user: me.name }, 200, [cookie(KEEP, await seal(me, secret), LONG)]); }
    return send({ on: true, user: me?.name || null });
  }
  if (!['shot', 'post', 'status', 'publish', 'logout'].includes(path)) return send({ error: '없는 주소입니다' }, 404);
  if (req.method !== 'POST') return send({ error: 'POST만 됩니다' }, 405);
  if (req.headers.get('origin') !== url.origin) return send({ error: '다른 사이트에서는 쓸 수 없습니다' }, 403);
  if (path === 'logout') return send({ ok: true }, 200, [clear(KEEP)]);
  if (!me) return send({ error: '인스타그램을 먼저 연결해 주세요.', out: true }, 401);
  if (allow && !(await allow())) return send({ error: '요청이 몰렸습니다. 1분 뒤에 다시 눌러 주세요.' }, 429);
  const wrong = () => send({ error: '형식이 맞지 않습니다' }, 400), ids = (l) => Array.isArray(l) && l.length >= 1 && l.length <= 10 && l.every((x) => /^[0-9a-f]{32}$/.test(x));
  if (+req.headers.get('content-length') > MAX) return send({ error: '그림이 너무 큽니다' }, 413);
  try {
    // 1. 카드 한 장을 잠시 올린다. 인스타그램이 이 주소에서 그림을 가져간다
    if (path === 'shot') { const b = new Uint8Array(await req.arrayBuffer()); if (b.length > MAX) return send({ error: '그림이 너무 큽니다' }, 413); if (b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return wrong(); const id = hex(16); await shots.put(id, b); return send({ id }); }
    const d = await req.json().catch(() => null), auth2 = { access_token: me.t }, num = (x) => typeof x === 'string' && /^\d{1,30}$/.test(x);
    // 2. 장마다 넣고 하나로 묶는다. 아직 게시되지 않는다
    if (path === 'post') {
      if (!ids(d?.shots) || typeof d.caption !== 'string') return wrong(); const media = `${graph}/${V}/${me.id}/media`, src = (id) => `${url.origin}/shot/${id}.jpg`, last = { caption: d.caption.slice(0, 2200), ...(d.ai && { is_ai_generated: 'true' }), ...auth2 };
      if (d.shots.length === 1) return send({ id: (await call(media, { image_url: src(d.shots[0]), ...last })).id });
      const kids = await Promise.all(d.shots.map((id) => call(media, { image_url: src(id), is_carousel_item: 'true', ...auth2 }))); return send({ id: (await call(media, { media_type: 'CAROUSEL', children: kids.map((k) => k.id).join(','), ...last })).id });
    }
    if (!num(d?.id)) return wrong();
    // 3. 준비가 끝났는지 본다
    if (path === 'status') return send({ state: (await get(`${V}/${d.id}`, { fields: 'status_code', ...auth2 })).status_code });
    // 4. 게시한다. 답을 못 받았어도 이미 올라갔을 수 있으니 확인한 뒤에 알린다(두 번 올리지 않게)
    let post = null; try { post = (await call(`${graph}/${V}/${me.id}/media_publish`, { creation_id: d.id, ...auth2 })).id; } catch (e) { const s = await get(`${V}/${d.id}`, { fields: 'status_code', ...auth2 }).catch(() => null); if (s?.status_code !== 'PUBLISHED') throw s ? e : new Fail('게시됐는지 확인하지 못했습니다. 다시 누르기 전에 인스타그램에서 확인해 주세요.'); }
    if (ids(d.shots)) await Promise.all(d.shots.map((id) => shots.drop(id))).catch(() => {});
    const link = post && await get(`${V}/${post}`, { fields: 'permalink', ...auth2 }).then((r) => r.permalink).catch(() => null); return send({ ok: true, link: /^https:\/\/www\.instagram\.com\//.test(link || '') ? link : null });
  } catch (e) { if (!(e instanceof Fail)) console.error('게시 실패:', path, e.message); return send({ error: e instanceof Fail ? e.message : '게시하지 못했습니다. 잠시 뒤 다시 해 주세요.', out: !!e.out }, e.status || 500, e.out ? [clear(KEEP)] : []); }
}
