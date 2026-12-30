// 결과가 없거나, 느리거나, 오류가 났을 때 화면에 나오는 안내를 모두 모아 둔 곳. 서버(server/api.mjs)와 브라우저가 함께 쓴다.
// 카드가 처음 열릴 때의 안내(5초, 30초, 파일을 못 받음)는 이 파일도 받지 못할 수 있어 index.html의 opening에 있다.
// 나오는 자리: 카드 위 #wait(app.js의 wait), 소재 목록 아래 #inNote(inbox.js의 note)
// 마지막 글자에 받침이 있으면 "은", 없으면 "는". 영어 이름은 읽는 소리로 본다(L, M, N만 받침이 있음)
export const eun = (s) => { const t = s.replace(/[^0-9a-z가-힣]+$/i, ''), c = t.charCodeAt(t.length - 1) - 0xac00; return (c >= 0 && c < 11172 ? c % 28 : /[lmn013678]$/i.test(t)) ? '은' : '는'; };
export const NOTICE = {
  // 느린 응답
  slow6: 'GenRank에서 답변을 받고 있습니다. 조금 더 걸립니다.',
  slow20: '평소보다 오래 걸리고 있습니다. 1분 안에 끝나지 않으면 멈추고 알려 드립니다.',
  timeout: '1분 동안 답이 오지 않아 멈췄습니다. 잠시 뒤 다시 해 주세요.',
  // 빈 결과
  noMore: '이번 주 소재를 모두 봤습니다. 새 소재는 일요일에 나옵니다.',
  noAnswer: (topic) => `"${topic}"${eun(topic)} 이번 주 답변이 모자라 카드로 만들 수 없습니다. 다른 소재를 골라 주세요.`,
  noPool: '아직 찾아 둔 소재가 없습니다. 위의 준비된 예시로 카드를 만들 수 있습니다.',
  noTopic: '없는 소재 주소입니다. 대신 준비된 예시를 보여 드립니다.',
  // 오류
  offline: '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.',
  poolFail: '찾아 둔 소재를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.',
  answerFail: '답변을 가져오지 못했습니다. 잠시 뒤 다시 해 주세요.',
  countFail: '언급 횟수를 세지 못했습니다. 잠시 뒤 다시 해 주세요.',
  genrank: 'GenRank에서 데이터를 받지 못했습니다. 잠시 뒤 다시 해 주세요',
  busy: '요청이 몰렸습니다. 1분 뒤에 다시 눌러 주세요',
  budget: '오늘 받을 수 있는 양을 다 썼습니다. 내일 다시 해 주세요',
  noKey: '서버에 GenRank 키가 없습니다',
};
// 답을 기다리는 동안 6초, 20초에 알린다. 돌려주는 함수를 부르면 멈춘다
export const tellSlow = (tell) => { const t = [[6000, NOTICE.slow6], [20000, NOTICE.slow20]].map(([ms, m]) => setTimeout(() => tell(m), ms)); return () => t.forEach(clearTimeout); };
// 첫 HTML의 "느리거나 안 될 때" 칸. 화면에 나오는 안내를 미리 볼 수 있다
export const helpHtml = () => `<dl>${[
  ['카드가 늦게 열릴 때', '첫 화면의 카드는 미리 그려 둔 그림이 먼저 나옵니다. 5초가 지나면 알리고, 30초가 지나거나 파일을 받지 못하면 "다시 열기" 버튼이 나옵니다.'],
  ['제작을 눌렀는데 답이 늦을 때', `6초 뒤: ${NOTICE.slow6} 20초 뒤: ${NOTICE.slow20}`],
  ['1분이 지나도 답이 없을 때', NOTICE.timeout],
  ['이번 주 답변이 모자란 소재', NOTICE.noAnswer('소재 이름')],
  ['소재를 모두 봤을 때', NOTICE.noMore],
  ['GenRank에서 오류가 났을 때', NOTICE.genrank + '.'],
  ['요청이 몰렸거나 하루 한도를 넘었을 때', `${NOTICE.busy}. ${NOTICE.budget}.`],
  ['인터넷이 끊겼을 때', NOTICE.offline],
].map(([when, say]) => `<dt>${when}</dt><dd>${say.replace(/"/g, '&quot;')}</dd>`).join('')}</dl>`;
