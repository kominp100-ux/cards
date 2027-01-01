// 소재 줄은 컨베이어 벨트처럼 천천히 돈다. 맨 앞 칸이 다 지나가면 맨 뒤로 보내므로 끝이 없다
// 보이는 차례(ring)는 CSS order로만 바꾸고 문서의 순서는 건드리지 않는다. 움직이는 일은 브라우저의 animate에 맡겨, 카드를 그리는 동안에도 끊기지 않는다
// 마우스를 올리거나, 손가락을 대거나, 키보드로 들어오면 멈추고 잠시 뒤에 다시 돈다. "동작 줄이기"를 켰으면 돌지 않고 버튼으로만 넘어간다
const calm = matchMedia('(prefers-reduced-motion: reduce)'), LAP = 13, SLOW = 700, STOP = 420; // 한 칸이 지나가는 시간(초), 출발과 멈춤에 걸리는 시간(ms)
const gap = new Map(); // 빠진 칸이 어느 칸 뒤에 있었는지
let rail, band, ring = [], added = [], ride = null, rest, quiet, over = false, touch = false, seen = true, feed = () => 0;
const slugOf = (e) => e.querySelector('[data-slug]')?.dataset.slug, cells = () => [...band.querySelectorAll('.lead,li')].filter((e) => !e.matches('.ghost')), cell = (k) => cells().find((e) => slugOf(e) === k);
const wide = () => { const c = cells()[0]; return c ? c.offsetWidth + 2 * parseFloat(getComputedStyle(c).marginLeft) : 0; }, room = () => ring.length * wide() - rail.clientWidth; // 사이를 띈 만큼까지 더한 한 칸의 너비, 화면에 못 들어온 너비
const put = () => { const on = new Map(cells().map((e) => [slugOf(e), e])); ring.forEach((k, i) => { const e = on.get(k); if (e) e.style.order = i; }); };
// 앞의 k칸을 뒤로 보내고 그만큼 되감는다. 보이는 모습은 그대로다
const turn = (k) => { const n = ring.length, to = rail.scrollLeft - k * wide(); if (!k || !n || to < 0 || to > room() + 1) return; const m = ((k % n) + n) % n; ring = [...ring.slice(m), ...ring.slice(0, m)]; put(); rail.scrollLeft = to; };
// 손으로 넘기기 좋게 양쪽에 칸이 고르게 남도록 돌려 놓는다. 어느 쪽으로든 계속 넘길 수 있다
const even = () => { const w = wide(), r = room(); if (w && r >= w && !band.matches('.sorting')) turn(Math.round((rail.scrollLeft - r / 2) / w)); };
const gone = () => -new DOMMatrix(getComputedStyle(band).transform).m41;

// 소재가 바뀐 뒤에 부른다. 있던 칸은 제자리에 두고, 새 칸은 지금 보이는 칸 바로 뒤에 이어 붙인다
export function lay() {
  const on = cells().map(slugOf), end = Math.ceil((rail.scrollLeft + rail.clientWidth) / (wide() || 1)), had = ring.filter((k) => on.includes(k)), at = ring.slice(0, end).filter((k) => on.includes(k)).length;
  ring.forEach((k, i) => on.includes(k) || gap.set(k, i ? ring[i - 1] : ''));
  added = on.filter((k) => !had.includes(k)); const home = added.filter((k) => gap.get(k) === '' || had.includes(gap.get(k))); ring = had.length ? had.toSpliced(at, 0, ...added.filter((k) => !home.includes(k))) : on; // 뺐다가 되돌린 칸은 원래 있던 칸 옆으로 간다
  if (had.length) for (const k of home) ring.splice(ring.indexOf(gap.get(k)) + 1, 0, k); for (const k of added) gap.delete(k); put();
}
// 그 자리에 바로 세운다. 칸을 옮기거나 지우기 전에 부른다
export function hold() { if (!ride) return; const x = gone(); ride.onfinish = null; ride.cancel(); ride = null; rail.scrollLeft += x; }
export function wake(ms = 2500) { clearTimeout(rest); if (band && !calm.matches) rest = setTimeout(go, ms); }
// 처음부터 다시 놓는다
export function fresh() { hold(); ring = []; rail.scrollLeft = 0; }

const busy = () => over || touch || !seen || document.hidden || band.matches('.sorting') || band.matches(':has(:focus-visible)') || rail.querySelector('.go.ok') || document.querySelector('dialog[open]');
function go() {
  if (ride || calm.matches) return; if (busy()) return wake(900);
  if (room() < wide() + 12) { if (feed(true)) wake(900); return; } // 한 바퀴 돌 만큼 칸이 없으면 새 소재로 채운다
  leg(true);
}
// 맨 앞 칸이 나갈 때까지 한 번 움직인다
function leg(soft) {
  const w = wide(), v = w / LAP; turn(Math.floor(rail.scrollLeft / w)); const far = w - rail.scrollLeft, d = (v * SLOW) / 2000; soft &&= far > d + 4; const ms = soft ? SLOW + ((far - d) / v) * 1000 : (far / v) * 1000, at = (x) => `translateX(${-x}px)`, last = ride;
  ride = band.animate(soft ? [{ transform: at(0), easing: 'cubic-bezier(.3,0,.7,.4)' }, { transform: at(d), offset: SLOW / ms, easing: 'linear' }, { transform: at(far) }] : [{ transform: at(0) }, { transform: at(far) }], { duration: ms, fill: 'forwards' }); last?.cancel();
  ride.onfinish = () => { if (busy() || room() < w + 12) { hold(); return wake(900); } ring = [...ring.slice(1), ring[0]]; put(); rail.scrollLeft = 0; leg(false); };
}
// 마우스를 올리면 스르르 멈춘다
function halt() {
  if (!ride) return; const x = gone(), d = ((wide() / LAP) * STOP) / 2000, last = ride; last.onfinish = null;
  ride = band.animate([{ transform: `translateX(${-x}px)` }, { transform: `translateX(${-x - d}px)` }], { duration: STOP, easing: 'cubic-bezier(.3,.6,.6,1)', fill: 'forwards' }); last.cancel(); ride.onfinish = () => { hold(); even(); };
}

// 버튼으로 넘기는 동안에는 자리를 다시 맞추지 않는다. 새 사진을 읽느라 잠깐 멈춘 것을 다 넘어간 것으로 알면 그 자리에서 멎어 버린다
let aim = -1, late = 0;
const slide = (left) => { aim = Math.max(0, Math.min(left, room())); late = performance.now() + 2000; rail.scrollTo({ left: aim, behavior: calm.matches ? 'instant' : 'smooth' }); };
const settle = () => { if (ride || touch) return; if (aim >= 0 && Math.abs(rail.scrollLeft - aim) > 2 && performance.now() < late) { quiet = setTimeout(settle, 180); return; } aim = -1; even(); };
// 다음: 새 소재 5개를 받아 그리로 넘어간다. 다 봤으면 한 화면 넘긴다. 이전: 한 화면 되돌아간다
function forward() { hold(); turn(Math.floor(rail.scrollLeft / (wide() || 1))); added = []; const n = feed(false), i = ring.indexOf(added[0]), w = wide(); slide((n && i >= 0 ? i : Math.round(rail.scrollLeft / w) + Math.max(1, Math.floor(rail.clientWidth / w))) * w); wake(); }
function back() { hold(); const w = wide(), p = Math.max(1, Math.floor(rail.clientWidth / w)), k = Math.min(p, Math.floor((room() - rail.scrollLeft) / w)); if (k > 0) turn(-k); slide((Math.ceil(rail.scrollLeft / w - .02) - p) * w); wake(); }

// more(몰래)는 새 소재를 더하고 그 개수를 돌려준다
export function startBelt(box, inner, prev, next) {
  rail = box; band = inner; lay(); next.onclick = forward; prev.onclick = back; const on = (t, f) => rail.addEventListener(t, f, { passive: true });
  on('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const was = over; over = !e.target.closest('.nudge'); if (over && !was) halt(); if (!over && was) wake(600); }); // 화살표 위에서는 멈추지 않는다
  on('pointerleave', () => { over = false; wake(600); });
  on('touchstart', () => { touch = true; aim = -1; hold(); even(); }); for (const t of ['touchend', 'touchcancel']) on(t, () => { touch = false; wake(); }); on('wheel', () => { aim = -1; if (ride) { hold(); even(); } wake(); });
  on('scroll', () => { if (ride) return; wake(); clearTimeout(quiet); quiet = setTimeout(settle, 180); });
  on('focusin', (e) => { if (!ride || !band.contains(e.target) || !e.target.matches(':focus-visible')) return; hold(); e.target.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }); on('focusout', () => wake(900));
  document.addEventListener('visibilitychange', () => (document.hidden ? hold() : wake(900))); calm.addEventListener('change', () => (hold(), wake()));
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(900); else hold(); }).observe(rail); let size = rail.clientWidth; new ResizeObserver(() => { if (size === rail.clientWidth) return; size = rail.clientWidth; hold(); wake(900); }).observe(rail);
}
export const feeder = (f) => { feed = f; wake(1400); };

// 칸을 끌어 옮기면 다른 칸이 미리 비켜 준다. 끝까지 끌면 줄이 따라 넘어간다. 손잡이에서 화살표를 눌러도 옮겨진다
export function sortable(drop) {
  const send = (i, to) => { const l = [...ring], [x] = l.splice(i, 1); l.splice(to, 0, x); ring = l; drop(l); wake(); };
  band.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('.grab'); if (!h || e.button) return; e.preventDefault(); hold(); h.focus({ preventScroll: true });
    const rows = ring.map(cell), i = rows.indexOf(h.closest('.lead,li')), at = rows.map((r) => r.offsetLeft + r.offsetWidth / 2), step = wide(), max = room(), x0 = e.clientX + rail.scrollLeft; let to = i, cx = e.clientX, run = 0;
    h.setPointerCapture(e.pointerId); band.classList.add('sorting'); rows[i].classList.add('held');
    const place = () => {
      const dx = cx + rail.scrollLeft - x0, x = at[i] + dx, half = step / 2; to = i; for (let k = i + 1; k < rows.length && x + half > at[k]; k++) to = k; for (let k = i - 1; k >= 0 && x - half < at[k]; k--) to = k; // 끄는 칸의 앞쪽 끝이 다른 칸의 가운데에 닿으면 비켜 준다
      rows.forEach((r, k) => { r.style.transform = k === i ? `translateX(${dx}px) scale(1.02)` : k > i && k <= to ? `translateX(${-step}px)` : k < i && k >= to ? `translateX(${step}px)` : ''; });
    };
    const edge = () => { const r = rail.getBoundingClientRect(), v = cx < r.left + 48 ? -9 : cx > r.right - 48 ? 9 : 0, was = rail.scrollLeft; run = 0; if (!v) return; rail.scrollLeft = Math.min(was + v, max); if (Math.abs(rail.scrollLeft - was) < 1) return; place(); run = requestAnimationFrame(edge); };
    const go = (m) => { cx = m.clientX; place(); run ||= requestAnimationFrame(edge); };
    const stop = (u) => { cancelAnimationFrame(run); h.removeEventListener('pointermove', go); h.removeEventListener('pointerup', stop); h.removeEventListener('pointercancel', stop); band.classList.remove('sorting'); send(i, u.type === 'pointerup' ? to : i); };
    h.addEventListener('pointermove', go); h.addEventListener('pointerup', stop); h.addEventListener('pointercancel', stop);
  });
  band.addEventListener('keydown', (e) => {
    const h = e.target.closest('.grab'), d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (!h || !d) return; e.preventDefault(); hold();
    const k = slugOf(h.closest('.lead,li')), i = ring.indexOf(k), to = i + d; if (to < 0 || to >= ring.length) return; send(i, to); cell(k)?.querySelector('.grab')?.focus();
  });
}
