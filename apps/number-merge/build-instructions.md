# Build 서브에이전트 지침 — 숫자 합치기

## 할 일
`apps/number-merge/spec.md`(사용자 승인 완료)를 그대로 구현한다. spec과 다르게 해야 할 이유가 생기면 임의로 바꾸지 말고 보고서에 적는다.

## 수정 범위
- 생성/수정 허용: `apps/number-merge/` 안의 다음 파일만
  - `index.html`, `style.css`, `game.js`, `ui.js`
  - `preview.svg` — 블로그 카드용 미리보기 이미지 (아래 참고)
  - 필요하면 `apps/number-merge/test/` 아래 Node 테스트 스크립트 (의존성 없이 `node`로 실행)
- 수정 금지: `spec.md`, `*-instructions.md`, 그리고 `apps/number-merge/` 밖의 **모든** 파일 (블로그 `index.html`, `js/`, `css/`, `CLAUDE.md` 등)
- git 커밋하지 않는다.

## 구현 요구 (spec 요약 + 보충)
- 바닐라 HTML/CSS/JS, 외부 라이브러리·CDN 없음. ES 모듈, const/let, 세미콜론, 들여쓰기 2칸, 주석·UI 문구 한국어.
- `game.js`는 DOM 의존 없는 순수 로직, 난수 함수를 주입받는다. Node에서 `import`해 테스트할 수 있어야 한다.
- 기존 게임("2048")의 이름·색·레이아웃·문구를 따라 하지 않는다. 화면 어디에도 "2048"이라는 단어를 쓰지 않는다.
- 360px 폭에서 가로 스크롤 없음, 터치 대상 44px 이상, 스와이프 시 페이지 스크롤 방지(보드 영역 `touch-action: none`), 방향키 기본 스크롤 방지.
- 테마: 블로그와 같은 `localStorage` `theme` 키, `<head>` 인라인 스크립트로 깜빡임 방지, try/catch.
- `prefers-reduced-motion` 존중, `aria-live` 알림, `:focus-visible` 유지.
- 블로그로 돌아가는 링크는 `../../` (iframe 안에서는 숨김).

## preview.svg
블로그 목록 카드에 쓸 미리보기 이미지. 실제 게임 화면 느낌(점수판 + 4×4 보드에 타일 몇 개)을 spec의 라이트 팔레트로 그린 정적 SVG. 가로:세로 약 16:10, `viewBox` 사용, 글꼴은 시스템 sans-serif, 파일 크기 작게.

## 완료 전 스스로 확인
- `node`로 `game.js` 로직 테스트 실행 (spec 9장 "로직" 항목) — 결과를 보고서에 붙인다.
- 블로그 루트에서 `npm start`로 서버를 띄울 수는 있지만 브라우저 검증은 Review 단계에서 하므로 필수 아님. 서버를 띄웠다면 반드시 종료한다.

## 보고
만든 파일 목록, 테스트 결과, spec과 달라진 점(있다면)을 간결하게 보고한다.
