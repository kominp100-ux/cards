import { SAY } from './story.js';
// 템플릿 = 장마다 { bg 배경색, bgImg 배경 그림, els 칸 목록 }. 기본 템플릿과 사용자가 만든 템플릿이 같은 모양이다.
// 색 '$a'는 사용자가 고른 강조색으로 바뀐다.
// 좌표는 1080×1350 기준. 문자열의 {title} 같은 이름표에 내용이 들어간다.
const T = (str, x, y, w, h, size, fill, o = {}) => ({ t: 'text', str, x, y, w, h, size, fill, weight: 700, ...o });
const box = (x, y, w, h, fill, o = {}) => ({ t: 'box', x, y, w, h, fill, ...o });
const SRC = '출처: GenRank.com, {week}';
const foot = (c, img) => [T(SRC + (img ? '{ailabel}' : ''), 90, 1262, 730, 40, 25, c, { weight: 500 }), T('{account}', 90, 1218, 600, 40, 28, c), T('{page}/{pages}', 850, 1254, 140, 44, 34, c, { align: 'right', weight: 800 })];

const BUILTIN = [
  { id: 'magazine', name: '매거진', accent: '#14B26B', look: 'real', make(a) {
    const w = '#FFFFFF', ink = '#17191A', body = '#3A3F41', soft = '#8B9194', off = '#D9DDDE', mid = { align: 'center' };
    const inner = (pic) => [box(0, 0, 1080, 1350, w), { t: 'image', x: 0, y: 0, w: 1080, h: 650, pic }, { t: 'dots', x: 88, y: 706, w: 400, h: 12, ink: off, bar: a }, T('{head}', 88, 752, 904, 84, 62, ink, { weight: 800, hi: a, valign: 'middle' }), { t: 'points', x: 88, y: 860, w: 904, h: 326, size: 38, weight: 500, n: 4, ink: body, bar: a, hi: a },
      T('{account}', 88, 1224, 560, 40, 28, soft, { weight: 600 }), T('{page} / {pages}', 812, 1224, 180, 40, 28, soft, { align: 'right' }), T(SRC + '{ailabel}', 88, 1276, 904, 34, 22, soft, { weight: 500 })];
    return [
      [{ t: 'image', x: 0, y: 0, w: 1080, h: 1350, shade: .58, pic: 1 }, T('{account}', 190, 56, 700, 44, 32, w, mid), { t: 'dots', x: 340, y: 126, w: 400, h: 12, ink: 'rgba(255,255,255,.5)', bar: a, align: 'center' }, T('{tag}', 240, 400, 600, 36, 28, w, { ...mid, pill: 'rgba(255,255,255,.18)', stroke: 'rgba(255,255,255,.4)', lw: 2 }), T('{title}', 120, 480, 840, 400, 100, w, { ...mid, weight: 800, lh: 1.24, hi: a, valign: 'middle' }), T('{sub}', 120, 906, 840, 60, 40, 'rgba(255,255,255,.85)', { ...mid, weight: 600 }), T(SRC + '{ailabel}', 120, 1272, 840, 36, 24, 'rgba(255,255,255,.75)', { ...mid, weight: 500 })],
      inner(2), inner(3), inner(4),
      [box(0, 0, 1080, 1350, '#0B1210'), { t: 'glow', x: -160, y: -480, w: 1400, h: 1400, fill: a }, T('{account}', 190, 56, 700, 44, 32, w, mid), { t: 'dots', x: 340, y: 126, w: 400, h: 12, ink: 'rgba(255,255,255,.35)', bar: a, align: 'center' }, T('{tag}', 120, 474, 840, 50, 36, a, mid), T('{head}', 90, 540, 900, 220, 78, w, { ...mid, weight: 800, lh: 1.3, valign: 'middle' }), T('{sub}', 120, 786, 840, 60, 38, 'rgba(255,255,255,.75)', { ...mid, weight: 500 }), T(SRC, 120, 1262, 840, 40, 26, 'rgba(255,255,255,.55)', { ...mid, weight: 500 })],
    ];
  } },
  { id: 'ballot', name: '투표용지', accent: '#D7263D', make(a) {
    const ink = '#1A1D1C', bg = '#D3DEDA', p = '#FFFFFF', soft = '#5B6663';
    const frame = [box(0, 0, 1080, 1350, bg), box(54, 54, 972, 1132, p, { stroke: ink, lw: 5 })];
    const head = (s) => [T(s, 100, 92, 880, 130, 62, ink, { weight: 800, valign: 'middle' }), box(54, 240, 972, 5, ink)];
    return [
      [...frame, T('{question}', 100, 84, 880, 60, 36, soft, { weight: 600, valign: 'middle' }), box(54, 160, 972, 5, ink), T('{title}', 100, 200, 880, 300, 104, ink, { weight: 900, lh: 1.14, valign: 'middle' }), T('{sub}', 100, 510, 880, 60, 38, soft, { weight: 500 }), { t: 'image', x: 59, y: 600, w: 962, h: 581 }, { t: 'stamp', x: 776, y: 536, w: 208, h: 208, fill: a }, ...foot(ink, true)],
      [...frame, ...head('AI가 가장 먼저 꼽은 이름'), { t: 'votes', x: 54, y: 245, w: 972, h: 936, ink, rule: ink, mark: a }, ...foot(ink)],
      [...frame, ...head('최근 4주, 가장 자주 나온 이름'), { t: 'bars', x: 100, y: 280, w: 880, h: 790, ink, soft, bar: a, track: '#E6ECEA' }, T('답변 {total}개 가운데 이름이 나온 횟수', 100, 1100, 880, 50, 32, soft, { weight: 500 }), ...foot(ink)],
      [...frame, ...head('{quoteAi}의 답변'), T('{quote}', 100, 300, 880, 760, 60, ink, { weight: 600, lh: 1.5, valign: 'middle' }), T('실제 답변의 일부입니다', 100, 1100, 880, 50, 32, soft, { weight: 500 }), ...foot(ink)],
      [...frame, ...head('AI가 참고한 곳'), { t: 'domains', x: 100, y: 280, w: 880, h: 520, ink, soft, rule: '#C9D3D0' }, T('여러분의 첫 번째 답은 무엇인가요?', 100, 860, 660, 230, 64, ink, { weight: 900, lh: 1.25, valign: 'middle' }), { t: 'stamp', x: 788, y: 893, w: 184, h: 184, fill: a }, ...foot(ink)],
    ];
  } },
  { id: 'poster', name: '벽보', accent: '#1D3FD1', make(a) {
    const w = '#FFFFFF', dim = 'rgba(255,255,255,.78)', line = 'rgba(255,255,255,.35)';
    const page = [box(0, 0, 1080, 1350, a)];
    const head = (s) => [T(s, 90, 90, 900, 190, 84, w, { weight: 900, lh: 1.12 })];
    return [
      [...page, { t: 'image', x: 0, y: 640, w: 1080, h: 540 }, T('{title}', 90, 90, 900, 400, 132, w, { weight: 900, lh: 1.08 }), T('{sub}', 90, 530, 900, 70, 42, dim, { weight: 600 }), ...foot(w, true)],
      [...page, ...head('AI마다 가장 먼저 꼽은 이름'), { t: 'votes', x: 90, y: 310, w: 900, h: 860, ink: w, rule: line, flat: true }, ...foot(w)],
      [...page, ...head('최근 4주, 가장 자주 나온 이름'), { t: 'bars', x: 90, y: 330, w: 900, h: 740, ink: w, soft: dim, bar: w, track: 'rgba(255,255,255,.2)' }, T('답변 {total}개 가운데 이름이 나온 횟수', 90, 1100, 900, 50, 32, dim, { weight: 500 }), ...foot(w)],
      [...page, ...head('{quoteAi}의 실제 답변'), T('{quote}', 90, 310, 900, 820, 66, w, { weight: 700, lh: 1.45, valign: 'middle' }), ...foot(w)],
      [...page, ...head('여러분의 첫 번째 답은?'), T('AI가 참고한 곳', 90, 500, 900, 60, 38, dim, { weight: 600 }), { t: 'domains', x: 90, y: 570, w: 900, h: 560, ink: w, soft: dim, rule: line }, ...foot(w)],
    ];
  } },
  { id: 'photo', name: '사진 가득', accent: '#F2553D', make(a) {
    const w = '#FFFFFF', dim = 'rgba(255,255,255,.82)', line = 'rgba(255,255,255,.3)';
    const back = [{ t: 'image', x: 0, y: 0, w: 1080, h: 1350, blur: 18, shade: .68 }];
    const head = (s) => [T(s, 90, 90, 900, 170, 72, w, { weight: 800, lh: 1.15 })];
    return [
      [{ t: 'image', x: 0, y: 0, w: 1080, h: 1350, fade: true }, T('{topic}', 90, 90, 500, 60, 40, w, { weight: 800, pill: a }), T('{title}', 90, 740, 900, 360, 108, w, { weight: 900, lh: 1.1, valign: 'bottom' }), T('{sub}', 90, 1120, 900, 60, 40, dim, { weight: 600 }), ...foot(w, true)],
      [...back, ...head('AI가 가장 먼저 꼽은 이름'), { t: 'votes', x: 90, y: 270, w: 900, h: 900, ink: w, rule: line, flat: true }, ...foot(w, true)],
      [...back, ...head('최근 4주, 가장 자주 나온 이름'), { t: 'bars', x: 90, y: 280, w: 900, h: 790, ink: w, soft: dim, bar: a, track: 'rgba(255,255,255,.22)' }, T('답변 {total}개 가운데 이름이 나온 횟수', 90, 1100, 900, 50, 32, dim, { weight: 500 }), ...foot(w, true)],
      [...back, ...head('{quoteAi}의 실제 답변'), T('{quote}', 90, 280, 900, 850, 62, w, { weight: 600, lh: 1.5, valign: 'middle' }), ...foot(w, true)],
      [...back, ...head('여러분의 첫 번째 답은?'), T('AI가 참고한 곳', 90, 460, 900, 60, 38, dim, { weight: 600 }), { t: 'domains', x: 90, y: 530, w: 900, h: 600, ink: w, soft: dim, rule: line }, ...foot(w, true)],
    ];
  } },
];

const uid = () => Math.random().toString(36).slice(2, 9);
export const TEMPLATES = BUILTIN.map(({ id, name, accent, look, make }) => ({
  id, name, accent, look, pages: make('$a').map((els) => {
    const b = els[0], full = b.t === 'box' && b.w === 1080 && b.h === 1350;
    return { bg: full ? b.fill : '#22282A', bgImg: null, els: (full ? els.slice(1) : els).map((e) => ({ ...e, id: uid() })) };
  }),
}));

// --- 사용자 템플릿 ---
export const isSource = (e) => e.t === 'text' && e.str.includes('GenRank.com');
const dark = (hex) => { const n = parseInt(hex.slice(1, 7), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 140; };
const inkOn = (bg) => (dark(/^#[0-9a-f]{6}/i.test(bg) ? bg : '#333333') ? '#FFFFFF' : '#1A1D1C');
// 색 하나를 고르면 옅은 글자, 줄, 막대 바탕까지 어울리게 맞춘다
export const inkSet = (c) => ({ ink: c, soft: c + 'C4', rule: c + '55', track: c + '26' });
const words = (str, w, h, size, o) => (ink) => ({ t: 'text', str, w, h, size, fill: ink, weight: 700, ...o });
export const SLOTS = [
  { key: 'title', name: '제목', make: words('{title}', 900, 300, 110, { weight: 900, lh: 1.12 }) },
  { key: 'sub', name: '보조 문장', make: words('{sub}', 900, 70, 42, { weight: 600 }) },
  { key: 'tag', name: '작은 이름표', make: words('{tag}', 500, 40, 30, { align: 'center', pill: '$a', fill: '#FFFFFF' }) },
  { key: 'head', name: '장 제목', make: words('{head}', 900, 100, 66, { weight: 800, hi: '$a' }) },
  { key: 'points', name: '요점 목록', make: (ink) => ({ t: 'points', w: 900, h: 340, size: 40, weight: 500, n: 3, ink, bar: '$a', hi: '$a' }) },
  { key: 'image', name: '그림', make: () => ({ t: 'image', w: 900, h: 560 }) },
  { key: 'votes', name: 'AI별 1순위', make: (ink) => ({ t: 'votes', w: 900, h: 820, flat: true, ...inkSet(ink) }) },
  { key: 'bars', name: '많이 나온 이름', make: (ink) => ({ t: 'bars', w: 900, h: 740, bar: '$a', ...inkSet(ink) }) },
  { key: 'quote', name: '실제 답변', make: words('{quote}', 900, 640, 60, { weight: 600, lh: 1.5 }) },
  { key: 'quoteAi', name: '답변한 AI', make: words('{quoteAi}의 답변', 900, 90, 64, { weight: 800 }) },
  { key: 'domains', name: '참고한 곳', make: (ink) => ({ t: 'domains', w: 900, h: 540, ...inkSet(ink) }) },
  { key: 'question', name: '질문', make: words('{question}', 900, 70, 40, { weight: 600 }) },
  { key: 'page', name: '장 번호', make: words('{page}/{pages}', 160, 50, 36, { weight: 800, align: 'right' }) },
  { key: 'dots', name: '장 표시 점', make: (ink) => ({ t: 'dots', w: 400, h: 14, ink: ink + '55', bar: '$a', align: 'center' }) },
  { key: 'account', name: '계정 이름', make: words('{account}', 500, 50, 32, {}) },
  { key: 'free', name: '직접 쓰는 글', make: words('여기에 글을 쓰세요', 700, 90, 56, { free: true }) },
  { key: 'box', name: '사각형', make: () => ({ t: 'box', w: 400, h: 200, fill: '$a' }) },
  { key: 'stamp', name: '도장', make: () => ({ t: 'stamp', w: 200, h: 200, fill: '$a' }) },
  { key: 'glow', name: '은은한 빛', make: () => ({ t: 'glow', w: 1000, h: 1000, fill: '$a' }) },
];
export const slotName = (e) => (isSource(e) ? '출처' : e.t === 'text' ? (e.free ? '직접 쓰는 글' : (SLOTS.find((s) => s.key !== 'free' && e.str.includes(`{${s.key}}`))?.name || (e.str.includes('{topic}') ? '소재 이름' : '직접 쓰는 글'))) : SLOTS.find((s) => s.key === e.t)?.name);
export const newSlot = (key, bg) => { const e = SLOTS.find((s) => s.key === key).make(inkOn(bg)); return { ...e, id: uid(), x: Math.round((1080 - e.w) / 2), y: Math.round((1240 - e.h) / 2) }; };
const source = (bg) => ({ t: 'text', str: SRC + '{ailabel}', x: 90, y: 1262, w: 730, h: 40, size: 25, fill: inkOn(bg), weight: 500, id: uid() });
export const newPage = (bg = '#FFFFFF') => ({ bg, bgImg: null, els: [source(bg), { ...newSlot('page', bg), x: 830, y: 1254 }] });
export const copyPage = (p) => ({ ...structuredClone(p), els: p.els.map((e) => ({ ...structuredClone(e), id: uid() })) });
export const copyTemplate = (t, accent, name) => ({ id: 'my-' + uid(), name, accent, look: t.look, custom: true, pages: t.pages.map(copyPage) });
export const blankTemplate = () => ({ id: 'my-' + uid(), name: '내 템플릿', accent: '#D7263D', custom: true, pages: [newPage()] });

// 불러온 파일은 믿지 않는다. 아는 값만 골라 담고, 출처 칸이 없으면 넣는다.
export function cleanTemplate(d) {
  const num = (v, lo, hi, def) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def), str = (v, n) => String(v ?? '').slice(0, n);
  const col = (v, def) => (typeof v === 'string' && /^(\$a|#[0-9a-f]{6}([0-9a-f]{2})?|rgba?\([\d., ]+\))$/i.test(v) ? v : def);
  if (!Array.isArray(d?.pages) || !d.pages.length) throw new Error('템플릿 파일이 아닙니다');
  const pages = d.pages.slice(0, 10).map((p) => {
    const bg = col(p.bg, '#FFFFFF');
    const els = (Array.isArray(p.els) ? p.els : []).slice(0, 40).filter((e) => ['text', 'box', 'image', 'stamp', 'votes', 'bars', 'domains', 'points', 'dots', 'glow'].includes(e?.t)).map((e) => {
      const o = { t: e.t, id: uid(), x: num(e.x, -1080, 1080, 90), y: num(e.y, -1350, 1350, 90), w: num(e.w, 20, 2160, 400), h: num(e.h, 3, 2700, 100) };
      for (const k of ['fill', 'ink', 'soft', 'rule', 'track', 'bar', 'mark', 'stroke', 'pill', 'hi']) if (e[k]) o[k] = col(e[k], '#333333');
      if (e.t === 'text') Object.assign(o, { str: str(e.str, 300), size: num(e.size, 22, 220, 40), weight: num(e.weight, 100, 900, 700), lh: num(e.lh, 1, 2, 1.25), fill: o.fill || '#1A1D1C', align: ['left', 'center', 'right'].includes(e.align) ? e.align : 'left', valign: ['top', 'middle', 'bottom'].includes(e.valign) ? e.valign : 'top', free: !!e.free });
      if (e.t === 'image') Object.assign(o, { shade: num(e.shade, 0, .9, 0), blur: num(e.blur, 0, 40, 0), fade: !!e.fade });
      if (e.t === 'image' && [2, 3, 4].includes(e.pic)) o.pic = e.pic;
      if (e.t === 'points') Object.assign(o, { size: num(e.size, 22, 120, 40), weight: num(e.weight, 100, 900, 500), n: Math.round(num(e.n, 1, 5, 3)) });
      if (e.t === 'dots') o.align = ['left', 'center', 'right'].includes(e.align) ? e.align : 'left';
      if (['points', 'dots'].includes(e.t)) { o.ink ??= '#1A1D1C'; o.bar ??= '$a'; }
      if (e.stroke) o.lw = num(e.lw, 0, 40, 4);
      if (['votes', 'bars', 'domains'].includes(e.t)) for (const [k, v] of Object.entries(inkSet('#1A1D1C'))) o[k] ??= v;
      if (e.t === 'bars') o.bar ??= '$a'; if (['box', 'stamp', 'glow'].includes(e.t)) o.fill ??= '$a'; if (e.t === 'votes') o.flat = !!e.flat;
      return o;
    });
    if (!els.some((e) => isSource(e) && e.str.includes('출처'))) els.push(source(bg));
    return { bg, bgImg: typeof p.bgImg === 'string' && /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(p.bgImg) ? p.bgImg : null, els, ...(Object.hasOwn(SAY, p.say) && { say: p.say }) };
  });
  return { id: 'my-' + uid(), name: str(d.name, 20) || '불러온 템플릿', accent: /^#[0-9a-f]{6}$/i.test(d.accent) ? d.accent : '#D7263D', look: d.look === 'real' ? 'real' : undefined, custom: true, pages };
}
