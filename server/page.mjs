// 첫 HTML에 카드 내용을 글자로 넣고, 소재마다 주소(/q/소재)를 만든다. 검색엔진과 화면 낭독기는 캔버스 그림을 읽지 못한다.
import { usable, splitNames, cardNames } from '../public/js/pick.js';
import { baseCopy } from '../public/js/copy.js';
import { hook, esc, readHtml, questionHtml, sourceHtml, pageTitle } from '../public/js/read.js';
import { Collector } from './collector.mjs';
export const HOME = 'restaurant-brands-best-general';
const HEAD = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY' };

// 답변 원문은 빼고, 카드에 나오는 사실만 남긴다
export function digest(q, extra = {}) {
  const u = usable(q); if (!u) return null; const { f, reason } = u;
  return { f: { ...f, names: f.names.slice(0, 40) }, title: baseCopy(f).title, reason, exact: !Object.keys(splitNames(q, cardNames(f))).length, pic: null, ...extra };
}
const swap = (html, name, inner) => html.replace(new RegExp(`(<!--${name}-->)[^]*?(<!--/${name}-->)`), (_, a, b) => a + inner + b);
export const weekHtml = (list, now) => list.filter((x) => x.slug !== now).slice(0, 12).map((x) => `<li><a href="/q/${esc(x.slug)}"><small>${esc(x.reason)}</small><strong>${esc(x.title)}</strong><span>${esc(x.topic)}</span></a></li>`).join('');

export async function sitemap(origin, store) {
  const l = (await store.get('list')) || [], one = (p, w) => `<url><loc>${origin}${p}</loc>${w ? `<lastmod>${w}</lastmod>` : ''}</url>`;
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${one('/', l[0]?.week)}${l.map((x) => one('/q/' + x.slug, x.week)).join('')}</urlset>`, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
export async function page(url, store, html, key) {
  const slug = url.pathname === '/' ? HOME : url.pathname.match(/^\/q\/([\w-]{1,120})\/?$/)?.[1], origin = url.origin, home = url.pathname === '/';
  let p = slug && await store.get('p-' + slug), known = null; const list = (await store.get('list')) || [];
  if (slug && !p) {
    // 누군가 검색한 적이 있으면 저장된 답변으로 만든다. 없으면 GenRank를 부르지 않고 브라우저가 받게 둔다(검색 로봇이 한도를 다 쓰지 않도록)
    const q = await store.get('q-' + slug); if (q) { p = digest(q); if (p) await store.put('p-' + slug, p, q.week); }
    // 첫 화면은 자료가 아직 없어도 열린다
    if (!p && !home) known = (await new Collector({ key, store }).everything()).get(slug);
  }
  const topic = p?.f.topic || known?.topic, title = p ? pageTitle(topic, hook(p.f)) : topic ? `${topic} 카드뉴스 만들기` : '없는 소재입니다';
  const desc = p ? `"${p.f.question}"라고 AI ${p.f.M}곳에 물었더니: ${p.f.firsts.map((x) => `${x.ai} ${x.brands[0]}`).join(', ')}. 내 템플릿에 넣어 카드뉴스로 저장하세요. 출처: GenRank.com` : '여러 AI의 답을 내 템플릿에 넣어 카드뉴스로 만듭니다. 출처: GenRank.com';
  const image = `${origin}/${home ? 'og.jpg' : p?.pic || 'og.jpg'}`, addr = origin + (home ? '/' : '/q/' + slug), size = image.endsWith('og.jpg') ? [1200, 630] : [832, 1040];
  const name = home ? '카드뉴스 생성기: AI들의 답이 갈린 이야기를 카드 5장으로' : title;
  html = swap(html, 'meta', `<title>${esc(name)}</title>
<meta name="description" content="${esc(home ? '이번 주에 올릴 카드뉴스를 아직 못 정한 인스타 계정 운영자를 위해, 여러 AI의 답이 갈린 이야기를 골라 내 템플릿으로 카드 5장을 만듭니다. 데이터 출처: GenRank.com' : desc)}">
${topic || home ? `<link rel="canonical" href="${esc(addr)}">` : ''}${p || home ? '' : '<meta name="robots" content="noindex">'}
<meta property="og:type" content="website"><meta property="og:site_name" content="카드뉴스 생성기"><meta property="og:locale" content="ko_KR"><meta property="og:url" content="${esc(addr)}">
<meta property="og:title" content="${esc(home ? name : p ? hook(p.f) : title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(image)}"><meta property="og:image:width" content="${size[0]}"><meta property="og:image:height" content="${size[1]}"><meta name="twitter:card" content="summary_large_image">`);
  if (!home) html = html.replace('<body>', `<body data-slug="${esc(topic ? slug : '')}" data-topic="${esc(topic || '')}" data-text="${esc(p?.f.question || known?.text || '')}" data-field="${esc(p?.field || known?.field || '')}">`);
  if (p) { html = swap(html, 'question', questionHtml(p.f)); html = swap(html, 'source', sourceHtml(p.f)); html = swap(html, 'read', readHtml(p.f, p.title, p.exact)); }
  html = swap(html, 'week', weekHtml(list, slug));
  return new Response(html, { status: topic || home ? 200 : 404, headers: HEAD });
}
