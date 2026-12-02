# CLAUDE.md

이 파일은 이 저장소에서 작업하는 Claude Code(및 다른 AI 도구)를 위한 안내서입니다.

## 프로젝트 개요

마크다운(`.md`) 파일로 작성한 글을 읽어 블로그 웹사이트로 보여주는 정적 사이트입니다.
**프레임워크·빌드 도구·npm 의존성 없이** 순수 HTML, CSS, JavaScript(바닐라)만 사용합니다.

### 핵심 원칙

1. **바닐라만 사용** — React, Vue, jQuery, Tailwind, Bootstrap, 번들러(Webpack/Vite) 등을 추가하지 않는다. 외부 라이브러리가 꼭 필요해 보이면 먼저 사용자에게 묻는다.
2. **깔끔하고 읽기 좋은 디자인** — 장식보다 본문 가독성이 우선이다.
3. **다크 모드 지원** — 시스템 설정을 따르고, 수동 전환도 가능해야 한다.
4. **모바일 우선 반응형** — 360px 폭 화면에서도 가로 스크롤 없이 읽혀야 한다.

## 디렉터리 구조

```
my-blog/
├── index.html          # 단일 진입점 (글 목록 + 글 상세를 모두 렌더링)
├── css/
│   └── style.css       # 전체 스타일 (CSS 변수 기반 테마)
├── js/
│   ├── app.js          # 라우팅, 글 목록/상세 렌더링, 테마 전환
│   └── markdown.js     # 직접 구현한 마크다운 → HTML 파서
├── posts/
│   ├── index.json      # 글 목록 매니페스트 (파일명 배열)
│   └── *.md            # 블로그 글
├── images/             # 글에 쓰는 이미지 (옵시디언에서 가져온 첨부 포함)
├── server.js           # 개발용 로컬 서버 (Node 내장 모듈만 사용, 배포 대상 아님)
├── import-obsidian.js  # 옵시디언 볼트 → 블로그 글 가져오기 (배포 대상 아님)
├── package.json        # `npm start` 스크립트만 있음 (의존성 없음)
├── .nojekyll           # GitHub Pages가 .md를 HTML로 바꾸지 않고 그대로 내보내게 함 (지우지 말 것)
└── CLAUDE.md
```

새 파일을 만들기 전에 이 구조에 맞는 위치인지 먼저 확인한다. 구조를 바꿔야 하면 이 문서도 함께 수정한다.

## 동작 방식

- `index.html` 하나로 동작하는 SPA이며 **해시 라우팅**을 사용한다 (GitHub Pages 등 정적 호스팅에서 서버 설정 없이 동작하도록).
  - `#/` → 글 목록
  - `#/tag/<태그>` → 해당 태그 글 목록
  - `#/post/<slug>` → 글 상세 (`slug` = 확장자를 뺀 파일명)
  - 본문 안의 `#제목-id` 앵커 링크는 라우팅과 충돌하므로 `app.js`가 클릭을 가로채 스크롤로 처리한다.
- 블로그 이름 등 설정은 `js/app.js` 맨 위 `CONFIG`에서 관리한다.
- 목록 화면 기능: 검색(제목·요약·태그, 150ms 디바운스), 태그 필터, 읽는 시간(분당 500자 기준) 표시
- 브라우저는 폴더 목록을 읽을 수 없으므로 `posts/index.json`에 글 파일명을 나열한다.
  ```json
  ["2026-12-01-hello-world.md", "2026-12-02-second-post.md"]
  ```
- `fetch()`로 `.md` 파일을 받아 front matter를 분리하고, `markdown.js`로 본문을 HTML로 변환해 삽입한다.
- 목록은 front matter의 `date` 기준 최신순으로 정렬한다.

### 글 작성 형식

파일명: `YYYY-MM-DD-slug.md` (slug는 영문 소문자와 하이픈)

```markdown
---
title: 글 제목
date: 2026-12-02
description: 목록에 보일 한두 줄 요약
tags: [일상, 개발]
---

본문은 여기부터 마크다운으로 작성합니다.
```

front matter는 간단한 `key: value`, `[a, b]` 형태의 배열, `- 항목` 형태의 목록만 지원한다 (전체 YAML 파서 불필요).

본문에서 줄을 바꾸면 화면에서도 줄이 바뀐다(`<br>`). 문단은 빈 줄로 나눈다.

### 옵시디언에서 가져오기

- 원본: 옵시디언 볼트 `%USERPROFILE%\OneDrive\문서\Obsidian Vault\40 블로그\*.md` (템플릿: `90 템플릿\블로그 글.md`)
- `npm run import` (미리 보기: `node import-obsidian.js --dry-run`)
- 가져오는 조건: `draft`가 true가 아니고 `published`가 true가 아닌 노트
- 가져온 뒤 옵시디언 노트의 `published`를 `true`로 바꿔 중복 게시를 막는다. 노트에서 바꾸는 것은 이 한 줄뿐이다.
- 변환: `[[링크|별칭]]` → 글자, `![[이미지.png]]` → `99 첨부`에서 `images/`로 복사 후 마크다운 이미지, `%%주석%%` 삭제, `==강조==` → 굵게, 콜아웃 `> [!type] 제목` → 굵은 제목. 코드 블록 안은 바꾸지 않는다.
- 태그 중 `/`가 들어간 볼트 분류용 태그(`유형/개념` 등)는 블로그에 넣지 않는다.
- 파일명은 `date-slug.md`(slug가 비면 제목으로 생성). 같은 이름이 있으면 건너뛴다.

## 마크다운 파서 (`js/markdown.js`)

외부 라이브러리 없이 직접 구현한다. 지원 범위:

- 블록: 제목(`#`~`######`), 문단, 순서/비순서 목록(중첩 1단계 이상), 인용(`>`), 코드 블록(```` ``` ```` + 언어 표기), 수평선(`---`), 표(GFM 스타일), 이미지
- 인라인: 굵게, 기울임, 취소선, 인라인 코드, 링크, 자동 줄바꿈 처리

규칙:

- **보안**: 변환 전에 원문의 `<`, `>`, `&`, `"`를 이스케이프한다. 링크/이미지 URL은 `javascript:` 등 위험한 스킴을 막는다. `innerHTML`에는 파서 결과만 넣는다.
- 코드 블록 내부는 인라인 문법을 적용하지 않는다.
- 제목에는 자동으로 `id`를 붙여 앵커 링크가 가능하게 한다.
- 파서는 순수 함수(`parseMarkdown(text) → html`)로 유지하고 DOM에 의존하지 않는다.

## 디자인 가이드

### 타이포그래피

- 본문 폭: `max-width: 720px` 내외 (한 줄 약 35~45자의 한글)
- 본문 글자 크기 `1.0625rem`~`1.125rem`, 줄 간격 `1.75` 이상
- 글꼴은 시스템 폰트 스택을 사용 (웹폰트 로딩 없이):
  ```css
  font-family: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo",
               "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif;
  ```
- 코드: `ui-monospace, SFMono-Regular, Consolas, monospace`
- 한글 줄바꿈: `word-break: keep-all; overflow-wrap: break-word;`

### 색상과 테마

- 모든 색은 `:root`의 CSS 변수로 정의하고, 컴포넌트에서는 변수만 참조한다 (하드코딩된 색상값 금지).
  - 예: `--bg`, `--text`, `--text-muted`, `--accent`, `--border`, `--code-bg`
- 다크 모드:
  - 기본값은 `prefers-color-scheme`을 따른다.
  - 헤더의 토글 버튼으로 수동 전환하며, `<html data-theme="light|dark">`로 적용하고 `localStorage`에 저장한다.
  - **깜빡임 방지**: 테마 결정 스크립트는 `<head>` 안 인라인으로 CSS보다 먼저 실행한다.
  - `localStorage` 접근은 `try/catch`로 감싼다.
- 다크 모드는 순수 검정(`#000`) 대신 짙은 회색 배경을 쓰고, 텍스트 대비는 WCAG AA(4.5:1) 이상을 유지한다.

### 반응형

- 모바일 우선으로 작성하고 `min-width` 미디어 쿼리로 확장한다.
- 좌우 여백 최소 `16px`, 터치 대상은 최소 `44×44px`.
- 코드 블록과 표는 해당 요소 안에서만 가로 스크롤(`overflow-x: auto`)되게 하고, 페이지 전체가 가로로 넘치지 않게 한다.
- 이미지는 `max-width: 100%; height: auto;`.
- `<meta name="viewport" content="width=device-width, initial-scale=1">` 필수.

### 접근성

- 시맨틱 태그 사용: `<header>`, `<main>`, `<article>`, `<nav>`, `<time>`
- 테마 토글 버튼에 `aria-label` 제공
- 포커스 표시(`:focus-visible`)를 지우지 않는다.
- `prefers-reduced-motion`을 존중해 전환 애니메이션을 줄인다.

## 코드 스타일

- JavaScript: ES2020+ 문법, ES 모듈(`<script type="module">`), `const`/`let`만 사용, 세미콜론 사용, 들여쓰기 2칸
- 함수는 작게 나누고, 전역 변수를 만들지 않는다.
- CSS: 클래스 기반 선택자, BEM 스타일 이름 권장(`.post-card__title`), `!important` 지양
- HTML: `lang="ko"`, UTF-8
- 주석과 UI 문구는 한국어로 작성한다.

## 로컬 실행

ES 모듈과 `fetch()`는 `file://`에서 동작하지 않으므로 반드시 로컬 서버로 연다.

```bash
npm start            # = node server.js (이 PC에는 Python이 없고 Node가 있음)
# Python이 있다면: python -m http.server 8000
```

그다음 브라우저에서 `http://localhost:8000` 접속.

## 작업 시 확인할 것

변경 후 다음을 확인한다.

- [ ] 글 목록과 글 상세가 모두 정상 렌더링되는가
- [ ] 라이트/다크 모드 전환이 되고, 새로고침해도 유지되며, 깜빡임이 없는가
- [ ] 모바일 폭(375px)에서 가로 스크롤이 생기지 않는가
- [ ] 콘솔에 에러가 없는가
- [ ] 새 글을 추가했다면 `posts/index.json`에도 등록했는가
