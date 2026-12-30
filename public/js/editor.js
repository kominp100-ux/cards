// 템플릿 편집기: 칸을 끌어서 놓고, 장마다 배경을 정한다. AI를 쓰지 않는다.
import { renderPage, loadBg, letters, W, H } from './render.js';
import { SAY, sayOf } from './story.js';
import { SLOTS, newSlot, newPage, copyPage, slotName, isSource, inkSet } from './templates.js';
import { grow, move, enter, glide, sortRow, toast, hush } from './motion.js';
const $ = (id) => document.getElementById(id), box = $('editor');
let T, pg, sel, data, undo, first, finish, raf, back, shown;
let keys = new WeakMap(), nth = 0; const keyOf = (p) => keys.get(p) ?? (keys.set(p, `p${++nth}`), keys.get(p)); // 장마다 이름을 붙여 두면 순서가 바뀌어도 같은 장이 움직인다
const page = () => T.pages[pg], el = () => page().els.find((e) => e.id === sel);
const real = (c) => (c === '$a' ? T.accent : c), hex = (c) => { c = real(c) || ''; if (/^#/.test(c)) return c.slice(0, 7); const m = c.match(/\d+/g); return m ? '#' + m.slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join('') : '#000000'; };
const snap = () => { hush(); undo.push({ s: JSON.stringify([T, pg]), k: T.pages.map(keyOf) }); if (undo.length > 40) undo.shift(); $('edUndo').disabled = false; };
const node = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

export function openEditor(tpl, getData) {
  T = structuredClone(tpl); pg = 0; sel = null; data = getData; undo = []; shown = null; first = JSON.stringify(T);
  $('edName').value = T.name; $('edUndo').disabled = true; const from = document.activeElement?.closest('button,label'); box.showModal(); full(); back = grow(box, from); // 누른 버튼 자리에서 커진다
  addEventListener('beforeunload', stay);
  return new Promise((r) => (finish = r));
}
const stay = (e) => { if (JSON.stringify({ ...T, name: $('edName').value.trim() || T.name }) !== first) e.preventDefault(); }; // 저장하지 않고 창을 닫으려 하면 브라우저가 한 번 묻는다
const close = (v) => { if (!finish) return; removeEventListener('beforeunload', stay); const f = finish; finish = null; hush(); f(v); back(() => box.close()); };
const tryClose = () => { T.name = $('edName').value.trim() || T.name; if (JSON.stringify(T) === first || confirm('저장하지 않고 나갈까요? 바꾼 내용이 사라집니다.')) close(null); };

function paint() { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (!finish) return; renderPage($('edCanvas'), T, T.accent, pg, data()); const c = $('edPages').children[pg]?.querySelector('canvas'); if (c) renderPage(c, T, T.accent, pg, data(), .12); letters()?.then((ok) => { if (!ok || !finish) return; [...$('edPages').children].forEach((b, i) => renderPage(b.querySelector('canvas'), T, T.accent, i, data(), .12)); paint(); }); }); } // 새 글자의 글꼴이 오면 다시 그린다
function place(n, e) { n.style.left = e.x / W * 100 + '%'; n.style.top = e.y / H * 100 + '%'; n.style.width = e.w / W * 100 + '%'; n.style.height = e.h / H * 100 + '%'; n.classList.toggle('low', e.y > 60); }
function overlay() {
  $('edOver').replaceChildren(...page().els.map((e) => {
    const n = node('div', { className: 'slot' + (e.id === sel ? ' on' : ''), tabIndex: 0, role: 'button', ariaLabel: slotName(e) }); n.dataset.id = e.id; place(n, e);
    n.append(node('span', { textContent: slotName(e) }), node('i', { className: 'grip' })); return n;
  }));
}
function full() {
  const key = keyOf(page()), was = shown, ring = $('edPages').querySelector('[aria-current]')?.getBoundingClientRect(); shown = { key, pg };
  move(() => (was ? [...$('edPages').children] : []), (b) => b.dataset.k, () => $('edPages').replaceChildren(...T.pages.map((p, i) => { const c = node('canvas'), b = node('button', { type: 'button', ariaLabel: `${i + 1}장 편집` }, c, `${i + 1}`); b.dataset.k = keyOf(p); if (i === pg) b.setAttribute('aria-current', 'true'); b.onclick = () => { pg = i; sel = null; full(); }; renderPage(c, T, T.accent, i, data(), .12); return b; })));
  if (was && was.key !== key) { enter($('edStage'), pg < was.pg ? -1 : 1); glide($('edPages').querySelector('[aria-current]'), ring); } // 다음 장은 오른쪽에서, 앞 장은 왼쪽에서
  $('edSay').value = page().say || ''; $('edSay').options[0].textContent = `자동 (${SAY[sayOf(T.pages, pg)]})`; $('edBg').value = hex(page().bg); $('edImgOff').disabled = !page().bgImg; $('pgDel').disabled = T.pages.length < 2; $('pgAdd').disabled = $('pgCopy').disabled = T.pages.length >= 10; $('pgLeft').disabled = !pg; $('pgRight').disabled = pg === T.pages.length - 1;
  overlay(); props(); paint();
}
function pick(id) { sel = id; for (const n of $('edOver').children) n.classList.toggle('on', n.dataset.id === id); props(); }

// --- 고른 칸의 설정 ---
function props() {
  const e = el(), P = $('edProps'); P.replaceChildren();
  if (!e) return P.append(node('h2', { textContent: '고른 칸' }), node('p', { textContent: '카드에서 칸을 누르면 글자 크기와 색을 바꿀 수 있습니다.' }));
  P.append(node('h2', { textContent: slotName(e) }));
  let fresh = true; const change = (fn) => { if (fresh) { snap(); fresh = false; } fn(); paint(); }, id = (k) => 'p-' + k;
  const field = (k, text, input) => { input.id = id(k); input.addEventListener('change', () => (fresh = true)); const l = node('label', {}, text + ' ', input); l.htmlFor = input.id; return l; };
  const color = (k, text, get, set) => { const i = node('input', { type: 'color', value: hex(get()) }); i.oninput = () => change(() => set(i.value.toUpperCase())); return field(k, text, i); };
  const range = (k, text, min, max, step, get, set) => { const i = node('input', { type: 'range', min, max, step, value: get() }); i.oninput = () => change(() => set(+i.value)); return field(k, text, i); };
  const choose = (name, opts, get, set) => { const g = node('div', { className: 'pick', role: 'group', ariaLabel: name }); for (const [v, t] of opts) { const b = node('button', { type: 'button', textContent: t }); b.setAttribute('aria-pressed', get() === v); b.onclick = () => { const r = g.querySelector('[aria-pressed=true]')?.getBoundingClientRect(); snap(); set(v); paint(); props(); glide([...P.querySelectorAll('.pick')].find((x) => x.ariaLabel === name)?.querySelector('[aria-pressed=true]'), r); }; g.append(b); } return g; };
  if (e.t === 'text') {
    if (slotName(e) === '직접 쓰는 글') { const a = node('textarea', { rows: 2, maxLength: 200, value: e.str }); a.oninput = () => change(() => { e.str = a.value.replace(/GenRank\.com/gi, 'GenRank'); }); P.append(field('str', '내용', a)); }
    P.append(range('size', '글자 크기', 22, 180, 2, () => e.size, (v) => (e.size = v)),
      choose('굵기', [[500, '보통'], [700, '굵게'], [900, '아주 굵게']], () => (e.weight <= 600 ? 500 : e.weight < 850 ? 700 : 900), (v) => (e.weight = v)),
      choose('정렬', [['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']], () => e.align || 'left', (v) => (e.align = v)),
      choose('위아래', [['top', '위'], ['middle', '중간'], ['bottom', '아래']], () => e.valign || 'top', (v) => (e.valign = v)),
      color('fill', '글자색', () => e.fill, (v) => (e.fill = v)), choose('숫자 강조', [[true, '숫자 강조색'], [false, '같은 색']], () => !!e.hi, (v) => (e.hi = v ? '$a' : undefined)));
    if (e.pill) P.append(color('pill', '이름표 색', () => e.pill, (v) => (e.pill = v)));
    if (e.str.includes('{sub}')) P.append(node('p', { textContent: '보조 문장 칸을 여러 개 넣으면 칸마다 다른 문장이 위에서부터 들어갑니다.' }));
  }
  if (e.t === 'points') P.append(range('n', '줄 수', 1, 5, 1, () => e.n, (v) => (e.n = v)), range('size', '글자 크기', 22, 80, 2, () => e.size, (v) => (e.size = v)));
  if (e.t === 'dots') P.append(choose('정렬', [['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']], () => e.align || 'left', (v) => (e.align = v)));
  if (e.ink) P.append(color('ink', '글자색', () => e.ink, (v) => { const m = e.t === 'dots' ? { ink: v + '66' } : inkSet(v); for (const k in m) if (e[k]) e[k] = m[k]; }));
  if (e.bar) P.append(color('bar', e.t === 'bars' ? '막대색' : e.t === 'label' ? '맨 아래 줄 색' : '점 색', () => e.bar, (v) => (e.bar = v)));
  if (e.t === 'box' || e.t === 'stamp' || e.t === 'glow') P.append(color('fill', '색', () => e.fill, (v) => (e.fill = v)));
  if (e.t === 'image') P.append(choose('그림 번호', [[1, '그림 1'], [2, '그림 2'], [3, '그림 3'], [4, '그림 4']], () => e.pic || 1, (v) => (e.pic = v)), node('p', { textContent: '번호가 다르면 로컬 AI가 서로 다른 그림을 그립니다. 그림이 한 장뿐이면 다르게 잘라 보여줍니다.' }), range('shade', '어둡게', 0, .85, .05, () => e.shade || 0, (v) => (e.shade = v)), range('blur', '흐리게', 0, 30, 1, () => e.blur || 0, (v) => (e.blur = v)));
  const act = (t, fn, off) => { const b = node('button', { type: 'button', textContent: t, disabled: !!off }); b.onclick = () => { snap(); fn(); full(); }; return b; }, L = page().els, at = L.indexOf(e);
  const row = node('div', { className: 'pick' }, act('맨 앞으로', () => L.push(L.splice(at, 1)[0]), at === L.length - 1), act('맨 뒤로', () => L.unshift(L.splice(at, 1)[0]), !at));
  if (e.t === 'image') row.append(act('꽉 채우기', () => { Object.assign(e, { x: 0, y: 0, w: W, h: H }); L.unshift(L.splice(at, 1)[0]); }));
  if (!isSource(e)) row.append(act('칸 삭제', remove));
  P.append(row); if (isSource(e)) P.append(node('p', { textContent: '출처는 지울 수 없습니다. 위치와 색은 바꿀 수 있습니다.' }));
}
function remove() { const e = el(); if (!e || isSource(e)) return; page().els = page().els.filter((x) => x !== e); sel = null; toast(`${slotName(e)} 칸을 지웠습니다`, () => $('edUndo').click()); }

// --- 끌어서 옮기기, 크기 바꾸기 ---
const fit = (e) => { e.w = Math.min(Math.max(e.w, 40), W); e.h = Math.min(Math.max(e.h, 10), H); e.x = Math.min(Math.max(e.x, 0), W - e.w); e.y = Math.min(Math.max(e.y, 0), H - e.h); };
$('edOver').onpointerdown = (ev) => {
  const n = ev.target.closest('.slot'); if (!n) return pick(null);
  pick(n.dataset.id); const e = el(), k = W / $('edOver').clientWidth, s = { x: ev.clientX, y: ev.clientY, e: { ...e } }, size = ev.target.className === 'grip'; let moved = false;
  n.setPointerCapture(ev.pointerId);
  n.onpointermove = (m) => {
    const dx = (m.clientX - s.x) * k, dy = (m.clientY - s.y) * k; if (!moved && Math.hypot(dx, dy) < 8) return; if (!moved) { snap(); moved = true; }
    const g = (v) => Math.round(v / 10) * 10;
    if (size) { e.w = Math.min(g(s.e.w + dx), W - e.x); e.h = Math.min(g(s.e.h + dy), H - e.y); } else { e.x = g(s.e.x + dx); e.y = g(s.e.y + dy); if (Math.abs(e.x + e.w / 2 - W / 2) < 14) e.x = (W - e.w) / 2; }
    fit(e); $('edOver').classList.toggle('mid', !size && Math.abs(e.x + e.w / 2 - W / 2) < 1); place(n, e); paint();
  };
  n.onpointerup = n.onpointercancel = () => { n.onpointermove = null; $('edOver').classList.remove('mid'); };
};
$('edOver').addEventListener('focusin', (ev) => { const n = ev.target.closest('.slot'); if (n && n.dataset.id !== sel) pick(n.dataset.id); });
$('edOver').onkeydown = (ev) => {
  const e = el(), d = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[ev.key]; if (!e) return;
  if (d) { ev.preventDefault(); snap(); if (ev.shiftKey) { e.w += d[0]; e.h += d[1]; } else { e.x += d[0]; e.y += d[1]; } fit(e); place(ev.target, e); paint(); }
  if ((ev.key === 'Delete' || ev.key === 'Backspace') && !isSource(e)) { ev.preventDefault(); snap(); remove(); full(); }
};

// --- 버튼 ---
for (const s of SLOTS) { const b = node('button', { type: 'button', textContent: s.name }); b.onclick = () => { if (page().els.length >= 40) return; snap(); const e = newSlot(s.key, hex(page().bg)); if (s.key === 'image') { const used = T.pages.flatMap((p) => p.els.filter((x) => x.t === 'image').map((x) => x.pic || 1)); e.pic = [1, 2, 3, 4].find((k) => !used.includes(k)) || 1; } page().els.push(e); sel = e.id; full(); }; $('edSlots').append(b); }
$('edSay').append(node('option', { value: '' }), ...Object.entries(SAY).map(([value, textContent]) => node('option', { value, textContent }))); $('edSay').onchange = (ev) => { snap(); page().say = ev.target.value || undefined; full(); };
let bgFresh = true; $('edBg').oninput = (ev) => { if (bgFresh) { snap(); bgFresh = false; } page().bg = ev.target.value.toUpperCase(); paint(); }; $('edBg').onchange = () => (bgFresh = true);
$('edImg').onchange = async (ev) => {
  const f = ev.target.files[0]; ev.target.value = ''; if (!f) return; const target = page();
  try { // 1080x1350으로 줄여서 보관한다
    const b = await createImageBitmap(f), c = node('canvas', { width: W, height: H }), k = Math.max(W / b.width, H / b.height); c.getContext('2d').drawImage(b, (W - b.width * k) / 2, (H - b.height * k) / 2, b.width * k, b.height * k);
    const src = c.toDataURL('image/webp', .92); await loadBg(src); if (!finish || !T.pages.includes(target)) return; snap(); target.bgImg = src; full();
  } catch { alert('이 그림은 열 수 없습니다. PNG나 JPG 파일을 올려 주세요.'); }
};
const act = (id, fn) => { $(id).onclick = () => { snap(); fn(); full(); }; };
act('edImgOff', () => (page().bgImg = null)); act('edBgAll', () => { for (const p of T.pages) { p.bg = page().bg; p.bgImg = page().bgImg; } });
act('pgAdd', () => { T.pages.splice(pg + 1, 0, { ...newPage(hex(page().bg)), bgImg: page().bgImg }); pg++; sel = null; }); act('pgCopy', () => { T.pages.splice(pg + 1, 0, copyPage(page())); pg++; sel = null; });
act('pgDel', () => { toast(`${pg + 1}장을 지웠습니다`, () => $('edUndo').click()); T.pages.splice(pg, 1); pg = Math.min(pg, T.pages.length - 1); sel = null; });
const swap = (d) => { [T.pages[pg], T.pages[pg + d]] = [T.pages[pg + d], T.pages[pg]]; pg += d; }; act('pgLeft', () => swap(-1)); act('pgRight', () => swap(1));
sortRow($('edPages'), (i, to) => { if (i !== to) { snap(); T.pages.splice(to, 0, ...T.pages.splice(i, 1)); } if (i !== to || pg !== i) sel = null; pg = to; full(); });
$('edUndo').onclick = async () => { const u = undo.pop(); if (!u) return; hush(); [T, pg] = JSON.parse(u.s); T.pages.forEach((p, i) => keys.set(p, u.k[i])); sel = null; $('edUndo').disabled = !undo.length; await Promise.all(T.pages.map((p) => p.bgImg && loadBg(p.bgImg))); full(); };
$('edCancel').onclick = tryClose; box.oncancel = (e) => { e.preventDefault(); tryClose(); };
$('edSave').onclick = () => { T.name = $('edName').value.trim() || '내 템플릿'; close(T); };
box.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { e.preventDefault(); $('edUndo').click(); } });
