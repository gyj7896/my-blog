# Review 서브에이전트 지침 — 숫자 합치기

## 할 일
Build 단계에서 만든 "숫자 합치기" 웹앱을 독립적으로 검증하고 결과를 `apps/number-merge/review.md`에 작성한다. **코드는 고치지 않는다.** 문제는 review.md에 적고, 수정은 Build 쪽에서 한다.

## 수정 범위
- 생성/수정 허용: `apps/number-merge/review.md` 한 파일, 그리고 스크린샷 등 임시 파일은 `apps/number-merge/` 밖의 임시 폴더(예: `%TEMP%`)에만.
- 그 밖의 파일은 읽기만 한다. git 커밋하지 않는다.

## 검증 대상
- `apps/number-merge/` 의 `index.html`, `style.css`, `game.js`, `ui.js`, `preview.svg`, `test/game.test.js`
- 기준: `apps/number-merge/spec.md` 9장 체크리스트 + `build-instructions.md`의 요구 사항

## 검증 방법
1. **로직**: `node apps/number-merge/test/game.test.js` 실행. 테스트만 믿지 말고 `game.js`를 직접 import하는 짧은 스크립트(임시 폴더에)로 경계 사례를 추가 확인한다.
2. **코드 리뷰**: 버그, 이벤트 리스너 누수, 예외 처리(localStorage try/catch), XSS 여지(innerHTML 사용 여부), 하드코딩 색, "2048" 문자열, 외부 라이브러리 사용 여부, 코드 스타일(ES 모듈, const/let, 세미콜론, 2칸 들여쓰기, 한국어 주석/문구).
3. **브라우저**: 로컬 서버가 이미 `http://localhost:8000`에서 돌고 있다(새로 띄우지 말 것; 안 돌면 보고서에 적는다). 설치된 Edge 헤드리스로 확인한다.
   - 경로: `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`
   - 스크린샷 예: `msedge --headless=new --disable-gpu --user-data-dir=<임시폴더> --window-size=360,740 --screenshot=<임시폴더>\m360.png http://localhost:8000/apps/number-merge/`
   - 360px, 375px, 1280px 폭 스크린샷을 찍어 Read 도구로 이미지를 직접 보고 레이아웃·가로 넘침·글자 넘침을 판단한다.
   - 다크 모드: `--force-dark-mode` 또는 `--blink-settings=preferredColorScheme=0` 등으로 시도. 안 되면 코드로 확인하고 그렇게 적는다.
   - 콘솔 에러: `--enable-logging=stderr --v=0` 출력 또는 `--dump-dom`으로 확인 가능한 범위에서 확인.
   - 실제 키 입력/스와이프는 헤드리스로 어렵다면 코드 리뷰로 대체하고 "미확인(코드로만 확인)"이라고 명시한다.
   - Edge 프로세스를 남기지 않는다.
4. **색 대비**: style.css의 라이트/다크 타일 배경-글자 쌍과 Build가 추가한 `--border`, `--accent-fg`, `--tile-super-*` 대비를 계산(WCAG 4.5:1)한다.

## review.md 형식
- 요약: 통과/수정 필요 한 줄
- 체크리스트 표: 항목 | 결과(통과/실패/미확인) | 근거
- 발견한 문제: 심각도(높음/중간/낮음), 파일:줄, 재현 방법, 수정 제안
- 확인하지 못한 것과 이유

한국어로 작성한다. 완료 후 review.md 경로와 문제 목록(심각도 순)을 짧게 보고한다. 확인하지 않은 것을 통과로 적지 않는다.
