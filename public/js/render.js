import { sayOf, subLines, picksOf } from './story.js';
import { SWAP, choicesOf, kindOf, rootOf, partsOf, hasOf, labelPoints } from './trace.js';
import { iga } from './change.js';
// 템플릿의 칸에 내용을 끼워 넣어 1080×1350 카드로 그린다.
export const W = 1080, H = 1350;
const F = '"Pretendard Variable", Pretendard, "Malgun Gothic", sans-serif';
// 글꼴은 글자별로 나뉜 조각 파일이다(fonts/pretendard.css). 카드에 쓴 글자를 모아 두었다가 그 조각을 받았는지 확인한다
const used = new Set(), FONT = '700 40px "Pretendard Variable"';
function pen(cv) {
  const c = cv.getContext('2d'); if (c.noted) return c; c.noted = true;
  for (const k of ['fillText', 'measureText']) { const real = c[k]; c[k] = (s, ...at) => { for (const x of String(s)) used.add(x); return real.call(c, s, ...at); }; }
  return c;
}
// 방금 그린 글자 가운데 아직 못 받은 조각이 있으면 받는 약속을, 없으면 null을 돌려준다
export function letters() { const t = [...used].join(''); used.clear(); return !t || document.fonts.check(FONT, t) ? null : document.fonts.load(FONT, t).then(() => document.fonts.check(FONT, t), () => false); }
const font = (c, size, weight) => { c.font = `${weight} ${size}px ${F}`; };

function wrap(c, text, w) {
  const out = [];
  for (const para of text.replace(/이번 주/g, '이번\u00a0주').split('\n')) { // "이번 / 주"로 끊기지 않게 한다
    let line = '';
    for (const word of para.split(/[ \t]+/)) {
      const next = line ? line + ' ' + word : word;
      if (c.measureText(next).width <= w) { line = next; continue; }
      if (line) out.push(line); line = word;
      while (c.measureText(line).width > w) { let i = line.length - 1; while (i > 1 && c.measureText(line.slice(0, i)).width > w) i--; out.push(line.slice(0, i)); line = line.slice(i); }
    }
    out.push(line);
  }
  return out;
}
// "5곳", "24번"처럼 단위가 붙은 숫자만 강조색으로 쓴다. 제품 이름 속 숫자는 그대로 둔다.
const NUM = /(?<![A-Za-z0-9.,-])(\d[\d,]*(?:\.\d+)?)(?=\s?(?:곳|번|개|주|위|%|가지|년|월|일|살|명|시간|장|점|원|만|배))/;
function rich(c, s, x, y, align, fill, hi) {
  c.fillStyle = fill; c.textAlign = align; if (!hi || !NUM.test(s)) return c.fillText(s, x, y);
  const w = c.measureText(s).width; let at = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x, done = ''; c.textAlign = 'left';
  s.split(NUM).forEach((part, n) => { c.fillStyle = n % 2 ? hi : fill; c.fillText(part, at + c.measureText(done).width, y); done += part; });
}
function points(c, items, e) {
  let size = e.size, rows, total; const lh = 1.38;
  for (; size > 20; size -= 2) { font(c, size, e.weight || 500); rows = items.map((s) => wrap(c, s, e.w - size * 1.1)); total = rows.flat().length * size * lh + (rows.length - 1) * size * .5; if (total <= e.h) break; }
  c.textBaseline = 'middle'; let y = e.y;
  for (const r of rows) { c.fillStyle = e.bar; c.beginPath(); c.arc(e.x + size * .2, y + size * lh / 2, size * .15, 0, 7); c.fill(); for (const l of r) { rich(c, l, e.x + size * 1.1, y + size * lh / 2, 'left', e.ink, e.hi); y += size * lh; } y += size * .5; }
}
// 몇 번째 장인지 보여주는 점
function dots(c, e, i, n) {
  const h = e.h, long = h * 2.6, gap = h * .9, w = long + (n - 1) * (h + gap); let x = e.x + (e.align === 'center' ? (e.w - w) / 2 : e.align === 'right' ? e.w - w : 0);
  for (let k = 0; k < n; k++) { const l = k === i ? long : h; c.fillStyle = k === i ? e.bar : e.ink; c.beginPath(); c.roundRect(x, e.y, l, h, h / 2); c.fill(); x += l + gap; }
}
// 칸에 들어갈 때까지 글자를 줄인다.
function text(c, s, e) {
  if (!s) return; s = s.replace(/첫 답/g, '첫\u00a0답'); // 이 말은 줄을 나누지 않는다
  let size = e.size, lines; const lh = e.lh || 1.25;
  for (; size > 20; size -= 2) { font(c, size, e.weight); lines = wrap(c, s, e.w); if (lines.length * size * lh <= e.h + size * .3) break; }
  if (lines.length > 1 && lines.at(-1).length <= 2 && e.weight >= 800) { for (let w = e.w; w > e.w * .7; w -= 20) { const l = wrap(c, s, w); if (l.length > lines.length) break; lines = l; if (l.at(-1).length > 2) break; } }
  // 굵은 제목에서 낱말 하나만 다음 줄로 떨어지면, 조금 줄여서 한 줄에 담는다
  if (e.weight >= 800) {
    const paras = s.split('\n'), lone = () => paras.some((p) => { const l = wrap(c, p, e.w); return l.length > 1 && !l.at(-1).includes(' ') && c.measureText(l.at(-1)).width < e.w * .45; });
    if (lone()) { let z = size; while (z > size * .74 && lone()) { z -= 2; font(c, z, e.weight); } if (lone()) font(c, size, e.weight); else { size = z; lines = wrap(c, s, e.w); } }
  }
  const total = lines.length * size * lh; let y = e.y + (e.valign === 'middle' ? (e.h - total) / 2 : e.valign === 'bottom' ? e.h - total : 0);
  c.textBaseline = 'middle'; c.textAlign = e.align || 'left';
  const x = e.align === 'right' ? e.x + e.w : e.align === 'center' ? e.x + e.w / 2 : e.x;
  if (e.pill) { const w = c.measureText(lines[0]).width; c.fillStyle = e.pill; const left = x - (e.align === 'center' ? (w + 48) / 2 : e.align === 'right' ? w + 48 : 0); c.beginPath(); c.roundRect(left, y - 14, w + 48, size * lh + 28, 50); c.fill(); if (e.stroke) { c.strokeStyle = e.stroke; c.lineWidth = e.lw || 2; c.stroke(); } c.textAlign = 'left'; c.fillStyle = e.fill; c.fillText(lines[0], left + 24, y + size * lh / 2); return; }
  for (const l of lines) { rich(c, l, x, y + size * lh / 2, e.align || 'left', e.fill, e.hi); y += size * lh; }
}
function one(c, s, x, y, w, size, weight, fill, align = 'left') {
  for (; size > 32; size -= 2) { font(c, size, weight); if (c.measureText(s).width <= w) break; }
  font(c, size, weight); c.fillStyle = fill; c.textAlign = align; c.textBaseline = 'middle';
  if (c.measureText(s).width <= w) return c.fillText(s, x, y);
  let l = wrap(c, s, w); if (l.length > 2) l = [l[0], l.slice(1).join(' ')]; // 이름이 아주 길면 더 줄이지 않고 두 줄로 쓴다
  if (c.measureText(l[1]).width > w) { while (c.measureText(l[1] + '…').width > w) l[1] = l[1].slice(0, -1); l[1] = l[1].trimEnd() + '…'; }
  c.fillText(l[0], x, y - size * .58); c.fillText(l[1], x, y + size * .58);
}
// 모서리가 둥근 칸. tail이 있으면 그쪽 아래 모서리를 뾰족하게 남겨 말풍선으로 보이게 한다
function shape(c, e) { c.beginPath(); if (e.r) c.roundRect(e.x, e.y, e.w, e.h, [e.r, e.r, e.tail === 'r' ? 8 : e.r, e.tail === 'l' ? 8 : e.r]); else c.rect(e.x, e.y, e.w, e.h); }
// 그림이 하나뿐일 때 다른 그림 칸은 같은 그림을 다르게 잘라 보여준다
const CROP = { 2: [1.3, .5, .7], 3: [1.75, .25, .85], 4: [1.55, .8, .6] };
function image(c, e, img, accent, crop = [1, .5, .82]) {
  c.save(); shape(c, e); c.clip();
  if (img) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.max(e.w / iw, e.h / ih) * (e.blur ? 1.1 : crop[0]);
    if (e.blur) c.filter = `blur(${e.blur}px)`;
    c.drawImage(img, e.x + (e.w - iw * k) * crop[1], e.y + (e.h - ih * k) * (e.blur ? .5 : crop[2]), iw * k, ih * k); c.filter = 'none';
  } else { c.fillStyle = accent; c.fillRect(e.x, e.y, e.w, e.h); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(e.x, e.y, e.w, e.h); const r = Math.min(e.w, e.h) * .34; stamp(c, e.x + e.w / 2, e.y + e.h * (e.h > 900 ? .32 : .5), r, 'rgba(255,255,255,.28)'); } // 그림이 없을 때도 그대로 쓸 수 있는 무늬
  if (e.shade) { c.fillStyle = `rgba(14,16,18,${e.shade})`; c.fillRect(e.x, e.y, e.w, e.h); }
  if (e.fade) { const g = c.createLinearGradient(0, e.y + e.h * .35, 0, e.y + e.h * .85); g.addColorStop(0, 'rgba(14,16,18,0)'); g.addColorStop(1, 'rgba(14,16,18,.88)'); c.fillStyle = g; c.fillRect(e.x, e.y, e.w, e.h); }
  c.restore();
}
// 기표 도장
function stamp(c, x, y, r, fill) {
  c.save(); c.translate(x, y); c.rotate(-.14); c.strokeStyle = fill; c.lineCap = 'square';
  c.lineWidth = r * .15; c.beginPath(); c.arc(0, 0, r * .9, 0, 7); c.stroke();
  c.lineWidth = r * .17; c.beginPath(); c.moveTo(-r * .12, -r * .5); c.lineTo(-r * .12, r * .5); c.moveTo(-r * .12, -r * .06); c.lineTo(r * .36, r * .2); c.stroke(); c.restore();
}
const names = (b) => (b.length > 2 ? `${b[0]}, ${b[1]} 외 ${b.length - 2}` : b.join(', '));

// 근거를 따라간 소재는 이름 표 자리에 AI가 읽은 글을 놓는다
function clip(c, s, w, size, weight, max) { font(c, size, weight); let l = wrap(c, s, w); if (l.length > max) { l = l.slice(0, max); let z = l[max - 1]; while (c.measureText(z + '…').width > w) z = z.slice(0, -1); l[max - 1] = z.trimEnd() + '…'; } return l; }
function reads(c, e, t) {
  const pad = e.flat ? 0 : 46, w = e.w - pad * 2, x = e.x + pad, faint = e.soft || e.ink, put = (l, size, weight, fill, y, lh = 1.3) => { font(c, size, weight); c.fillStyle = fill; c.textAlign = 'left'; c.textBaseline = 'middle'; for (const s of l) { c.fillText(s, x, y + size * lh / 2); y += size * lh; } return y; };
  const from = (r) => (kindOf(r.d) === '그 밖의 사이트' ? r.d : kindOf(r.d));
  if (t.kind === 'official') { // 공공 데이터에서 찾은 숫자를 크게
    let big = 230; font(c, big, 900); big = Math.min(230, Math.floor(230 * w / c.measureText(t.big).width));
    const under = clip(c, t.under, w, 52, 800, 2), l = t.facts.slice(0, 3).flatMap((s) => clip(c, `· ${s}`, w, 42, 600, 2)), n = clip(c, t.src, w, 34, 600, 2), all = big * 1.2 + under.length * 68 + 22 + l.length * 62 + 58 + n.length * 46;
    let top = e.y + Math.max(20, (e.h - all) / 2); top = put([t.big], big, 900, e.ink, top, 1.2); top = put(under, 52, 800, e.ink, top); top = put(l, 42, 600, e.ink, top + 22, 1.48); c.fillStyle = e.rule; c.fillRect(e.x, top + 28, e.w, 3); put(n, 34, 600, faint, top + 58, 1.35); return;
  }
  if (['old', 'ad', 'own'].includes(t.kind)) { // 올라온 날, 제목에 적힌 글자, 홈페이지 이름을 크게
    const [y, ...rest] = t.day ? t.day.label.split(' ') : [t.kind === 'ad' ? `[${t.word}]` : rootOf(t.d)], under = t.day ? `${rest.join(' ')}에 올라온 글` : t.kind === 'ad' ? '제목에 이렇게 적힌 글' : `${t.co}의 홈페이지`; let big = 200; font(c, big, 900); big = Math.min(200, Math.floor(200 * w / c.measureText(y).width));
    const l = t.t === t.d ? [] : clip(c, `“${t.t}”`, w, 48, 700, 3), n = clip(c, `${iga(t.who)} 적은 근거 ${t.of > 1 ? `${t.of}개 가운데 하나` : '하나'}. 첫 답은 ${t.brand}`, w, 40, 600, 3), all = big * 1.2 + 74 + (l.length ? l.length * 48 * 1.3 + 30 : 0) + 52 + 62 + n.length * 56;
    let top = e.y + Math.max(20, (e.h - all) / 2); top = put([y], big, 900, e.ink, top, 1.2); top = put(clip(c, under, w, 52, 700, 1), 52, 700, e.ink, top); if (l.length) top = put(l, 48, 700, e.ink, top + 28);
    if (t.kind !== 'own') top = put([from(t)], 38, 600, faint, top + 18); c.fillStyle = e.rule; c.fillRect(e.x, top + 28, e.w, 3); put(n, 40, 600, e.ink, top + 58, 1.4); return;
  }
  if (['shop', 'blog'].includes(t.kind)) { // 표지에서 물은 답을 크게: 몇 개가 모두 무엇이었는지
    const y = `${t.reads.length}개 모두`, what = t.kind === 'shop' ? '네이버 쇼핑 상품' : '네이버 블로그 글'; let big = 200; font(c, big, 900); big = Math.min(200, Math.floor(200 * w / c.measureText(y).width));
    const room = e.h - 40 - big * 1.2 - 90 - 58 - 62, l = t.reads.slice(0, Math.max(1, Math.min(3, Math.floor(room / 66)))).map((r) => clip(c, `· ${r.t}`, w, 42, 600, 1)[0]), n = clip(c, `먼저 꼽은 이름은 ${t.brand}`, w, 40, 600, 2), all = big * 1.2 + 90 + l.length * 66 + 58 + n.length * 56;
    let top = e.y + Math.max(20, (e.h - all) / 2); top = put([y], big, 900, e.ink, top, 1.2); top = put([what], 60, 800, e.ink, top); top = put(l, 42, 600, faint, top + 12, 1.57); c.fillStyle = e.rule; c.fillRect(e.x, top + 28, e.w, 3); put(n, 40, 600, e.ink, top + 58, 1.4); return;
  }
  // 글 하나를 크게
  const l = clip(c, `“${t.t}”`, w, 64, 800, 5), note = t.kind === 'same' ? `근거로 든 AI: ${t.ais.join(', ')}` : `${iga(t.who)} 적은 근거는 이 한 페이지. 첫 답은 ${t.brand}`, n = clip(c, note, w, 40, 600, 3), all = l.length * 64 * 1.3 + 30 + 52 + 60 + n.length * 40 * 1.4; let y = e.y + Math.max(30, (e.h - all) / 2);
  y = put(l, 64, 800, e.ink, y); y = put([from(t)], 38, 600, faint, y + 24); c.fillStyle = e.rule; c.fillRect(e.x, y + 30, e.w, 3); put(n, 40, 600, e.ink, y + 62, 1.4);
}
// 색이 밝은지. 성분표의 띠 위에 놓을 글자색을 고를 때 쓴다
const light = (s) => { const n = /^#[0-9a-f]{6}/i.test(s) ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : (s.match(/[\d.]+/g) || [0, 0, 0]).map(Number); return (n[0] * 299 + n[1] * 587 + n[2] * 114) / 1000 > 150; };
const faded = (s, a) => { const n = /^#[0-9a-f]{6}/i.test(s) ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : (s.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3); return `rgba(${n.join(',')},${a})`; };
// AI 추천 성분표: 근거의 종류를 과자 봉지의 영양정보처럼 놓는다. 줄 뒤의 옅은 칸이 비율만큼 찬다
// small: 요점 목록 자리에 놓는 작은 것. 머리띠 없이 네 줄까지만 쓴다
function label(c, e, f, small) {
  const m = f.trace?.kind === 'official' || !f.trace ? f.mix : f.trace; if (!m?.total) return; const rows = partsOf(m, small ? 4 : 6), has = f.trace ? hasOf(f.trace) : '', k = small ? Math.min(1, e.w / 880, e.h / 320) : Math.min(1, e.w / 880, e.h / 640), lw = (small ? 3 : 5) * k, pad = 30 * k, bar = small ? 0 : 124 * k, foot = has ? (small ? 74 : 104) * k : 0;
  const h = Math.min(150 * k, (e.h - bar - foot) / rows.length), all = bar + h * rows.length + foot, y0 = e.y + (e.h - all) / 2, L = e.x + pad, R = e.x + e.w - pad, on = (s) => (light(s) ? '#14181A' : '#FFFFFF'), size = Math.min(50 * k, h * (small ? .62 : .56));
  if (!small) { c.fillStyle = e.ink; c.fillRect(e.x, y0, e.w, bar); one(c, `${f.topic} 추천`, L, y0 + bar / 2, e.w - pad * 2 - 280 * k, 54 * k, 900, on(e.ink)); one(c, `근거 ${m.total}개`, R, y0 + bar / 2, 260 * k, 44 * k, 700, on(e.ink), 'right'); }
  rows.forEach((x, n) => {
    const y = y0 + bar + h * n, mid = y + h / 2; c.fillStyle = e.track; c.fillRect(e.x, y, e.w * x.p / 100, h); if (n) { c.fillStyle = e.rule || e.soft; c.fillRect(e.x, y - 1, e.w, 2); }
    one(c, x.name, L, mid, e.w - pad * 2 - 330 * k, size, 800, e.ink); one(c, `${x.n}개`, R - 170 * k, mid, 150 * k, size * (small ? .88 : .8), 600, e.soft, 'right'); one(c, `${x.p}%`, R, mid, 160 * k, size * 1.1, 900, e.ink, 'right');
  });
  if (has) { c.fillStyle = e.bar; c.fillRect(e.x, y0 + all - foot, e.w, foot); one(c, has, e.x + e.w / 2, y0 + all - foot / 2, e.w - pad * 2, (small ? 38 : 46) * k, 800, on(e.bar), 'center'); }
  c.strokeStyle = e.ink; c.lineWidth = lw; c.strokeRect(e.x + lw / 2, y0 + lw / 2, e.w - lw, all - lw);
}
// 배경 그림은 한 번만 읽어 두고 다시 쓴다
const bgs = new Map();
export const loadBg = (src) => { if (!bgs.has(src)) { const i = new Image(); i.src = src; bgs.set(src, i.decode().then(() => { i.ok = true; return i; }, () => i)); bgs.get(src).img = i; } return bgs.get(src); };

export function renderPage(cv, tpl, accent, i, d, scale = 1) {
  const pages = tpl.pages, p = pages[i], c = pen(cv); cv.width = W * scale; cv.height = H * scale; c.scale(scale, scale);
  const real = (e) => { const o = { ...e }; for (const k in o) if (o[k] === '$a') o[k] = accent; return o; };
  c.fillStyle = p.bg === '$a' ? accent : p.bg; c.fillRect(0, 0, W, H);
  if (p.bgImg) { const b = loadBg(p.bgImg); if (b.img.ok) image(c, { x: 0, y: 0, w: W, h: H }, b.img, accent); }
  const f = d.facts, v = { ...d, page: i + 1, pages: pages.length, topic: f.topic, question: f.question, total: f.total, quote: f.quote?.text, quoteAi: f.quote?.ai, domains: f.trace?.kind === 'shop' ? `네이버 쇼핑 상품 ${f.trace.n}개` : f.domains.slice(0, 3).map((x) => x.name).join(', '), ailabel: d.img ? ' · 그림은 AI 생성' : '' };
  const sec = d.story[sayOf(pages, i)], subs = subLines(pages, i, d); Object.assign(v, { tag: sec.tag, head: sec.head });
  const swap = f.trace && SWAP(f.trace); if (swap) v.M = f.M;
  const fill = (s, e) => (swap?.get(s) || s).replace('{sub}', () => subs.get(e) ?? '').replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  for (const raw of p.els) {
    const e = real(raw);
    if (e.t === 'box') { shape(c, e); c.fillStyle = e.fill; c.fill(); if (e.stroke) { c.strokeStyle = e.stroke; c.lineWidth = e.lw; c.stroke(); } }
    if (e.t === 'text') text(c, fill(e.str, raw), e);
    // 요점 목록 자리가 넉넉하고 글을 고치지 않았으면 작은 성분표를 놓는다
    if (e.t === 'points' && f.trace && f.trace.kind !== 'official' && sayOf(pages, i) === 'top' && e.w >= 560 && e.h >= 240 && sec.points.join('|') === labelPoints(f.trace).join('|')) label(c, { ...e, soft: faded(e.ink, .75), rule: faded(e.ink, .25), track: faded(e.ink, .1) }, f, true);
    else if (e.t === 'points') points(c, sec.points.filter(Boolean).slice(0, e.n || 3), e);
    if (e.t === 'dots') dots(c, e, i, pages.length);
    if (e.t === 'glow') { const r = Math.max(e.w, e.h) / 2, x = e.x + e.w / 2, y = e.y + e.h / 2, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, e.fill + '3C'); g.addColorStop(1, e.fill + '00'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
    if (e.t === 'image') { const own = e.pic > 1 && d.more?.[e.pic]; image(c, e, own || d.img, accent, !own && CROP[e.pic] || undefined); }
    if (e.t === 'stamp') stamp(c, e.x + e.w / 2, e.y + e.h / 2, Math.min(e.w, e.h) / 2, e.fill);
    if (e.t === 'votes' && f.trace) reads(c, e, f.trace);
    if (e.t === 'votes' && !f.trace) {
      const mark = f.leaderVotes > 1 && e.mark; // 도장: 가장 많은 AI가 첫 답으로 꼽은 이름. 모두 1표씩이면 찍지 않는다
      const h = e.h / f.firsts.length, col = e.w * .36, pad = e.flat ? 0 : 46;
      f.firsts.forEach((x, n) => {
        const y = e.y + h * n, mid = y + h / 2, lead = x.brands.includes(f.leader);
        if (n || e.flat) { c.fillStyle = e.rule; c.fillRect(e.x, y, e.w, 3); }
        one(c, x.ai, e.x + pad, mid, col - pad - 20, 40, 600, e.ink);
        const room = e.w - col - (mark ? 150 : 20) - (e.flat ? 0 : 36);
        one(c, names(x.brands), e.x + col + 24, mid, room, 60, 800, e.ink);
        if (mark) { c.fillStyle = e.rule; c.fillRect(e.x + e.w - 142, y, 3, h); if (lead) stamp(c, e.x + e.w - 71, mid, 44, mark); }
      });
      if (mark) { c.fillStyle = e.rule; c.fillRect(e.x + col, e.y, 3, e.h); }
    }
    if (e.t === 'label' || (e.t === 'bars' && f.trace && f.trace.kind !== 'official')) label(c, e, f);
    else if (e.t === 'bars') {
      const per = f.trace?.per, list = per || f.top, unit = '번', whole = f.total, h = Math.min(e.h / list.length, e.h / 3.4), side = per ? 250 : 160;
      list.forEach((x, n) => {
        const y = e.y + h * n; one(c, x.name, e.x, y + h * .3, e.w - side - 10, 52, 800, e.ink); one(c, per ? x.v : `${x.n}${unit}`, e.x + e.w, y + h * .3, side, 52, 800, e.ink, 'right');
        c.fillStyle = e.track; c.fillRect(e.x, y + h * .58, e.w, 30); c.fillStyle = e.bar; c.fillRect(e.x, y + h * .58, e.w * (x.s != null ? Math.min(1, x.s) : x.n / whole), 30);
      });
    }
    if (e.t === 'choices') {
      const l = [...(f.trace ? choicesOf(f.trace) : picksOf(f)), '직접 쓰기'], h = e.h / l.length, col = Math.min(h * 1.15, e.w * .2), pad = e.w > 940 ? 46 : 0;
      l.forEach((x, n) => { const y = e.y + h * n, own = n === l.length - 1; if (n) { c.fillStyle = e.rule; c.fillRect(e.x, y, e.w, 3); } one(c, x, e.x + pad, y + h / 2, e.w - col - pad - 30, own ? 44 : 60, own ? 600 : 800, own ? e.soft : e.ink); });
      c.fillStyle = e.rule; c.fillRect(e.x + e.w - col, e.y, 3, e.h); c.fillRect(e.x, e.y + e.h, e.w, 3);
    }
    if (e.t === 'domains') {
      const h = e.h / 5;
      f.domains.forEach((x, n) => { const y = e.y + h * n; if (n) { c.fillStyle = e.rule; c.fillRect(e.x, y, e.w, 2); } one(c, x.name, e.x, y + h / 2, e.w - 210, 44, 700, e.ink); one(c, `AI ${x.n}곳`, e.x + e.w, y + h / 2, 190, 36, 500, e.soft, 'right'); });
    }
  }
}
