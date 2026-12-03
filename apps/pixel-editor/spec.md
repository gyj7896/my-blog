# 픽셀 아트 에디터 — 계획서

## 1. 개요

16×16 격자에 도트를 찍어 그림을 그리고, 완성하면 PNG(투명 배경)로 저장하는 미니 웹앱입니다. 기본 팔레트와 사용자 색 선택을 제공합니다. `apps/pixel-editor/` 안에서 자체 완결되는 정적 페이지(HTML/CSS/바닐라 JS, 외부 라이브러리 없음)로 만들고, 블로그 목록에서 카드로 연결합니다.

## 2. 기능 목록

| 기능 | 포함 | 이유 / 세부 |
| --- | --- | --- |
| 16×16 격자 | ✅ 필수 | 상수 `SIZE = 16`. 크기 변경 UI는 넣지 않음(범위 축소) |
| 연필 | ✅ 필수 | 현재 색으로 칸 칠하기. 드래그 시 연속 칠하기 |
| 지우개 | ✅ 필수 | 칸을 투명(`null`)으로 |
| 색상 팔레트 | ✅ 필수 | 독자 기본 16색(7장) + `<input type="color">` 사용자 색 1칸. 고른 사용자 색은 팔레트 끝 "최근 색" 칸(최대 4개)에 쌓임 |
| PNG 저장 | ✅ 필수 | 배율 1× / 8× / 16× / 32× 선택(기본 16× = 256px), 투명 배경, 파일명 `pixel-art-YYYYMMDD-HHmm.png` |
| 전체 지우기 | ✅ 필수 | 2단계 확인(버튼 문구 "한 번 더 누르면 지워요", 3초 후 복귀). 되돌리기 가능 |
| 채우기 (flood fill) | ✅ | 16×16에서 큰 면적 칠하기가 번거로움. 구현 비용 낮음(BFS) |
| 스포이트 | ✅ | 그림 속 색 재사용. 빈 칸을 찍으면 지우개로 전환하지 않고 무시. 색을 고른 뒤 직전 도구로 자동 복귀 |
| 되돌리기/다시하기 | ✅ | 실수 복구 필수급. 스트로크(누름~뗌) 단위, 최대 100단계 |
| 격자선 토글 | ✅ | 그림 전체 느낌 확인용. 비용 낮음. 기본 켜짐, 내보내기에는 항상 미포함 |
| localStorage 자동 저장 | ✅ | 새로고침 시 작업 유실 방지. 스트로크 종료 시 저장 |
| 미리보기(실제 크기) | ✅ | 툴바 옆 1×·4× 작은 미리보기 canvas. 도트 그림 특성상 실제 크기 확인이 유용, 비용 낮음 |
| 직선/사각형 도구, 레이어, 애니메이션, 크기 변경 | ❌ | 미니 앱 범위를 넘음 |
| PNG 불러오기 | ❌ | 범위 축소 (향후 후보) |

## 3. 조작

### 포인터 (마우스·터치·펜 공통, Pointer Events)

- `pointerdown`: 그리는 canvas에서 `setPointerCapture` → 스트로크 시작, 히스토리 스냅샷 준비.
- `pointermove`: 직전 칸과 현재 칸 사이를 **Bresenham 선 보간**으로 모두 칠함(빠른 드래그에도 칸 건너뜀 없음). 같은 칸 반복 이벤트는 무시.
- `pointerup` / `pointercancel` / `lostpointercapture`: 스트로크 종료 → 변경이 있으면 히스토리에 1건 기록 + 자동 저장.
- 주 포인터(`isPrimary`)만 처리, 두 번째 손가락은 무시. 마우스는 왼쪽 버튼만(오른쪽 버튼 = 지우개 대체는 하지 않음, `contextmenu`는 canvas에서 막음).
- 채우기·스포이트는 `pointerdown` 한 번에 동작(드래그 무시).
- canvas에 `touch-action: none` → 그리는 동안 페이지 스크롤·확대·당겨서 새로고침 방지. canvas 밖은 일반 스크롤.
- 데스크톱 호버 시 커서 칸을 반투명 외곽선으로 표시(터치는 없음).

### 키보드 단축키 (입력 요소 포커스 중·Alt/Ctrl/Meta 조합은 제외, 단 되돌리기 조합은 허용)

| 키 | 동작 |
| --- | --- |
| `B` / `P` | 연필 |
| `E` | 지우개 |
| `F` / `G` | 채우기 |
| `I` | 스포이트 |
| `Ctrl/⌘+Z`, `U` | 되돌리기 |
| `Ctrl/⌘+Shift+Z`, `Ctrl+Y` | 다시하기 |
| `#` 또는 `L` | 격자선 토글 |
| `1`~`9`, `0` | 팔레트 1~10번 색 선택 |
| `[` / `]` | 이전/다음 팔레트 색 |
| `S` | PNG 저장 |
| 방향키 + `Space`/`Enter` | 키보드 커서로 칸 이동·칠하기 (마우스 없이 그리기, canvas 포커스 시만; 방향키는 `preventDefault`로 스크롤 방지) |

- canvas는 `tabindex="0"`, 포커스 시 키보드 커서 칸을 `--accent` 외곽선으로 표시.

## 4. 화면 구성

### 데스크톱 (≥ 720px, 최대 폭 880px)

```
┌───────────────────────────────────────────────────────────┐
│ 픽셀 아트 에디터                              [◐ 테마]     │ header
│ ← 블로그로                                                │ (iframe 안에서 숨김)
├───────────────────────────────────────────────────────────┤
│ ┌─ 도구 ─┐  ┌──────────────────────────┐  ┌─ 팔레트 ─────┐ │
│ │[✏ 연필]│  │                          │  │ ■■■■         │ │
│ │[⌫ 지우개]│ │     16×16 그리기 canvas   │  │ ■■■■         │ │
│ │[▣ 채우기]│ │   (정사각형, 최대 512px)   │  │ ■■■■         │ │
│ │[⊙ 스포이트]││   체크무늬 = 투명         │  │ ■■■■         │ │
│ │────── │  │                          │  │ 최근: □□□□   │ │
│ │[↶][↷] │  │                          │  │ [🎨 색 고르기] │ │
│ │[# 격자]│  └──────────────────────────┘  │ 현재 색 ■ #hex│ │
│ │[전체 지우기]│                               │ 미리보기 ▪ ▪▪ │ │
│ └───────┘                                 └─────────────┘ │
│ 저장: 배율 (1× | 8× | 16× | 32×)  [PNG로 저장]              │
│ 단축키 도움말(접이식 <details>)                              │
└───────────────────────────────────────────────────────────┘
```

### 모바일 (360px 기준, 1열)

```
┌──────────────────────────────┐ 좌우 여백 12px
│ 픽셀 아트 에디터     [◐]      │
├──────────────────────────────┤
│ [✏][⌫][▣][⊙] [↶][↷][#]      │ 도구 줄: 44px 버튼 7개 = 308px + 간격 → 2줄 줄바꿈 허용(flex-wrap)
├──────────────────────────────┤
│ ┌──────────────────────────┐ │
│ │   canvas 336×336         │ │ 폭 = min(100%, 512px), 칸 21px
│ │                          │ │
│ └──────────────────────────┘ │
├──────────────────────────────┤
│ ■■■■■■■ (팔레트: 칸 44px 이상, │
│ ■■■■■■■  열 수 자동 줄바꿈)    │
│ 최근 □□□□  [🎨]  현재 ■       │
├──────────────────────────────┤
│ 배율 [1×][8×][16×][32×]       │
│ [PNG로 저장]  [전체 지우기]    │
└──────────────────────────────┘
```

- 팔레트 grid: `grid-template-columns: repeat(auto-fill, minmax(44px, 1fr))` → 360px에서 6~7열, 44px 이상 보장. 360px에서 가로 스크롤 없음.
- 격자 칸(약 21px)은 44px 규칙 예외(지침 허용). 대신 선 보간 + 확대 없는 정사각형 최대 활용으로 보완.
- 시맨틱: `<header>`, `<main>`, 도구 `<div role="toolbar" aria-label="도구">`, 팔레트 `<section aria-label="색상 팔레트">`, canvas `role="img"` 대신 `aria-label="그림 영역, 16×16 격자"` + `aria-describedby`(조작 도움말).

## 5. 파일 구조

```
apps/pixel-editor/
├── index.html        # 진입점. <head> 인라인 테마 스크립트(CSS보다 먼저), 마크업, <script type="module" src="./ui.js">
├── style.css         # 앱 전용 스타일. 테마 변수·체크무늬·레이아웃 (블로그 CSS import 안 함)
├── editor.js         # 순수 로직: 픽셀 배열, 도구 적용, 선 보간, flood fill, 히스토리, 직렬화, 내보내기용 RGBA 버퍼 생성. DOM·localStorage 의존 없음
├── palette.js        # 기본 팔레트 상수, 색 문자열 검증/정규화(#rrggbb), hex→RGBA 변환 (순수)
├── ui.js             # DOM: canvas 렌더링, 포인터·키보드 입력, 툴바/팔레트 상태 표시, 저장·내보내기, 테마, aria-live
├── preview.svg       # 블로그 카드용 미리보기 이미지 (Build에서 예시 도트 그림으로 작성)
├── test/
│   └── editor.test.js  # node로 실행하는 로직 테스트 (node:assert, 외부 의존 없음) — number-merge와 동일 방식
├── spec.md           # 이 문서
└── plan-instructions.md
```

- 모든 경로는 상대 경로(`./style.css`). `server.js`가 정적 서빙하므로 서버 수정 불필요.

## 6. 핵심 로직 설계

### 데이터 구조 (`editor.js`)

```js
// 픽셀: 길이 SIZE*SIZE 배열, 인덱스 = y * SIZE + x
// 값: '#rrggbb' 소문자 문자열 또는 null(투명)
// 상태: { size: 16, pixels: (string|null)[] }  — 불변으로 다룸(변경 시 새 배열)
```

- 알파는 "칠함/투명" 2단계만(반투명 없음) → 단순하고 PNG 결과가 예측 가능.

### 공개 함수 (순수)

| 함수 | 역할 |
| --- | --- |
| `createCanvasState(size = 16)` | 모두 `null` |
| `setPixel(state, x, y, color)` | 범위 밖이면 그대로 반환. 같은 값이면 같은 객체 반환(변경 감지용) |
| `linePoints(x0, y0, x1, y1)` | Bresenham 좌표 목록 |
| `drawLine(state, from, to, color)` | 보간 좌표에 `setPixel` (지우개는 `color = null`) |
| `floodFill(state, x, y, color)` | 4방향 BFS, 시작 칸과 같은 값(null 포함)인 연결 영역을 칠함. 같은 색이면 변경 없음 |
| `getPixel(state, x, y)` | 스포이트용 |
| `createHistory(limit = 100)` / `push` / `undo` / `redo` / `canUndo` / `canRedo` | 아래 참고 |
| `serialize(state)` / `deserialize(json)` | 저장/복원. 크기·길이·색 형식(`/^#[0-9a-f]{6}$/` 또는 null) 검증, 실패 시 `null` |
| `toRGBA(state, scale)` | 길이 `(size*scale)² * 4`의 `Uint8ClampedArray` 반환 (nearest-neighbor 확대, 투명 = 0,0,0,0) |

### 렌더링 방식: **canvas 채택** (DOM 격자 대신)

| | canvas | DOM 격자(256 div) |
| --- | --- | --- |
| 드래그 성능 | 바뀐 칸만 `fillRect` | 256 요소 스타일 변경, 대체로 충분하지만 이벤트 대상 판정이 칸 단위라 선 보간이 어색 |
| 좌표 계산 | 포인터 좌표 → 칸 하나의 공식 | `elementFromPoint` 필요 (pointer capture 중 target 고정 문제) |
| 내보내기 | 같은 방식(canvas) 재사용 | 별도 구현 |
| 접근성 | 키보드 커서 + aria-live로 보완 | 칸마다 버튼 가능하지만 256개 탭 정지는 오히려 불편 |

- 화면 canvas는 CSS 크기 × `devicePixelRatio` 로 내부 해상도를 맞추고(`ResizeObserver`), `imageSmoothingEnabled = false`.
- 렌더 순서: 체크무늬(투명 표시) → 픽셀 → 격자선(토글) → 호버/키보드 커서. 전체 다시 그리기도 256칸이라 충분히 빠르므로 매 변경마다 `requestAnimationFrame`으로 한 번 전체 렌더(단순성 우선).

### 좌표 변환

```js
const rect = canvas.getBoundingClientRect();
const x = Math.floor((e.clientX - rect.left) / rect.width * SIZE);
const y = Math.floor((e.clientY - rect.top) / rect.height * SIZE);
// 0..SIZE-1로 clamp (pointer capture 중 canvas 밖으로 나가도 가장자리에 붙음 — 보간이 끊기지 않게, 단 밖에서는 칠하지 않고 마지막 칸만 갱신)
```

### Flood fill

- 반복 BFS(재귀 없음, 스택 오버플로 없음), `Uint8Array` visited, 최대 256칸이라 성능 문제 없음. 대각선 연결은 포함하지 않음(4방향).

### 히스토리

- 스냅샷 방식: 스트로크 시작 전 `pixels` 배열을 저장(256개 문자열 참조 × 100단계 → 메모리 무시 가능, diff보다 단순·안전).
- 스트로크 중 변경이 없었으면 기록하지 않음. 새 기록 시 redo 스택 비움. 전체 지우기·채우기도 1건.
- 히스토리는 localStorage에 저장하지 않음(새로고침 후 되돌리기 불가 — 단순성).

### 저장 (localStorage, 모두 try/catch)

| 키 | 내용 |
| --- | --- |
| `pixel-editor:art` | `serialize(state)` JSON (`{ v: 1, size: 16, pixels: [...] }`) |
| `pixel-editor:prefs` | `{ color, tool, grid, scale, recent: [] }` |

- 실패(차단·용량)는 무시하고 메모리로 계속. 복원 실패 시 빈 그림.

### PNG 내보내기

1. `toRGBA(state, scale)` → `new ImageData(data, w, h)` → 오프스크린 `<canvas>`에 `putImageData` (확대 시 보간이 개입할 여지 없음 → nearest-neighbor 보장, 투명 유지).
2. `canvas.toBlob(cb, 'image/png')` → `URL.createObjectURL` → 임시 `<a download="pixel-art-....png">` 클릭 → `revokeObjectURL`(지연 후).
3. **iframe 대처**: sandbox iframe에서 `allow-downloads`가 없으면 다운로드가 조용히 막힐 수 있음.
   - `window.self !== window.top`이면 저장 버튼 옆에 "새 창에서 열기" 링크(`target="_blank"`, 앱 URL)를 함께 표시하고 안내 문구 "저장이 안 되면 새 창에서 열어 주세요".
   - 추가 대비: 다운로드 클릭 후, 결과 이미지(`<img src=blobURL>`)를 작은 대화 영역에 보여 주고 "이미지를 길게 누르거나 우클릭해 저장할 수 있어요" 안내 (모바일 Safari 등 `download` 속성 미지원 환경도 커버). 이 영역은 닫기 버튼과 함께 표시.
   - `toBlob` 미지원/실패 시 `toDataURL`로 대체.
4. 자동 저장된 작업은 그대로 두고, 저장 완료를 aria-live로 "PNG를 저장했어요 (256×256)" 알림.

## 7. 디자인

### 테마

- number-merge와 같은 방식: `<head>` 인라인 스크립트가 `localStorage.getItem('theme')`(try/catch) → `light`/`dark` 아니면 `prefers-color-scheme` → `<html data-theme>`. 헤더 토글은 같은 `theme` 키에 저장, `storage` 이벤트로 블로그/부모 페이지 변경 즉시 반영, 저장된 값이 없을 때 시스템 설정 변경도 반영.

### 색 변수 (number-merge와 같은 중성 회색 + 청록 액센트로 블로그 톤 통일)

| 변수 | 라이트 | 다크 |
| --- | --- | --- |
| `--bg` | `#ffffff` | `#16181d` |
| `--text` | `#1f2328` | `#e6e8eb` |
| `--text-muted` | `#59636e` | `#9aa4b0` |
| `--accent` | `#2f6f73` | `#7cc4c0` |
| `--panel-bg` | `#f6f8fa` | `#1e2128` |
| `--border` | `#d0d7de` | `#30363d` |
| `--checker-a` / `--checker-b` | `#ffffff` / `#e3e6ea` | `#2b3038` / `#22262e` |
| `--grid-line` | `rgba(0,0,0,0.12)` | `rgba(255,255,255,0.12)` |

- canvas는 CSS 변수를 `getComputedStyle`로 읽어 그림. 테마 변경 시 다시 렌더.
- 체크무늬: 칸 하나를 2×2 체크로 나눠 표시(투명이 한눈에 보이게). 내보내기에는 포함하지 않음.

### 기본 팔레트 (독자 16색: 따뜻한 흙빛 → 숲 → 바다 → 밤하늘 흐름, 테마와 무관하게 고정)

```
#1b1a24 #4a4658 #8f8a9e #f2efe6   (먹, 잿빛, 안개, 한지)
#7a2e3a #c8553d #f0a35e #f7d96b   (적갈, 주홍, 살구, 볏짚)
#3f6b3a #7fae5a #2f6f73 #6cc2c4   (솔잎, 새싹, 청록, 옥빛)
#24396b #4d7bd1 #8e5aa8 #f2a7c3   (남색, 하늘, 보라, 꽃분홍)
```

- 기본 선택 색: `#1b1a24`.
- 팔레트 버튼: 배경 = 색, `aria-label="색 3: #8f8a9e"`, `aria-pressed`. 선택 표시는 색과 무관하게 보이도록 이중 외곽선(`--bg` 안쪽 + `--text` 바깥쪽) + 체크 표시(색만으로 구분하지 않음).
- 도구 버튼: 아이콘(인라인 SVG) + 텍스트 레이블(모바일은 `aria-label` + `title`, 시각적으로는 아이콘만 가능), `aria-pressed`. 되돌리기/다시하기는 불가 시 `disabled`.
- 평면 디자인, `border-radius: 8px`, 시스템 폰트 스택. `prefers-reduced-motion`: 전환 효과 제거.

### 접근성 알림

- `aria-live="polite"` 영역: 도구·색 변경("연필 선택", "색 #c8553d 선택"), 되돌리기, 저장 결과. 그리기 자체는 알리지 않음(소음 방지), 단 키보드 커서 이동 시 "x 3, y 5, 비어 있음/#hex" 안내(150ms 디바운스).
- `:focus-visible` 외곽선 유지.

## 8. 블로그 임베드 방법 제안

### 현재 상태 확인

- `js/app.js`에는 아직 앱 카드 관련 코드(`CONFIG.apps`, `appCard` 등)가 **없다**. number-merge는 spec에서 "목록 상단 '만든 것' 섹션 + 텍스트 카드"로 제안했고 `apps/number-merge/preview.svg`도 만들어 두었지만, Embed는 아직 반영·커밋되지 않았다 (커밋은 `ff8d0e6 블로그 초기 버전 완성` 하나).
- 블로그 목록은 `js/app.js`의 `renderList()`가 `posts/index.json` 기반으로 `postCard()`를 렌더링(해시 라우트).

### 결정: number-merge와 같은 "만든 것" 섹션에 카드 1장 추가, 미리보기 이미지(`preview.svg`) 사용, 목록에 iframe 없음

- 카드 제목: **픽셀 아트 에디터**
- 카드 설명: **16×16 격자에 도트를 찍어 그림을 그리고 PNG로 저장해 보세요. 팔레트·채우기·되돌리기 지원.**
- 미리보기: `apps/pixel-editor/preview.svg` (작은 도트 그림, `<img alt="" loading="lazy">` — 제목이 있으므로 장식 이미지 처리). SVG에 `shape-rendering="crispEdges"`.
- 링크: `apps/pixel-editor/` (일반 페이지 이동)

| 방식 | 판단 |
| --- | --- |
| 목록에 iframe | **비추천**. 그리기 영역의 `touch-action: none`이 목록 스크롤을 방해, 다운로드 제한, 로딩 비용 |
| **미리보기 이미지 (채택)** | 도트 그림은 이미지로 보여 주는 게 내용 전달이 좋음. SVG라 가볍고 선명 |
| 텍스트만 | 가능하지만 시각적 앱이라 이미지가 효과적 |

- 앱은 iframe에 들어가도 동작하도록 대비(블로그로 링크 숨김, 새 창 열기 링크, 다운로드 대체 안내)만 해 둔다.

### Embed 단계에서 수정할 블로그 파일

1. `js/app.js` — `CONFIG.apps` 배열(`{ title, description, href, image }`)에 항목 추가. number-merge Embed가 먼저 진행되지 않았다면 `CONFIG.apps`, `appCard()`, `renderList()`의 "만든 것" 섹션 렌더링(태그 필터·검색어 없을 때만)을 이때 함께 추가하고 두 앱 카드를 모두 넣는다.
2. `css/style.css` — `.app-list`, `.app-card`, `.app-card__image` 스타일(기존 CSS 변수만 사용, 이미지 `image-rendering: pixelated`). 이미 있으면 수정 없음.
3. (선택) `CLAUDE.md` — 앱 목록 갱신이 필요한 경우만.

`index.html`, `server.js`, `posts/`, `apps/number-merge/`는 수정하지 않는다.

## 9. 검증 체크리스트 (Review 단계)

### 로직 (`node apps/pixel-editor/test/editor.test.js`)

- [ ] `setPixel` 범위 밖 무시, 같은 값이면 같은 객체 반환
- [ ] `linePoints(0,0,5,2)` 등이 끊김 없이 연결(인접 좌표 간 체비셰프 거리 1), 시작·끝 포함, 역방향·수직·수평·점 하나
- [ ] `floodFill`: 닫힌 영역만 칠함, 대각선으로 새지 않음, 투명 영역 채우기, 같은 색이면 변경 없음, 256칸 전체 채우기
- [ ] 히스토리: undo/redo 왕복 일치, 새 기록 후 redo 비움, 100단계 제한, 빈 스트로크 미기록
- [ ] `deserialize`: 깨진 JSON·길이 불일치·잘못된 색 → `null`
- [ ] `toRGBA(state, 16)`: 크기 256×256×4, 칸 경계가 정확히 16px 블록, 투명 칸 알파 0

### 화면·조작

- [ ] 연필·지우개·채우기·스포이트 동작, 스포이트 후 직전 도구 복귀
- [ ] 빠른 드래그(마우스·터치)에도 칸 건너뜀 없음, canvas 밖으로 나갔다 들어와도 이상 없음
- [ ] 그리는 중 페이지 스크롤/확대/당겨서 새로고침 없음, canvas 밖에서는 스크롤 정상
- [ ] 단축키 전부 동작, 입력 요소(color input) 포커스 중에는 단축키 무시, 키보드만으로 그리기 가능
- [ ] 전체 지우기 2단계 확인 + 되돌리기로 복구
- [ ] 격자선 토글, 내보내기에 격자선·체크무늬 미포함
- [ ] PNG 1×/8×/16×/32× 크기 정확(16/128/256/512px), 투명 배경, 가장자리 번짐 없음
- [ ] 새로고침 후 그림·색·도구·배율 복원, localStorage 차단 환경에서 에러 없이 동작
- [ ] iframe(`sandbox` 포함) 안에서: "새 창에서 열기" 표시, 다운로드 막혀도 이미지 표시 대체 동작, 블로그로 링크 숨김
- [ ] 360px 폭 가로 스크롤 없음, 도구·팔레트·버튼 44px 이상, 고해상도(DPR 2·3)에서 canvas 선명

### 테마·접근성

- [ ] 블로그 테마 따라가기(깜빡임 없음), 앱 토글이 블로그와 공유, 다크에서 체크무늬·격자선 식별 가능
- [ ] 도구/팔레트 `aria-pressed` 정확, 모든 버튼에 레이블, 선택 표시가 색에만 의존하지 않음
- [ ] 텍스트 대비 4.5:1 이상, `:focus-visible` 보임, `prefers-reduced-motion` 준수
- [ ] aria-live로 도구·색 변경·저장 결과가 읽힘

### 규칙 준수

- [ ] 외부 라이브러리·블로그 CSS/JS import 없음, 상대 경로만
- [ ] `editor.js`·`palette.js`에 DOM/`window`/`localStorage` 참조 없음
- [ ] ES 모듈, `const`/`let`, 세미콜론, 2칸 들여쓰기, 한국어 주석·UI 문구, UI 색은 CSS 변수 사용(팔레트 상수 제외)
- [ ] 블로그 카드에서 앱 이동·뒤로 가기 정상, 기존 글 목록/상세/검색/태그 영향 없음
- [ ] 콘솔 에러 없음
