// 찾아 둔 소재 화면: 서버가 매주 골라 둔 소재를 예약한 시간마다 꺼내 놓는다. 사용자는 "제작"만 누른다.
import { allItems, putItems, removeItems, getKept, putKept, trimKept } from './store.js';
import { usable, splitNames, cardNames } from './pick.js';
import { topicHtml, nowHtml, lineOf, md } from './read.js';
import { traceLine, flatTitle, coverTitle } from './trace.js';
import { NOTICE, tellSlow } from './notice.js';
import { move, count, toast, morph } from './motion.js';
import { lay, hold, wake, fresh as rewind, feeder, sortable } from './belt.js';
const $ = (id) => document.getElementById(id), KEY = 'cardnews:auto', OLD = 'cardnews:collect', MAX = 30, BATCH = 5, QUEUE = 20;
// 로컬 AI로 그림을 만든 적이 있는지
export const made = (w) => !!(w?.blob || w?.pics?.some((p) => p.blob));
const before = (() => { try { return JSON.parse(localStorage.getItem(OLD)) || {}; } catch { return {}; } })(); // 예전 방식으로 정해 둔 시간은 그대로 쓴다
const EMPTY = { times: before.times || [], last: before.last || 0, seen: [], kept: [], week: '', queue: [] };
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
// 이미 만든 이야기인지 견줄 때 쓰는 글. 개수만 달라진 것(블로그 글 5개 → 4개)은 같은 이야기로 본다
export const tale = (s) => String(s || '').replace(/\s+/g, ' ').trim().replace(/근거 \d+개 가운데 하나가/, '근거 하나가').replace(/\d+(?=개|곳|년 전)/g, '#');
const isKept = (s, slug) => !!s.kept?.some((x) => x.slug === slug);
const told = (s, x) => !!s.made?.[x.slug]?.includes(tale(lineOf(x)));
// 보관하려고 작업 내용에서 다시 만들 수 없는 것만 추린다
export const pack = (w) => ({ title: w.title, sub: w.sub, image: w.image, shots: w.shots, edits: w.edits, at: w.at, pics: (w.pics || []).map(({ image, shots, src, blob, moreBlobs }) => ({ image, shots, src, blob, moreBlobs })) });
// 아직 보여 주지 않은 소재를 앞에서부터 꺼낸다. 새 주가 나오면 답이 바뀌므로 처음부터 다시 시작하되, 전에 만든 것과 이야기가 같은 소재는 건너뛴다
// 보관한 소재(kept)는 새 주가 되어도 다시 꺼내지 않는다
// 목록(queue)에서는 소재를 버리지 않는다. 앞에서부터 show개만 보이고 나머지는 접어 둔다. below면 맨 아래에 붙이고, 아니면 맨 위에 놓는다
export function take(s, pool, week, n = BATCH, below = false) {
  // 함께 보여 주는 지난주 소재(x.week)는 그때 이미 본 것을 다시 꺼내지 않고, 목록에 있던 것은 새 소재 아래에 남겨 둔다
  const fresh = s.week === week, old = new Set(pool.filter((x) => x.week && x.week === s.week).map((x) => x.slug)), stay = (l) => (fresh ? l : l.filter((k) => old.has(k))), seen = stay(s.seen), got = pool.filter((x) => !seen.includes(x.slug) && !isKept(s, x.slug) && !told(s, x)).slice(0, n).map((x) => x.slug);
  const kept = stay(s.queue), was = stay(s.queue.slice(0, s.show ?? s.queue.length)).length, queue = below ? [...kept, ...got] : [...got, ...kept];
  return { got, state: { week, seen: [...seen, ...got], queue, show: below ? queue.length : Math.max(was, Math.min(was + got.length, QUEUE)) } };
}
const clock = (t) => { const d = new Date(t), days = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return `${{ '-1': '어제', 0: '오늘', 1: '내일' }[days] || `${d.getMonth() + 1}월 ${d.getDate()}일`} ${d.toTimeString().slice(0, 5)}`; };

export async function startInbox(app) {
  let items = await allItems().catch(() => []), current = null, busy = false, fresh = new Set();
  const { week, list: pool, none } = await fetch('/api/pool').then((r) => (r.ok ? r.json() : {})).then((d) => ({ week: d.week || '', list: d.list || [], none: Array.isArray(d.list) })).catch(() => ({ week: '', list: [] })), info = new Map(pool.map((x) => [x.slug, x]));
  const note = (m, bad, at = 'inNote') => { $(at).textContent = m; $(at).classList.remove('sr'); $(at).classList.toggle('bad', !!bad); }, later = (m, bad) => note(m, bad, 'timeSay'); // 소재 이야기는 소재 줄에, 예약 이야기는 예약 칸에 적는다
  for (const x of items) app.add(x);

  // --- 만든 카드 ---
  function show() {
    $('foldMade').hidden = !items.length; count($('madeN'), items.length, '개');
    move(() => [...$('inbox').children], (e) => e.dataset.id, () => $('inbox').replaceChildren(...items.map((x) => {
      const see = node('button', { type: 'button', textContent: '다시 보기' }), del = node('button', { type: 'button', className: 'unfold' }, node('i', { textContent: '✕' }), node('span', { textContent: '지우기' })), li = node('li', {}, node('strong', { textContent: x.work?.title || app.title(x.id) }), node('span', { textContent: `${x.q.topic}, ${clock(x.at)}` }), node('div', { className: 'pick' }, see, del));
      li.dataset.id = x.id; if (x.id === current) li.setAttribute('aria-current', 'true');
      see.ariaLabel = `${x.q.topic} 다시 보기`; del.ariaLabel = `${x.q.topic} 지우기`;
      see.onclick = () => app.make(x.id, true);
      // 지운 줄은 그 자리에서 사라지고, 되돌리면 원래 자리로 돌아온다
      del.onclick = async () => {
        const i = items.indexOf(x), shown = x.id === current; items = items.filter((y) => y !== x); app.drop(x.id); show();
        toast(`"${x.q.topic}" 카드를 지웠습니다`, async () => { if (items.includes(x)) return; app.add(x); items = items.toSpliced(i, 0, x); show(); if (shown) app.make(x.id, true); await putItems([x]).catch(() => {}); });
        await removeItems([x.id]).catch(() => {});
      };
      return li;
    })));
  }
  const badge = () => { document.title = (fresh.size ? `(${fresh.size}) ` : '') + app.pageTitle(); };

  // --- 찾아 둔 소재 ---
  // 만든 소재마다 어떤 이야기였는지 적어 둔다. 카드를 지워도 남는다
  const talesOf = (x) => { const t = tale(app.title(x.id)), c = usable(x.q)?.f.clue, flat = c && [flatTitle(c, x.q.topic), coverTitle(c, x.q.topic)].map(tale); const h = info.get(x.q.slug); return [t, flat?.includes(t) && tale(traceLine(c)), h?.from && t.includes(h.from) && t.includes(h.to) && tale(lineOf(h))].filter(Boolean); };
  function remember(slug, tales) { const was = read().made || {}, { [slug]: old = [], ...rest } = was; write({ made: Object.fromEntries([...Object.entries(rest), [slug, [...new Set([...old, ...tales])].filter(Boolean).slice(-8)]].slice(-400)) }); }
  if (!read().made) for (const x of items.toReversed()) remember(x.q.slug, talesOf(x)); // 이 기록이 생기기 전에 만든 카드
  const visible = (s) => s.queue.filter((k) => info.has(k)).slice(0, s.show ?? s.queue.length);
  // 다시 그려도 벨트는 보던 자리에 서 있다. anew면 맨 앞 소재부터 다시 놓는다
  let sorted = false; function topics(anew) {
    if (anew) rewind(); else hold();
    const ul = $('news').querySelector('ul'); if (!ul || !pool.length) return; const now = read(), { queue, made: past = {} } = now, list = visible(now).map((s) => info.get(s)).map((x) => (past[x.slug] && !told(now, x) ? { ...x, again: true } : x));
    // 맨 앞 소재는 첫 화면 맨 위에 두고, 나머지를 목록에 놓는다. 글은 read.js에서 특수문자를 바꿔 넣는다
    move(() => [...$('now').children, ...ul.children], (e) => e.dataset.slug || e.querySelector('[data-slug]')?.dataset.slug, () => {
      $('now').innerHTML = list.length ? nowHtml(list[0], fresh.has(list[0].slug)) : ''; ul.innerHTML = list.slice(1).map((x) => topicHtml(x, lineOf(x), fresh.has(x.slug))).join('');
      if (list.length > 2) [$('now').firstChild, ...ul.children].forEach((li, i) => li.append(node('button', { type: 'button', className: 'grab', textContent: '⠿', title: '끌어서 순서 바꾸기', ariaLabel: `${list[i].topic} 순서 바꾸기, 왼쪽 오른쪽 화살표` })));
      [$('now').firstChild, ...ul.children].forEach((li, i) => li?.append(node('button', { type: 'button', className: 'keep', textContent: '보관', ariaLabel: `${list[i].topic} 보관하기` })));
      lay();
    });
    // 벨트에는 처음과 끝이 없으므로, 첫 소재부터 한 바퀴 돈 차례로 적어 둔다
    if (!sorted) { sorted = true; sortable((ring) => { const s = read(), i = Math.max(0, ring.indexOf(visible(s)[0])), order = [...ring.slice(i), ...ring.slice(0, i)]; write({ queue: [...order, ...s.queue.filter((k) => !order.includes(k))] }); topics(); }); }
    wake();
    count($('newsN'), list.length, '개'); $('empty').hidden = !!list.length; $('empty').textContent = pool.some((x) => !isKept(now, x.slug) && (queue.includes(x.slug) || (!now.seen.includes(x.slug) && !told(now, x)))) ? '나와 있던 소재를 모두 골랐습니다. 오른쪽 위 화살표를 누르면 새 소재 5개가 나옵니다.' : NOTICE.noMore; app.marked?.();
  }
  // 만든 소재를 목록에서 뺀다. 보이는 것을 다 만들었으면 접어 둔 것을 꺼낸다
  function drop(slug) {
    const s = read(), shown = visible(s), queue = s.queue.filter((k) => k !== slug), show = shown.length - shown.includes(slug); write({ queue, show: show || Math.min(BATCH, queue.length) });
  }
  // --- 보관한 소재 ---
  // 소재는 매주 바뀌므로, 보관할 때 답변까지 이 브라우저에 담아 둔다. 몇 주 뒤에 만들어도 그때 이야기 그대로 카드가 된다
  async function stow(h) {
    try { const [q] = (await ask('/api/stories', { slugs: [h.slug], week: h.week }, '')).list, can = q && usable(q); if (!can) return; await exact(q, can.f).catch(() => {}); if (isKept(read(), h.slug)) await putKept({ id: h.slug, q }); } catch { /* 못 담으면 만들 때 다시 받는다 */ }
  }
  function park(h, saved) {
    const s = read(), at = Math.max(0, s.queue.indexOf(h.slug)), x = saved || { ...h, week: h.week || week, at: Date.now() };
    write({ kept: [x, ...s.kept.filter((y) => y.slug !== h.slug)] }); fresh.delete(h.slug); if (s.queue.includes(h.slug)) drop(h.slug); topics(); stash(); badge(); if (!saved) stow(x);
    toast(`"${h.topic}" 소재를 보관했습니다`, () => unpark(h.slug, at));
  }
  // 보관함에서 빼서 소재 줄로 돌려보낸다. 이번 주 목록에 없는 지난 소재는 돌아갈 자리가 없으므로 지워진다
  function unpark(slug, at = 0) { free(slug); if (!info.has(slug)) return; const s = read(), n = visible(s).length; write({ queue: s.queue.filter((k) => k !== slug).toSpliced(at, 0, slug), seen: [...new Set([...s.seen, slug])], show: n + 1 }); topics(); }
  function free(slug) { const { kept } = read(); if (!isKept({ kept }, slug)) return; write({ kept: kept.filter((x) => x.slug !== slug) }); stash(); }
  function stash() {
    const { kept } = read(), n = kept.length; $('foldKeep').hidden = $('toKeep').hidden = !n; count($('keepN'), n, '개'); $('toKeepN').textContent = n; $('toKeep').ariaLabel = `보관한 소재 ${n}개 보기`;
    move(() => [...$('keep').children], (e) => e.dataset.id, () => $('keep').replaceChildren(...kept.map((x) => {
      const go = node('button', { type: 'button', className: 'main', textContent: '제작', ariaLabel: `${x.topic} 제작` }), here = info.has(x.slug), out = node('button', { type: 'button', textContent: here ? '소재 줄로 꺼내기' : '지우기', ariaLabel: `${x.topic} ${here ? '소재 줄로 꺼내기' : '지우기'}` });
      const li = node('li', {}, node('strong', { textContent: x.topic }), node('span', { textContent: `${lineOf(x)} (${md(x.week)} 주)` }), node('div', { className: 'pick' }, go, out)); li.dataset.id = x.slug;
      go.onclick = () => make(x, false, go);
      out.onclick = () => { unpark(x.slug); toast(here ? `"${x.topic}" 소재를 소재 줄로 꺼냈습니다` : `보관한 "${x.topic}" 소재를 지웠습니다`, () => park(x, x)); };
      return li;
    })));
  }
  $('toKeep').onclick = () => { const d = $('foldKeep'); d.open = true; d.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' }); d.querySelector('summary').focus({ preventScroll: true }); };
  trimKept(read().kept.map((x) => x.slug)).catch(() => {}); // 꺼냈거나 만든 소재의 답변은 다음에 열 때 비운다

  function deliver(auto, below) {
    const { got, state } = take(read(), pool, week, BATCH, below); write(state); if (auto) for (const s of got) fresh.add(s); topics(auto); badge(); return got;
  }
  function settings() {
    const { times } = read();
    $('times').replaceChildren(...times.map((t) => { const b = node('button', { type: 'button', textContent: `매일 ${t} ✕`, ariaLabel: `${t} 예약 지우기` }); b.onclick = () => { write({ times: read().times.filter((x) => x !== t) }); settings(); arm(); later(`매일 ${t} 예약을 지웠습니다.`); }; return b; }));
    $('timeNote').textContent = times.length ? `다음 소재는 ${clock(nextDue(times, Date.now()))}에 들어옵니다. 사이트를 닫아 두어도 다음에 열면 와 있습니다.` : `예약해 두면 정한 시간마다 새 소재 ${BATCH}개가 "찾아 둔 소재"에 들어옵니다.`;
  }

  // 만든 카드를 목록 맨 위에 넣고 이 브라우저에 보관한다. 너무 많아지면 오래된 것부터 지운다.
  async function keep(x) {
    app.add(x); items = [x, ...items]; const old = items.slice(MAX).filter((y) => y.id !== current && y !== x); items = items.filter((y) => !old.includes(y)); for (const y of old) app.drop(y.id);
    await putItems([x]).then(() => removeItems(old.map((y) => y.id))).catch(() => {}); show();
  }
  // tell: 오래 걸릴 때 화면에 알리는 함수
  const ask = async (path, body, fail, tell) => {
    const stop = tellSlow(tell);
    try {
      const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) }), d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || fail); return d;
    } catch (e) { throw e.name === 'TimeoutError' ? new Error(NOTICE.timeout) : e instanceof TypeError ? new Error(NOTICE.offline) : e; } finally { stop(); }
  };
  // 이름이 나뉜 브랜드가 카드에 나오면 서버에서 정확한 횟수를 받는다
  async function exact(q, f, tell) { const names = Object.keys(splitNames(q, cardNames(f))); if (names.length) q.merged = (await ask('/api/recount', { slug: q.slug, names }, NOTICE.countFail, tell)).merged; }

  // go는 누른 "제작" 버튼. "확인"으로 바뀐 것이 보인 뒤에 카드로 넘어가고, 그동안 답변은 미리 받는다
  // 제작: 답변을 받아 지금 템플릿에 채운다. look이면 보여 주기만 하고 AI 제작은 하지 않는다
  async function make(h, look, go) {
    if (busy || app.busy()) { note('지금 만드는 카드가 끝나면 다시 눌러 주세요.', true); return false; }
    const gone = (x) => { if (x !== false) remember(h.slug, [tale(lineOf(h)), ...(x ? talesOf(x) : [])]); fresh.delete(h.slug); free(h.slug); drop(h.slug); topics(); badge(); };
    busy = true; const seen = go ? morph(go, '확인', true).then(app.top) : null;
    try {
      if (app.ready(h.slug, h.week || week, true)) { await seen; app.ready(h.slug, h.week || week); if (!look) gone(); note(''); return true; }
      app.wait(`"${h.topic}" 카드를 만드는 중입니다.`);
      const old = items.find((x) => x.q.slug === h.slug && (!week || x.q.week === (h.week || week))); if (old) { await seen; if (!look) gone(old); app.wait(''); note(''); app.make(old.id, look); return true; }
      const saved = h.at && (await getKept(h.slug).catch(() => null))?.q, [q] = saved ? [saved] : (await ask('/api/stories', { slugs: [h.slug], week: h.week }, NOTICE.answerFail, app.wait)).list, can = q && usable(q);
      if (!can) { await seen; gone(false); const m = NOTICE.noAnswer(h.topic); app.wait(m); note(m, true); return false; }
      await exact(q, can.f, app.wait); const id = `${q.slug}@${q.week}`; if (!items.some((x) => x.id === id)) await keep({ id, at: Date.now(), n: 0, field: h.field, reason: usable(q).reason, q });
      await seen; if (!look) gone(items.find((x) => x.id === id)); app.wait(''); note(''); app.make(id, look); return true;
    } catch (e) { await seen; if (go) morph(go, '제작'); app.wait(e.message); note(e.message, true); return false; } finally { busy = false; }
  }
  $('belt').addEventListener('click', (e) => {
    const b = e.target.closest('.keep'), li = b?.closest('.lead,li'), h = li && !li.matches('.ghost') && info.get(li.querySelector('[data-slug]').dataset.slug); if (!h) return;
    const all = [...$('belt').querySelectorAll('.lead,li')].sort((x, y) => x.style.order - y.style.order), next = all[all.indexOf(li) + 1]?.querySelector('[data-slug]').dataset.slug; park(h);
    if (!e.detail && next) $('belt').querySelector(`[data-slug="${next}"]`)?.closest('.lead,li').querySelector('.keep')?.focus({ preventScroll: true }); // 키보드로 눌렀으면 다음 칸의 보관 버튼으로 옮겨 간다
  });
  for (const id of ['now', 'news']) $(id).addEventListener('click', (e) => { const a = e.target.closest('a[data-slug]'), h = a && info.get(a.dataset.slug); if (!h || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; e.preventDefault(); make(h, false, a.querySelector('.go')); });
  // 벨트에 새 소재 5개를 올린다. 접어 둔 것이 있으면 그것부터 편다. quiet면 벨트가 짧아 스스로 채우는 것이라 알리지 않는다
  const more = (quiet) => {
    const s = read(), show = visible(s).length, hidden = Math.min(BATCH, s.queue.filter((k) => info.has(k)).length - show); let n = hidden; if (hidden > 0) { write({ show: show + hidden }); topics(); } else n = deliver(false, true).length;
    if (!quiet) { note(n > 0 ? `새 소재 ${n}개를 가져왔습니다.` : NOTICE.noMore); $('inNote').classList.toggle('sr', n > 0); } return n;
  };

  // --- 예약 ---
  // 탭을 여러 개 열어도 한 곳에서만 꺼내 놓는다
  const check = () => {
    const run = () => {
      const s = read(), due = lastDue(s.times, Date.now()); if (!due || due <= s.last || !pool.length) return; write({ last: Date.now() }); const got = deliver(true); settings();
      note(got.length ? `${clock(due)}에 예약한 소재 ${got.length}개가 들어왔습니다.` : NOTICE.noMore);
      if (got.length && document.hidden && window.Notification?.permission === 'granted') { const n = new Notification(`새 소재 ${got.length}개가 들어왔습니다`, { body: got.map((x) => info.get(x).topic).join(', '), tag: 'cardnews' }); n.onclick = () => { window.focus(); n.close(); }; }
    };
    return navigator.locks ? navigator.locks.request('cardnews-collect', { ifAvailable: true }, (l) => l && run()) : run();
  };
  // 정각에 맞춰 깨어난다. 20초마다 도는 확인은 PC가 잠들었다 깨어난 경우를 위한 것이다.
  let timer; const arm = () => { clearTimeout(timer); const { times } = read(); if (times.length) timer = setTimeout(() => { check(); settings(); arm(); }, nextDue(times, Date.now()) - Date.now() + 300); };
  $('addTime').onclick = () => {
    const t = $('newTime').value, s = read(); if (!/^\d\d:\d\d$/.test(t)) return later('시간을 골라 주세요.', true); if (s.times.includes(t)) return later(`매일 ${t} 예약은 이미 있습니다.`); if (s.times.length >= 6) return later('예약은 6개까지 할 수 있습니다.', true);
    // 지금과 같은 분을 예약하면 바로 꺼내 놓고, 이미 지난 시각이면 내일부터 시작한다
    const now = Date.now(), due = lastDue([t], now), same = now - due < 6e4; write({ times: [...s.times, t].sort(), last: Math.max(s.last, same ? due - 1 : now) }); settings(); arm();
    later(`매일 ${t}에 새 소재 ${BATCH}개를 받습니다.`); check(); if (window.Notification?.permission === 'default') Notification.requestPermission().catch(() => {});
  };

  // 접어 둔 칸은 다음에 열어도 접혀 있다. 만든 카드는 처음에 접어 둔다
  const FOLD = 'cardnews:fold', folds = (() => { try { return JSON.parse(localStorage.getItem(FOLD)) || {}; } catch { return {}; } })();
  for (const [id, first] of [['foldKeep', false], ['foldMade', false]]) {
    const d = $(id); if (!d) continue; d.open = folds[id] ?? first;
    d.addEventListener('toggle', () => { if (folds[id] === d.open) return; folds[id] = d.open; try { localStorage.setItem(FOLD, JSON.stringify(folds)); } catch { /* 저장 못 해도 접힌다 */ } });
  }

  if (!pool.length) { note(none ? NOTICE.noPool : NOTICE.poolFail, !none); }
  else if (read().week !== week) deliver(false);
  settings(); show(); stash(); topics(true); if (pool.length) feeder(more); badge(); check(); arm(); setInterval(check, 20000); document.addEventListener('visibilitychange', () => document.hidden || check());

  return {
    badge,
    // 소재 주소로 들어왔을 때: 전에 받아 둔 것이 있으면 그대로, 없으면 답변을 받아 카드로 만든다
    open: (h) => make(h, true),
    mark(id) { current = id; [...$('inbox').children].forEach((li, i) => (items[i]?.id === id ? li.setAttribute('aria-current', 'true') : li.removeAttribute('aria-current'))); },
    async save(id, w) { const x = items.find((y) => y.id === id); if (!x) return; x.work = pack(w); await putItems([x]).catch(() => {}); show(); },
  };
}
