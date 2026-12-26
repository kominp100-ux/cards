// 찾아 둔 소재 화면: 서버가 매주 골라 둔 소재를 예약한 시간마다 꺼내 놓는다. 사용자는 "제작"만 누른다.
import { allItems, putItems, removeItems } from './store.js';
import { usable, splitNames, cardNames } from './pick.js';
import { topicHtml, lineOf } from './read.js';
const $ = (id) => document.getElementById(id), KEY = 'cardnews:auto', OLD = 'cardnews:collect', MAX = 30, BATCH = 5, QUEUE = 20;
// 로컬 AI로 그림을 만든 적이 있는지
export const made = (w) => !!(w?.blob || w?.pics?.some((p) => p.blob));
const before = (() => { try { return JSON.parse(localStorage.getItem(OLD)) || {}; } catch { return {}; } })(); // 예전 방식으로 정해 둔 시간은 그대로 쓴다
const EMPTY = { times: before.times || [], last: before.last || 0, seen: [], week: '', queue: [] };
let memory = {}; // 브라우저가 저장을 막아도 창을 닫을 때까지는 쓴다
const read = () => { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY)), ...memory }; } catch { return { ...EMPTY, ...memory }; } };
const write = (o) => { try { const v = { ...read(), ...o }; localStorage.setItem(KEY, JSON.stringify(v)); memory = {}; } catch { memory = { ...memory, ...o }; } };
const node = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

// 지금까지 지나간 예약 시각 중 가장 최근 것
export function lastDue(times, now) {
  const all = times.flatMap((t) => [0, 1].map((back) => { const [h, m] = t.split(':').map(Number), d = new Date(now); d.setDate(d.getDate() - back); d.setHours(h, m, 0, 0); return +d; }));
  return Math.max(0, ...all.filter((t) => t <= now));
}
// 다음에 받을 시각
export function nextDue(times, now) {
  const all = times.flatMap((t) => [0, 1].map((add) => { const [h, m] = t.split(':').map(Number), d = new Date(now); d.setDate(d.getDate() + add); d.setHours(h, m, 0, 0); return +d; }));
  return Math.min(...all.filter((t) => t > now));
}
// 아직 보여 주지 않은 소재를 앞에서부터 꺼낸다. 새 주가 나오면 답이 바뀌므로 처음부터 다시 시작한다
export function take(s, pool, week, n = BATCH) {
  const fresh = s.week === week, seen = fresh ? s.seen : [], got = pool.filter((x) => !seen.includes(x.slug)).slice(0, n).map((x) => x.slug);
  return { got, state: { week, seen: [...seen, ...got], queue: [...got, ...(fresh ? s.queue : [])].slice(0, QUEUE) } };
}
const clock = (t) => { const d = new Date(t), days = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return `${{ '-1': '어제', 0: '오늘', 1: '내일' }[days] || `${d.getMonth() + 1}월 ${d.getDate()}일`} ${d.toTimeString().slice(0, 5)}`; };

export async function startInbox(app) {
  let items = await allItems().catch(() => []), current = null, busy = false, fresh = new Set();
  const { week, list: pool } = await fetch('/api/pool').then((r) => (r.ok ? r.json() : {})).then((d) => ({ week: d.week || '', list: d.list || [] })).catch(() => ({ week: '', list: [] })), info = new Map(pool.map((x) => [x.slug, x]));
  const note = (m, bad) => { $('inNote').textContent = m; $('inNote').classList.toggle('bad', !!bad); };
  for (const x of items) app.add(x);

  // --- 만든 카드 ---
  function show() {
    $('foldMade').hidden = !items.length; $('madeN').textContent = `${items.length}개`;
    $('inbox').replaceChildren(...items.map((x) => {
      const see = node('button', { type: 'button', textContent: '다시 보기' }), del = node('button', { type: 'button', textContent: '지우기' }), li = node('li', {}, node('strong', { textContent: x.work?.title || app.title(x.id) }), node('span', { textContent: `${x.q.topic}, ${clock(x.at)}${app.posted(x.id) ? ', 인스타그램에 게시함' : ''}` }), node('div', { className: 'pick' }, see, del));
      if (x.id === current) li.setAttribute('aria-current', 'true');
      see.ariaLabel = `${x.q.topic} 다시 보기`; del.ariaLabel = `${x.q.topic} 지우기`;
      see.onclick = () => app.make(x.id, true);
      del.onclick = async () => { items = items.filter((y) => y !== x); app.drop(x.id); show(); await removeItems([x.id]).catch(() => {}); };
      return li;
    }));
  }
  const badge = () => { document.title = (fresh.size ? `(${fresh.size}) ` : '') + app.pageTitle(); };

  // --- 찾아 둔 소재 ---
  function topics() {
    const ul = $('news').querySelector('ul'); if (!ul || !pool.length) return; const list = read().queue.map((s) => info.get(s)).filter(Boolean);
    ul.innerHTML = list.map((x) => topicHtml(x, lineOf(x), fresh.has(x.slug))).join(''); // 글은 read.js에서 특수문자를 바꿔 넣는다
    $('newsN').textContent = `${list.length}개`; $('empty').hidden = !!list.length || !$('foldNews').open; app.marked?.();
  }
  function deliver(auto) {
    const { got, state } = take(read(), pool, week); write(state); if (auto) for (const s of got) fresh.add(s); topics(); badge(); return got;
  }
  function settings() {
    const { times } = read();
    $('times').replaceChildren(...times.map((t) => { const b = node('button', { type: 'button', textContent: `매일 ${t} ✕`, ariaLabel: `${t} 예약 지우기` }); b.onclick = () => { write({ times: read().times.filter((x) => x !== t) }); settings(); arm(); }; return b; }));
    $('timeNote').textContent = times.length ? `다음 소재는 ${clock(nextDue(times, Date.now()))}에 들어옵니다. 사이트를 닫아 두어도 다음에 열면 와 있습니다.` : `예약해 두면 정한 시간마다 새 소재 ${BATCH}개가 위 목록에 들어옵니다.`;
  }

  // 만든 카드를 목록 맨 위에 넣고 이 브라우저에 보관한다. 너무 많아지면 오래된 것부터 지운다.
  async function keep(x) {
    app.add(x); items = [x, ...items]; const old = items.slice(MAX).filter((y) => y.id !== current && y !== x); items = items.filter((y) => !old.includes(y)); for (const y of old) app.drop(y.id);
    await putItems([x]).then(() => removeItems(old.map((y) => y.id))).catch(() => {}); show();
  }
  // tell: 오래 걸릴 때 화면에 알리는 함수
  const ask = async (path, body, fail, tell) => {
    const t = [[6000, 'GenRank에서 답변을 받고 있습니다. 조금 더 걸립니다.'], [20000, '평소보다 오래 걸리고 있습니다. 1분 안에 끝나지 않으면 멈추고 알려 드립니다.']].map(([ms, m]) => setTimeout(() => tell(m), ms));
    try {
      const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) }), d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || fail); return d;
    } catch (e) { throw e.name === 'TimeoutError' ? new Error('1분 동안 답이 오지 않아 멈췄습니다. 잠시 뒤 다시 해 주세요.') : e instanceof TypeError ? new Error('서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.') : e; } finally { t.forEach(clearTimeout); }
  };
  // 이름이 나뉜 브랜드가 카드에 나오면 서버에서 정확한 횟수를 받는다
  async function exact(q, f, tell) { const names = Object.keys(splitNames(q, cardNames(f))); if (names.length) q.merged = (await ask('/api/recount', { slug: q.slug, names }, '언급 횟수를 세지 못했습니다. 잠시 뒤 다시 해 주세요.', tell)).merged; }

  // 제작: 답변을 받아 지금 템플릿에 채운다. look이면 보여 주기만 하고 AI 제작이나 게시는 하지 않는다
  async function make(h, look) {
    if (busy || app.busy()) { note('지금 만드는 카드가 끝나면 다시 눌러 주세요.', true); return false; }
    const gone = () => { fresh.delete(h.slug); write({ queue: read().queue.filter((s) => s !== h.slug) }); topics(); badge(); };
    if (app.ready(h.slug, look)) { if (!look) fresh.delete(h.slug); badge(); topics(); note(''); return true; }
    busy = true; app.wait(`"${h.topic}" 카드를 만드는 중입니다.`);
    try {
      const old = items.find((x) => x.q.slug === h.slug && (!week || x.q.week === week)); if (old) { if (!look) gone(); app.wait(''); note(''); app.make(old.id, look); return true; }
      const [q] = (await ask('/api/stories', { slugs: [h.slug] }, '답변을 가져오지 못했습니다. 잠시 뒤 다시 해 주세요.', app.wait)).list, can = q && usable(q);
      if (!can) { gone(); const m = `"${h.topic}"은 이번 주 답변이 모자라 카드로 만들 수 없습니다. 다른 소재를 골라 주세요.`; app.wait(m); note(m, true); return false; }
      await exact(q, can.f, app.wait); const id = `${q.slug}@${q.week}`; if (!items.some((x) => x.id === id)) await keep({ id, at: Date.now(), n: 0, field: h.field, reason: usable(q).reason, q });
      if (!look) gone(); app.wait(''); note(''); app.make(id, look); return true;
    } catch (e) { app.wait(e.message); note(e.message, true); return false; } finally { busy = false; }
  }
  $('news').addEventListener('click', (e) => { const a = e.target.closest('a[data-slug]'), h = a && info.get(a.dataset.slug); if (!h || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; e.preventDefault(); app.top(); make(h); });
  $('moreTopics').onclick = () => { const got = deliver(false); note(got.length ? `소재 ${got.length}개를 더 가져왔습니다.` : '이번 주 소재를 모두 봤습니다. 새 소재는 일요일에 나옵니다.'); };

  // --- 예약 ---
  // 탭을 여러 개 열어도 한 곳에서만 꺼내 놓는다
  const check = () => {
    const run = () => {
      const s = read(), due = lastDue(s.times, Date.now()); if (!due || due <= s.last || !pool.length) return; write({ last: Date.now() }); const got = deliver(true); settings();
      note(got.length ? `${clock(due)}에 예약한 소재 ${got.length}개가 들어왔습니다.` : '이번 주 소재를 모두 봤습니다. 새 소재는 일요일에 나옵니다.');
      if (got.length && document.hidden && window.Notification?.permission === 'granted') { const n = new Notification(`새 소재 ${got.length}개가 들어왔습니다`, { body: got.map((x) => info.get(x).topic).join(', '), tag: 'cardnews' }); n.onclick = () => { window.focus(); n.close(); }; }
    };
    return navigator.locks ? navigator.locks.request('cardnews-collect', { ifAvailable: true }, (l) => l && run()) : run();
  };
  // 정각에 맞춰 깨어난다. 20초마다 도는 확인은 PC가 잠들었다 깨어난 경우를 위한 것이다.
  let timer; const arm = () => { clearTimeout(timer); const { times } = read(); if (times.length) timer = setTimeout(() => { check(); settings(); arm(); }, nextDue(times, Date.now()) - Date.now() + 300); };
  $('addTime').onclick = () => {
    const t = $('newTime').value, s = read(); if (!/^\d\d:\d\d$/.test(t)) return note('시간을 골라 주세요.', true); if (s.times.includes(t)) return note(`매일 ${t}은 이미 예약돼 있습니다.`); if (s.times.length >= 6) return note('예약은 6개까지 할 수 있습니다.', true);
    // 지금과 같은 분을 예약하면 바로 꺼내 놓고, 이미 지난 시각이면 내일부터 시작한다
    const now = Date.now(), due = lastDue([t], now), same = now - due < 6e4; write({ times: [...s.times, t].sort(), last: Math.max(s.last, same ? due - 1 : now) }); settings(); arm();
    note(`매일 ${t}에 새 소재 ${BATCH}개를 받습니다.`); check(); if (window.Notification?.permission === 'default') Notification.requestPermission().catch(() => {});
  };

  // 접어 둔 칸은 다음에 열어도 접혀 있다. 만든 카드는 처음에 접어 둔다
  const FOLD = 'cardnews:fold', folds = (() => { try { return JSON.parse(localStorage.getItem(FOLD)) || {}; } catch { return {}; } })();
  for (const [id, first] of [['foldNews', true], ['foldMade', false]]) {
    const d = $(id); if (!d) continue; d.open = folds[id] ?? first; const fit = () => { if (id === 'foldNews') { $('moreTopics').hidden = !d.open; $('empty').hidden = !d.open || !!$('news').querySelector('li'); } }; fit();
    d.addEventListener('toggle', () => { fit(); if (folds[id] === d.open) return; folds[id] = d.open; try { localStorage.setItem(FOLD, JSON.stringify(folds)); } catch { /* 저장 못 해도 접힌다 */ } });
  }

  if (!pool.length) { $('moreTopics').disabled = true; note('찾아 둔 소재를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.', true); }
  else if (read().week !== week) deliver(false);
  settings(); show(); topics(); badge(); check(); arm(); setInterval(check, 20000); document.addEventListener('visibilitychange', () => document.hidden || check());

  return {
    badge, show,
    // 소재 주소로 들어왔을 때: 전에 받아 둔 것이 있으면 그대로, 없으면 답변을 받아 카드로 만든다
    open: (h) => make(h, true),
    mark(id) { current = id; [...$('inbox').children].forEach((li, i) => (items[i]?.id === id ? li.setAttribute('aria-current', 'true') : li.removeAttribute('aria-current'))); },
    async save(id, w) { const x = items.find((y) => y.id === id); if (!x) return; x.work = { title: w.title, sub: w.sub, image: w.image, edits: w.edits, at: w.at, pics: (w.pics || []).map(({ image, src, blob, moreBlobs }) => ({ image, src, blob, moreBlobs })) }; await putItems([x]).catch(() => {}); show(); },
  };
}
