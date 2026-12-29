// 로컬 AI가 일하는 동안 안내 글 옆에 나오는 고양이. 처음 필요할 때만 불러온다(app.js의 say)
// 그림을 갈아 끼우지 않는다. 팔, 머리, 노트북, 그림판의 자리를 숫자로 두고, 자세가 바뀌면 지금 자리에서 다음 자리로 이어서 움직인다
// 밖에서 부르는 자세: connect(연결) write(문구) paint(그림) done(완성, 연결됨) fail(안 될 때) ''(숨김)
// 스스로 바뀌는 자세: 18초 일하면 nap(꾸벅꾸벅) → wake("!" 하고 깸) → 하던 일. done으로 뛰고 나면 rest(든 채로 기다림)
const K = '#1d1d1f', B = '#34343b', R = '#d7263d', Y = '#ffc83d', P = '#f2a0ac', W = '#fff', U = '#2f6df6', G = '#19a974', S = '#dfe4e8';
const O = `stroke="${K}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"`;
const line = (d, w = 5, s = K, c = '') => `<path ${c && `class="${c}" `}d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const word = (c, x, y, s, f, t) => `<text class="${c}" x="${x}" y="${y}" font-family="Pretendard,'Malgun Gothic',sans-serif" font-weight="900" font-size="${s}" text-anchor="middle" fill="${f}">${t}</text>`;
// 자판. 치는 쪽은 고양이라서 위부터 손 대는 곳, 스페이스바 줄, 글자 두 줄이다. 색 자판(lit)은 누를 때 켜지고, 회색 자판(off)은 연결이 끊기면 덮인다
const LIT = [], rows = [[165.5, [1, 1, 4, 1, 1], 2], [178, Array(8).fill(1), 1], [190.5, Array(9).fill(1), 0]].map(([y, u, row]) => {
  const a = 65 - (y - 150) * .27, one = (240 - a * 2 - 3 * (u.length - 1)) / u.reduce((m, n) => m + n); let x = a;
  return u.map((n, i) => { const k = { x, y, w: one * n }; x += k.w + 3; if ((row + i) % 2 || n > 1) LIT.push({ n: i, right: i >= u.length / 2, hue: [R, Y, U, G][(i + row) % 4], ...k }); return k; });
}).flat();
const key = (k, f, c = '') => `<rect ${c && `class="${c}" `}x="${k.x.toFixed(1)}" y="${k.y}" width="${k.w.toFixed(1)}" height="9" rx="2.5" fill="${f}" stroke="${K}" stroke-width="2"/>`;
const eye = (n, x) => `<g class="e${n}"><ellipse cx="${x}" cy="92" rx="16" ry="18" fill="#ffe07a"/><g class="u${n}"><ellipse cx="${x}" cy="93" rx="7" ry="13" fill="${K}"/><circle cx="${x + 3}" cy="86" r="3.4" fill="#fff"/></g></g>`;
const deck = 'M66 150 H174 Q180 150 182 156 L197 205 H43 L58 156 Q60 150 66 150 Z', SPARK = [[36, 40, Y], [206, 36, R], [24, 92, U], [218, 96, G]];
const arm = (n) => `<g class="arm${n}">${line('', 24, K, `a${n}`)}${line('', 14, B, `b${n}`)}<g class="p${n}"><ellipse rx="17" ry="12" fill="${B}" stroke="${K}" stroke-width="5"/><g class="t${n}">${line('M-5 2 V7 M4 2 V7', 3)}</g></g></g>`;
const CAT = `<svg class="cat" viewBox="0 0 240 240"><ellipse class="shade" cx="122" cy="222" rx="84" ry="7" fill="#000" opacity=".1"/><g class="all">
<g class="tail">${line('M170 192 C214 196 222 158 202 142', 20)}${line('M170 192 C214 196 222 158 202 142', 9, B)}</g>
<path d="M70 212 C60 158 88 132 120 132 C152 132 180 158 170 212 Z" fill="${B}" ${O}/>
<g class="head"><g class="el"><path d="M66 82 L60 32 L102 56 Z" fill="${B}" ${O}/><path d="M71 62 L70 46 L86 56 Z" fill="${P}"/></g><g class="er"><path d="M174 82 L180 32 L138 56 Z" fill="${B}" ${O}/><path d="M169 62 L170 46 L154 56 Z" fill="${P}"/></g>
<path d="M62 90 C62 62 88 50 120 50 C152 50 178 62 178 90 C178 124 152 140 120 140 C88 140 62 124 62 90 Z" fill="${B}" ${O}/>
<g class="eo">${eye(1, 96)}${eye(2, 144)}</g><g class="eh">${line('M82 96 Q96 78 110 96 M130 96 Q144 78 158 96', 6, '#ffe07a')}</g><g class="es">${line('M82 92 Q96 104 110 92 M130 92 Q144 104 158 92', 6, '#ffe07a')}</g>
<ellipse cx="80" cy="114" rx="8" ry="5" fill="${P}" opacity=".55"/><ellipse cx="160" cy="114" rx="8" ry="5" fill="${P}" opacity=".55"/><path d="M114 110 H126 L120 117 Z" fill="${P}"/>
<g class="ms">${line('M108 122 Q114 128 120 121 Q126 128 132 122', 4, W)}</g><g class="md">${line('M111 128 Q120 120 129 128', 4, W)}</g><ellipse class="mo" cx="120" cy="126" rx="5" ry="6.500" fill="${P}" stroke="${W}" stroke-width="3"/>
${line('M70 106 L42 100 M70 115 L44 120 M170 106 L198 100 M170 115 L196 120', 4)}<path class="sweat" d="M52 62 C52 62 42 77 52 82 C62 77 52 62 52 62 Z" fill="#8cc8ff" stroke="${K}" stroke-width="3"/></g>
<g class="lap"><path d="${deck}" fill="${S}" ${O}/><path d="M43 205 H197 V211 Q197 219 189 219 H51 Q43 219 43 211 Z" fill="#b4bec7" ${O}/><rect x="105" y="154" width="30" height="8" rx="3" fill="#c5ced6" stroke="${K}" stroke-width="2"/>${rows.map((k) => key(k, W)).join('')}${LIT.map((k, i) => key(k, k.hue, `k${i}`)).join('')}<g class="off">${rows.map((k) => key(k, '#aab3bb')).join('')}</g>
<g class="lid"><path d="${deck}" fill="${S}" ${O}/><path d="M120 169 C113 162 100 165 100 179 C100 192 110 200 116 198.500 Q120 197 124 198.500 C130 200 140 192 140 179 C140 165 127 162 120 169 Z" fill="${R}"/><path d="M122 164 Q124 155 135 155 Q134 165 122 164 Z" fill="${G}"/>${line('M120 170 Q119 165 121 161', 3.5)}</g></g>
<g class="card"><rect x="60" y="150" width="120" height="66" rx="5" fill="#fff" ${O}/><g class="art"><rect class="s1" x="72" y="162" width="96" height="42" rx="3" fill="#cfeaf5"/><circle class="s2" cx="148" cy="174" r="8" fill="${Y}"/><path class="s3" d="M72 204 L96 176 L114 194 L130 182 L156 204 Z" fill="${G}"/><path class="s4" d="M88 204 V192 L98 184 L108 192 V204 Z" fill="${R}"/></g></g>
${arm('l')}<g class="brush"><path d="M-22 28 L14 -20" stroke="${K}" stroke-width="13" stroke-linecap="round"/><path d="M-20 25 L14 -20" stroke="${Y}" stroke-width="5" stroke-linecap="round"/><path d="M-34 42 Q-34 28 -24 24 L-16 30 Q-20 42 -34 42 Z" fill="${R}" stroke="${K}" stroke-width="4" stroke-linejoin="round"/></g>${arm('r')}</g>
<g class="wifi" transform="translate(9 -8)">${['M196 60 Q204 52 212 60', 'M189 51 Q204 37 219 51', 'M182 42 Q204 22 226 42'].map((d, i) => line(d, 6, R, `w${i}`)).join('')}<circle cx="204" cy="70" r="5" fill="${R}"/></g>
<g class="txt">${word('t0', 29, 160, 26, R, '가')}${word('t1', 222, 126, 26, K, '나')}${word('t2', 3, 118, 26, U, '다')}</g><g class="zz">${word('z0', 198, 46, 20, '#7f93a8', 'z')}${word('z1', 213, 30, 26, '#7f93a8', 'z')}${word('z2', 230, 10, 32, '#7f93a8', 'z')}</g>
<g class="sp">${SPARK.map(([, , f], i) => `<path class="x${i}" d="M0 -13 L4 -4 L13 0 L4 4 L0 13 L-4 4 L-13 0 L-4 -4 Z" fill="${f}"/>`).join('')}</g><g class="q">${word('', 208, 52, 46, R, '?')}</g><g class="ex">${word('', 206, 54, 62, R, '!')}${line('M190 14 L186 4 M226 22 L235 15', 5, R)}</g></svg>`;

const sin = (t, d) => Math.sin(2 * Math.PI * t / d), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, u) => a + (b - a) * u;
const bump = (x, c, w) => Math.max(0, 1 - ((x - c) / w) ** 2), smooth = (u) => u * u * (3 - 2 * u);
const along = (list, u) => { let i = 1; while (i < list.length - 1 && list[i][0] < u) i++; const a = list[i - 1], b = list[i], k = smooth(clamp((u - a[0]) / (b[0] - a[0]))); return a.slice(1).map((v, n) => mix(v, b[n + 1], k)); };
// 자세의 바탕: 노트북을 펴고 앞발을 자판에 얹은 모습. AWAY는 치워 둔 물건의 자리다
const BASE = { y: 0, sx: 1, sy: 1, tail: 0, hx: 0, hy: 0, hr: 0, el: 0, er: 0, ed: 0, ew: 1, px: 0, py: 2, ps: 1, eo: 1, eh: 0, es: 0, ms: 1, md: 0, mo: 0, lx: 86, ly: 167, rx: 154, ry: 167, lo: 1, lap: 0, lapS: 1, lapR: 0, lid: 0, off: 0, co: 0, card: 34, cardS: .8, cardR: 0, p1: 0, p2: 0, p3: 0, p4: 0, art: 1, bo: 0, kl: 0, kr: 0, kw: 0, wifi: 0, txt: 0, zz: 0, sp: 0, q: 0, sw: 0, ex: 0 };
const AWAY = { lo: 0, lap: 34, lapS: .8, lid: 1 }, FULL = { p1: 1, p2: 1, p3: 1, p4: 1, art: 1 }, KEEP = { p1: null, p2: null, p3: null, p4: null, art: null }; // null: 그리던 것을 그대로 둔다
const STROKE = [[0, -62, -8], [.1, 20, -14], [.2, -40, 10], [.27, 10, -8], [.34, 6, -2], [.42, -44, 8], [.56, 14, 8], [.64, -44, -4], [.72, -40, 8], [.82, 26, -22], [.92, 26, -22], [1, -62, -8]];
const LOOP = 2.4, held = (thing, hold) => (thing === 'card' ? { ...AWAY, co: 1, card: -159, cardS: .66, cardR: hold, ...FULL } : { lo: 1, lap: -160, lapS: .62, lapR: hold, lid: 1 });
const POSE = {
  connect(t) { const k = t % 1.2, tap = bump(k, .1, .1) + bump(k, .3, .1); return { ry: 167 - 17 * tap, er: 9 * bump(k, .62, .12), px: 4, py: 1 + 4 * sin(t, LOOP), wifi: 1, kw: 1 }; },
  write(t) { const s = sin(t, .3); return { ly: 162 - 6 * s, ry: 162 + 6 * s, hr: sin(t, .6), hy: 1 + sin(t, .6), px: 5 * sin(t, 1.2), py: 5, txt: 1, kl: clamp(-s * 2), kr: clamp(s * 2) }; },
  paint(t) {
    const u = Math.max(0, t) % LOOP / LOOP, [x, y] = along(STROKE, t < 0 ? 1 + Math.max(t / LOOP, -.1) : u), // 종이를 꺼내는 동안 붓 든 발은 옆에서 기다린다
      on = (a, b) => clamp((u - a) / (b - a)), look = bump(u, .87, .1);
    return { ...AWAY, co: 1, card: 0, cardS: 1, bo: 1, lx: 70, ly: 159, rx: 172 + x, ry: 148 + y, px: clamp((x + 14) / 7, -5, 5) * (1 - look), py: 6 - 4 * look, hr: -7 * look, p1: on(.02, .18), p2: on(.26, .34), p3: on(.42, .57), p4: on(.63, .73), art: 1 - on(.94, .995) };
  },
  nap(t) {
    const u = t % LOOP / LOOP, [hy, hr] = along([[0, 0, 0], [.7, 12, 7], [.8, 13, 8], [.88, -3, -1], [1, 0, 0]], u);
    return { hy, hr, eo: 0, es: 1, zz: 1, tail: 3 * sin(t, 4.8), ...(work === 'paint' ? { ...AWAY, co: 1, card: 0, cardS: 1, bo: 1, lx: 70, ly: 159, rx: 166, ry: 160 + hy / 3, ...KEEP } : {}) };
  },
  wake(t) {
    const up = clamp(1 - (t - .5) / .3); return { y: -16 * Math.sin(Math.PI * clamp(t / .36)), hy: -8 * up, hx: 2.5 * Math.sin(t * 46) * Math.exp(-4 * t), el: -7 * up, er: 7 * up, ed: -3 * up, ew: 1 + .26 * up, ps: 1 - .42 * up, py: 0, ms: 0, mo: 1, ex: 1, tail: -22 * up, lx: 50, ly: 140, rx: 190, ry: 140,
      ...(work === 'paint' ? { ...AWAY, co: 1, card: 0, cardS: 1, bo: 1, ...KEEP } : {}) };
  },
  done(t) { const h = Math.abs(sin(t, 1.6)), land = 1 - clamp(h * 3); return { y: -16 * h, sx: 1 + .05 * land, sy: 1 - .06 * land, eo: 0, eh: 1, lx: 84, ly: 44, rx: 156, ry: 40, sp: 1, tail: 10 * sin(t, .8), ...held(thing, -5) }; },
  rest(t) { return { hy: 1.5 * sin(t, 4.8), lx: 84, ly: 45, rx: 156, ry: 41, py: -3, px: 3 * sin(t, 9.6), ...held(thing, -5 + 2 * sin(t, 4.8)) }; },
  fail(t) { return { el: -20, er: 20, ed: 4, ms: 0, md: 1, off: 1, q: 1, sw: 1, hr: -10.5 * Math.tanh(2.6 * sin(t, 3.6)), tail: 38 + 2 * sin(t, LOOP), px: 2 * sin(t, 3.6) }; },
};
const QUICK = new Set(['eo', 'eh', 'es', 'ms', 'md', 'mo', 'bo', 'kl', 'kr', 'kw', 'wifi', 'txt', 'zz', 'sp', 'q', 'sw', 'ex', 'art']), LATE = new Set(['bo', 'txt', 'kl', 'kr']); // LATE: 물건을 내려놓은 뒤에 나온다
const TIME = { wake: .16, nap: .9, fail: .55 }; // 이 자세로 넘어갈 때 걸리는 시간(초). 적지 않은 것은 go에서 정한다

let state = '', next = '', want = '', work = 'write', thing = 'laptop', since = 0, start = 0, trade = '', high = 0, from = null, span = .5, cur = null, raf = 0, last = 0;
const calm = matchMedia('(prefers-reduced-motion:reduce)'), slots = [], clock = () => performance.now() / 1000;
const at = (s, t) => { const v = { ...BASE, tail: 8 * sin(t, LOOP), ...POSE[s](t) }; for (const k in v) v[k] ??= cur?.[k] ?? 0; return v; };

function go(s, now = clock()) {
  const was = state; if (s === 'done') thing = was && work === 'paint' ? 'card' : 'laptop'; if (s === 'write' || s === 'paint' || s === 'connect') work = s === 'paint' ? 'paint' : 'write';
  from = was && cur ? { ...cur } : null; state = s; since = now;
  if (from) {
    const lift = (v) => Math.abs((v.lo > .5 ? v.lap : v.card)) > 100, to = at(s, 0); high = lift(to) - lift(from); trade = (from.lo > .5) === (to.lo > .5) ? '' : to.lo > .5 ? 'lap' : 'card'; // trade: 새로 꺼내는 물건
    span = trade ? (high ? 1.15 : 1) : TIME[s] ?? (high ? .8 : was === 'wake' ? .45 : .5);
    // 치워 둔 물건은 먼 자리에서 날아오지 않고 책상 밑에서 올라온다. 노트북은 덮인 채로 올라와서 펴진다
    if (from.lo < .02) Object.assign(from, { lap: to.lap + 34, lapS: to.lapS * .8, lapR: to.lapR, lid: 1 }); if (from.co < .02) Object.assign(from, { card: to.card + 34, cardS: to.cardS * .8, cardR: to.cardR, p1: to.p1, p2: to.p2, p3: to.p3, p4: to.p4 });
    if (s === 'paint') since += from.co > .5 && from.p4 > .9 ? span - LOOP * .93 : span * .8; // 다 그린 그림을 들고 있었으면 내려놓은 뒤에 새 종이로 바꾼다
  }
  start = now; for (const c of slots) c.svg.setAttribute('class', `cat ${s}`);
}
function blend(now) { // 지금 보여 줄 숫자. 자세가 바뀐 직후에는 바뀌기 전의 숫자와 섞는다
  const to = at(state, now - since), u = from ? clamp((now - start) / span) : 1; if (u >= 1) { from = null; return to; }
  const e = u < .5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2, v = {};
  // 물건을 바꿀 때는 앞의 반 동안 들고 있던 것을 치우고, 뒤의 반 동안 새것을 꺼낸다. 앞발도 그때 함께 움직인다
  const away = smooth(clamp(u / .5)), out = smooth(clamp((u - .42) / .5));
  for (const k in to) {
    const up = to[k] > from[k]; let w = QUICK.has(k) ? clamp(u * 2.6) : k === 'lid' ? smooth(clamp(up ? u / .4 : (u - .5) / .5)) : e; if (LATE.has(k) && up) w = clamp((u - .55) / .3);
    if (trade) {
      if (k === 'lo' || k === 'co') w = up ? clamp((u - .44) / .08) : clamp((u - .34) / .14);
      else if (/^(lap|card)/.test(k)) w = k.startsWith(trade) ? out : away;
      else if (/^(p\d|art)$/.test(k)) w = trade === 'card' ? 1 : u < .48 ? 0 : 1; // 치우는 그림은 그려진 채로 들어간다
      else if (/^[lr][xy]$/.test(k) && high) w = high > 0 ? out : away;
      else if (k === 'lid' && !up) w = smooth(clamp((u - .7) / .3)); else if (LATE.has(k) && up) w = clamp((u - .8) / .2);
    }
    v[k] = mix(from[k], to[k], w);
  }
  return v;
}
const limb = (sx, hx, hy, side) => { // 어깨에서 앞발까지. 멀리 뻗을수록 바깥으로 휜다
  const up = clamp((160 - hy) / 110), x = sx + side * 8 * up, y = 147, b = side * clamp((Math.hypot(hx - x, hy - y) - 40) * .36, 0, 25);
  return `M${x.toFixed(1)} ${y} C${(mix(x, hx, .2) + b).toFixed(1)} ${mix(y, hy, .2).toFixed(1)} ${(mix(x, hx, .72) + b).toFixed(1)} ${mix(y, hy, .72).toFixed(1)} ${hx.toFixed(1)} ${hy.toFixed(1)}`;
};
function draw(c, v, now) {
  const set = (n, a, x) => { const id = n + a, s = String(x); if (c.seen[id] !== s) { c.seen[id] = s; (c.el[n] ??= c.svg.querySelector('.' + n)).setAttribute(a, s); } };
  const move = (n, x) => set(n, 'transform', x.replace(/-?\d+\.\d+/g, (d) => +(+d).toFixed(2))), show = (n, o) => { set(n, 'opacity', +o.toFixed(2)); set(n, 'visibility', o < .01 ? 'hidden' : 'inherit'); };
  const about = (x, y, sx, sy = sx) => `translate(${x} ${y}) scale(${sx} ${sy}) translate(${-x} ${-y})`;
  move('all', `translate(0 ${v.y}) ${about(120, 216, v.sx, v.sy)}`); move('shade', about(122, 222, 1 + v.y / 60)); move('tail', `rotate(${v.tail} 172 192)`);
  move('head', `translate(${v.hx} ${v.hy}) rotate(${v.hr} 120 138)`); move('el', `translate(0 ${v.ed}) rotate(${v.el} 80 66)`); move('er', `translate(0 ${v.ed}) rotate(${v.er} 160 66)`);
  const wink = Math.min(1 - .92 * bump(now % LOOP, 2.25, .11), clamp(v.eo * 2 - 1, .08)); // 눈 모양이 바뀔 때는 눈을 감았다 뜬다 for (const [n, x] of [[1, 96], [2, 144]]) { move('e' + n, about(x, 92, v.ew, v.ew * wink)); move('u' + n, `translate(${v.px} ${v.py}) ${about(x, 93, v.ps)}`); }
  for (const k of ['eo', 'eh', 'es', 'ms', 'md', 'mo']) show(k, v[k] > .5 ? 1 : 0); for (const k of ['off', 'art', 'wifi', 'txt', 'zz', 'sp', 'q', 'ex']) show(k, v[k]);
  show('lap', v.lo); move('lap', `translate(0 ${v.lap}) rotate(${v.lapR} 120 184) ${about(120, 184, v.lapS)}`); show('lid', v.lid > .02 ? 1 : 0); move('lid', about(120, 205, 1, Math.max(.02, v.lid)));
  show('card', v.co); move('card', `translate(0 ${v.card}) rotate(${v.cardR} 120 183) ${about(120, 183, v.cardS)}`); move('s1', about(72, 183, v.p1, 1)); move('s2', about(148, 174, v.p2)); move('s3', about(72, 204, v.p3, 1)); move('s4', about(98, 204, 1, v.p4));
  for (const [n, sx, x, y, side] of [['l', 84, v.lx, v.ly, -1], ['r', 156, v.rx, v.ry, 1]]) { const d = limb(sx, x, y - 3, side), up = clamp((120 - y) / 60); set('a' + n, 'd', d); set('b' + n, 'd', d); move('p' + n, `translate(${x} ${y}) scale(${1 - .3 * up})`); show('t' + n, 1 - up); }
  show('brush', v.bo); move('brush', `translate(${v.rx} ${v.ry})`);
  LIT.forEach((k, i) => show('k' + i, Math.max(k.right ? v.kr : v.kl, v.kw * bump((now + 1.2 - k.n * .09) % 1.2, .14, .14))));
  for (let i = 0; i < 3; i++) {
    if (v.wifi) show('w' + i, .12 + .88 * bump((now + 1.2 - i * .15) % 1.2, .55, .5)); const a = (now + 1.2 - i * .4) % 1.2 / 1.2, z = (now + LOOP - i * .35) % LOOP / LOOP;
    if (v.txt) { show('t' + i, clamp(a * 4) * clamp((1 - a) * 3.4)); move('t' + i, `translate(0 ${14 - 60 * a})`); } if (v.zz) { show('z' + i, clamp((z - .08) * 5) * clamp((.8 - z) * 5)); move('z' + i, `translate(${-6 + 11 * z} ${8 - 16 * z})`); }
  }
  if (v.sp) SPARK.forEach(([x, y], i) => { const h = Math.abs(sin(now + (i === 1 || i === 2 ? .4 : 0), 1.6)); show('x' + i, h); move('x' + i, `translate(${x} ${y}) scale(${.2 + .95 * h}) rotate(${45 * h})`); });
  if (v.q) move('q', `translate(0 ${-3 + 3 * sin(now, 1.2)}) rotate(${9 * sin(now, 1.2)} 208 52)`); if (v.ex) move('ex', `rotate(8 206 40) ${about(206, 54, .3 + .7 * v.ex + .25 * Math.sin(Math.PI * v.ex))}`);
  const w = now % 1.2 / 1.2; show('sweat', v.sw * clamp(w * 4) * clamp((1 - w) * 4)); if (v.sw) move('sweat', `translate(0 ${-4 + 24 * w * w})`);
}
function frame() {
  raf = 0; const now = clock(); if (!state) return;
  if (calm.matches) { cur = at(state, state === 'paint' ? 2.1 : .6); from = null; for (const c of slots) draw(c, cur, .6); return; } // 움직임을 줄인 기기에서는 자세만 바뀐다
  const t = now - start; if (state === 'nap' ? t > 6 : (state === 'write' || state === 'paint') && t > 18) go(state === 'nap' ? 'wake' : 'nap', now); else if (state === 'wake' && t > 1.05) go(next || want, now); else if (state === 'done' && t > 5.6) go('rest', now);
  if (now - last > .014) { last = now; cur = blend(now); for (const c of slots) if (c.near) draw(c, cur, now); } // 1초에 60번까지만 그린다
  if (slots.some((c) => c.near)) raf = requestAnimationFrame(frame);
}
const run = () => { raf ||= requestAnimationFrame(frame); };
const eyes = new IntersectionObserver((l) => { for (const e of l) { const c = slots.find((x) => x.at === e.target); if (c) c.near = e.isIntersecting; } run(); }); // 화면 밖에 있으면 쉰다

export function pose(p) {
  if (p === want) return; want = p;
  for (const el of document.querySelectorAll('.pet')) {
    const shown = !el.hidden; el.hidden = !p; if (!p) continue; if (!slots.some((c) => c.at === el)) { el.innerHTML = CAT; slots.push({ at: el, svg: el.firstChild, el: {}, seen: {}, near: true }); eyes.observe(el); }
    if (!shown && !calm.matches) el.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
  }
  if (!p) { state = ''; cur = null; return; }
  next = p; if (state === 'nap' && !calm.matches) go('wake'); else if (state !== 'wake') go(p); run(); // 졸고 있었으면 깜짝 깬 다음에 간다
}
