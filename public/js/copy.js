// 문구: 로컬 AI에게 줄 주문서, 결과 검사, AI가 없을 때 쓰는 기본 문장
import { changeTitle, changeSub, iga } from './change.js';
import { coverTitle, traceSub, traceLine, noteOf, coversOf, subsOf, partsOf, hasOf, LABEL_HEAD } from './trace.js';
export function baseCopy(f) {
  if (f.trace) return { title: coverTitle(f.trace, f.topic), sub: traceSub(f.trace, f.topic), image: f.thing?.[0] || '' };
  if (f.change) return { title: changeTitle(f.change), sub: changeSub(f.change), image: f.thing?.[0] || '' };
  const at = f.tie ? '첫 답에' : '첫 답은';
  const title = f.kind === 'all' ? `AI ${f.M}곳 모두 ${at} ${f.leader}` : f.kind === 'most' ? `AI ${f.M}곳 중 ${f.leaderVotes}곳, ${at} ${f.leader}` : `${f.topic}, AI마다 첫 답이 달랐다`;
  return { title, sub: `${f.topic}, AI ${f.M}곳에 물어봤다`, image: f.thing?.[0] || '' };
}

// 코드가 쓰는 문구들. 센 숫자와 이름은 같고 말만 다르다. 맨 앞은 baseCopy와 같다
function ready(f) {
  const b = baseCopy(f), c = f.change, t = f.topic, L = f.leader, M = f.M, V = f.leaderVotes, at = f.tie ? '첫 답에' : '첫 답이';
  if (f.trace) return [coversOf(f.trace, t), subsOf(f.trace, t)];
  if (c) return [[b.title, `이번 주는 ${c.to},\n${c.kind === 'lead' ? '지난주는' : '지난 3주는'} ${c.from}`, c.kind === 'lead' ? `가장 많이 꼽힌 이름,\n이번 주는 ${c.to}` : `${c.ai}의 바뀐 답,\n이번 주는 ${c.to}`], [b.sub, `${t}, 지난주 답과 견줘 봤다`, `${t}, 주마다 답을 모아 봤다`]];
  return [f.kind === 'all' ? [b.title, `AI ${M}곳에 물었더니,\n${at} 모두 ${L}`, `${t},\nAI ${M}곳 모두 ${L}`] : f.kind === 'most' ? [b.title, `먼저 꼽힌 이름 ${L},\nAI ${M}곳 중 ${V}곳`, `AI ${V}곳은 ${L},\n나머지 ${M - V}곳은 달랐다`] : [b.title, `AI ${M}곳에 물었더니,\n첫 답이 갈렸다`, `${t},\nAI끼리도 답이 갈렸다`], [b.sub, `${t}, 첫 답만 모아 봤다`, `${t}, AI의 답을 나란히 놓아 봤다`]];
}
// 지금 것 다음 차례의 문구. 이미 쓴 제목(seen)은 다 쓸 때까지 건너뛴다
export function nextCopy(f, now, seen = []) {
  const [t, s] = ready(f), at = (l, x, i = 1) => l[(l.indexOf(x) + i) % l.length], order = t.map((_, i) => at(t, now.title, i + 1)).filter((x) => x !== now.title);
  return { title: order.find((x) => !seen.includes(x)) || order[0], sub: at(s, now.sub) };
}

export function factLine(f) {
  const was = (s) => (iga(s).endsWith('이') ? `${s}이었다` : `${s}였다`), L = iga(f.leader), nun = (s) => s + (iga(s).endsWith('이') ? '은' : '는'), o = f.others.map((x) => `${nun(x.ai)} ${x.brands.join(', ')}`).join(', '); // 조사가 틀리면 AI가 그대로 따라 쓴다
  const s = f.kind === 'all' ? `AI ${f.M}곳 모두 첫 번째 답에 ${L} 있었다.`
    : f.kind === 'most' ? `AI ${f.M}곳 중 ${f.leaderVotes}곳의 첫 번째 답에 ${L} 있었다. ${was(o)}.`
    : f.leaderVotes === 1 ? `AI ${f.M}곳의 첫 번째 답이 모두 달랐다. ${f.firsts.map((x) => `${nun(x.ai)} ${x.brands[0]}`).join(', ')}.`
    : `AI ${f.M}곳의 첫 번째 답이 갈렸다. 첫 번째 답에 ${L} 나온 곳은 ${f.leaderVotes}곳이다. ${was(o)}.`;
  return `질문은 "${f.question}". ${s}`;
}

export const SYSTEM = '너는 한국 인스타그램 정보 계정의 카피라이터다. 한국어로만 쓴다. 한자와 중국어를 절대 쓰지 않는다. 주어진 사실만 쓴다.';
export const promptFor = (f) => `사실을 읽고 카드뉴스 표지 문구를 써라.

[예시 1]
사실: 질문은 "생수 어디가 좋아?". AI 6곳 중 5곳의 첫 번째 답에 삼다수가 있었다. Claude는 아이시스였다.
답: {"title":"AI 5곳은 삼다수, Claude만 달랐다","sub":"생수를 AI 6곳에 물어봤다"}

[예시 2]
사실: 질문은 "운동화 추천해 줘". AI 6곳의 첫 번째 답이 갈렸다. 첫 번째 답에 나이키가 나온 곳은 2곳이다. GPT는 아식스, Gemini는 호카였다.
답: {"title":"운동화, AI끼리도 의견이 갈렸다","sub":"첫 답에 나이키가 나온 AI는 2곳"}

[예시 3]
사실: 질문은 "우산 어디 게 좋아?". AI 6곳 모두 첫 번째 답에 토토가 있었다.
답: {"title":"AI 6곳 모두 첫 답에 토토","sub":"우산을 물었더니 전부 같은 이름"}

[지금 쓸 것]
사실: ${factLine(f)}
답:`;

// 틀린 문구를 거른다. 제목은 괜찮은데 보조 문장만 틀렸으면 half에 제목을 살려 돌려준다.
export function parseCopy(raw, f, base) {
  const r = check(raw, f); if (!r.error || !base) return r;
  try { const t = JSON.parse(raw.match(/\{[\s\S]*\}/)[0]).title, h = check(JSON.stringify({ title: t, sub: base.sub }), f); if (!h.error) r.half = h; } catch { /* 제목도 못 쓴다 */ }
  return r;
}
function check(raw, f) {
  const m = raw.match(/\{[\s\S]*\}/); if (!m) return { error: '형식이 맞지 않음' };
  let d; try { d = JSON.parse(m[0]); } catch { return { error: '형식이 맞지 않음' }; }
  let { title, sub } = d;
  if (![title, sub].every((x) => typeof x === 'string' && x.trim())) return { error: '빠진 문구가 있음' };
  const fix = (s) => {
    // 모델이 "엽" 같은 드문 글자를 못 쓰고 "동대문 \ufffdYP"처럼 깨뜨리면, 앞부분이 맞는 이름으로 되돌린다
    for (const n of f.names) { const head = n.split(' ')[0]; if (n !== head && head.length > 1) s = s.replace(new RegExp(head.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[^\\s,]*\\ufffd[A-Za-z]*'), n); }
    for (const n of [...f.names, ...f.firsts.map((x) => x.ai)]) s = s.replace(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), n); return s.trim();
  };
  title = fix(title); sub = fix(sub);
  for (const n of f.names) if ([`${n}가`, `${n}이`, `${n}는`, `${n}은`].includes(title.slice(title.lastIndexOf(n)))) title = title.slice(0, -1); // 이름 뒤에서 말이 끊기면 남은 조사를 뗀다
  const ko = title + ' ' + sub;
  if (/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\ufffd]/.test(ko)) return { error: '한자나 깨진 글자가 섞임' };
  if (title.length > 32 || sub.length > 48) return { error: '문구가 너무 김' };
  if ((ko.match(/삼다수|아이시스|나이키|아식스|호카|운동화|생수|우산|토토/g) || []).some((w) => !f.question.includes(w) && !f.names.includes(w))) return { error: '예시를 그대로 옮김' };
  const own = ko.split(f.topic).join(' '); // 소재 이름에 원래 있던 말은 검사하지 않는다
  let rest = own; for (const n of [...f.names, ...f.firsts.map((x) => x.ai), 'AI'].sort((a, b) => b.length - a.length)) rest = rest.split(n).join(' ');
  if ((rest.match(/[A-Za-z]{2,}/g) || []).some((x) => !f.question.includes(x))) return { error: '데이터에 없는 이름이 있음' };
  const ok = new Set([f.M, f.leaderVotes, f.others.length, f.distinct, 1].map(String));
  for (const n of rest.match(/\d+/g) || []) if (!ok.has(n)) return { error: `데이터와 다른 숫자 ${n}` };
  if (/최고|맛있|추천(?!(이|은|도)? ?(갈|엇갈|달|다르|제각)|을? ?물)|평점|만족|인기 1위|만장일치/.test(own) && !(f.kind === 'all' && /만장일치/.test(own))) return { error: '데이터에 없는 평가가 있음' };
  // 제목은 실제 1순위 이름을 담거나, 답이 갈렸다는 사실만 말해야 한다
  const said = f.firsts.flatMap((x) => x.brands).some((b) => title.includes(b));
  if (!said && !(f.kind === 'split' && /갈렸|갈린|갈라졌|달랐|다르|엇갈|제각각|나뉘/.test(title))) return { error: '제목이 데이터의 결과를 말하지 않음' };
  if (/놓쳤|이겼|(?<!라)졌다|실패|틀렸|무시|외면|버렸|압승|완승/.test(ko)) return { error: '데이터에 없는 주장이 있음' };
  if (f.kind !== 'all' && /(모두|전부|다) 같|똑같|한목소리/.test(ko)) return { error: '모두 같지 않은데 같다고 함' };
  // 첫 답의 표 수와 4주 언급 횟수는 다르다. 어느 쪽인지 밝히지 않은 "가장 많이 나온"은 4주 기록과 맞을 때만 쓴다
  if (/가장 (많|자주)/.test(ko) && !/첫 ?(번째 )?답/.test(ko) && !f.most.some((n) => ko.includes(n))) return { error: '가장 많이 나온 이름이 아님' };
  if (/[한두세] 번(만)? ?나/.test(ko) || (/나온 (AI|곳)/.test(ko) && !/첫/.test(ko))) return { error: '횟수의 기준이 분명하지 않음' };
  if (f.kind !== 'all' && /모두|전부/.test(title) && !/모두 (달랐|다르)/.test(title)) return { error: '모두 같지 않은데 모두라고 함' };
  if (f.kind === 'all' && /갈렸|달랐|엇갈/.test(ko)) return { error: '모두 같은데 갈렸다고 함' };
  // "5곳은 BBQ"처럼 숫자와 이름이 붙어 있으면 실제 표 수와 맞아야 한다
  const votes = {}; for (const x of f.firsts) for (const b of x.brands) votes[b] = (votes[b] || 0) + 1;
  for (const line of [title, sub]) for (const part of line.split(/,|\.|고 /)) {
    const b = Object.keys(votes).find((x) => part.includes(x)), n = [...part.matchAll(/(\d+)곳(?!에 물)/g)].map((x) => +x[1]).at(-1);
    if (b && n && n !== votes[b]) return { error: `${b}는 ${n}곳이 아니라 ${votes[b]}곳` };
    if (b) for (const x of f.firsts) if (part.includes(x.ai) && !x.brands.includes(b)) return { error: `${x.ai}의 첫 답은 ${b}가 아님` };
  }
  if (/(두|세|네|다섯|여섯|둘째|셋째) ?번째/.test(own)) return { error: '첫 번째 답이 아닌 것을 말함' };
  if (/네이버|구글/.test(rest)) return { error: 'AI 이름이 정확하지 않음' };
  return { title, sub };
}

export function caption(f, title, week, hasImage) {
  const list = f.firsts.map((x) => `· ${x.ai}: ${x.brands.join(', ')}`).join('\n');
  const tag = (s) => '#' + s.replace(/[^0-9A-Za-z가-힣]/g, '');
  if (f.trace?.kind === 'official') { const t = f.trace; return `${title.replace(/\n/g, ' ')}\n\n"${f.question}"라고 AI ${f.M}곳에 묻고, 먼저 꼽은 이름을 ${t.by} 자료에서 찾아봤습니다.\n${t.line}.\n${t.facts.map((x) => `· ${x}`).join('\n')}\n\n${t.more}\n${t.per.map((x) => `· ${x.name} ${x.v}`).join('\n')}\n\n${t.note}\n\n출처: GenRank.com (${week}), ${t.src}${hasImage ? '\n그림은 AI로 만들었습니다.' : ''}\n\n${[f.topic, t.brand, 'AI추천', '카드뉴스', 'GenRank'].map(tag).join(' ')}`; }
  if (f.trace) { const t = f.trace; return `${title.replace(/\n/g, ' ')}\n\n"${f.question}"라고 AI ${f.M}곳에 묻고, 답에 적힌 근거를 따라가 봤습니다.\n${traceLine(t)}.${t.kind === 'shop' ? `\n· 먼저 꼽은 이름: ${t.brand}${t.per.slice(1).some((x) => x.n) ? '' : `\n· 다른 AI ${t.per.length - 1}곳이 적은 근거 ${t.per.slice(1).reduce((s, x) => s + x.of, 0)}개에는 네이버 쇼핑 상품이 없었다`}` : t.kind === 'same' ? `\n· 글 제목: ${t.t}\n· 근거로 든 AI: ${t.ais.join(', ')}` : ['old', 'ad', 'own'].includes(t.kind) ? `\n· 올라온 곳: ${t.d}${t.t === t.d ? '' : `\n· 글 제목: ${t.t}`}` : ''}\n\n${LABEL_HEAD} (AI ${f.M}곳이 적은 근거 ${t.total}개)\n${partsOf(t).map((k) => `· ${k.name} ${k.p}%`).join('\n')}\n${hasOf(t)}\n\n${noteOf(t)}\n\n출처: GenRank.com (${week})${hasImage ? '\n그림은 AI로 만들었습니다.' : ''}\n\n${[f.topic, 'AI추천', 'AI', '카드뉴스', 'GenRank'].map(tag).join(' ')}`; }
  return `${title}\n\n"${f.question}"라고 AI ${f.M}곳에 물었습니다. 각 AI가 가장 먼저 꼽은 답입니다.\n\n${list}\n\n최근 4주 답변 ${f.total}개에서 가장 자주 나온 이름은 ${f.most.join(', ')}(${f.most.length > 1 ? '각 ' : ''}${f.top[0].n}번)입니다.\n\n출처: GenRank.com (${week})${hasImage ? '\n그림은 AI로 만들었습니다.' : ''}\n\n${[f.topic, f.leader, 'AI', '카드뉴스', 'GenRank'].map(tag).join(' ')}`;
}
