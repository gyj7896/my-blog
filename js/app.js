import { parseMarkdown, parseFrontMatter } from './markdown.js';

// 블로그 설정: 이름은 여기 한 곳에서 바꿉니다.
const CONFIG = {
  siteTitle: 'My Blog',
  charsPerMinute: 500, // 한국어 기준 분당 읽는 글자 수 (읽는 시간 계산용)
  // 목록 위 "만든 것" 섹션에 보일 미니 웹앱 (apps/<이름>/). href는 끝에 / 를 붙인다.
  apps: [
    {
      title: '숫자 합치기',
      description: '방향키나 스와이프로 숫자 타일을 밀어 같은 수끼리 합치는 퍼즐. 최고 점수에 도전해 보세요.',
      href: 'apps/number-merge/',
      image: 'apps/number-merge/preview.svg',
    },
  ],
};

const app = document.getElementById('app');
let postsPromise = null;
let renderId = 0; // 빠르게 페이지를 옮겨 다닐 때 늦게 끝난 렌더링을 무시하기 위한 번호

/* ---------- DOM 헬퍼 ---------- */

// 문자열 자식은 텍스트 노드로 들어가므로 HTML로 해석되지 않습니다.
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : String(child));
  }
  return node;
}

function setView(...nodes) {
  app.replaceChildren(...nodes.filter(Boolean));
}

function setTitle(prefix) {
  document.title = prefix ? `${prefix} · ${CONFIG.siteTitle}` : CONFIG.siteTitle;
}

/* ---------- 데이터 ---------- */

function loadPosts() {
  if (!postsPromise) {
    postsPromise = fetchPosts().catch((err) => {
      postsPromise = null; // 실패하면 다음 이동 때 다시 시도
      throw err;
    });
  }
  return postsPromise;
}

async function fetchPosts() {
  const res = await fetch('posts/index.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`posts/index.json을 불러오지 못했어요. (HTTP ${res.status})`);
  const files = await res.json();
  if (!Array.isArray(files)) throw new Error('posts/index.json은 파일 이름 배열이어야 해요.');

  const results = await Promise.allSettled(files.map(loadPost));
  const posts = [];
  results.forEach((result, idx) => {
    if (result.status === 'fulfilled') posts.push({ ...result.value, order: idx });
    else console.warn(`[blog] ${files[idx]}을(를) 불러오지 못했어요:`, result.reason);
  });

  // 날짜 최신순, 같은 날짜면 index.json에서 나중에 적힌 글이 위로
  return posts.sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.order - a.order);
}

async function loadPost(file) {
  const res = await fetch(`posts/${encodeURIComponent(file)}`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { meta, body } = parseFrontMatter(await res.text());
  const slug = file.replace(/\.md$/i, '');
  const tags = Array.isArray(meta.tags) ? meta.tags : meta.tags ? [meta.tags] : [];
  return {
    slug,
    title: meta.title || slug,
    date: meta.date || '',
    description: meta.description || '',
    tags,
    body,
    minutes: readingMinutes(body),
  };
}

function readingMinutes(body) {
  const text = body
    .replace(/```[\s\S]*?```/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~|-]/g, '')
    .replace(/\s+/g, '');
  return Math.max(1, Math.round(text.length / CONFIG.charsPerMinute));
}

function formatDate(date) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(date);
  return m ? `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일` : date;
}

/* ---------- 공통 조각 ---------- */

function postMeta(post, className) {
  return el(
    'p',
    { class: className },
    post.date ? el('time', { datetime: post.date }, formatDate(post.date)) : null,
    post.date ? ' · ' : null,
    `약 ${post.minutes}분 읽기`
  );
}

function tagList(tags) {
  if (!tags.length) return null;
  return el(
    'ul',
    { class: 'tags', 'aria-label': '태그' },
    tags.map((tag) => el('li', {}, el('a', { class: 'tag', href: `#/tag/${encodeURIComponent(tag)}` }, `#${tag}`)))
  );
}

function postCard(post) {
  return el(
    'li',
    {},
    el(
      'article',
      { class: 'post-card' },
      el('h2', { class: 'post-card__title' }, el('a', { href: `#/post/${encodeURIComponent(post.slug)}` }, post.title)),
      postMeta(post, 'post-card__meta'),
      post.description ? el('p', { class: 'post-card__desc' }, post.description) : null,
      tagList(post.tags)
    )
  );
}

function appCard(app) {
  return el(
    'li',
    {},
    el(
      'a',
      { class: 'app-card', href: app.href },
      app.image
        ? el('img', { class: 'app-card__image', src: app.image, alt: '', width: 320, height: 200, loading: 'lazy' })
        : null,
      el(
        'span',
        { class: 'app-card__body' },
        el('span', { class: 'app-card__title' }, app.title),
        el('span', { class: 'app-card__desc' }, app.description)
      )
    )
  );
}

function appSection() {
  if (!CONFIG.apps.length) return null;
  return el(
    'section',
    { class: 'apps', 'aria-labelledby': 'apps-title' },
    el('h2', { class: 'apps__title', id: 'apps-title' }, '만든 것'),
    el('ul', { class: 'app-list' }, CONFIG.apps.map(appCard))
  );
}

function showLoading() {
  setView(el('p', { class: 'status' }, '불러오는 중…'));
}

function showError(err) {
  setTitle('오류');
  setView(
    el(
      'div',
      { class: 'status status--error' },
      el('p', {}, '글을 불러오지 못했어요.'),
      el('p', { class: 'status__hint' }, err.message),
      el('p', { class: 'status__hint' }, '로컬 서버(npm start)로 열었는지 확인해 주세요.')
    )
  );
}

/* ---------- 화면 ---------- */

async function withPosts(render) {
  const id = ++renderId;
  showLoading();
  let posts;
  try {
    posts = await loadPosts();
  } catch (err) {
    if (id === renderId) showError(err);
    return;
  }
  if (id === renderId) render(posts);
}

function renderList(posts, tag) {
  const scoped = tag ? posts.filter((p) => p.tags.includes(tag)) : posts;
  setTitle(tag ? `#${tag}` : '');

  const list = el('ul', { class: 'post-list' });
  const empty = el('p', { class: 'status', hidden: true });
  const search = el('input', {
    type: 'search',
    class: 'search',
    placeholder: '심화 · 제목, 요약, 태그로 검색',
    'aria-label': '글 검색',
    autocomplete: 'off',
  });
  // 미니 앱 섹션은 전체 목록에서 검색어가 없을 때만 보입니다.
  const apps = tag ? null : appSection();

  const update = () => {
    const query = search.value.trim().toLowerCase();
    if (apps) apps.hidden = Boolean(query);
    const matched = query
      ? scoped.filter((p) => [p.title, p.description, ...p.tags].join(' ').toLowerCase().includes(query))
      : scoped;
    list.replaceChildren(...matched.map(postCard));
    empty.hidden = matched.length > 0;
    empty.textContent = query ? '검색 결과가 없어요.' : '아직 글이 없어요.';
  };

  let timer;
  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(update, 150);
  });

  const header = tag
    ? el(
        'div',
        { class: 'list-header' },
        el('h1', { class: 'list-header__title' }, `#${tag}`),
        el('p', { class: 'list-header__meta' }, `글 ${scoped.length}개 · `, el('a', { href: '#/' }, '전체 보기'))
      )
    : el('h1', { class: 'sr-only' }, '글 목록');

  setView(header, apps, search, list, empty);
  update();
}

function renderPost(posts, slug) {
  const post = posts.find((p) => p.slug === slug);
  if (!post) return renderNotFound();

  setTitle(post.title);
  const content = el('div', { class: 'post-content' });
  // parseMarkdown은 원문을 이스케이프하고 위험한 URL을 걸러낸 결과만 돌려줍니다.
  content.innerHTML = parseMarkdown(post.body);
  content.addEventListener('click', (e) => handleAnchorClick(e, content));

  setView(
    el(
      'article',
      { class: 'post' },
      el(
        'header',
        { class: 'post__header' },
        el('h1', { class: 'post__title' }, post.title),
        postMeta(post, 'post__meta'),
        tagList(post.tags)
      ),
      content,
      el('footer', { class: 'post__footer' }, el('a', { href: '#/', class: 'back-link' }, '← 목록으로'))
    )
  );
}

// 본문 안의 #앵커 링크는 해시 라우팅과 충돌하므로 직접 스크롤합니다.
function handleAnchorClick(event, container) {
  const link = event.target.closest('a[href^="#"]');
  if (!link) return;
  const href = link.getAttribute('href');
  if (href.startsWith('#/')) return;
  event.preventDefault();
  let id = href.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    /* 잘못된 인코딩은 그대로 사용 */
  }
  const target = container.querySelector(`[id="${CSS.escape(id)}"]`);
  if (!target) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
}

function renderNotFound() {
  setTitle('페이지 없음');
  setView(
    el(
      'div',
      { class: 'status' },
      el('h1', {}, '페이지를 찾을 수 없어요'),
      el('p', {}, el('a', { href: '#/', class: 'back-link' }, '← 목록으로'))
    )
  );
}

/* ---------- 라우터 ---------- */

function route() {
  const path = location.hash.replace(/^#\/?/, '');
  const [section, ...rest] = path.split('/');
  let param = rest.join('/');
  try {
    param = decodeURIComponent(param);
  } catch {
    param = '';
  }

  if (!section) withPosts((posts) => renderList(posts));
  else if (section === 'tag' && param) withPosts((posts) => renderList(posts, param));
  else if (section === 'post' && param) withPosts((posts) => renderPost(posts, param));
  else {
    renderId++;
    renderNotFound();
  }
}

/* ---------- 테마 ---------- */

function readSavedTheme() {
  try {
    return localStorage.getItem('theme');
  } catch {
    return null;
  }
}

function initTheme() {
  const root = document.documentElement;
  const button = document.getElementById('theme-toggle');

  const apply = (theme) => {
    root.dataset.theme = theme;
    const label = theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환';
    button.setAttribute('aria-label', label);
    button.title = label;
  };

  apply(root.dataset.theme === 'dark' ? 'dark' : 'light');

  button.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    apply(next);
    try {
      localStorage.setItem('theme', next);
    } catch {
      /* 저장할 수 없는 환경이면 이번 방문에만 적용 */
    }
  });

  // 직접 고른 적이 없으면 시스템 설정 변경을 따라갑니다.
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    if (!readSavedTheme()) apply(e.matches ? 'dark' : 'light');
  });
}

/* ---------- 시작 ---------- */

function init() {
  document.getElementById('site-title').textContent = CONFIG.siteTitle;
  document.getElementById('footer-text').textContent = `© ${new Date().getFullYear()} ${CONFIG.siteTitle}`;
  initTheme();

  window.addEventListener('hashchange', () => {
    route();
    window.scrollTo(0, 0);
    app.focus({ preventScroll: true });
  });
  route();
}

init();
