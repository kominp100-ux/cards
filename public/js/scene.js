// 카드 그림에 그릴 장면. 소재의 주인공 하나를 네 장 모두에 두고, 장마다 상황만 바꾼다.
// 장면은 로컬 AI가 정하고, 여기서는 주인공이 빠졌거나 앞 장과 겹치거나 카드에 안 어울리는 장면을 거른다.
const BACK = ['deep green', 'tomato red', 'cobalt blue', 'warm yellow', 'soft pink', 'teal'], CLEAN = 'plain unbranded objects with blank unprinted surfaces, no text, no letters, no logo, no people';
// 장마다 찍는 방식도 다르다. 장면을 못 정한 장은 표지 장면을 이 방식으로만 바꿔 그린다
const SHOT = { 1: '', 2: 'Macro close-up shot, the detail fills the frame. ', 3: 'Wide shot showing the whole place around it. ', 4: 'Three-quarter view from slightly above, neatly arranged. ' };
export function imagePrompt(cover, look, pic = 1, scene = '', own = false) {
  const s = `${scene || cover}. ${own ? '' : SHOT[pic] || ''}`, tone = BACK[[...cover].reduce((a, c) => a + c.charCodeAt(0), 0) % BACK.length]; // 색은 표지에 맞춰 네 장이 한 벌로 보이게 한다
  if (look === 'real') return `${s}Editorial lifestyle photograph, warm natural light, shallow depth of field, the subject is centred slightly below the middle, realistic detail, ${CLEAN}`;
  return `${s}Bold studio photograph for a magazine cover, the subject is large and centred slightly below the middle, ${pic === 3 && scene ? `${tone} colour palette` : `solid ${tone} backdrop filling the whole frame`}, hard side light, crisp shadow, ${CLEAN}`;
}

export const SCENE_SYSTEM = 'You are an art director. Answer in English with one JSON object only.';
const KEY = { 1: 'cover', 2: 'use', 3: 'place', 4: 'with' };
// 드라마와 영화는 손에 잡히지 않아서 대표 물건을 먼저 정한다. 소재마다 정해 둔 분위기가 있으면 배경으로만 쓴다
const SCREEN = /^(tv|film)-/, STAND = 'a retro television, a remote control or a striped popcorn bucket';
const ideaOf = (slug, idea) => (SCREEN.test(slug) ? `${STAND}${idea ? `, in this mood: ${idea}` : ''}` : idea || 'none');
export const planPrompt = ({ topic, slug = '', idea = '', cover = '', used = [] }) => `A post has four photos. The SAME main object, the hero, is in all four. Only the situation changes.
"hero": the one object that stands for the topic. Take it from the idea. If the topic is not a thing (a show, an app, a service, a country), choose the object people hold or look at while enjoying it.
"noun": the hero in one or two words. This noun must appear in every scene.
"cover": the hero alone, looking its best.
"use": a very close view of one part of the hero while something happens to it (pressed, poured, opened, switched on). Never repeat the cover.
"place": the hero in the place where people keep it or enjoy it.
"with": the hero packed or arranged with two different things that go with it.
Every scene needs its own surface and its own companions. No people, no hands, no brand names, no writing, no signs, no maps, no open books. Clean and new. Under 16 words each.

Topic: 치킨
Idea: crispy golden fried chicken pieces piled on a white plate
{"topic":"fried chicken","hero":"crispy golden fried chicken","noun":"fried chicken","cover":"crispy golden fried chicken pieces piled on a white plate","use":"a fried chicken drumstick dipped in glossy red sauce","place":"a basket of fried chicken on a riverside picnic mat at dusk","with":"fried chicken in a paper box next to pickled radish cubes and a glass of beer"}

Topic: 지성 피부 선크림
Idea: an unlabelled white sunscreen tube with a swirl of white cream
{"topic":"sunscreen for oily skin","hero":"a white sunscreen tube","noun":"sunscreen tube","cover":"a white sunscreen tube standing on pale stone","use":"thick white cream squeezed out of a sunscreen tube","place":"a sunscreen tube on a striped beach towel by the sea","with":"a sunscreen tube inside an open straw bag with sunglasses and a hat"}

Topic: 공포 영화
Idea: ${STAND}, in this mood: a dark corridor with one lantern
{"topic":"horror movies","hero":"a striped popcorn bucket","noun":"popcorn","cover":"a striped popcorn bucket on a dark red cinema seat","use":"popcorn spilling out of a tipped bucket onto black fabric","place":"a popcorn bucket in a dark living room in front of a glowing television","with":"popcorn on a wool blanket with a remote control and a glass of cola"}

Topic: ${topic}
Idea: ${cover ? `${cover} (this is the cover, keep it)` : ideaOf(slug, idea)}${used.length ? `\nAlready used, do something different: ${used.join('; ')}` : ''}
`;

const esc = (n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), one = (w) => w.replace(/(ss)$|s$/, '$1');
const words = (s) => new Set((s.toLowerCase().match(/[a-z]{3,}/g) || []).filter((w) => !/^(the|and|with|from|that|this|its|near|beside|next|into|onto|over|under|inside|front|out|small|white|wooden|soft|light|bright|warm|dark|empty|quiet|table|surface)$/.test(w)).map(one));
const PEOPLE = /\b(couple|people|person|portrait|framed photo|hands?|wrists?|fingers?|skin|faces?|eyes?|lips?|cheeks?|wom[ae]n|m[ae]n|girls?|boys?|someone|drivers?|guests?|customers?|vests?|uniforms?)\b/i;
const UGLY = /\b(crack|brok|rust|dust|dirt|desert|abandon|faded|weathered|half-eaten|falling|rotten|stain|torn|scribbl|blood|needle|gun|knife|cigar)/i;
const WRITING = /\b(words?|phrases?|letters?|text|writing|written|notes|sentences?|(white|black|chalk|bulletin|score)?boards?|sign(s|age)?|posters?|labels?|dictionar(y|ies)|open(ed)? (book|notebook|magazine|textbook)s?|(book|notebook|magazine|textbook)s? open|pages?|newspapers?|magazines?|screens?|charts?|graphs|schedules?|calendars?|maps?|menus?|tickets?|documents?|problems?|equations?|formulas?|passports?|flash ?cards?|sticky|logos?|showing|display(ing|ed)|brochures?|guide books?)\b/i; // AI는 글자를 엉터리로 그린다
// "a cushion compact"처럼 짧은 이름은 그림 AI가 다른 물건으로 그린다. 주인공의 온전한 모습으로 바꿔 네 장에 같은 물건이 나오게 한다
function full(s, key, hero) {
  const h = hero.replace(/^(an?|the)\s+/i, ''), n = h.split(' ').length; if (!key || n > 7 || h.length <= key.length || ![...words(key)].every((w) => words(h).has(w)) || s.toLowerCase().includes(h.toLowerCase())) return s;
  return s.replace(new RegExp(`\\b(?:an?|the)\\s+${esc(key)}\\b`, 'i'), `${/^[aeiou]/i.test(h) ? 'an' : 'a'} ${h}`);
}
// 답에서 쓸 장면만 고른다. 돌려주는 값: { noun, hero, 1: 표지, 2, 3, 4 } (거른 장면은 빠져 있다)
export function parsePlan(raw, { names = [], cover = '', noun = '', have = {} } = {}) {
  let d; try { d = JSON.parse(raw.match(/\{[^}]*\}/)[0]); } catch { return {}; }
  const tidy = (v) => { let s = String(v || ''); for (const n of names) if (/^[\x20-\x7e]{2,}$/.test(n)) s = s.replace(new RegExp(`\\b${esc(n)}\\b`, 'gi'), ''); return s.replace(/\bTV\b/gi, 'television').replace(/\s+/g, ' ').trim().replace(/[.,;]+$/, ''); };
  let hero = tidy(d.hero); const has = (a, b) => [...words(a)].some((w) => words(b).has(w)); let key = tidy(noun || d.noun || d.hero).toLowerCase(); if (hero && !has(key, hero)) key = hero.replace(/^(an?|the)\s+/i, '').toLowerCase(); // 짧은 이름이 주인공과 다른 물건이면 버린다
  if (words(cover).size && !has(`${key} ${hero}`, cover)) return {}; // 정해진 표지에 없는 물건을 주인공으로 삼으면 다시 묻는다
  const lead = cover.split(/,|\s(?:with|on|by|in|at|of|and|next|beside|near)\s/i)[0].trim(); if (key && [...words(key)].every((w) => words(lead).has(w))) hero = lead; // 표지에 적힌 이름이 가장 정확하다
  const main = words(`${key} ${hero}`), out = { noun: key, hero }, seen = [cover, ...Object.values(have)].filter((x) => typeof x === 'string' && x).map(words);
  if (!main.size) return {};
  for (const n of [1, 2, 3, 4]) {
    if (have[n] || (n === 1 && cover)) continue;
    let s = tidy(d[KEY[n]]); if (!has(key, s)) { if (!s || !hero) continue; s = `${hero}, ${s}`; } // 주인공이 빠진 장면에는 주인공을 넣는다
    if (n === 2 && seen.length && ![...words(s)].some((x) => !seen[0].has(x) && !main.has(x))) continue; // 표지와 똑같은 장면
    s = full(s, key, hero); const w = [...words(s)].filter((x) => !main.has(x));
    if (!/^[\x20-\x7e]{12,200}$/.test(s) || PEOPLE.test(s) || UGLY.test(s) || WRITING.test(s) || (n !== 2 && seen.some((u) => w.filter((x) => u.has(x)).length > 1))) continue; // 주인공 말고 둘 이상 겹치면 비슷한 그림이 된다. 2장은 표지의 물건을 가까이서 쓰는 모습이라 괜찮다
    seen.push(new Set(w)); out[n] = s;
  }
  return out;
}
// ask(주문, 시스템)은 로컬 AI. pics는 템플릿이 쓰는 그림 번호, own은 사용자가 직접 적은 표지 설명, idea는 이 소재에 정해 둔 표지 장면
export async function planScenes(ask, { topic, slug = '', idea = '', own = '', names, pics = [1, 2, 3, 4], have = {} }) {
  const cover = own || (SCREEN.test(slug) ? '' : idea); let noun = '', hero = '', got = { ...have };
  for (let i = 0; i < 3 && pics.some((n) => !got[n] && !(n === 1 && cover) && !(n === 2 && i > 1)); i++) {
    const r = parsePlan(await ask(planPrompt({ topic, slug, idea, cover: cover || got[1], used: [2, 3, 4].map((n) => got[n]).filter(Boolean) }), SCENE_SYSTEM), { names, cover, noun, have: got });
    noun ||= r.noun || ''; hero ||= r.hero || ''; for (const n of [1, 2, 3, 4]) if (r[n]) got[n] = r[n];
  }
  got[1] = cover || got[1] || idea || 'a folded paper ballot next to a round red ink stamp';
  // 끝까지 못 정한 장도 비우지 않고 주인공으로 채운다
  got[2] ||= hero || got[1]; got[3] ||= hero ? `${hero} by a large bright window` : got[1]; got[4] ||= hero ? `${hero} with a cup of coffee and a small plant` : got[1]; return got;
}
