// 카드에 담긴 내용을 글자로 쓴다. 서버(첫 HTML)와 브라우저가 같은 코드를 쓰므로 카드와 글이 어긋나지 않는다.
import { storyOf } from './story.js';
import { weekLabel } from './facts.js';
import { changeTitle, changeStory } from './change.js';
import { flatTitle, traceStory, kindOf, topicsOf, noteOf, partsOf, hasOf } from './trace.js';
import { agencyOf } from './official.js';
import { paperOf } from './paper.js';
const SITE = 'https://www.genrank.com/ko-kr/';
export const GENRANK = SITE + 'q/';
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const link = (slug, text) => `<a href="${GENRANK}${esc(slug)}" target="_blank" rel="noopener">${esc(text)}</a>`;
// 데이터 옆에 붙는 원본 링크. 어디로 가는지 알 수 있게 GenRank.com 주소를 글자로 보여 준다
export const originHtml = (slug, text) => `<a class="origin" href="${GENRANK}${esc(slug)}" target="_blank" rel="noopener">${esc(text)} <span class="at">genrank.com/ko-kr/q/${esc(slug)}</span></a>`;
// 공공 자료의 숫자가 적힌 줄에는 그 기관의 이름과 자료 주소를 함께 단다. 그 숫자는 GenRank.com에 없다
export const govHtml = (line, at = true) => { const g = agencyOf(line); return g ? `<a class="origin gov" href="${esc(g.url)}" target="_blank" rel="noopener">${at ? `${esc(g.by)} 자료 <span class="at">${esc(g.url.replace(/^https:\/\/www\.|\/openapi\.do$/g, ''))}</span>` : `<span class="at">${esc(g.by)} 자료</span>`}</a>` : ''; };
// 브랜드 이름은 GenRank.com의 그 브랜드 페이지로, 분야는 분야 페이지로 간다. 주소를 모르는 이름은 글자로만 쓴다
const page = (kind, key, text) => `<a class="ent" href="${SITE}${kind}/${esc(String(key).replace(/[%?#\s]/g, encodeURIComponent))}" target="_blank" rel="noopener">${esc(text)}</a>`;
export const nameHtml = (f, n) => (f.ent?.[n] ? page('e', f.ent[n], n) : esc(n));
const namesHtml = (f, l) => l.map((n) => nameHtml(f, n)).join(', ');
const pagesHtml = (f) => { const l = [...(f.cat ? [`분야 ${page('c', f.cat[0], f.cat[1])}`] : []), ...(f.ent?.[f.leader] ? [`먼저 꼽힌 이름 ${nameHtml(f, f.leader)}`] : [])]; return l.length ? ` GenRank.com 페이지: ${l.join(', ')}.` : ''; };
export const questionHtml = (f) => `<strong class="ask" style="--n:${wide(f.question)}">“${esc(f.question)}”</strong> <span>라고 AI ${f.M}곳에 물은 답.</span> ${originHtml(f.slug, 'GenRank.com에서 이 질문 보기')}`;
export const sourceHtml = (f) => `출처: ${link(f.slug, 'GenRank.com')}, ${esc(weekLabel(f.week))}. ${f.trace?.kind === 'official' ? `숫자는 <a href="${esc(f.trace.url)}" target="_blank" rel="noopener">${esc(f.trace.src)}</a>. ` : ''}AI의 답변을 모은 것이며 특정 브랜드를 추천하지 않습니다.${pagesHtml(f)}`;

export const md = (w) => { const [, m, d] = w.split('-'); return `${+m}월 ${+d}일`; };
// 바뀐 답의 근거: AI마다 4주 동안의 첫 답
export function changeHtml(c, f = {}) {
  const st = changeStory(c);
  return `<section class="grid4"><h3>${esc(st.head)}</h3><table><caption>AI마다 4주 동안 먼저 꼽은 이름</caption><thead><tr><th scope="col">AI</th>${c.weeks.map((w, i) => `<th scope="col">${i === 3 ? '이번 주<br>' : ''}${md(w)}</th>`).join('')}</tr></thead><tbody>${c.rows.map((r) => `<tr><th scope="row">${esc(r.ai)}</th>${r.b.map((b, i) => `<td${i === 3 && r.b[2].join() !== b.join() ? ' class="new"' : ''}>${namesHtml(f, b) || '기록 없음'}</td>`).join('')}</tr>`).join('')}</tbody></table>
<p class="from">빨간 글씨가 지난주와 달라진 답입니다. AI는 같은 질문에도 답이 흔들릴 수 있으니, 인기나 판매량이 바뀌었다는 뜻은 아닙니다.</p><p class="from">GenRank 주별 기록에 있는 상위 10개 이름으로 견줬습니다.${c.skip?.length ? ` 그 밖의 이름을 먼저 꼽은 AI(${esc(c.skip.join(', '))})는 뺐습니다.` : ''}</p><p class="from">${esc(weekLabel(c.week))}, ${link(c.slug, `GenRank.com의 "${c.topic}" 질문에 나온 주별 답변`)}</p></section>
`;
}
// 근거를 따라간 소재: AI가 답에 적은 글을 그대로 보여 준다
const out = (r) => (/^https?:\/\//.test(r.u) ? `<a href="${esc(r.u)}" target="_blank" rel="noopener nofollow ugc">${esc(r.t)}</a>` : esc(r.t));
export function traceHtml(f) {
  const t = f.trace, s = traceStory(t, f), list = t.kind === 'same' ? [t] : t.reads;
  if (t.kind === 'official') return `<section class="trace"><h3>${esc(t.under)} ${esc(t.big)}</h3><p class="from">먼저 꼽은 AI: ${esc(t.ais.join(', '))}</p><ul>${t.facts.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<h3>${esc(t.more)}</h3><ul>${t.per.map((x) => `<li>${esc(x.name)} <span>${esc(x.v)}</span></li>`).join('')}</ul><p class="from">${esc(t.note)}</p><p class="from">출처: <a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.by)} ${esc(t.data)}(공공데이터포털)</a>, ${link(f.slug, `GenRank.com의 "${f.topic}" 질문`)}</p></section>\n`;
  return `<section class="trace"><h3>${esc(s.first.head)}</h3>${t.kind === 'same' ? `<p class="from">근거로 든 AI: ${esc(t.ais.join(', '))}</p>` : ''}<ol>${list.map((r) => `<li>${out(r)} <span>${esc(kindOf(r.d) === '그 밖의 사이트' ? r.d : kindOf(r.d))}${t.kind === 'old' ? `, ${t.day.label}` : ''}</span></li>`).join('')}</ol>
<h3>${esc(s.top.head)}: ${esc(f.topic)}</h3><ul>${partsOf(t).map((k) => `<li>${esc(k.name)} <span>${k.p}%, ${k.n}개</span></li>`).join('')}</ul><p class="from">${esc(hasOf(t))}. AI들이 답에 적은 근거 ${t.total}개를 세었습니다. 사이트 종류는 GenRank.com이 나눈 것이고, 블로그와 유튜브는 따로 떼었습니다. 비율은 반올림해서 합이 100이 아닐 수 있습니다.</p>${t.per ? `<h3>AI마다 쇼핑 상품은 몇 개였나</h3><ul>${t.per.map((k) => `<li>${esc(k.name)} <span>근거 ${k.of}개 중 ${k.n}개</span></li>`).join('')}</ul>` : ''}<p class="from">${esc(noteOf(t))}</p><p class="from">${esc(weekLabel(f.week))}, ${link(f.slug, `GenRank.com의 "${f.topic}" 질문에 나온 인용 출처`)}</p></section>
`;
}
// 질문이 한 줄에 들어가도록 글자 크기를 정할 때 쓰는 너비. 글자마다 실제 글꼴에서 잰 너비를 더한다
export const wide = (t) => +([...`“${t}”`].reduce((n, c) => n + (c >= "가" && c <= "힣" ? .92 : c === " " ? .23 : /[A-Z]/.test(c) ? .8 : /[\w]/.test(c) ? .62 : .42), 0)).toFixed(1);
// 소재 한 칸은 종이 한 장이다. 소재마다 색이 다르고, 자바스크립트가 없어도 소재 주소로 열린다
export const lineOf = (x) => x.line || (x.from ? `${x.kind === 'lead' ? '가장 많이 꼽힌 답이 한 주 만에' : `${x.ai}의 답이 3주 만에`}: ${x.from} → ${x.to}` : x.title);
const badge = (x, fresh) => (fresh ? ' <em>새 소재</em>' : '') + (x.week ? ` <small>${md(x.week)} 주</small>` : '') + (x.again ? ' <small class="again">전에 만든 소재, 새 이야기</small>' : '');
const tile = (x, line, fresh) => `<a href="/q/${esc(x.slug)}" data-slug="${esc(x.slug)}"><i class="ph" style="background-image:url(thumbs/${esc(x.slug)}.webp)"></i><strong>${esc(x.topic)}${badge(x, fresh)}</strong><span>${esc(line)}</span><b class="go">제작</b></a><div class="srcs">${govHtml(line)}${originHtml(x.slug, '원본 질문')}</div>`;
export const topicHtml = (x, line, fresh) => `<li data-paper="${paperOf(x.slug)}">${tile(x, line, fresh)}</li>`;
// 소재 줄 맨 앞의 소재. 누르면 바로 카드가 된다
export const nowHtml = (x, fresh) => `<div class="lead" data-paper="${paperOf(x.slug)}">${tile(x, lineOf(x), fresh)}</div>`;
export const topNow = (ch) => { const x = topicsOf(ch)[0]; return x ? nowHtml(x) : ''; };
export const NEWS = 5;
export const newsHtml = (ch, max = NEWS) => (topicsOf(ch).length ? `<ul>${topicsOf(ch).slice(1, max).map((c) => topicHtml(c, lineOf(c))).join('')}</ul>` : '');
// 소재를 어떻게 고르고 언제 새로 나오는지. 소재 예약 칸에 적는다
export function shelfHtml(ch) {
  if (!topicsOf(ch).length) return ''; const next = new Date(Date.parse(ch.week) + 6048e5).toISOString().slice(0, 10);
  return `<p class="soft">${ch.prev ? `AI가 쇼핑 상품, 광고 글, 그 회사 홈페이지를 근거로 추천한 것부터 골라 둡니다. ${md(ch.week)} 주 소재가 찰 때까지 ${md(ch.prev.week)} 주 것도 함께 보여 드립니다.` : `매주 질문 ${ch.checked}개를 살펴, AI가 쇼핑 상품, 광고 글, 그 회사 홈페이지를 근거로 추천한 것부터 골라 둡니다.`}</p>
<p class="next">${md(ch.week)} 주 소재입니다. 다음 소재는 <b>${md(next)} 일요일</b>에 나옵니다. <a href="sunday.ics" download>일요일 알림을 내 달력에 넣기</a></p>`;
}

// f: computeFacts 결과, exact: 이름이 나뉜 브랜드까지 정확히 센 경우에만 횟수를 적는다
export function readHtml(f, title, exact = true) {
  const s = storyOf({ ...f, change: null, trace: null }), most = Math.max(...f.top.map((t) => t.n)), odd = new Set(f.others.map((x) => x.ai));
  const from = (t) => `<p class="from">${esc(weekLabel(f.week))}, ${link(f.slug, `GenRank.com의 "${f.topic}" 질문에 나온 ${t}`)}</p>`;
  return `<details><summary>이 카드의 근거 보기</summary>
<h2>${esc(f.trace ? flatTitle(f.trace, f.topic) : title.replace(/\n/g, ' '))}</h2>
<p class="soft">카드에 담긴 내용과 근거입니다. 숫자와 이름은 AI가 아니라 코드가 GenRank 데이터에서 계산했습니다.</p>
<div class="proof">
${f.trace ? traceHtml(f) : ''}<section><h3>${esc(s.first.head)}</h3><table><caption>AI ${f.M}곳이 먼저 꼽은 이름</caption><tbody>${f.firsts.map((x) => `<tr${odd.has(x.ai) && f.kind !== 'split' ? ' class="odd"' : ''}><th scope="row">${esc(x.ai)}</th><td>${namesHtml(f, x.brands)}</td></tr>`).join('')}</tbody></table>${from('AI별 답변')}</section>
${exact ? `<section><h3>${esc(s.top.head)}</h3><table class="bars"><caption>최근 4주 답변 ${f.total}개에 나온 횟수</caption><tbody>${f.top.map((t) => `<tr><th scope="row">${nameHtml(f, t.name)}</th><td><span><i style="width:${Math.round(t.n / most * 100)}%"></i></span><b>${t.n}번</b></td></tr>`).join('')}</tbody></table>${f.top.filter((t) => t.parts?.length > 1).map((t) => `<p class="from">${esc(t.name)}: GenRank에는 ${t.parts.map(([n, c]) => `"${esc(n)}" ${c}번`).join(', ')}으로 나뉘어 있어 합쳐 셌습니다. 한 답변에 함께 나오면 한 번으로 셉니다.</p>`).join('')}${from('브랜드 순위')}</section>
` : ''}${f.quote ? `<section><h3>${esc(s.quote.head)}</h3><blockquote>${esc(f.quote.text)}</blockquote>${from('답변 전문')}</section>
` : ''}<section><h3>${esc(s.sources.head)}</h3><ul>${f.domains.map((d) => `<li>${esc(d.name)} <span>AI ${d.n}곳</span></li>`).join('')}</ul>${from('인용 출처')}</section>
</div>
${f.change ? changeHtml(f.change, f) : ''}</details>`;
}
// 한 줄 발견: 어느 AI가 무엇을 다르게 답했는지
export const hook = (f) => (f.trace ? flatTitle(f.trace, f.topic) : f.change ? changeTitle(f.change) : f.kind === 'all' ? `AI ${f.M}곳 모두 ${f.leader}` : f.others.length === 1 ? `AI ${f.leaderVotes}곳은 ${f.leader}, ${f.others[0].ai}만 ${f.others[0].brands[0]}` : f.kind === 'most' ? `AI ${f.leaderVotes}곳은 ${f.leader}, 나머지는 ${[...new Set(f.others.map((x) => x.brands[0]))].join(', ')}` : f.leaderVotes === 1 ? `AI ${f.M}곳의 첫 답이 모두 달랐다` : `${f.leader} ${f.leaderVotes}곳, 나머지는 제각각`);
export const pageTitle = (topic, title) => `${title} | ${topic} 카드뉴스`;
