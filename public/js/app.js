import { computeFacts, weekLabel } from './facts.js';
import { baseCopy, promptFor, SYSTEM, parseCopy, caption, nextCopy } from './copy.js';
import { imagePrompt, planScenes } from './scene.js';
import { LocalAI, sleep } from './comfy.js';
import { Host, RemoteAI, paired } from './relay.js';
import { TEMPLATES, copyTemplate, blankTemplate, cleanTemplate } from './templates.js';
import { renderPage, loadBg, letters } from './render.js';
import { openEditor } from './editor.js';
import { fromBackdrops } from './backdrop.js';
import { allTemplates, putTemplate, removeTemplate, allEdits, putEdit, removeEdit } from './store.js';
import { storyOf, sayOf, picsOf, SAY } from './story.js';
import { startInbox, made, pack } from './inbox.js';
import { readHtml, newsHtml, shelfHtml, topNow, questionHtml, sourceHtml, hook, pageTitle } from './read.js';
import { splitNames, cardNames } from './pick.js';
import { attach } from './change.js';
import { NOTICE } from './notice.js';
import { move, stamp, slide, spread, zoom, toast, bars } from './motion.js';
import { startBelt } from './belt.js';
import { paperOf } from './paper.js';

const $ = (id) => document.getElementById(id), KEY = 'cardnews:v1';
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
const S = { slug: null, mode: 'example', tpl: saved.tpl || 'ballot', accents: saved.accents || {}, account: saved.account || '', work: {}, busy: false };
// PC의 QR을 찍은 폰이면 remote가 있고, PC에 대신 시킨다
const pair = paired(), remote = pair.token ? new RemoteAI(pair.token, (s) => pcShow(s)) : null, ai = remote || new LocalAI(); let inbox = null;
// 폰에는 로컬 AI가 없다. 연결하기 대신 PC의 QR을 찍게 한다
const phone = !remote && !!(navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1)); $('offline').hidden = phone || !!remote; $('onPhone').hidden = !phone;
addEventListener('hashchange', () => { if (/^#pc=/.test(location.hash)) location.reload(); });
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ tpl: S.tpl, accents: S.accents, account: S.account })); } catch { /* 저장 못 해도 동작은 한다 */ } };

// 화면을 여는 동안 느리거나 실패하면 알려 준다
const wait = opening.say; // 첫 HTML에 있다. 5초, 30초, 파일을 못 받았을 때의 안내도 거기서 한다
const want = document.body.dataset; // 소재 주소(/q/소재)로 들어왔을 때 서버가 적어 둔 것
const [questions, examples, pictures, changes] = await Promise.all([fetch('data/questions.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), fetch('examples/examples.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})), fetch('pictures/list.json').then((r) => (r.ok ? r.json() : [])).then((l) => new Set(l)).catch(() => new Set()), fetch('api/changes').then((r) => (r.ok ? r.json() : {})).catch(() => ({}))]);
// 이번 주에 답이 바뀐 소재면 그 이야기를 카드에 넣는다
const factsOf = (q) => attach(computeFacts(q), changes);
// 미리 그려 둔 그림: 소재 전용이 없으면 그 분야의 공용 그림을 쓴다
const pictureOf = (x) => { const k = [x.q.slug, `field-${x.field}`].find((n) => pictures.has(n)); return x.q.slug in examples ? `examples/${x.q.slug}.jpg` : k && `pictures/${k}.jpg`; };
const facts = Object.fromEntries(questions.map((q) => [q.slug, factsOf(q)]));
let [mine, edits] = await Promise.all([allTemplates().catch(() => []), allEdits().then((l) => new Map(l.map((x) => [x.id, x]))).catch(() => new Map())]);
// 기본 템플릿과 같은 번호로 저장된 것은 고칠 수도 지울 수도 없었다. 새 번호를 붙여 내 템플릿으로 바꾼다
for (const [i, t] of mine.entries()) if (TEMPLATES.some((x) => x.id === t.id)) { mine[i] = { ...copyTemplate(t, t.accent, `내 ${t.name}`.slice(0, 20)), made: t.made }; putTemplate(mine[i]).then(() => removeTemplate(t.id)).catch(() => {}); }
// 준비된 예시를 고친 것. 예시의 주가 바뀌면 내용도 달라지므로 버린다
for (const [id, x] of edits) if (facts[x.slug]?.week !== x.week) { edits.delete(id); removeEdit(id).catch(() => {}); }
const editOf = (slug, mode) => edits.get(`${slug}:${mode}`)?.work;
// 잠깐 있었던 칸을 넣어 저장한 템플릿은 막대와 표로 바꿔 보여 준다
for (const e of mine.flatMap((t) => t.pages).flatMap((p) => p.els)) { if (e.t === 'tally') Object.assign(e, { t: 'bars' }); if (e.t === 'chats') Object.assign(e, { t: 'votes', flat: true, rule: e.ink + '55', mark: undefined }); }
const list = () => [...TEMPLATES, ...mine], tpl = () => list().find((t) => t.id === S.tpl) || TEMPLATES[0];
const accentOf = (t) => S.accents[t.id] || t.accent, accent = () => accentOf(tpl());
const ready = () => Promise.all(mine.flatMap((t) => t.pages).map((p) => p.bgImg && loadBg(p.bgImg)));
const loadImg = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
// 준비된 그림의 2~4번째 장(pictures/이름_2.jpg). 없으면 첫 그림을 다르게 잘라 쓴다
const fillMore = (src, more) => { const k = src.split('/').pop().slice(0, -4); return Promise.all([2, 3, 4].filter((n) => pictures.has(`${k}_${n}`)).map(async (n) => { const i = await loadImg(`pictures/${k}_${n}.jpg`).catch(() => null); if (i) more[n] = i; })); };

// 자동으로 모은 소재는 준비된 예시가 없으므로 항상 로컬 방식이다
const found = {}, modeOf = (slug) => (found[slug] ? 'local' : S.mode);
// 그림을 다시 만들어도 전 그림을 남긴다. pics: [{ image: 그림 설명, blob 또는 src, moreBlobs, img, more }], at: 지금 보는 것
const KEEP = 5, imgOf = async (b) => { const u = URL.createObjectURL(b); try { return await loadImg(u); } finally { URL.revokeObjectURL(u); } };
async function openPic(w, n) {
  const p = w.pics[n]; if (!p.img) { const more = {}; for (const [k, b] of Object.entries(p.moreBlobs || {})) more[k] = await imgOf(b); if (p.src) await fillMore(p.src, more); p.more = more; p.img = await (p.blob ? imgOf(p.blob) : loadImg(p.src)); }
  w.at = n; w.img = p.img; w.blob = p.blob; w.more = p.more; w.moreBlobs = p.moreBlobs; if (p.image) { w.image = p.image; w.shots = { ...p.shots }; }
}
// 소재마다, 방식(예시/로컬)마다 작업 내용을 따로 보관한다
const work = (slug = S.slug, mode = modeOf(slug)) => (S.work[slug + mode] ??= (() => {
  const base = { ...baseCopy(facts[slug]), shots: {}, edits: {}, more: {}, moreBlobs: {} }, ex = examples[slug]?.week === facts[slug].week ? examples[slug] : null;
  if (mode === 'local') {
    const old = found[slug] ? found[slug].work : editOf(slug, mode), w = { ...base, first: base, ...(old && { title: old.title, sub: old.sub, image: old.image, shots: old.shots || {}, edits: old.edits || {} }), img: null };
    w.pics = old?.pics ? old.pics.map((p) => ({ ...p, more: {} })) : old?.blob ? [{ image: old.image, blob: old.blob, moreBlobs: old.more || {}, more: {} }] : []; w.at = Math.min(old?.at ?? 0, w.pics.length - 1);
    if (w.pics.length) openPic(w, w.at).then(() => { if (w === work()) draw(); }).catch(() => {});
    else if (found[slug] || remote) { w.src = pictureOf(found[slug] || { q: { slug } }); if (w.src) Promise.all([loadImg(w.src), fillMore(w.src, w.more)]).then(([i]) => { w.img ??= i; if (w === work()) draw(); }).catch(() => {}); }
    return w;
  }
  const first = { ...base, ...(ex && (facts[slug].trace ? { image: ex.image } : { title: ex.title, sub: ex.sub, image: ex.image })) }, old = editOf(slug, mode), w = { ...first, first, ...(old && { title: old.title, sub: old.sub, edits: old.edits || {} }), img: null };
  if (ex) w.got = Promise.all([loadImg(`examples/${slug}.jpg`), fillMore(`${slug}.jpg`, w.more)]).then(([i]) => { w.img = i; if (w === work()) draw(); }).catch(() => {});
  return w;
})());
// 고친 글과 만든 그림을 보관한다. 만든 카드는 보관함에, 준비된 예시는 따로 둔다. 처음 글로 돌아왔으면 지운다
const changed = (w) => w.title !== w.first.title || w.sub !== w.first.sub || Object.keys(w.edits).length > 0;
async function saveWork(slug, w) {
  if (found[slug]) return inbox?.save(slug, w); const mode = S.work[slug + 'local'] === w ? 'local' : 'example', id = `${slug}:${mode}`; showBack();
  if (!changed(w) && w.image === w.first.image && !Object.keys(w.shots).length && !w.pics?.length) { edits.delete(id); return removeEdit(id).catch(() => {}); }
  const x = { id, slug, week: facts[slug].week, at: Date.now(), work: pack(w) }; edits.set(id, x); await putEdit(x).catch(() => {});
}
let soon; const saveSoon = (slug, w) => { clearTimeout(soon); soon = setTimeout(() => saveWork(slug, w), 400); }; // 칸을 벗어나지 않고 새로고침해도 남게 한다
const showBack = () => { $('textBack').hidden = !!found[S.slug] || !changed(work()); };
const story = () => { const s = storyOf(facts[S.slug]), ed = work().edits; for (const k in s) Object.assign(s[k], ed[k]); return s; };
const data = () => ({ facts: facts[S.slug], story: story(), ...work(), week: weekLabel(facts[S.slug].week), account: S.account });

// 카드에 쓸 글자의 글꼴 조각을 다 받았으면 null. 화면 밖의 작은 판에 먼저 그려 어떤 글자가 필요한지 안다
const scratch = document.createElement('canvas'), need = () => { const d = data(); tpl().pages.forEach((_, i) => renderPage(scratch, tpl(), accent(), i, d, .05)); return letters(); };
let raf, asked = 0; const draw = () => { const me = ++asked; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const p = need(); if (!p) return drawNow(); Promise.race([p, new Promise((r) => setTimeout(r, 1500))]).then(() => { if (me === asked) drawNow(); }); }); };
function drawNow() {
  const d = data(), n = tpl().pages.length, box = $('cards'); if (box.querySelector('img')) box.replaceChildren(); if ($('templates').querySelector('img')) showTemplates(); // 미리 그려 둔 그림을 진짜 카드로 바꾼다
  while (box.children.length > n) box.lastChild.remove();
  while (box.children.length < n) { const g = document.createElement('figure'), c = document.createElement('canvas'); g.tabIndex = 0; g.role = 'button'; g.ariaLabel = `카드 ${box.children.length + 1} 크게 보기`; c.role = 'img'; c.ariaLabel = `카드 ${box.children.length + 1}`; g.append(c); box.append(g); }
  box.querySelectorAll('canvas').forEach((cv, i) => renderPage(cv, tpl(), accent(), i, d));
  // 지우는 중이라 사라지고 있는 버튼(.ghost)은 뺀다
  document.querySelectorAll('#templates button:not(.ghost)').forEach((b) => { const t = list().find((x) => x.id === b.dataset.id); if (!t) return; b.setAttribute('aria-checked', t === tpl()); b.tabIndex = t === tpl() ? 0 : -1; renderPage(b.firstChild, t, accentOf(t), 0, d, .3); });
  $('save').textContent = `카드 ${n}장 저장`; $('tplMine').hidden = !tpl().custom; stamp($('templates'));
  letters()?.then((ok) => { if (ok) draw(); }); // 기다리다 먼저 그렸으면 글꼴이 온 뒤에 다시 그린다
}
// 고른 소재를 주소에 적어, 새로고침하거나 링크를 보내도 같은 소재가 열리게 한다
let opened = false;
function address(f) { const p = !opened && location.pathname === '/' ? '/' : `/q/${f.slug}`; if (location.pathname !== p) history.replaceState(null, '', p); opened = true; inbox?.badge(); }
const markNews = () => document.querySelectorAll('#news a[data-slug]').forEach((a) => (a.dataset.slug === facts[S.slug].slug ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
const top = () => { $('cards').scrollTo({ left: 0 }); const r = $('cards').getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) $('stage').scrollIntoView({ behavior: 'smooth' }); };
const paper = () => paperOf(facts[S.slug]?.slug || S.slug); // 찾아 둔 이야기도 그 소재의 종이색을 쓴다
let seenSlug; function sync() {
  queueMicrotask(() => { if ($('stage').dataset.paper !== paper()) spread(paper(), false); }); // 소재가 바뀌었는데 종이를 안 바꾼 곳이 있어도 색은 늘 맞춘다
  const f = facts[S.slug], w = work(); markNews(); if (seenSlug !== S.slug) { seenSlug = S.slug; document.querySelectorAll('.steps .ok').forEach((e) => e.classList.remove('ok')); }
  { const all = [...document.querySelectorAll('#topics button')], on = all.find((b) => b.dataset.slug === S.slug); all.forEach((b, i) => { b.setAttribute('aria-checked', b === on); b.tabIndex = b === on || (!on && !i) ? 0 : -1; }); }
  $('question').innerHTML = questionHtml(f); $('src').innerHTML = sourceHtml(f); // 두 글 모두 read.js에서 특수문자를 바꿔 넣는다
  const q = found[S.slug]?.q || questions.find((x) => x.slug === S.slug); const shown = $('read').firstElementChild?.open; $('read').innerHTML = readHtml(f, w.title, !Object.keys(splitNames(q, cardNames(f))).length); if (shown) $('read').firstElementChild.open = true; // 펼쳐 둔 근거는 소재를 바꿔도 펼쳐 둔다
  address(f); opening.ready(); wait('');
  $('title').value = w.title; $('sub').value = w.sub; $('scene').value = w.image; $('accent').value = accent();
  const local = modeOf(S.slug) === 'local'; $('local').hidden = $('scenebox').hidden = !local; $('exnote').hidden = local; $('seg').hidden = !!found[S.slug]; inbox?.mark(S.slug); showLines(); showShots(); showBack(); picNav(); draw();
}
// 템플릿이 쓰는 장 제목과 요점만 고칠 수 있게 보여준다
function showLines() {
  const s = story(), w = work(), P = tpl().pages, rows = [], seen = new Set(), first = P.findIndex((p) => p.els.some((e) => e.str?.includes('{sub}')));
  P.forEach((p, i) => {
    const k = sayOf(P, i), has = (t) => p.els.some((e) => e.str?.includes(t)), subs = p.els.filter((e) => e.str?.includes('{sub}')).length - (i === first ? 1 : 0); if (seen.has(k)) return; seen.add(k);
    const add = (name, prop, area, get, set) => { const l = document.createElement('label'), x = document.createElement(area ? 'textarea' : 'input'), id = `line-${k}-${prop}`; x.id = l.htmlFor = id; if (area) x.rows = area; else x.type = 'text'; x.maxLength = 600; x.value = get(s[k][prop]); x.oninput = () => { (w.edits[k] ??= {})[prop] = set(x.value); draw(); saveSoon(S.slug, w); }; x.onchange = () => saveWork(S.slug, w); l.append(`${i + 1}장 ${name} `, x); rows.push(l); }, same = (v) => v;
    if (has('{tag}')) add('이름표', 'tag', 0, same, same); if (has('{head}')) add('제목', 'head', 2, same, same);
    if (p.els.some((e) => e.t === 'points') || subs > 0) add('요점 (한 줄에 하나씩)', 'points', 4, (v) => v.join('\n'), (v) => v.split('\n').map((t) => t.trim()).filter(Boolean));
  });
  $('lines').hidden = !rows.length; $('linesBox').replaceChildren(...rows);
}

// 장마다 다른 그림 설명. shots: { 2: 설명, own: { 2: true } }, own은 사용자가 직접 적은 것. 비워 두면 AI가 정한다
const pageOf = (t, n) => t.pages.findIndex((p) => p.els.some((e) => e.t === 'image' && (e.pic || 1) === n)) + 1;
function showShots() {
  const w = work(), t = tpl(); $('sceneNo').textContent = `${pageOf(t, 1) || 1}장 `; w.shots ??= {};
  $('shots').replaceChildren(...picsOf(t).filter((n) => n > 1).map((n) => {
    const l = document.createElement('label'), x = document.createElement('textarea'); x.id = l.htmlFor = `shot-${n}`; x.rows = 2; x.maxLength = 300; x.value = w.shots[n] || ''; x.placeholder = '비워 두면 AI가 다른 장면을 정합니다';
    x.oninput = () => { w.shots[n] = x.value; (w.shots.own ??= {})[n] = !!x.value.trim(); saveSoon(S.slug, w); }; x.onchange = () => saveWork(S.slug, w); l.append(`${pageOf(t, n)}장 그림 설명 `, x); return l;
  }));
}

for (const q of questions) { const b = document.createElement('button'); b.type = 'button'; b.role = 'radio'; b.dataset.slug = q.slug; b.textContent = q.topic; b.onclick = () => { S.slug = q.slug; sync(); top(); spread(paper()); }; $('topics').append(b); }
function showTemplates() { move(() => [...$('templates').querySelectorAll('button')], (e) => e.dataset.id, () => $('templates').replaceChildren(...list().map((t) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = t.id; b.role = 'radio'; b.append(document.createElement('canvas'), t.name); b.onclick = () => { const d = Math.sign(list().indexOf(t) - list().indexOf(tpl())); S.tpl = t.id; keep(); sync(); $('cards').scrollTo({ left: 0 }); if (d) slide($('cards'), d); }; return b; }))); }
if (!$('templates').querySelector('img')) showTemplates(); // 미리 그려 둔 그림이 있으면 진짜 카드와 함께 바꾼다

// --- 내 템플릿 ---
async function store(t) {
  try { await putTemplate(t); } catch { done('이 브라우저에 저장하지 못했습니다. 창을 닫으면 템플릿이 사라집니다'); }
  mine = mine.some((x) => x.id === t.id) ? mine.map((x) => (x.id === t.id ? t : x)) : [...mine, t].sort((a, b) => a.made - b.made);
  S.tpl = t.id; delete S.accents[t.id]; keep(); await ready(); showTemplates(); sync();
}
const edit = async (t) => { const r = await openEditor(t, () => ({ ...data(), account: S.account || '@내 계정' })); if (r) await store({ ...r, made: r.made || Date.now() }); };
$('tplCopy').onclick = () => edit(tpl().custom ? { ...tpl(), accent: accent() } : copyTemplate(tpl(), accent(), `내 ${tpl().name}`.slice(0, 20))); $('tplBlank').onclick = () => edit(blankTemplate()); $('tplEdit').onclick = () => (tpl().custom ? edit({ ...tpl(), accent: accent() }) : $('tplCopy').click());
$('tplDelete').onclick = async () => { const t = tpl(), color = S.accents[t.id]; if (!t.custom) return; // 기본 템플릿은 지우지 않는다
  await removeTemplate(t.id).catch(() => {}); mine = mine.filter((x) => x !== t); S.tpl = TEMPLATES[0].id; keep(); showTemplates(); sync(); toast(`"${t.name}" 템플릿을 지웠습니다`, async () => { await store(t); if (color) { S.accents[t.id] = color; keep(); sync(); } }); };
$('tplExport').onclick = () => { const { name, pages } = tpl(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ name, accent: accent(), pages })], { type: 'application/json' })); a.download = `${name}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); };
// 내가 만든 배경 그림으로 템플릿 만들기. 빈 곳에 칸을 놓은 채로 편집기를 연다
$('tplPhoto').onchange = async (e) => {
  const files = [...e.target.files], n = $('photoNote'), say2 = (m, bad) => { n.className = bad ? 'soft bad' : 'soft'; n.textContent = m; }; e.target.value = ''; if (!files.length) return; say2('배경에서 빈 곳을 찾는 중입니다.');
  let r; try { r = await fromBackdrops(files); } catch (x) { return say2(/그림/.test(x.message) ? x.message : '이 배경은 읽지 못했습니다. PNG나 JPG 그림을 올려 주세요.', true); }
  await Promise.all(r.tpl.pages.map((p) => loadBg(p.bgImg))); await edit(r.tpl);
  say2(mine.some((t) => t.id === r.tpl.id) ? `내 배경 ${r.used}장으로 템플릿을 만들었습니다. 이제 "제작"만 누르면 여기에 채워집니다.${r.extra ? ` 배경은 5장까지 써서 ${r.extra}장은 뺐습니다.` : ''}` : '저장하지 않고 닫아서 만들지 않았습니다. 배경을 다시 올려 주세요.');
};
$('tplImport').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { await store({ ...cleanTemplate(JSON.parse(await f.text())), made: Date.now() }); done('템플릿을 불러왔습니다'); } catch { done('템플릿 파일이 아닙니다'); } };

$('accent').oninput = (e) => { S.accents[S.tpl] = e.target.value; keep(); draw(); };
$('account').value = S.account; $('account').oninput = (e) => { S.account = e.target.value; keep(); draw(); };
for (const [id, k] of [['title', 'title'], ['sub', 'sub'], ['scene', 'image']]) { $(id).oninput = (e) => { const w = work(); w[k] = e.target.value; if (k === 'image') ((w.shots ??= {}).own ??= {})[1] = !!w.image.trim(); draw(); saveSoon(S.slug, w); }; $(id).addEventListener('change', () => saveWork(S.slug, work())); }
$('textBack').onclick = () => {
  const slug = S.slug, w = work(), was = { title: w.title, sub: w.sub, edits: w.edits }, put = (o) => { Object.assign(w, o); saveWork(slug, w); if (S.slug === slug) sync(); };
  put({ title: w.first.title, sub: w.first.sub, edits: {} }); toast('처음 글로 되돌렸습니다', () => put(was)); $('title').focus({ preventScroll: true });
};
document.querySelectorAll('[name=mode]').forEach((r) => { r.onchange = () => { S.mode = r.value; sync(); }; });

// --- 로컬 AI ---
// 고양이의 자세. 글과 어긋나지 않게 say 하나에서 함께 바꾼다. 따로 정하지 않으면 안 될 때는 갸우뚱하고, 나머지 안내에서는 나오지 않는다. null이면 하던 자세를 그대로 둔다
let cat; const pose = (p) => { if (cat || p) (cat ??= import('./cat.js')).then((m) => m.pose(p)).catch(() => { cat = null; }); };
const say = (m, bad, p = bad ? 'fail' : '') => { if (p !== null) pose(p); for (const id of remote ? ['status', 'pcState'] : ['status']) { $(id).textContent = m; $(id).classList.toggle('bad', !!bad); } };
const stay = (e) => e.preventDefault(); // 만드는 중에 창을 닫으려 하면 브라우저가 한 번 묻는다
const lock = (on) => { S.busy = on; (on ? addEventListener : removeEventListener)('beforeunload', stay); for (const id of ['connect', 'both', 'copyOnly', 'imgOnly', 'pcMake']) $(id).disabled = on; picNav(); };
function picNav() {
  const w = S.slug && modeOf(S.slug) === 'local' ? work() : null, n = w?.pics.length || 0; $('picNav').hidden = n < 2; if (n < 2) return;
  $('picNo').textContent = `그림 ${w.at + 1} / ${n}`; $('picPrev').disabled = S.busy || w.at < 1; $('picNext').disabled = S.busy || w.at >= n - 1;
}
const turn = (d) => async () => { if (S.busy) return; const slug = S.slug, w = work(slug, 'local'), n = w.at + d; if (!w.pics[n]) return; try { await openPic(w, n); } catch { return say('그림을 불러오지 못했습니다.', true); } if (S.slug === slug) { sync(); slide($('cards'), d); } await saveWork(slug, w); };
$('picPrev').onclick = turn(-1); $('picNext').onclick = turn(1);
$('connect').onclick = async () => {
  lock(true); say('찾는 중입니다. 브라우저가 물으면 허용을 눌러 주세요.', false, 'connect');
  const r = await ai.connect().catch((e) => ({ state: 'error', e })); lock(false);
  aiIs(r.state === 'ok'); $('share').hidden = r.state !== 'ok' && !host.on;
  if (r.state === 'ok') return say(`연결됐습니다. ${r.gpu}`, false, 'done');
  const perm = await navigator.permissions?.query({ name: 'loopback-network' }).catch(() => navigator.permissions.query({ name: 'local-network-access' })).catch(() => null);
  say(perm?.state === 'denied' ? '브라우저에서 이 사이트의 로컬 네트워크 접근이 차단돼 있습니다. 주소창 왼쪽 아이콘을 눌러 허용으로 바꿔 주세요.'
    : r.state === 'blocked' ? 'ComfyUI는 켜져 있지만 이 사이트의 접속을 막고 있습니다. 위의 "로컬 AI 켜기 파일"로 켜 주세요.'
    : r.state === 'models' ? `필요한 것이 없습니다: ${r.missing.join(', ')}. "로컬 AI 켜기 파일"을 실행하면 받을 수 있습니다.`
    : '켜져 있는 로컬 AI를 찾지 못했습니다. "로컬 AI 켜기 파일"을 먼저 실행해 주세요.', true);
};
$('scan').onclick = async () => { const { scan } = await import('./scan.js').catch(() => ({})); if (!scan) return say('카메라 기능을 받지 못했습니다. 인터넷 연결을 확인해 주세요.', true); const token = await scan($('scanBox')); if (token) location.hash = `pc=${token}`; };
$('scanOff').onclick = () => $('scanBox').close();
// 폰에서도 쓰기 (PC 쪽). 어디가 끊겼는지 나눠 알린다: 이 PC의 인터넷, 사이트 서버, 로컬 AI
let link = {}, aiOff = false;
const shareSay = () => { $('shareState').textContent = link.state === 'prep' ? '연결을 준비하는 중입니다.' : link.state === 'retry' ? (navigator.onLine ? '사이트 서버와 이어지지 않아 다시 연결하는 중입니다.' : '인터넷이 끊겨 다시 연결하는 중입니다.') : link.state === 'moved' ? '' : aiOff ? '로컬 AI가 꺼져 있습니다. 켜면 폰에서 쓸 수 있습니다.' : link.phones ? `폰 ${link.phones}대가 연결됐습니다.` : '폰을 기다리는 중입니다.'; };
const aiIs = (on) => { aiOff = !on; $('offline').hidden = on; $('online').hidden = !on; shareSay(); };
const alive = () => ai.get('/system_stats').then(() => true, (e) => !(e instanceof TypeError)); // 느린 것은 꺼진 것으로 보지 않는다
const host = remote ? null : new Host(ai, (s) => {
  if (s.state === 'work') return say(s.kind === 'text' ? '폰에서 시킨 문구를 쓰는 중입니다.' : '폰에서 시킨 그림을 그리는 중입니다.', false, s.kind === 'text' ? 'write' : 'paint');
  if (s.state === 'idle') { if (!ai.base) aiIs(false); return S.busy || (s.why ? say(s.why, true) : say('폰에서 시킨 것을 만들어 보냈습니다.', false, 'done')); }
  $('shareBox').hidden = !host.on; $('shareOn').hidden = host.on; if (host.on) $('share').hidden = false;
  link = s; shareSay(); $('shareWin').textContent = s.window ? '이 사이트 창은 닫아도 됩니다. PC와 검은 창(로컬 AI 켜기)만 켜 두세요. 폰을 이어 둔 동안 PC는 절전으로 들어가지 않습니다.' : '지금은 이 사이트 창을 열어 두어야 합니다. 위의 "로컬 AI 켜기 파일"을 새로 받아 실행하면 닫아도 됩니다.';
  if (s.state === 'moved') say('다른 창에서 폰을 연결했습니다. 이 창에서 쓰려면 "폰에서도 쓰기"를 다시 누르세요.');
});
async function share(auto) {
  // 폰과 PC를 잇는 길(/relay)은 배포한 사이트에만 있다. 개발 서버의 주소(localhost)는 폰에서 열 수도 없다
  const road = await fetch('/relay').then((r) => r.status, () => 0);
  if (road === 404) return auto || say('지금 보는 주소는 이 PC에서만 열려서 폰을 연결할 수 없습니다. 폰 연결은 공개된 사이트에서 써 주세요.', true);
  if (!auto && !road) return say(navigator.onLine ? '사이트 서버와 이어지지 않습니다. 잠시 뒤 다시 눌러 주세요.' : '인터넷이 끊겨 있습니다. 연결한 뒤 다시 눌러 주세요.', true);
  if (!auto && !(ai.base && await alive())) { aiIs(false); return say('로컬 AI가 꺼져 있습니다. 켜고 "연결하기"를 누른 뒤에 폰을 연결해 주세요.', true); }
  const { default: qr } = await import('./qrcode.js'); host.start().catch(() => {}); const q = qr(0, 'M'); q.addData(host.link); q.make();
  const n = q.getModuleCount(), k = 8, m = 4, c = $('qr'), x = c.getContext('2d'); c.width = c.height = (n + m * 2) * k; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let i = 0; i < n; i++) if (q.isDark(r, i)) x.fillRect((i + m) * k, (r + m) * k, k, k);
}
let asking = false; setInterval(async () => { // 폰을 이어 둔 동안 로컬 AI가 꺼지거나 다시 켜지면 화면에도 알린다
  if (!host?.on || S.busy || asking) return; asking = true; const on = ai.base ? await alive() : (await ai.connect().catch(() => ({}))).state === 'ok'; asking = false; if (host.on && !S.busy && on === aiOff) aiIs(on); if (on) host.offer();
}, 10000);
$('shareOn').onclick = () => share().catch(() => say('QR을 만들지 못했습니다. 새로고침한 뒤 다시 눌러 주세요.', true)); $('shareOff').onclick = () => { host.stop(); $('shareBox').hidden = true; $('shareOn').hidden = false; say('폰 연결을 끊었습니다. 전에 찍은 QR은 더 쓸 수 없습니다.'); };
// PC의 AI로 만들기 (폰 쪽)
function pcShow(s) {
  const on = s === 'on', over = s === 'over'; $('pcBar').hidden = false; $('online').hidden = !on; $('offline').hidden = true; $('onPhone').hidden = !over; $('pcMake').hidden = !on; $('pcOff').hidden = over;
  if (S.busy && !over) return on || say('PC와 끊겨 다시 잇는 중입니다. 이어지면 계속합니다.', false, 'connect');
  say(on ? 'PC와 연결됐습니다. 마음에 드는 소재를 고르고 누르세요.' : over ? 'PC와 연결이 끊겼습니다. 다시 쓰려면 PC 화면의 QR을 찍어 주세요.' : s === 'pcoff' ? 'PC를 기다리는 중입니다. PC에서 "로컬 AI 켜기" 파일을 실행해 주세요.' : s === 'full' ? '폰은 3대까지 연결할 수 있습니다. 다른 폰에서 연결을 끊어 주세요.' : 'PC와 다시 연결하는 중입니다.', over || s === 'full', on ? 'done' : over || s === 'full' ? 'fail' : 'connect');
}
$('pcMake').onclick = () => { if (modeOf(S.slug) !== 'local') { document.querySelector('[name=mode][value=local]').checked = true; S.mode = 'local'; sync(); } $('both').click(); };
$('pcOff').onclick = () => { remote.stop(); location.reload(); };
// 준비된 그림을 그릴 때 쓴 장면 설명이 있으면 그것을 쓰고, 없는 소재만 로컬 AI가 정한다
let scenes;
const PLAN = 3; // 장면 정하는 방식이 바뀌면 올린다. 예전 방식으로 정한 장면은 다시 정한다
// 네 장의 장면을 정한다. 표지 설명을 고쳤으면 다시 정하되, 직접 적은 설명은 그대로 둔다
async function plan(f, w, pics) {
  scenes ??= await fetch('data/scenes.json').then((r) => (r.ok ? r.json() : {})).catch(() => null);
  const old = w.shots || {}, own = { ...old.own }; if (old.v !== PLAN && w.image.trim() && w.image !== scenes?.[f.slug]) own[1] = true; // 전에 직접 적어 둔 표지 설명을 지킨다
  const same = old.v === PLAN && old.of === w.image && !!w.image.trim(), have = {};
  for (const n of [2, 3, 4]) if (old[n]?.trim() && (same || own[n])) have[n] = old[n];
  if (!same || pics.some((n) => n > 1 && !have[n])) {
    say('장마다 그릴 장면을 정하는 중', false, 'write');
    const got = await planScenes((p, sys) => ai.text(p, sys), { topic: f.topic, slug: f.slug, idea: scenes?.[f.slug] || w.image.trim(), own: same || own[1] ? w.image.trim() : '', names: f.names, pics, have }); w.image = got[1]; Object.assign(have, got);
  }
  w.shots = { 2: have[2], 3: have[3], 4: have[4], own, of: w.image, v: PLAN }; if (w === work()) sync();
}
async function makeCopy(slug, w, first) { // first: 카드를 처음 만드는 중이면 원래 문구에서 시작한다
  const f = facts[slug], base = baseCopy(f), seen = first ? [] : (w.seen ||= []), put = (c, note = '') => { Object.assign(w, c); (w.seen ||= []).push(c.title); if (w === work()) sync(); return note; }; let r, half = null, again = 0; if (!first) seen.push(w.title);
  if (f.trace) return put(first ? { title: base.title, sub: base.sub } : nextCopy(f, w, seen)); // 근거 소재의 제목은 센 숫자를 그대로 써야 해서 코드가 쓴다. 누를 때마다 다른 문구로 바꾼다
  for (let i = 1; i <= 5 && again < 2 && !(half && i > 3); i++) {
    r = parseCopy(await ai.text(promptFor(f), SYSTEM, (s) => say(`문구를 쓰는 중 (${i}번째 시도, ${s}초)`, false, 'write')), f, base);
    if (r.half && !seen.includes(r.half.title)) half ??= r.half;
    if (r.error) continue; if (seen.includes(r.title)) { again++; continue; } // 이미 쓴 제목이면 한 번 더 쓰게 한다
    return put({ title: r.title, sub: r.sub });
  }
  if (half) return put({ title: half.title, sub: half.sub }); // 제목만 쓸 만했으면 보조 문장만 기본으로 채운다
  return put(nextCopy(f, w, seen), `AI가 ${again ? '이미 쓴 제목을 또 써서' : '쓴 문구가 검사를 통과하지 못해'} 준비해 둔 문구로 바꿨습니다. `);
}
async function makeImage(f, w) {
  const t = tpl(), pics = picsOf(t); await plan(f, w, pics);
  const p = { image: w.image, shots: { ...w.shots }, img: null, blob: null, more: {}, moreBlobs: {} }; // 템플릿이 쓰는 그림 수만큼 그린다
  if (!w.pics.length && (w.img || w.src)) { w.pics.push({ image: '', src: w.src, blob: w.blob || null, img: w.img, more: w.more, moreBlobs: w.moreBlobs }); w.at = 0; }
  try {
    for (const [n, pic] of pics.entries()) {
      const b = await ai.image(imagePrompt(p.image, t.look, pic, p.shots[pic]?.trim(), p.shots.own[pic]), (s) => say(`그림을 그리는 중 (${pics.length}장 중 ${n + 1}번째, ${s}초). 한 장에 1분쯤 걸립니다.`, false, 'paint')), i = await imgOf(b);
      if (pic === 1) { p.img = i; p.blob = b; } else { p.more[pic] = i; p.moreBlobs[pic] = b; }
      w.img = p.img || w.img; w.blob = p.blob; w.more = p.more; w.moreBlobs = p.moreBlobs; if (w === work()) draw();
    }
  } catch (e) { if (w.pics.length) { await openPic(w, w.at); w.image = p.image; w.shots = p.shots; if (w === work()) draw(); } throw e; } // 도중에 실패하면 전 그림으로 돌려놓는다
  p.img ??= w.img; w.pics.push(p); if (w.pics.length > KEEP) w.pics.splice(w.pics[0].src ? 1 : 0, 1); w.at = w.pics.length - 1;
}
const job = (fn) => async () => {
  if (S.busy) return; const slug = S.slug, w = work(slug, 'local'); lock(true);
  try { const note = await fn(slug, w) || ''; await saveWork(slug, w); say(`${note}${facts[slug].topic} 카드가 완성됐습니다. (${w.made = (w.made || 0) + 1})`, false, 'done'); } // 저장까지 끝난 뒤에 알린다
  catch (e) {
    const lost = !remote && e instanceof TypeError, stuck = !remote && e.name === 'TimeoutError'; if (lost || stuck) aiIs(false);
    say(lost ? '로컬 AI와 연결이 끊겼습니다. 켜져 있는지 확인하고 다시 연결해 주세요.' : stuck ? '로컬 AI가 1분 동안 응답하지 않습니다. 로컬 AI 창을 닫고 다시 켠 뒤 연결해 주세요.' : e.message || '로컬 AI가 준 그림을 열지 못했습니다. 다시 눌러 주세요.', true);
  } finally { lock(false); }
};
$('both').onclick = job(async (s, w) => { const note = await makeCopy(s, w, !w.made); await makeImage(facts[s], w); return note; });
$('copyOnly').onclick = job(makeCopy); $('imgOnly').onclick = job((s, w) => makeImage(facts[s], w));

zoom($('cards')); addEventListener('resize', () => stamp($('templates')));
$('read').addEventListener('click', (e) => { const d = e.target.closest('summary')?.parentElement; if (d && !d.open) requestAnimationFrame(() => bars(d)); });

// --- 저장, 복사 ---
const done = (m, ms = 4000) => { $('done').textContent = m; setTimeout(() => { if ($('done').textContent === m) $('done').textContent = ''; }, ms); };
// 인스타그램은 여러 장을 고르면 정사각형으로 잡아 위아래를 자른다. 사이트가 바꿀 수 없어서 올리기 바로 전에 알린다
const CROP = '인스타그램에서 사진을 고른 뒤 "비율"을 누르고 "세로 방향"을 골라 주세요. 정사각형으로 두면 위아래가 잘립니다.';
const tick = (id) => $(id).closest('li').classList.add('ok'); // 번호가 ✓로 바뀐다. 소재를 바꾸면 번호로 돌아온다
// 하나만 고르는 목록은 화살표로 옮긴다. Tab은 고른 것에만 멈춘다
for (const id of ['templates', 'topics']) $(id).addEventListener('keydown', (e) => {
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], all = [...$(id).querySelectorAll('[role=radio]')], i = all.indexOf(e.target); if (!d || i < 0) return;
  e.preventDefault(); const b = all[(i + d + all.length) % all.length]; b.click(); b.focus({ preventScroll: id === 'topics' });
});
$('skip').onclick = (e) => { e.preventDefault(); $('cards').focus(); };
$('save').onclick = async () => {
  await need(); drawNow();
  const files = await Promise.all([...document.querySelectorAll('#cards canvas')].map((c, i) => new Promise((ok) => c.toBlob((b) => ok(new File([b], `${facts[S.slug].topic}-${i + 1}.png`, { type: 'image/png' })), 'image/png'))));
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files })) { try { await navigator.share({ files }); tick('save'); return done(`저장했습니다. ${CROP}`, 6e4); } catch (e) { if (e.name === 'AbortError') return; } }
  for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 12e4); await new Promise((r) => setTimeout(r, 250)); }
  // 처음 여러 장을 받으면 브라우저가 허용할지 묻고, 허용하기 전에는 첫 장만 저장된다. 사이트는 그 결과를 알 수 없다
  tick('save'); done(files.length > 1 ? `카드 ${files.length}장을 내려받습니다. 브라우저가 물으면 허용을 눌러 주세요. 1장만 저장됐다면 허용한 뒤 다시 눌러 주세요.` : '카드 1장을 저장했습니다', 15000);
};
$('insta').onclick = () => done(CROP, 6e4);
$('caption').onclick = async () => {
  const t = caption(facts[S.slug], work().title, weekLabel(facts[S.slug].week), !!work().img);
  try { await navigator.clipboard.writeText(t); tick('caption'); done(`게시글 문구를 복사했습니다. ${CROP}`, 6e4); } catch { done('복사하지 못했습니다. 브라우저의 클립보드 권한을 확인해 주세요'); }
};

S.slug = (questions.find((q) => q.slug === want.slug) || questions[0]).slug; await ready();
if (editOf(S.slug, 'local')?.pics.length && (edits.get(`${S.slug}:local`).at > (edits.get(`${S.slug}:example`)?.at || 0))) { S.mode = 'local'; document.querySelector('[name=mode][value=local]').checked = true; } // 내 AI로 그려 둔 것이 있으면 그것을 보여 준다
const later = want.slug && (want.slug !== S.slug || facts[S.slug].week < want.now); // 준비된 예시가 아니거나, 예시보다 새로운 주의 답이 있는 소재는 답변을 받은 뒤에 그린다
if (!later) await need();
if (!later && $('cards').querySelector('img')) await Promise.race([work().got, new Promise((r) => setTimeout(r, 4000))]); // 카드에 넣을 그림까지 받은 뒤에 바꿔야 깜빡이지 않는다
if (!later) { sync(); if (want.slug === '') wait(NOTICE.noTopic); } else wait(`"${want.topic}" 카드를 만드는 중입니다.`);

// --- 찾아 둔 소재 ---
if (!$('news').children.length) { $('news').innerHTML = newsHtml(changes); $('now').innerHTML = topNow(changes); $('h-auto').insertAdjacentHTML('afterend', shelfHtml(changes)); }
startBelt($('rail'), $('belt'), $('railPrev'), $('railNext'));
inbox = await startInbox({
  add(item) { found[item.id] = item; facts[item.id] ??= factsOf(item.q); },
  drop(id) { if (S.slug === id) { S.slug = questions[0].slug; sync(); } delete found[id]; },
  title: (id) => baseCopy(facts[id]).title,
  pageTitle: () => (opened && location.pathname !== '/' ? pageTitle(facts[S.slug].topic, hook(facts[S.slug])) : '카드뉴스 생성기'),
  busy: () => S.busy, wait: (m) => wait(m), top, marked: markNews,
  // 로컬 AI가 연결돼 있지 않으면 그림까지 있는 준비된 예시를 먼저 보여준다
  ready(slug, week, ask) { // ask면 있는지만 알려 준다. 준비된 예시가 이 소재의 주와 다르면 답변을 새로 받아야 제목과 내용이 맞는다
    if (ai.base || !questions.some((x) => x.slug === slug && (!week || x.week === week))) return false; if (ask) return true;
    S.slug = slug; S.mode = 'example'; document.querySelector('[name=mode][value=example]').checked = true; sync(); top(); spread(paper()); return true;
  },
  // 제작: 고른 소재를 지금 템플릿에 끼워 넣고, 로컬 AI가 연결돼 있으면 문구와 그림까지 만든다
  make(id, look) { // look: 보여 주기만 한다. 로컬 AI를 스스로 돌리지 않는다
    if (S.busy) return say('지금 만드는 카드가 끝나면 다시 눌러 주세요.', true, null);
    S.slug = id; sync(); top(); spread(paper());
    if (made(found[id].work)) return say('전에 만든 카드입니다. 다시 만들 수도 있습니다.');
    if (ai.base && !look) return $('both').click();
    if (remote) return say(remote.pc ? '준비된 그림을 넣었습니다. 아래 버튼을 누르면 PC의 AI로 새로 만듭니다.' : '준비된 그림을 넣었습니다. PC와 이어지면 새로 만들 수 있습니다.');
    say(ai.base ? '준비된 그림을 넣었습니다. "문구와 그림 만들기"를 누르면 내 PC의 AI로 새로 만듭니다.' : '템플릿에 내용과 준비된 그림을 넣었습니다. 이대로 저장해도 되고, 로컬 AI를 연결하면 문구와 그림을 새로 만들어 줍니다.');
  },
});
if (remote) remote.dial(); else if (pair.own) say('이 PC가 연결을 받는 쪽입니다. QR은 폰으로 찍어 주세요.');
// 전에 폰을 연결해 둔 PC면 새로고침해도 이어서 받는다
if (host?.saved) Promise.race([ai.connect().then((r) => aiIs(r.state === 'ok')).catch(() => {}), sleep(4000)]).then(() => share(true)).catch(() => {});
if (later) { opening.ready(); if (!(await inbox.open({ slug: want.slug, topic: want.topic, field: want.field, week: want.week || undefined }))) { const m = $('wait').textContent; sync(); wait(m); } }
