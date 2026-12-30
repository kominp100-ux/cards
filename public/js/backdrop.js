// 내가 만든 배경 그림으로 템플릿 만들기: 배경의 빈 곳을 찾아 제목, 그림, 글 칸을 놓는다.
// AI를 쓰지 않고, 배경은 이 브라우저 밖으로 나가지 않는다. 놓은 칸은 편집기에서 옮긴다.
import { W, H } from './render.js';
import { inkSet } from './templates.js'; import { eun } from './notice.js';
const w = 216, h = 270, K = W / w, C = 6, CX = w / C, CY = h / C, MAX = 5; // 5분의 1로 줄여 6픽셀 칸으로 본다
const uid = () => Math.random().toString(36).slice(2, 9), hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
const lin = (v) => ((v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), lum = (c) => .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]);
const ratio = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), sat = (c) => Math.max(...c) - Math.min(...c);
const DARK = [26, 29, 28], LIGHT = [255, 255, 255];

// 배경 하나를 읽는다. room: 글을 놓을 빈 네모, ink: 거기서 잘 보이는 글자색, plate: 빈 곳이 없을 때 깔 판의 색
export function readBackdrop(source) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(source, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, at = (x, y) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2]]; }, cells = [];
  for (let cy = 0; cy < CY; cy++) for (let cx = 0; cx < CX; cx++) {
    const px = []; for (let y = cy * C; y < cy * C + C; y++) for (let x = cx * C; x < cx * C + C; x++) px.push(at(x, y));
    const m = [0, 1, 2].map((k) => px.reduce((s, c) => s + c[k], 0) / px.length); cells.push({ m, calm: px.filter((c) => far(c, m) > 20).length <= 1 });
  }
  // 고른 칸만으로 된 가장 큰 네모. 색이 크게 바뀌는 곳은 넘지 않는다
  const step = (a, b) => far(a.m, b.m) < 26, up = new Array(CX).fill(0); let best = { n: 0 };
  for (let y = 0; y < CY; y++) {
    for (let x = 0; x < CX; x++) { const c = cells[y * CX + x]; up[x] = !c.calm ? 0 : y && up[x] && step(c, cells[(y - 1) * CX + x]) ? up[x] + 1 : 1; }
    for (let x = 0; x < CX; x++) for (let r = x, low = CY; r < CX && up[r]; r++) {
      if (r > x && !step(cells[y * CX + r], cells[y * CX + r - 1])) break; low = Math.min(low, up[r]); const bw = r - x + 1, n = bw * low;
      if (n > best.n && bw >= CX * .42 && low >= CY * .2) best = { n, x, y: y - low + 1, w: bw, h: low };
    }
  }
  const found = best.n && { x: best.x * C * K, y: best.y * C * K, w: best.w * C * K, h: best.h * C * K }, open = found && found.h >= 700;
  // 빈 곳이 넉넉하면 다섯 장 모두 거기에 쓴다. 사진처럼 복잡한 배경이면 표지는 작은 판, 안쪽 장은 넓은 판을 깐다
  const spot = (box, open) => {
    const under = cells.filter((_, i) => { const x = (i % CX) * C * K, y = ((i / CX) | 0) * C * K; return x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h; }), ls = under.map((c) => lum(c.m)).sort((a, b) => a - b), lo = ls[Math.floor(ls.length * .03)], hi = ls[Math.ceil(ls.length * .97) - 1];
    const worst = (c) => Math.min(ratio(lum(c), lo), ratio(lum(c), hi)), ink = worst(DARK) >= worst(LIGHT) ? DARK : LIGHT, plate = open && worst(ink) >= 3.6 ? null : lo + hi < .36 ? DARK : LIGHT, text = plate ? (plate === DARK ? LIGHT : DARK) : ink;
    // 강조색: 배경에서 눈에 띄면서 글자 바탕과도 구별되는 색
    const base = plate ? lum(plate) : ls[ls.length >> 1], sum = new Map(); for (const c of cells) if (sat(c.m) > 70 && ratio(lum(c.m), base) > 2.6) { const k = c.m.map((v) => v >> 5).join(), v = sum.get(k) || { n: 0, m: c.m }; v.n++; sum.set(k, v); }
    const pop = [...sum.values()].filter((v) => v.n > 3).sort((a, b) => b.n * sat(b.m) - a.n * sat(a.m))[0]?.m, mean = [0, 1, 2].map((k) => cells.reduce((s, c) => s + c.m[k], 0) / cells.length);
    // 카드 끝까지 빈 곳이면 끝에서 띄우고, 틀 안이면 틀에서 조금 띄운다
    const L = Math.max(box.x + 34, 80), T = Math.max(box.y + 34, 84), R = Math.min(box.x + box.w - 34, W - 80), B = Math.min(box.y + box.h - 26, H - 40);
    return { plate: plate && hex(plate), room: { x: Math.round(L), y: Math.round(T), w: Math.round(R - L), h: Math.round(B - T) }, ink: hex(text), accent: pop ? hex(pop) : null, bg: hex(mean) };
  };
  if (open) { const a = spot(found, true); return { ...a, open: true, cover: a }; }
  return { ...spot({ x: 60, y: 60, w: W - 120, h: H - 120 }, false), open: false, cover: spot(found && found.h >= 440 ? { ...found, h: Math.min(found.h, 560) } : { x: 60, y: 760, w: W - 120, h: 530 }, !!found && found.h >= 440) };
}

const T = (str, x, y, ww, hh, size, fill, o = {}) => ({ t: 'text', str, x: Math.round(x), y: Math.round(y), w: Math.round(ww), h: Math.round(hh), size: Math.max(22, Math.round(size)), fill, weight: 700, ...o });
// 장마다 빈 네모(room) 안에 칸을 놓는다. 좁거나 낮으면 글자와 칸을 함께 줄이고, 들어가지 않는 칸은 뺀다
function layout(n, a) {
  if (!n) a = a.cover; const { x, y, w: ww, h: hh } = a.room, ink = a.ink, set = inkSet(ink), k = Math.min(1, ww / 920), els = [], foot = 46, bottom = y + hh - foot, gap = 28 * k + 8, bar = a.accent ? '$a' : ink;
  const title = (s) => { const th = Math.round(84 * k + 16); els.push(T(s, x, y, ww, th, 68 * k, ink, { weight: 900, valign: 'middle', lh: 1.15 })); return y + th + gap; };
  if (n === 0) {
    let at = y; const tall = hh > 760, th = Math.min(tall ? 300 : hh * .5, 300 * k + 20); if (hh > 420) { els.push(T('{question}', x, at, ww, 54, 38 * k, set.soft, { weight: 600 })); at += 54 + gap * .5; }
    els.push(T('{title}', x, at, ww, th, 108 * k, ink, { weight: 900, lh: 1.16 })); at += th + gap * .5; els.push(T('{sub}', x, at, ww, 58, 42 * k, set.soft, { weight: 600 })); at += 58 + gap;
    if (bottom - at > 260) els.push({ t: 'image', x, y: Math.round(at), w: ww, h: Math.round(bottom - at - 20), r: 24 });
  } else if (n === 1) { const at = title('AI가 가장 먼저 꼽은 이름'); els.push({ t: 'votes', x, y: at, w: ww, h: bottom - at - 16, flat: true, ...set }); }
  else if (n === 2) { const at = title('최근 4주, 가장 자주 나온 이름'), more = bottom - at > 520; els.push({ t: 'bars', x, y: at, w: ww, h: bottom - at - (more ? 80 : 16), bar, ...set }); if (more) els.push(T('답변 {total}개 가운데 이름이 나온 횟수', x, bottom - 62, ww, 44, 30 * k, set.soft, { weight: 500 })); }
  else if (n === 3) { let at = title('{quoteAi}의 답변'); if (bottom - at > 720) { els.push({ t: 'image', x, y: at, w: ww, h: 320, r: 24, pic: 2 }); at += 320 + gap; } els.push(T('{quote}', x, at, ww, bottom - at - 16, 52 * k, ink, { weight: 600, lh: 1.5, valign: 'middle' })); }
  else { let at = title('여러분의 첫 번째 답은?'); const pic = bottom - at > 760, ch = pic ? 480 : bottom - at - 20; els.push({ t: 'choices', x, y: at, w: ww, h: ch, ...set }); at += ch + gap; if (pic) els.push({ t: 'image', x, y: at, w: ww, h: bottom - at - 20, r: 24, pic: 3 }); }
  els.push(T('출처: GenRank.com, {week}{ailabel}', x, y + hh - 36, ww - 120, 36, 24, ink, { weight: 500 }), T('{page}/{pages}', x + ww - 110, y + hh - 42, 110, 42, 32, ink, { weight: 800, align: 'right' }));
  const under = a.plate ? [{ t: 'box', x: x - 34, y: y - 34, w: ww + 68, h: hh + 60, r: 32, fill: a.plate }] : [];
  return [...under, ...els].map((e) => ({ ...e, y: Math.round(e.y), h: Math.round(e.h), id: uid() }));
}
// 배경이 한 장이면 모든 장에, 다섯 장이면 한 장씩, 그 사이면 마지막 배경을 남은 장에 쓴다
export async function fromBackdrops(files) {
  const list = [...files].sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true })), read = [];
  for (const f of list.slice(0, MAX)) {
    let b; try { b = await createImageBitmap(f); } catch { throw new Error(`"${f.name}"${eun(f.name)} 열 수 없는 그림입니다. PNG나 JPG 그림을 올려 주세요.`); }
    if (b.width < 400 || b.height < 400) throw new Error(`"${f.name}"${eun(f.name)} 너무 작은 그림입니다. 1080×1350 크기가 딱 맞습니다.`);
    const c = document.createElement('canvas'), k = Math.max(W / b.width, H / b.height); c.width = W; c.height = H; c.getContext('2d').drawImage(b, (W - b.width * k) / 2, (H - b.height * k) / 2, b.width * k, b.height * k);
    read.push({ ...readBackdrop(c), bgImg: c.toDataURL('image/webp', .92) });
  }
  const pages = Array.from({ length: MAX }, (_, i) => { const a = read[Math.min(i, read.length - 1)]; return { bg: a.bg, bgImg: a.bgImg, els: layout(i, a) }; });
  return { tpl: { id: 'my-' + uid(), name: '내 배경 템플릿', accent: read.find((a) => a.accent)?.accent || '#D7263D', custom: true, pages }, used: read.length, extra: Math.max(0, list.length - MAX), read };
}
