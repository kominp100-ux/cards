// 카드에 담긴 내용을 글자로 쓴다. 서버(첫 HTML)와 브라우저가 같은 코드를 쓰므로 카드와 글이 어긋나지 않는다.
import { storyOf } from './story.js';
import { weekLabel } from './facts.js';
import { changeTitle, changeStory } from './change.js';
export const GENRANK = 'https://www.genrank.com/ko-kr/q/';
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const link = (slug, text) => `<a href="${GENRANK}${esc(slug)}" target="_blank" rel="noopener">${esc(text)}</a>`;
export const questionHtml = (f) => `"${esc(f.question)}"라고 AI ${f.M}곳에 물은 답. ${link(f.slug, 'GenRank.com에서 원본 보기')}`;
export const sourceHtml = (f) => `출처: ${link(f.slug, 'GenRank.com')}, ${esc(weekLabel(f.week))}. AI의 답변을 모은 것이며 특정 브랜드를 추천하지 않습니다.`;

const md = (w) => { const [, m, d] = w.split('-'); return `${+m}월 ${+d}일`; };
// 바뀐 답의 근거: AI마다 4주 동안의 첫 답
export function changeHtml(c) {
  const st = changeStory(c);
  return `<section class="grid4"><h3>${esc(st.head)}</h3><table><caption>AI마다 4주 동안 먼저 꼽은 이름</caption><thead><tr><th scope="col">AI</th>${c.weeks.map((w, i) => `<th scope="col">${i === 3 ? '이번 주<br>' : ''}${md(w)}</th>`).join('')}</tr></thead><tbody>${c.rows.map((r) => `<tr><th scope="row">${esc(r.ai)}</th>${r.b.map((b, i) => `<td${i === 3 && r.b[2].join() !== b.join() ? ' class="new"' : ''}>${esc(b.join(', ') || '기록 없음')}</td>`).join('')}</tr>`).join('')}</tbody></table>
<p class="from">빨간 글씨가 지난주와 달라진 답입니다. AI는 같은 질문에도 답이 흔들릴 수 있으니, 인기나 판매량이 바뀌었다는 뜻은 아닙니다.</p><p class="from">GenRank 주별 기록에 있는 상위 10개 이름으로 견줬습니다.${c.skip?.length ? ` 그 밖의 이름을 먼저 꼽은 AI(${esc(c.skip.join(', '))})는 뺐습니다.` : ''}</p><p class="from">${esc(weekLabel(c.week))}, ${link(c.slug, 'GenRank의 주별 답변')}</p></section>
`;
}
// 템플릿에 채울 이번 주 소재. 나머지는 아래 "더 보기"에 나온다
export const NEWS = 4;
export function newsHtml(ch, max = NEWS) {
  if (!ch?.list?.length) return '';
  const next = new Date(Date.parse(ch.week) + 6048e5).toISOString().slice(0, 10);
  return `<h2 id="h-news">이번 주에 채울 소재</h2>
<p class="soft">누르면 고른 템플릿에 바로 채워집니다. ${md(ch.week)} 주 질문 ${ch.checked}개 가운데 AI의 답이 바뀐 것부터 골랐습니다.</p>
<ul>${ch.list.slice(0, max).map((c) => `<li><a href="/q/${esc(c.slug)}" data-slug="${esc(c.slug)}"><strong>${esc(c.topic)}</strong><span>${esc(c.kind === 'lead' ? '가장 많이 꼽힌 답이 한 주 만에' : `${c.ai}의 답이 3주 만에`)}: ${esc(c.from)} → ${esc(c.to)}</span></a></li>`).join('')}</ul>
<p class="next">새 소재는 <b>${md(next)} 일요일</b>에 나옵니다. <a href="sunday.ics" download>매주 일요일 알림을 내 달력에 넣기</a></p>`;
}

// f: computeFacts 결과, exact: 이름이 나뉜 브랜드까지 정확히 센 경우에만 횟수를 적는다
export function readHtml(f, title, exact = true) {
  const s = storyOf({ ...f, change: null }), most = Math.max(...f.top.map((t) => t.n)), odd = new Set(f.others.map((x) => x.ai));
  const from = (t) => `<p class="from">${esc(weekLabel(f.week))}, ${link(f.slug, t)}</p>`;
  return `<details><summary>이 카드의 근거 보기</summary>
<h2>${esc(title)}</h2>
<p class="soft">카드에 담긴 내용과 근거입니다. 숫자와 이름은 AI가 아니라 코드가 GenRank 데이터에서 계산했습니다.</p>
<div class="proof">
<section><h3>${esc(s.first.head)}</h3><table><caption>AI ${f.M}곳이 먼저 꼽은 이름</caption><tbody>${f.firsts.map((x) => `<tr${odd.has(x.ai) && f.kind !== 'split' ? ' class="odd"' : ''}><th scope="row">${esc(x.ai)}</th><td>${esc(x.brands.join(', '))}</td></tr>`).join('')}</tbody></table>${from('GenRank의 AI별 답변')}</section>
${exact ? `<section><h3>${esc(s.top.head)}</h3><table class="bars"><caption>최근 4주 답변 ${f.total}개에 나온 횟수</caption><tbody>${f.top.map((t) => `<tr><th scope="row">${esc(t.name)}</th><td><span><i style="width:${Math.round(t.n / most * 100)}%"></i></span><b>${t.n}번</b></td></tr>`).join('')}</tbody></table>${f.top.filter((t) => t.parts?.length > 1).map((t) => `<p class="from">${esc(t.name)}: GenRank에는 ${t.parts.map(([n, c]) => `"${esc(n)}" ${c}번`).join(', ')}으로 나뉘어 있어 합쳐 셌습니다. 한 답변에 함께 나오면 한 번으로 셉니다.</p>`).join('')}${from('GenRank의 브랜드 순위')}</section>
` : ''}${f.quote ? `<section><h3>${esc(s.quote.head)}</h3><blockquote>${esc(f.quote.text)}</blockquote>${from('GenRank의 답변 전문')}</section>
` : ''}<section><h3>${esc(s.sources.head)}</h3><ul>${f.domains.map((d) => `<li>${esc(d.name)} <span>AI ${d.n}곳</span></li>`).join('')}</ul>${from('GenRank의 인용 출처')}</section>
</div>
${f.change ? changeHtml(f.change) : ''}</details>`;
}
// 한 줄 발견: 어느 AI가 무엇을 다르게 답했는지
export const hook = (f) => (f.change ? changeTitle(f.change) : f.kind === 'all' ? `AI ${f.M}곳 모두 ${f.leader}` : f.others.length === 1 ? `AI ${f.leaderVotes}곳은 ${f.leader}, ${f.others[0].ai}만 ${f.others[0].brands[0]}` : f.kind === 'most' ? `AI ${f.leaderVotes}곳은 ${f.leader}, 나머지는 ${[...new Set(f.others.map((x) => x.brands[0]))].join(', ')}` : f.leaderVotes === 1 ? `AI ${f.M}곳의 첫 답이 모두 달랐다` : `${f.leader} ${f.leaderVotes}곳, 나머지는 제각각`);
export const pageTitle = (topic, title) => `${title} | ${topic} 카드뉴스`;
