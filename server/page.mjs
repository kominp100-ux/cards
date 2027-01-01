// 첫 HTML에 카드 내용을 글자로 넣고, 소재마다 주소(/q/소재)를 만든다. 검색엔진과 화면 낭독기는 캔버스 그림을 읽지 못한다.
import { usable, splitNames, cardNames } from '../public/js/pick.js';
import { baseCopy } from '../public/js/copy.js';
import { NEWS, hook, esc, originHtml, govHtml, readHtml, newsHtml, shelfHtml, topNow, questionHtml, sourceHtml, pageTitle } from '../public/js/read.js';
import { changeTitle, attach } from '../public/js/change.js';
import { topicsOf, factHtml, FIRST as HOME } from '../public/js/trace.js';
import { helpHtml } from '../public/js/notice.js';
import { paperOf } from '../public/js/paper.js';
import { Collector, newsOf } from './collector.mjs';
const HEAD = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY' };

// 답변 원문은 빼고, 카드에 나오는 사실만 남긴다
export function digest(q, extra = {}) {
  const u = usable(q); if (!u) return null; const { f, reason } = u;
  return { f: { ...f, names: f.names.slice(0, 40) }, title: baseCopy(f).title, reason, exact: !Object.keys(splitNames(q, cardNames(f))).length, pic: null, ...extra };
}
const swap = (html, name, inner) => html.replace(new RegExp(`(<!--${name}-->)[^]*?(<!--/${name}-->)`), (_, a, b) => a + inner + b);
export const weekHtml = (list, now) => list.filter((x) => x.slug !== now).slice(0, 12).map((x) => `<li><a href="/q/${esc(x.slug)}"><strong>${esc(x.topic)}</strong><span>${esc(x.title)}</span></a>${govHtml(x.title)}${originHtml(x.slug, `GenRank.com "${x.topic}" 질문`)}</li>`).join('');

export async function sitemap(origin, store) {
  const l = (await store.get('list')) || [], one = (p, w) => `<url><loc>${origin}${p}</loc>${w ? `<lastmod>${w}</lastmod>` : ''}</url>`;
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${one('/', l[0]?.week)}${l.map((x) => one('/q/' + x.slug, x.week)).join('')}</urlset>`, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
export async function page(url, store, html, key) {
  const slug = url.pathname === '/' ? HOME : url.pathname.match(/^\/q\/([\w-]{1,120})\/?$/)?.[1], origin = url.origin, home = url.pathname === '/';
  const rows = await store.many(['p-' + slug, 'q-' + slug, 'list']), row = (k) => rows.get(k), json = (k) => (row(k) ? JSON.parse(row(k).v) : null);
  let p = slug ? json('p-' + slug) : null, known = null; const list = json('list') || [], ch = await newsOf(store);
  if (slug && (!p || row('q-' + slug)?.w > p.f.week)) {
    // 누군가 연 적이 있으면 저장된 답변으로 만들고, 새 주 답변이 있으면 바꾼다. 없으면 GenRank를 부르지 않고 브라우저가 받게 둔다(검색 로봇이 한도를 다 쓰지 않도록)
    const q = json('q-' + slug), fresh = q && digest(q, { pic: p?.pic || null, field: p?.field }); if (fresh) { p = fresh; await store.put('p-' + slug, p, q.week); }
    // 첫 화면은 자료가 아직 없어도 열린다
    if (!p && !home) known = (await new Collector({ key, store }).everything()).get(slug);
  }
  // 바뀐 답이나 근거 이야기가 있는 소재는 제목과 근거에 그 이야기를 넣는다
  if (p) attach(p.f, ch); if ((p?.f.change || p?.f.trace) && !p.own) p.title = baseCopy(p.f).title;
  const topic = p?.f.topic || known?.topic, title = p ? pageTitle(topic, hook(p.f)) : topic ? `${topic} 카드뉴스 만들기` : '없는 소재입니다';
  const desc = p ? `"${p.f.question}"라고 AI ${p.f.M}곳에 물었더니: ${p.f.firsts.map((x) => `${x.ai} ${x.brands[0]}`).join(', ')}. 내 템플릿에 넣어 카드뉴스로 저장하세요. 출처: GenRank.com` : '여러 AI의 답을 내 템플릿에 넣어 카드뉴스로 만듭니다. 출처: GenRank.com';
  const image = `${origin}/${home ? 'og.jpg' : p?.pic || 'og.jpg'}`, addr = origin + (home ? '/' : '/q/' + slug), size = image.endsWith('og.jpg') ? [1200, 630] : [832, 1040];
  const name = home ? '카드뉴스 생성기: AI가 무엇을 보고 추천했는지 매주 캐내 드립니다' : title;
  html = swap(html, 'meta', `<title>${esc(name)}</title>
<meta name="description" content="${esc(home ? '이번 주에 올릴 카드뉴스를 아직 못 정한 인스타 계정 운영자를 위한 곳입니다. AI가 쇼핑 상품이나 광고 글을 근거로 추천한 것까지 찾아 두고, 한 번 만든 내 템플릿에 카드 5장으로 채웁니다. 데이터 출처: GenRank.com' : desc)}">
${topic || home ? `<link rel="canonical" href="${esc(addr)}">` : ''}${p || home ? '' : '<meta name="robots" content="noindex">'}
<meta property="og:type" content="website"><meta property="og:site_name" content="카드뉴스 생성기"><meta property="og:locale" content="ko_KR"><meta property="og:url" content="${esc(addr)}">
<meta property="og:title" content="${esc(home ? name : p ? hook(p.f) : title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(image)}"><meta property="og:image:width" content="${size[0]}"><meta property="og:image:height" content="${size[1]}"><meta name="twitter:card" content="summary_large_image">`);
  if (!home) html = swap(html, 'first', '').replace(/<!--thumbs-->[\s\S]*?<!--\/thumbs-->/, (s) => s.replace(/<img[^>]*>/g, '<canvas width="4" height="5"></canvas>')); // 미리 그린 카드는 첫 화면의 것이다
  if (!home) html = html.replace('<body>', `<body data-slug="${esc(topic ? slug : '')}" data-topic="${esc(topic || '')}" data-text="${esc(p?.f.question || known?.text || '')}" data-field="${esc(p?.field || known?.field || '')}" data-week="${ch?.prev?.week === p?.f.week && (p?.f.trace || p?.f.change) ? p.f.week : ''}" data-now="${esc(p?.f.week || '')}">`);
  if (!home && slug) html = html.replaceAll('data-paper="pine"', `data-paper="${paperOf(slug)}"`); // 소재의 종이색. 소재 줄을 넣기 전에 바꾼다
  if (p && !home) { html = swap(html, 'question', questionHtml(p.f)); html = swap(html, 'source', sourceHtml(p.f)); html = swap(html, 'read', readHtml(p.f, p.title, p.exact)); }
  // 첫 화면의 질문, 출처, 근거는 미리 그린 카드와 같은 자료로 index.html에 적혀 있다. 새 주의 숫자를 넣으면 카드와 어긋난다
  const fact = ch?.fact || ch?.prev?.fact; if (fact) html = swap(html, 'fact', factHtml(fact));
  html = swap(html, 'help', helpHtml()); html = swap(html, 'news', newsHtml(ch)); html = swap(html, 'shelf', shelfHtml(ch)); html = swap(html, 'now', topNow(ch));
  // 첫 화면에 다 못 실은 바뀐 답을 먼저, 그다음 답이 갈린 소재
  const all = topicsOf(ch), more = all.slice(NEWS, NEWS + 6).map((x) => ({ slug: x.slug, topic: x.topic, title: x.line || changeTitle(x) })), used = new Set(all.slice(0, NEWS + 6).map((x) => x.slug));
  html = swap(html, 'week', weekHtml([...more, ...list.filter((x) => !used.has(x.slug) && (!ch || x.week === ch.week || !more.length))], slug));
  return new Response(html, { status: topic || home ? 200 : 404, headers: HEAD });
}
