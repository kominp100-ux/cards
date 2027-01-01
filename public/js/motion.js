// 움직임. 모양은 그대로 두고, 누르고 옮기고 지울 때 어떻게 움직이는지만 맡는다.
// 버튼 눌림, 접는 칸, 아이콘처럼 CSS로 되는 것은 style.css의 "움직임" 부분에 있다.
// 기기에서 "동작 줄이기"를 켰으면 아무것도 움직이지 않고 결과만 바로 보인다.
const calm = matchMedia('(prefers-reduced-motion: reduce)'), mouse = matchMedia('(hover: hover) and (pointer: fine)');
const OUT = 'cubic-bezier(.22,1,.36,1)';
const play = (el, frames, o) => (calm.matches ? null : el.animate(frames, { duration: 340, easing: OUT, ...o }));

// 줄이 바뀌면 각 줄이 새 자리로 움직인다. 새 줄은 떠오르고, 빠진 줄은 그 자리에서 사라진다.
// 움직이는 도중에 또 바뀌어도 지금 보이는 자리에서 이어서 움직인다.
export function move(rows, keyOf, change) {
  const map = () => new Map(rows().filter((e) => !e.matches('.ghost')).map((e) => [keyOf(e), e]).filter(([k]) => k)), old = new Map([...map()].map(([k, e]) => [k, { e, p: e.parentNode, r: e.getBoundingClientRect() }]));
  change(); if (!old.size || calm.matches) return; // 처음 그릴 때는 움직이지 않는다
  let n = 0; const now = map();
  for (const [k, e] of now) {
    const a = old.get(k)?.r, b = e.getBoundingClientRect(); if (!b.height) continue;
    if (!a?.height) play(e, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { delay: 35 * n++, fill: 'backwards' });
    else if (Math.abs(a.left - b.left) + Math.abs(a.top - b.top) > 1) play(e, [{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: 'none' }], { duration: 420 });
  }
  for (const [k, { e, p, r }] of old) if (!now.has(k) && r.height && r.bottom > 0 && r.top < innerHeight) {
    const g = e.cloneNode(true), shots = e.querySelectorAll('canvas'); g.querySelectorAll('canvas').forEach((c, i) => c.width && c.height && shots[i].width && c.getContext('2d').drawImage(shots[i], 0, 0)); g.inert = true; g.ariaHidden = 'true'; g.classList.add('ghost'); g.style.cssText = `position:fixed;margin:0;left:${r.left}px;top:${r.top}px;width:${r.width}px;pointer-events:none`;
    p.append(g); const a = play(g, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)' }], { duration: 220, fill: 'forwards' }); a.onfinish = a.oncancel = () => g.remove();
  }
}

// 숫자가 바뀌면 새 숫자까지 촤라락 올라간다
const runs = new WeakMap();
export function count(el, to, unit = '', from = parseInt(el.textContent, 10)) {
  cancelAnimationFrame(runs.get(el)); const end = `${to}${unit}`; if (calm.matches || document.hidden || !Number.isFinite(from) || from === to) return void (el.textContent = end);
  const t0 = performance.now(), step = (t) => { const p = Math.min(1, Math.max(0, t - t0) / 600), v = Math.round(from + (to - from) * (1 - (1 - p) ** 3)); el.textContent = p < 1 ? `${v}${unit}` : end; if (p < 1) runs.set(el, requestAnimationFrame(step)); };
  step(t0);
}
// 근거를 펼치면 막대가 자라고 횟수가 올라간다
export function bars(box) {
  box.querySelectorAll('.bars i').forEach((e, i) => play(e, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 600, delay: i * 40, fill: 'backwards' }));
  box.querySelectorAll('.bars b').forEach((e) => { const m = e.textContent.match(/^(\d+)(\D*)$/); if (m) count(e, +m[1], m[2], 0); });
}

// 고른 것 표시(도장)가 새로 고른 것으로 미끄러진다
export function stamp(box) {
  const on = box.querySelector('[aria-checked=true]'); let s = box.querySelector('.stamp'); if (!on || !on.offsetWidth) return void s?.remove();
  const pic = on.firstElementChild, to = `${on.offsetLeft + (on.offsetWidth - pic.offsetWidth) / 2 - 4}px ${on.offsetTop - 4}px`; if (s?.style.translate === to) return;
  if (!s) { s = document.createElement('i'); s.className = 'stamp'; s.ariaHidden = 'true'; s.style.translate = to; box.append(s); return; } // 처음에는 제자리에 찍혀 있다
  s.style.translate = to; play(s, [{ scale: 1 }, { scale: 1.06, offset: .45 }, { scale: 1 }], { duration: 420, easing: 'ease' });
}

// 다음 것은 오른쪽에서, 이전 것은 왼쪽에서 들어온다
export const enter = (e, dir = 1, delay = 0) => play(e, [{ transform: `translateX(${dir * 72}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 440, delay, fill: 'backwards' });
export const slide = (box, dir = 1) => [...box.children].slice(0, 5).forEach((e, i) => enter(e, dir, (dir > 0 ? i : 0) * 45));
// 고른 것의 빨간 테두리가 전에 고른 자리에서 미끄러져 온다. 테두리는 ::after로 그린다
export function glide(el, a) {
  if (!el || !a?.width) return; const b = el.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
  if (Math.abs(dx) + Math.abs(dy) > 1) play(el, [{ transform: `translate(${dx}px,${dy}px) scale(${a.width / b.width},${a.height / b.height})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { duration: 400, pseudoElement: '::after' });
}

// 화면이 누른 버튼 자리에서 커지며 열리고, 닫으면 그 자리로 돌아간다. 여는 도중에 닫으면 거기서 바로 되돌아간다
export function grow(box, from) {
  const cut = () => { const r = from?.isConnected && from.getBoundingClientRect(); return r?.width ? `inset(${Math.max(0, r.top)}px ${Math.max(0, innerWidth - r.right)}px ${Math.max(0, innerHeight - r.bottom)}px ${Math.max(0, r.left)}px round 14px)` : 'inset(48% round 6px)'; };
  let run = play(box, [{ clipPath: cut() }, { clipPath: 'inset(0px round 0px)' }], { duration: 420, fill: 'both' });
  return (end) => {
    if (!run) return end(); const back = () => { run.cancel(); end(); };
    if (run.playState === 'running') { run.onfinish = back; return run.reverse(); }
    run.cancel(); run = play(box, [{ clipPath: 'inset(0px round 0px)' }, { clipPath: cut() }], { duration: 300, fill: 'both' }); run.onfinish = back;
  };
}

// 카드를 누르면 그 자리에서 커진다. 다시 누르거나 Esc를 누르면 제자리로 돌아간다
export function zoom(box) {
  const d = document.createElement('dialog'), c = document.createElement('canvas'); d.id = 'zoom'; d.ariaLabel = '카드 크게 보기'; c.role = 'img'; d.append(c); document.body.append(d); let from, run, busy;
  const path = () => { const a = from.getBoundingClientRect(), k = c.offsetWidth ? a.width / c.offsetWidth : 1; return `translate(${a.left - c.offsetLeft}px,${a.top - c.offsetTop}px) scale(${k})`; };
  const end = () => { from.style.visibility = ''; run?.cancel(); run = null; busy = false; d.close(); };
  const shut = () => {
    d.classList.remove('on'); if (!run) return end(); if (busy) return; busy = true;
    if (run.playState === 'running') { run.onfinish = end; return run.reverse(); }
    run.cancel(); run = play(c, [{ transform: 'none' }, { transform: path() }], { duration: 300, fill: 'both' }); run.onfinish = end;
  };
  const open = (cv) => {
    from = cv; c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); c.ariaLabel = cv.ariaLabel; d.showModal();
    run = play(c, [{ transform: path() }, { transform: 'none' }], { duration: 420, fill: 'both' }); cv.style.visibility = 'hidden'; requestAnimationFrame(() => d.classList.add('on'));
  };
  d.addEventListener('cancel', (e) => { e.preventDefault(); shut(); }); d.onclick = shut;
  box.addEventListener('click', (e) => { const f = e.target.closest('figure'); if (f && !d.open && f.querySelector('canvas')) open(f.querySelector('canvas')); });
  box.addEventListener('keydown', (e) => { if (e.target.matches('figure') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.target.click(); } });
}


// 누른 소재의 종이가 커지며 화면을 덮고, 그 위에 카드가 한 장씩 일어선다. 색은 바로 바꿔 두고 움직임만 뒤따르므로, 도중에 또 눌러도 어긋나지 않는다
const GROW = 520, EASE = 'cubic-bezier(.65,0,.2,1)'; let spot, going = [];
globalThis.document?.addEventListener('click', (e) => { const li = e.target.closest?.('#rail a[data-slug]')?.parentElement, s = li && document.getElementById('stage').getBoundingClientRect(), r = li?.getBoundingClientRect(); spot = li && { l: r.left - s.left, r: s.right - r.right, t: r.top - s.top, b: s.bottom - r.bottom }; }, true);
export function spread(paper, show = true) {
  const stage = document.getElementById('stage'), cards = document.getElementById('cards'), rail = document.getElementById('rail'), names = ['--paper', '--ink', '--mid'], look = () => { const c = getComputedStyle(stage); return Object.fromEntries(names.map((n) => [n, c.getPropertyValue(n)])); };
  going.forEach((a) => a?.cancel()); stage.querySelectorAll('#sheet,.was').forEach((e) => e.remove()); const old = look(), from = spot; spot = null;
  document.querySelectorAll('#stage,.stagebox').forEach((e) => (e.dataset.paper = paper)); const now = look(); document.querySelector('meta[name=theme-color]').content = now['--paper'].trim(); if (!show || calm.matches) return;
  // 전에 보던 카드는 종이에 덮일 때까지 그 자리에 둔다
  const box = cards.getBoundingClientRect(), s = stage.getBoundingClientRect(), was = document.createElement('div'), figs = [...cards.children].slice(0, 5); was.className = 'was'; was.ariaHidden = 'true'; was.style.cssText = `left:${box.left - s.left}px;top:${box.top - s.top}px;width:${box.width}px;height:${box.height}px`;
  for (const f of figs) { const pic = f.firstElementChild, r = f.getBoundingClientRect(); if (!pic || r.left > box.right || r.right < box.left) continue; const c = document.createElement('canvas'); c.width = Math.round(r.width * 1.5); c.height = Math.round(r.height * 1.5); c.style.cssText = `left:${r.left - box.left}px;top:${r.top - box.top}px;width:${r.width}px;height:${r.height}px`; try { c.getContext('2d').drawImage(pic, 0, 0, c.width, c.height); was.append(c); } catch { /* 아직 그림이 없으면 남길 것도 없다 */ } }
  const sheet = document.createElement('i'), low = s.bottom - rail.getBoundingClientRect().top, a = from || { l: s.width * .4, r: s.width * .4, t: s.height - low, b: low }; sheet.id = 'sheet'; sheet.ariaHidden = 'true'; sheet.dataset.paper = paper; stage.append(was, sheet);
  const cut = (...v) => `inset(${v.map((x) => `${Math.max(0, x)}px`).join(' ')} round ${v.some((x) => x > 0) ? 22 : 0}px)`, grow = play(sheet, [{ clipPath: cut(a.t, a.r, a.b, a.l) }, { clipPath: cut(0, 0, 0, 0) }], { duration: GROW, easing: EASE, fill: 'forwards' });
  const hold = play(stage, [old, { ...now, '--paper': old['--paper'] }], { duration: GROW, easing: 'linear' }), done = () => { sheet.remove(); was.remove(); }; grow.onfinish = grow.oncancel = done;
  const words = ['question', 'src'].map((id) => play(document.getElementById(id), [{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: GROW * .8, fill: 'backwards', easing: 'ease-out' }));
  // 누워 있던 카드가 아래쪽을 딛고 일어선다
  going = [grow, hold, ...words, ...figs.map((f, i) => play(f, [{ opacity: 0, transform: 'perspective(1100px) rotateX(-86deg)' }, { opacity: 1, offset: .12 }, { opacity: 1, transform: 'perspective(1100px) rotateX(9deg)', offset: .62, easing: 'ease-in-out' }, { opacity: 1, transform: 'perspective(1100px) rotateX(-3deg)', offset: .82, easing: 'ease-in-out' }, { opacity: 1, transform: 'none' }], { duration: 760, delay: GROW - 110 + i * 80, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'backwards' }))];
  const mine = going; mine.forEach((a) => a?.pause()); requestAnimationFrame(() => requestAnimationFrame(() => { if (mine === going) mine.forEach((a) => a?.play()); })); // 카드 다섯 장을 다 그린 다음 화면부터 움직여야 느린 폰에서도 끊기지 않는다
}

// 가로로 놓인 장을 끌어 순서를 바꾼다. 손가락으로는 잠깐 누르고 있으면 들린다(그냥 밀면 목록이 넘어간다)
export function sortRow(box, drop) {
  let skip = false, held = false;
  box.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button'); if (!b || e.button || held) return; const rows = [...box.children].filter((x) => !x.matches('.ghost')), i = rows.indexOf(b); if (i < 0 || rows.length < 2) return;
    const at = rows.map((r) => ({ x: r.offsetLeft + r.offsetWidth / 2, w: r.offsetWidth })), step = b.offsetWidth + 8, x0 = e.clientX, touch = e.pointerType === 'touch'; let to = i, timer;
    const lift = () => { held = true; box.classList.add('sorting'); b.classList.add('held'); go({ clientX: x0 }); };
    const go = (m) => {
      const dx = m.clientX - x0; if (!held) { if (touch ? Math.abs(dx) > 8 : Math.abs(dx) < 6) return void (touch && stop({ type: 'pointercancel' })); if (touch) return; lift(); }
      const x = at[i].x + dx, half = at[i].w / 2; to = i; for (let k = i + 1; k < rows.length && x + half > at[k].x; k++) to = k; for (let k = i - 1; k >= 0 && x - half < at[k].x; k--) to = k;
      rows.forEach((r, k) => { r.style.transform = k === i ? `translate(${dx}px,-4px) scale(1.06)` : k > i && k <= to ? `translateX(${-step}px)` : k < i && k >= to ? `translateX(${step}px)` : ''; });
    };
    const stop = (u) => {
      clearTimeout(timer); b.removeEventListener('pointermove', go); b.removeEventListener('pointerup', stop); b.removeEventListener('pointercancel', stop); if (!held) return;
      held = false; box.classList.remove('sorting'); skip = true; setTimeout(() => (skip = false), 50); drop(i, u.type === 'pointerup' ? to : i); // 끌고 나서 이어지는 클릭은 무시한다
    };
    b.setPointerCapture(e.pointerId); b.addEventListener('pointermove', go); b.addEventListener('pointerup', stop); b.addEventListener('pointercancel', stop); if (touch) timer = setTimeout(lift, 280);
  });
  box.addEventListener('click', (e) => { if (skip) { e.preventDefault(); e.stopPropagation(); } }, true);
  box.addEventListener('touchmove', (e) => { if (held) e.preventDefault(); }, { passive: false }); box.addEventListener('contextmenu', (e) => { if (held) e.preventDefault(); });
}

// 지운 뒤 6초 동안 되돌릴 수 있다. 마우스를 올려 두면 사라지지 않는다
let gone;
export const hush = () => { clearTimeout(gone); document.getElementById('toast')?.classList.remove('on'); }; // 다른 것을 고치면 되돌리기 안내를 거둔다
export function toast(text, undo) {
  let t = document.getElementById('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.role = 'status'; t.addEventListener('focusin', () => clearTimeout(gone)); t.addEventListener('focusout', () => { clearTimeout(gone); gone = setTimeout(hush, 6000); }); }
  const host = document.querySelector('dialog[open]') || document.body; if (t.parentNode !== host) host.append(t); // 편집기가 열려 있으면 그 안에 띄워야 보이고 눌린다
  const b = document.createElement('button'), s = document.createElement('span'), wait = () => { clearTimeout(gone); gone = setTimeout(hush, 6000); };
  s.textContent = text; b.type = 'button'; b.textContent = '되돌리기'; b.onclick = () => { hush(); undo(); }; t.replaceChildren(s, b); t.onpointerenter = () => clearTimeout(gone); t.onpointerleave = wait; void t.offsetWidth; const r = document.getElementById('shelf')?.getBoundingClientRect(); t.style.bottom = host === document.body && r && r.top > 160 && r.top < innerHeight && r.bottom > innerHeight - 90 ? `${innerHeight - r.top + 8}px` : ''; t.classList.add('on'); wait(); // 소재 줄의 버튼을 가리지 않게 그 위에 띄운다
}

// 누르면 버튼이 줄었다가 튕기며 돌아온다. 톡 치는 짧은 터치도 눌린 것이 보이게 잠깐은 눌린 채로 둔다. 화면을 밀려고 댄 손가락에는 반응하지 않는다
const TAP = 'button,.btn,.file,.seg span,summary,a[data-slug]';
addEventListener('pointerdown', (e) => {
  const h = e.button ? null : e.target.closest?.(TAP), b = h?.matches('a[data-slug]') ? h.querySelector('.go') : h; if (!b || b.disabled || b.matches('.grab')) return;
  const r = b.getBoundingClientRect(); b.style.setProperty('--mx', `${e.clientX - r.left}px`); b.style.setProperty('--my', `${e.clientY - r.top}px`);
  let at = 0, wait = 0; const down = () => { at ||= performance.now(); b.classList.add('press'); };
  const up = (u) => { removeEventListener('pointerup', up); removeEventListener('pointercancel', up); clearTimeout(wait); if (u.type === 'pointerup') down(); if (at) setTimeout(() => b.classList.remove('press'), Math.max(0, 150 - (performance.now() - at))); };
  if (e.pointerType === 'mouse') down(); else wait = setTimeout(down, 40); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}, { passive: true });

// 버튼 글자가 새 글자로 부드럽게 바뀐다. ok면 체크 표시가 그려진다. 돌려주는 약속은 바뀐 것을 볼 만큼 지나면 끝난다
export function morph(b, text, ok = false) {
  if (!b) return Promise.resolve(); const a = document.createElement('span'), c = document.createElement('span'); a.className = c.className = 'word'; b.querySelectorAll('.word:not(:last-child)').forEach((x) => x.remove()); a.textContent = b.textContent; a.ariaHidden = 'true';
  c.textContent = text; if (ok) c.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 7.5 5.6 11 12 3.5" pathLength="1"/></svg>');
  b.style.width = getComputedStyle(b).width; b.style.paddingInline = '0'; // 글자가 길어져도 버튼 크기는 그대로 둔다. 옆 글자가 밀리지 않는다
  b.replaceChildren(a, c); b.classList.toggle('ok', ok); const out = play(a, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-75%) scale(.85)' }], { duration: 260, fill: 'forwards' });
  if (out) out.onfinish = () => a.remove(); else a.remove();
  play(c, [{ opacity: 0, transform: 'translateY(75%) scale(.85)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 80, fill: 'backwards' }); const p = c.querySelector('path'); if (p) play(p, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 300, delay: 260, fill: 'backwards', easing: 'ease-out' });
  return new Promise((r) => setTimeout(r, 760));
}

// 접는 칸은 스르르 열리고 닫힌다. 도중에 다시 누르면 그 자리에서 되돌아간다
// 긴 목록은 화면에 보이는 만큼만 움직인다. 전체 길이로 움직이면 눈앞에서는 순식간에 지나가 딱딱해 보인다
const folds = new WeakMap(), SOFT = 'cubic-bezier(.32,.72,0,1)';
export function fold(d, open) {
  const was = folds.get(d), now = d.getBoundingClientRect(), kids = [...d.children].filter((x) => x.tagName !== 'SUMMARY' && !x.hidden), dim = was && kids[0] ? +getComputedStyle(kids[0]).opacity : open ? 0 : 1, y = scrollY;
  was?.stop(); d.open = false; const low = d.offsetHeight; d.open = true; const cap = Math.max(low, Math.min(d.offsetHeight, innerHeight - now.top + 40)); if (scrollY !== y) scrollTo({ top: y, behavior: 'instant' }); // 높이를 재는 동안 화면이 밀리지 않게 한다
  const from = was ? now.height : open ? low : cap, to = open ? cap : low, duration = Math.min(520, 280 + Math.abs(to - from) * .4);
  d.classList.add('folding'); d.classList.toggle('shut', !open);
  const run = d.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration, easing: SOFT, fill: 'both' }), soft = kids.map((k) => k.animate([{ opacity: dim, transform: `translateY(${(1 - dim) * -14}px)` }, { opacity: open ? 1 : 0, transform: open ? 'none' : 'translateY(-14px)' }], { duration: open ? duration : duration * .7, easing: open ? 'ease-out' : 'ease-in', fill: 'both' }));
  const stop = () => { run.onfinish = null; run.cancel(); soft.forEach((x) => x.cancel()); d.classList.remove('folding', 'shut'); folds.delete(d); };
  run.onfinish = () => { stop(); if (!open) d.open = false; }; folds.set(d, { open, stop });
}
globalThis.document?.addEventListener('click', (e) => { const s = e.target.closest?.('summary'), d = s?.parentElement; if (calm.matches || e.defaultPrevented || d?.tagName !== 'DETAILS') return; e.preventDefault(); fold(d, folds.has(d) ? !folds.get(d).open : !d.open); });

// 마우스를 쓸 때만: 큰 버튼은 마우스 쪽으로 살짝 끌려오고, 마우스를 올린 자리는 은은하게 밝아진다
const PULL = '#now .go,#news .go,#save,#both,#connect,#pcMake,#addTime,#edSave', GLOW = 'button,.btn,.file,.go', NEAR = 22; let pulled = new Set(), ask;
addEventListener('pointermove', (e) => {
  if (!mouse.matches || calm.matches || e.pointerType !== 'mouse' || ask) return;
  ask = requestAnimationFrame(() => {
    ask = 0; for (let g = e.target.closest?.(GLOW); g; g = g.parentElement?.closest(GLOW)) { const r = g.getBoundingClientRect(); g.style.setProperty('--mx', `${e.clientX - r.left}px`); g.style.setProperty('--my', `${e.clientY - r.top}px`); }
    const now = new Set(), top = document.querySelector('dialog[open]');
    for (const b of document.querySelectorAll(PULL)) {
      if (b.disabled || (top && !top.contains(b))) continue; const r = b.getBoundingClientRect(); if (!r.width) continue; const [ox, oy] = (b.style.translate || '0 0').split(' ').map((v) => parseFloat(v) || 0), x = e.clientX - (r.left + r.width / 2 - ox), y = e.clientY - (r.top + r.height / 2 - oy);
      if (Math.abs(x) < r.width / 2 + NEAR && Math.abs(y) < r.height / 2 + NEAR) { const lim = (v) => Math.max(-7, Math.min(7, v)); b.style.translate = `${lim(x * .16).toFixed(1)}px ${lim(y * .24).toFixed(1)}px`; now.add(b); }
    }
    for (const b of pulled) if (!now.has(b)) b.style.translate = ''; pulled = now;
  });
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { for (const b of pulled) b.style.translate = ''; pulled = new Set(); });
