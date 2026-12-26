// 소재 모으기 화면: 관심 분야, 매일 받을 시간, 모아 온 소재 목록
import { allItems, putItems, removeItems } from './store.js';
import { choose as pickBest, judge, usable, splitNames, cardNames } from './pick.js';
const $ = (id) => document.getElementById(id), KEY = 'cardnews:collect', MAX = 30;
// 로컬 AI로 그림을 만든 적이 있는지
export const made = (w) => !!(w?.blob || w?.pics?.some((p) => p.blob));
const read = () => { try { return { fields: ['eat', 'food'], times: [], last: 0, seen: [], week: '', ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { fields: ['eat', 'food'], times: [], last: 0, seen: [], week: '' }; } };
const write = (o) => { try { localStorage.setItem(KEY, JSON.stringify({ ...read(), ...o })); } catch { /* 저장 못 해도 동작은 한다 */ } };
const node = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

// 지금까지 지나간 예약 시각 중 가장 최근 것
export function lastDue(times, now) {
  const all = times.flatMap((t) => [0, 1].map((back) => { const [h, m] = t.split(':').map(Number), d = new Date(now); d.setDate(d.getDate() - back); d.setHours(h, m, 0, 0); return +d; }));
  return Math.max(0, ...all.filter((t) => t <= now));
}

// 다음에 모을 시각
export function nextDue(times, now) {
  const all = times.flatMap((t) => [0, 1].map((add) => { const [h, m] = t.split(':').map(Number), d = new Date(now); d.setDate(d.getDate() + add); d.setHours(h, m, 0, 0); return +d; }));
  return Math.min(...all.filter((t) => t > now));
}
const clock = (t) => { const d = new Date(t), days = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return `${{ '-1': '어제', 0: '오늘', 1: '내일' }[days] || `${d.getMonth() + 1}월 ${d.getDate()}일`} ${d.toTimeString().slice(0, 5)}`; };

export async function startInbox(app) {
  let items = await allItems().catch(() => []), names = {}, current = null, busy = false;
  const note = (m, bad) => { $('inNote').textContent = m; $('inNote').classList.toggle('bad', !!bad); };
  for (const x of items) app.add(x);

  function show() {
    $('h-in').hidden = !items.length;
    $('inbox').replaceChildren(...items.map((x) => {
      const make = node('button', { type: 'button', className: 'main', textContent: made(x.work) ? '다시 보기' : '제작' }), del = node('button', { type: 'button', textContent: '지우기' }), li = node('li', {}, node('small', { textContent: `${clock(x.at)}${x.auto ? ' 자동' : x.picked ? ' 검색' : ''} · ${x.reason} · ${names[x.field] || ''}` }), node('strong', { textContent: x.work?.title || app.title(x.id) }), node('span', { textContent: x.q.text }), node('div', { className: 'pick' }, make, del));
      if (x.id === current) li.setAttribute('aria-current', 'true');
      make.ariaLabel = `${x.q.topic} ${make.textContent}`; del.ariaLabel = `${x.q.topic} 지우기`;
      make.onclick = () => { if (x.fresh) { x.fresh = false; putItems([x]).catch(() => {}); badge(); } app.make(x.id); };
      del.onclick = async () => { items = items.filter((y) => y !== x); app.drop(x.id); show(); badge(); await removeItems([x.id]).catch(() => {}); };
      return li;
    }));
  }
  const badge = () => { const n = items.filter((x) => x.fresh).length; document.title = (n ? `(${n}) ` : '') + app.pageTitle(); };

  function settings() {
    const s = read();
    $('fields').replaceChildren(...Object.entries(names).map(([id, name]) => { const b = node('button', { type: 'button', textContent: name }); b.setAttribute('aria-pressed', s.fields.includes(id)); b.onclick = () => { const f = read().fields; write({ fields: f.includes(id) ? f.filter((x) => x !== id) : [...f, id] }); settings(); }; return b; }));
    $('times').replaceChildren(...s.times.map((t) => { const b = node('button', { type: 'button', textContent: `${t} ✕`, ariaLabel: `${t} 예약 지우기` }); b.onclick = () => { write({ times: read().times.filter((x) => x !== t) }); settings(); arm(); }; return b; }));
const from = s.fields.map((f) => names[f]).filter(Boolean).join(' / '), run = s.lastRun ? ` 마지막 자동 모으기는 ${clock(s.lastRun.at)}, ${s.lastRun.n}개입니다.` : '';
    $('timeNote').textContent = !s.times.length ? '시간을 추가하면 위에서 고른 분야에서 매일 자동으로 모읍니다.' : !from ? '고른 분야가 없어 자동으로 모으지 못합니다. 위에서 분야를 골라 주세요.' : `다음은 ${clock(nextDue(s.times, Date.now()))}, ${from}에서 모읍니다.${run} 사이트를 열어 두세요. 닫혀 있었다면 다음에 열 때 모읍니다.`;
    $('autoState').textContent = s.times.length && from ? `다음은 ${clock(nextDue(s.times, Date.now()))}` : '분야와 시간 정하기';
    $('timeNote').classList.toggle('bad', !!s.times.length && !from);
  }

  // 새 소재를 목록 맨 위에 넣고 이 브라우저에 보관한다. 너무 많아지면 오래된 것부터 지운다.
  async function keep(fresh) {
    for (const x of fresh) app.add(x);
    items = [...fresh, ...items]; const old = items.slice(MAX).filter((x) => x.id !== current && !fresh.includes(x)); items = items.filter((x) => !old.includes(x)); for (const x of old) app.drop(x.id);
    let kept = true; await putItems(fresh).then(() => removeItems(old.map((x) => x.id))).catch(() => (kept = false)); show(); badge(); return kept;
  }
  // tell: 오래 걸릴 때 화면에 알리는 함수
  const ask = async (path, body, fail, tell) => {
    const t = [[6000, 'GenRank에서 답변을 받고 있습니다. 조금 더 걸립니다.'], [20000, '평소보다 오래 걸리고 있습니다. 1분 안에 끝나지 않으면 멈추고 알려 드립니다.']].map(([ms, m]) => setTimeout(() => tell?.(m), ms));
    try {
      const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) }), d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || fail); return d;
    } catch (e) { throw e.name === 'TimeoutError' ? new Error('1분 동안 답이 오지 않아 멈췄습니다. 잠시 뒤 다시 해 주세요.') : e; } finally { t.forEach(clearTimeout); }
  };
  const OFFLINE = '서버에 연결하지 못했습니다. 사이트가 켜져 있는지 확인해 주세요.';

  // 답변을 네 개씩 나눠 받는다
  async function stories(slugs, fail, tell) { const out = []; for (let i = 0; i < slugs.length; i += 4) out.push(...(await ask('/api/stories', { slugs: slugs.slice(i, i + 4) }, fail, tell)).list); return out; }
  // 이름이 나뉜 브랜드가 카드에 나오면 서버에서 정확한 횟수를 받는다
  async function exact(q, f, tell) { const names = Object.keys(splitNames(q, cardNames(f))); if (names.length) q.merged = (await ask('/api/recount', { slug: q.slug, names }, '언급 횟수를 세지 못했습니다. 잠시 뒤 다시 해 주세요.', tell)).merged; }
  async function gather(fields, seen, fail) {
    const { week, look } = await ask('/api/plan', { fields, seen }, fail, note), field = Object.fromEntries(look.map((x) => [x.slug, x.field])), qs = look.length ? await stories(look.map((x) => x.slug), fail, note) : [], picks = [];
    for (const p of pickBest(qs.map((q) => ({ q, field: field[q.slug] })))) {
      try { await exact(p.q, p.f, note); } catch (e) { if (picks.length) break; throw e; }
      const again = judge(p.q); if (again) picks.push({ q: p.q, field: p.field, reason: again.reason });
    }
    return { week, picks, looked: look.map((x) => x.slug) };
  }

  // --- 소재 찾기 ---
  const say = (m, bad) => { $('findNote').textContent = m; $('findNote').classList.toggle('bad', !!bad); };
  let turn = 0;
  $('find').onsubmit = async (ev) => {
    ev.preventDefault(); const q = $('findText').value.trim(), my = ++turn; $('findList').replaceChildren(); if (!q) return say('찾을 소재를 적어 주세요.', true); say('찾는 중입니다.');
    try {
      const { hits, close, group } = await ask('/api/search', { q }, '찾지 못했습니다. 잠시 뒤 다시 해 주세요.', say); if (my !== turn) return; // 그사이 다시 검색했으면 버린다
      const ready = app.examples(q).filter((e) => !hits.some((h) => h.slug === e.slug)), none = !ready.length && !hits.length, list = none ? app.examples('').slice(0, 3) : [...ready, ...hits].slice(0, 8);
      say(none ? `"${q}"에 맞는 소재가 없습니다. 더 짧은 말로 찾거나 아래 소재로 만들어 보세요. 의료, 금융, 술, 효능 관련 소재는 넣지 않았습니다.` : close && !ready.length ? `"${q}"에 딱 맞는 소재가 없어 비슷한 것을 보여 드립니다.` : group && !ready.length ? `"${q}"만 다룬 소재는 없어 "${group}" 분야의 소재를 보여 드립니다. 하나를 골라 주세요.` : `${list.length}개를 찾았습니다.`);
      $('findList').replaceChildren(...list.map((h) => { const b = node('button', { type: 'button' }, node('strong', { textContent: h.topic }), node('span', { textContent: h.text })); b.onclick = () => choose(h, b); return node('li', {}, b); }));
      // 딱 맞는 소재가 있으면 바로 카드로 만든다. 답변이 모자란 소재면 다음 것으로 넘어간다
      if (!none && ((!close && !group) || ready.length)) for (const h of list.slice(0, 3)) { if (my !== turn) return; const b = [...$('findList').querySelectorAll('button')].find((x) => x.firstChild.textContent === h.topic); if (!b || (await choose(h, b, true)) !== 'skip') break; }
    } catch (e) { if (my === turn) say(e instanceof TypeError ? OFFLINE : e.message, true); }
  };
  async function choose(h, b, first) {
    const my = turn; // 받는 사이 새로 검색하면 이 소재는 버린다
    if (app.busy()) return say('지금 만드는 카드가 끝나면 다시 눌러 주세요.', true);
    const more = () => ($('findList').children.length > 1 ? ' 아래에서 다른 소재로 바꿀 수 있습니다.' : ''), on = () => $('findList').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    if (app.ready(h.slug)) { on(); say(`준비된 예시로 "${h.topic}" 카드를 보여 드립니다.${more()}`); return true; }
    const list = [...$('findList').querySelectorAll('button')]; list.forEach((x) => (x.disabled = true)); say(`"${h.topic}" 답변을 가져오는 중입니다.`);
    try {
      const [q] = await stories([h.slug], '가져오지 못했습니다. 잠시 뒤 다시 해 주세요.', say), can = q && usable(q); if (can) await exact(q, can.f, say);
      if (my !== turn) return;
      const pick = can && { q, field: h.field, reason: usable(q).reason }; if (!pick) { b.closest('li').remove(); say(`"${h.topic}"은 이번 주 답변이 모자라 카드로 만들 수 없습니다. 다른 소재를 골라 주세요.`, true); return 'skip'; }
      const id = `${pick.q.slug}@${pick.q.week}`; if (!items.some((x) => x.id === id)) await keep([{ id, at: Date.now(), n: 0, fresh: false, picked: true, ...pick }]);
      on(); say(`"${h.topic}" 카드를 만들었습니다.${more()}`); app.make(id, first); return true;
    } catch (e) { if (my === turn) say(e instanceof TypeError ? OFFLINE : e.message, true); } finally { list.forEach((x) => (x.disabled = false)); }
  }

  async function collect(auto) {
    const s = read(); if (busy) return; if (!s.fields.length) return note('관심 분야를 하나 이상 골라 주세요.', true);
    busy = true; $('collect').disabled = true; note(auto ? '예약한 시간이 되어 소재를 모으는 중입니다.' : 'AI 답변을 모으고 추리는 중입니다.');
    try {
      const d = await gather(s.fields, s.seen, '소재를 모으지 못했습니다. 잠시 뒤 다시 해 주세요.');
      // 새 주가 나오면 답이 바뀌므로 본 질문 기록을 새로 시작한다
      const restart = s.week && s.week !== d.week; write({ week: d.week, seen: [...new Set([...(restart ? [] : read().seen), ...d.looked])] });
      const at = Date.now(), fresh = d.picks.map((p, n) => ({ id: `${p.q.slug}@${p.q.week}`, at, n, fresh: true, auto: !!auto, ...p })).filter((p) => !items.some((x) => x.id === p.id));
      const kept = await keep(fresh);
      if (auto) { write({ lastRun: { at, n: fresh.length } }); settings(); }
      note((auto ? `${clock(at)}에 자동으로 모았습니다. ` : '') + (fresh.length ? `질문 ${d.looked.length}개를 살펴보고 ${fresh.length}개를 골랐습니다.${kept ? '' : ' 이 브라우저에 저장하지 못해 창을 닫으면 사라집니다.'}` : d.looked.length ? `질문 ${d.looked.length}개를 봤지만 카드로 만들 만한 것이 없었습니다. 한 번 더 모아 보세요.` : '이 분야의 이번 주 소재를 모두 봤습니다. 다른 분야를 골라 보세요.'));
      if (auto && fresh.length && document.hidden && window.Notification?.permission === 'granted') { const n = new Notification(`새 소재 ${fresh.length}개가 모였습니다`, { body: app.title(fresh[0].id), tag: 'cardnews' }); n.onclick = () => { window.focus(); n.close(); }; }
      return true;
    } catch (e) { note(e instanceof TypeError ? OFFLINE : e.message, true); return false; } finally { busy = false; $('collect').disabled = false; }
  }
  // 예약 확인. 탭을 여러 개 열어도 한 곳에서만 모은다.
  let retry = 0;
  const check = () => { const run = async () => { const s = read(), due = lastDue(s.times, Date.now()); if (busy || !s.fields.length || !due || due <= s.last || Date.now() < retry) return; const began = Date.now(); if (await collect(true)) write({ last: began }); else retry = Date.now() + 5 * 6e4; }; return navigator.locks ? navigator.locks.request('cardnews-collect', { ifAvailable: true }, (l) => l && run()) : run(); };

  // 정각에 맞춰 깨어난다. 20초마다 도는 확인은 PC가 잠들었다 깨어난 경우를 위한 것이다.
  let timer; const arm = () => { clearTimeout(timer); const { times } = read(); if (times.length) timer = setTimeout(() => { check(); settings(); arm(); }, nextDue(times, Date.now()) - Date.now() + 300); };

  $('collect').onclick = () => collect(false);
  $('addTime').onclick = () => {
    const t = $('newTime').value, s = read(); if (!s.fields.length) return note('먼저 위에서 관심 분야를 골라 주세요.', true); if (!/^\d\d:\d\d$/.test(t)) return note('시간을 골라 주세요.', true); if (s.times.includes(t)) return note(`${t}은 이미 추가돼 있습니다.`); if (s.times.length >= 6) return note('시간은 6개까지 정할 수 있습니다.', true);
    // 지금과 같은 분을 추가하면 바로 모으고, 이미 지난 시각이면 내일부터 시작한다
    const now = Date.now(), due = lastDue([t], now), same = now - due < 6e4; write({ times: [...s.times, t].sort(), last: Math.max(s.last, same ? due - 1 : now) }); settings(); arm();
    note(same ? '지금 시각이라 바로 모읍니다.' : `${clock(nextDue([t], now))}부터 매일 모읍니다.`); check();
    if (window.Notification?.permission === 'default') Notification.requestPermission().catch(() => {});
  };
  names = Object.fromEntries((await fetch('/api/fields').then((r) => (r.ok ? r.json() : [])).catch(() => [])).map((f) => [f.id, f.name]));
  if (!Object.keys(names).length) { $('collect').disabled = true; note('소재 모으기 서버에 연결하지 못했습니다. 준비된 예시는 쓸 수 있습니다.', true); }
  settings(); show(); badge(); check(); arm(); setInterval(check, 20000); document.addEventListener('visibilitychange', () => document.hidden || check());

  return {
    badge,
    // 소재 주소로 들어왔을 때: 전에 받아 둔 것이 있으면 그대로, 없으면 답변을 받아 카드로 만든다
    async open(h) {
      const b = node('button', { type: 'button' }, node('strong', { textContent: h.topic }), node('span', { textContent: h.text })); b.onclick = () => choose(h, b); $('findList').replaceChildren(node('li', {}, b));
      return (await choose(h, b, true)) === true;
    },
    mark(id) { current = id; [...$('inbox').children].forEach((li, i) => (items[i]?.id === id ? li.setAttribute('aria-current', 'true') : li.removeAttribute('aria-current'))); },
    async save(id, w) { const x = items.find((y) => y.id === id); if (!x) return; x.work = { title: w.title, sub: w.sub, image: w.image, edits: w.edits, at: w.at, pics: (w.pics || []).map(({ image, src, blob, moreBlobs }) => ({ image, src, blob, moreBlobs })) }; await putItems([x]).catch(() => {}); show(); },
  };
}
