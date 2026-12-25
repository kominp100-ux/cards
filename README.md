# 카드뉴스 실험실

여러 AI가 같은 질문에 어떤 브랜드를 꼽았는지, 내가 만든 템플릿에 넣어 카드뉴스로 만드는 웹사이트입니다.

**사이트:** https://cards.holahalo.workers.dev

데이터 출처: GenRank.com

## 할 수 있는 것

- **소재 찾기:** "러닝화"처럼 검색해서 고릅니다.
- **소재 자동으로 받기:** 분야와 시간을 정하면 그 시간에 모으고 추려 줍니다. 사이트가 열려 있을 때 작동하고, 닫혀 있었다면 다음에 열 때 모읍니다.
- **템플릿 만들기:** 제목, 요점, 순위, 그림, 장 번호 같은 칸을 끌어서 배치합니다. 소재를 바꾸면 내용이 자동으로 들어갑니다.
- **내 PC의 AI로 만들기:** ComfyUI를 연결하면 문구와 그림을 새로 만듭니다. AI가 없어도 모든 소재에 미리 그려 둔 그림이 들어갑니다.

## 구조

| 하는 일 | 어디서 |
|---|---|
| 화면, 템플릿 편집, 소재 고르기, 카드 그림 만들기 | 방문자 브라우저 (`public/`) |
| GenRank API 호출, 답변 저장, 검색 | Cloudflare Workers + D1 (`server/`) |
| 제목과 보조 문장 (Qwen3 4B), 배경 그림 (Z-Image-Turbo) | 방문자 PC의 ComfyUI |

순위, 이름, 횟수는 AI가 아니라 코드가 데이터에서 계산합니다. AI가 쓴 문구가 데이터와 맞지 않으면 걸러 냅니다.

## 미리 그려 둔 그림

`public/pictures/`의 그림은 로컬 AI(Z-Image-Turbo)로 그렸습니다. 무엇을 그릴지(`scripts/scenes.json`)는 Claude가 적었습니다. 소재 전용 그림이 없으면 그 분야의 공용 그림을 씁니다.

- 그리기: `node scripts/make-pictures.mjs 180` (분 단위, 멈춰도 이어서 그림)
- 사이트용으로 줄이기: `python scripts/pack-pictures.py`

## 내 PC에서 실행하기

Node.js가 필요합니다. 폴더에 `.env` 파일을 만들고 GenRank API 키를 넣습니다.

```
GENRANK_API_KEY=발급받은_키
```

```
npm run dev
```

http://localhost:8787 을 엽니다. 로컬 AI를 쓰려면 사이트에서 "로컬 AI 켜기 파일"을 받아 실행합니다(윈도우, ComfyUI 필요). 윈도우가 막으면 파일 속성에서 "차단 해제"에 체크합니다.

## 글꼴

Pretendard (SIL Open Font License 1.1, `public/fonts/LICENSE.txt`)
