// 숫자 합치기 — 화면 렌더링, 입력, 저장, 테마, 알림
import {
  SIZE, TARGET, createGame, move, continueGame, serialize, deserialize, listTiles,
} from './game.js';

const STORAGE_BEST = 'number-merge:best';
const STORAGE_STATE = 'number-merge:state';
const STORAGE_THEME = 'theme';

const SWIPE_MIN_DISTANCE = 30;
const SWIPE_AXIS_RATIO = 1.5;
const SWIPE_MAX_TIME = 500;
const NEW_GAME_CONFIRM_MS = 3000;
const ANNOUNCE_DEBOUNCE_MS = 150;
const MOVE_DURATION_MS = 120;

const NEW_GAME_LABEL = '새 게임';
const NEW_GAME_CONFIRM_LABEL = '한 번 더 누르면 새 게임';

// 방향키·WASD → 방향 (WASD는 한글 자판에서도 동작하도록 code로 판별)
const KEY_DIRECTIONS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};
const CODE_DIRECTIONS = {
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
};

const formatNumber = (n) => n.toLocaleString('ko-KR');

// ---------- localStorage (실패해도 게임은 계속) ----------
const storage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // 저장할 수 없는 환경(시크릿 모드·쿠키 차단 등): 메모리에만 유지
    }
  },
};

const prefersReducedMotion = () =>
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- 테마 ----------
function initTheme() {
  const root = document.documentElement;
  const button = document.getElementById('theme-toggle');
  const systemDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  const apply = (theme) => {
    root.dataset.theme = theme;
    button.setAttribute('aria-label', theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환');
  };

  const fromStorageOrSystem = (value) => {
    if (value === 'light' || value === 'dark') return value;
    return systemDark && systemDark.matches ? 'dark' : 'light';
  };

  apply(root.dataset.theme === 'dark' ? 'dark' : 'light');

  button.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    apply(next);
    storage.set(STORAGE_THEME, next);
  });

  // 블로그 탭이나 부모 페이지에서 테마를 바꾸면 따라간다.
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_THEME || event.key === null) {
      apply(fromStorageOrSystem(storage.get(STORAGE_THEME)));
    }
  });

  // 저장된 선택이 없을 때는 시스템 설정 변화를 따른다.
  if (systemDark && systemDark.addEventListener) {
    systemDark.addEventListener('change', () => {
      const saved = storage.get(STORAGE_THEME);
      if (saved !== 'light' && saved !== 'dark') apply(fromStorageOrSystem(null));
    });
  }
}

// ---------- 보드 렌더러 ----------
// 타일 id를 키로 DOM 요소를 재사용해 위치 변화를 transition으로 보여 준다.
function createRenderer(board, cellsLayer, tilesLayer) {
  const elements = new Map();
  const removals = new Set(); // { element, timer }

  board.style.setProperty('--size', String(SIZE));
  cellsLayer.textContent = '';
  for (let i = 0; i < SIZE * SIZE; i += 1) {
    const cell = document.createElement('div');
    cell.className = 'board__cell';
    cellsLayer.append(cell);
  }

  const tileClasses = (tile) => {
    const digits = String(tile.value).length;
    const valueClass = tile.value > TARGET ? 'tile--super' : `tile--v${tile.value}`;
    const digitClass = digits >= 6 ? 'tile--d6' : `tile--d${Math.max(digits, 2)}`;
    return ['tile', valueClass, digitClass];
  };

  const place = (element, row, col) => {
    element.style.setProperty('--row', String(row));
    element.style.setProperty('--col', String(col));
  };

  const createElement = (tile, extraClass) => {
    const element = document.createElement('div');
    element.className = tileClasses(tile).join(' ');
    if (extraClass) element.classList.add(extraClass);
    const inner = document.createElement('div');
    inner.className = 'tile__inner';
    inner.textContent = String(tile.value);
    element.append(inner);
    place(element, tile.row, tile.col);
    return element;
  };

  // transition 없이 현재 위치로 즉시 옮긴다.
  const snap = () => {
    board.classList.add('board--instant');
    void board.offsetWidth; // 강제 리플로로 즉시 반영
    board.classList.remove('board--instant');
  };

  // 진행 중인 애니메이션을 즉시 끝낸다 (빠른 연타 대비).
  const finish = () => {
    removals.forEach(({ element, timer }) => {
      clearTimeout(timer);
      element.remove();
    });
    removals.clear();
    elements.forEach((element) => {
      element.classList.remove('tile--new', 'tile--merged');
    });
    snap();
  };

  const scheduleRemoval = (element) => {
    element.classList.add('tile--removing');
    element.setAttribute('aria-hidden', 'true');
    const delay = prefersReducedMotion() ? 0 : MOVE_DURATION_MS;
    if (delay === 0) {
      element.remove();
      return;
    }
    const entry = { element, timer: 0 };
    entry.timer = setTimeout(() => {
      element.remove();
      removals.delete(entry);
    }, delay);
    removals.add(entry);
  };

  // 전체를 새로 그린다 (새 게임·복원·되돌리기).
  const reset = (state) => {
    finish();
    elements.forEach((element) => element.remove());
    elements.clear();
    listTiles(state).forEach((tile) => {
      const element = createElement(tile, tile.isNew ? 'tile--new' : '');
      elements.set(tile.id, element);
      tilesLayer.append(element);
    });
  };

  // 이동 결과를 애니메이션과 함께 반영한다.
  const update = (state) => {
    finish();
    const alive = new Set();
    listTiles(state).forEach((tile) => {
      alive.add(tile.id);
      if (tile.mergedFrom) {
        // 원본 두 개를 목적지로 옮긴 뒤 제거
        tile.mergedFrom.forEach((sourceId) => {
          const source = elements.get(sourceId);
          if (!source) return;
          place(source, tile.row, tile.col);
          elements.delete(sourceId);
          scheduleRemoval(source);
        });
        const element = createElement(tile, 'tile--merged');
        elements.set(tile.id, element);
        tilesLayer.append(element);
      } else if (elements.has(tile.id)) {
        place(elements.get(tile.id), tile.row, tile.col);
      } else {
        const element = createElement(tile, 'tile--new');
        elements.set(tile.id, element);
        tilesLayer.append(element);
      }
    });
    // 상태에 없는 요소가 남아 있으면 정리
    elements.forEach((element, id) => {
      if (!alive.has(id)) {
        element.remove();
        elements.delete(id);
      }
    });
  };

  return { reset, update, finish };
}

// ---------- 알림 (aria-live) ----------
function createAnnouncer(polite, assertive) {
  let timer = 0;
  return {
    // 연타 시 마지막 것만 읽히도록 디바운스
    polite(message) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        polite.textContent = message;
      }, ANNOUNCE_DEBOUNCE_MS);
    },
    assertive(message) {
      clearTimeout(timer);
      assertive.textContent = '';
      // 같은 문장이어도 다시 읽히도록 비운 뒤 다음 틱에 채운다.
      setTimeout(() => {
        assertive.textContent = message;
      }, 0);
    },
  };
}

// ---------- 게임 ----------
function init() {
  const $ = (id) => document.getElementById(id);
  const board = $('board');
  const scoreEl = $('score');
  const bestEl = $('best');
  const undoButton = $('undo');
  const newGameButton = $('new-game');
  const overlay = $('overlay');
  const overlayTitle = $('overlay-title');
  const overlayDetail = $('overlay-detail');
  const overlayContinue = $('overlay-continue');
  const overlayNew = $('overlay-new');
  const hint = $('board-hint');

  const random = () => Math.random();
  const renderer = createRenderer(board, $('cells'), $('tiles'));
  const announcer = createAnnouncer($('live-polite'), $('live-assertive'));

  let current = null;
  let previous = null; // 되돌리기용 스냅샷 1개
  let best = 0;
  let confirmTimer = 0;
  let confirmingNewGame = false;

  // ----- 저장 -----
  const loadBest = () => {
    const value = Number.parseInt(storage.get(STORAGE_BEST) ?? '', 10);
    return Number.isSafeInteger(value) && value > 0 ? value : 0;
  };

  const save = () => {
    storage.set(STORAGE_STATE, serialize(current));
  };

  const updateBest = () => {
    if (current.score > best) {
      best = current.score;
      storage.set(STORAGE_BEST, String(best));
    }
  };

  // ----- 화면 갱신 -----
  const showScoreGain = (gained) => {
    if (gained <= 0 || prefersReducedMotion()) return;
    const float = document.createElement('span');
    float.className = 'score-float';
    float.setAttribute('aria-hidden', 'true');
    float.textContent = `+${formatNumber(gained)}`;
    scoreEl.parentElement.append(float);
    float.addEventListener('animationend', () => float.remove());
    setTimeout(() => float.remove(), 1000); // animationend가 오지 않을 때 대비
  };

  const isWinPending = () => current.won && !current.keepPlaying;
  const isBlocked = () => current.over || isWinPending();

  const updateHint = () => {
    hint.hidden = isBlocked() || document.hasFocus();
  };

  const renderOverlay = () => {
    if (current.over) {
      // 목표를 만든 이동으로 바로 막힌 경우에도 목표 달성을 함께 보여 준다.
      overlayTitle.textContent = isWinPending()
        ? `${TARGET} 달성! 하지만 더 이상 움직일 수 없어요`
        : '더 이상 움직일 수 없어요';
      overlayDetail.textContent = `최종 점수 ${formatNumber(current.score)}점`;
      overlayContinue.hidden = true;
      overlay.hidden = false;
    } else if (isWinPending()) {
      overlayTitle.textContent = `${TARGET}를 만들었어요!`;
      overlayDetail.textContent = '계속 이어서 할까요?';
      overlayContinue.hidden = false;
      overlay.hidden = false;
    } else {
      overlay.hidden = true;
    }
  };

  const renderStatus = () => {
    scoreEl.textContent = formatNumber(current.score);
    bestEl.textContent = formatNumber(best);
    undoButton.disabled = previous === null;
    renderOverlay();
    updateHint();
  };

  const focusOverlay = () => {
    const target = overlayContinue.hidden ? overlayNew : overlayContinue;
    target.focus({ preventScroll: true });
  };

  // ----- 새 게임 확인 -----
  const resetNewGameButton = () => {
    clearTimeout(confirmTimer);
    confirmingNewGame = false;
    newGameButton.textContent = NEW_GAME_LABEL;
  };

  const startNewGame = () => {
    resetNewGameButton();
    const wasOverlayFocused = overlay.contains(document.activeElement);
    current = createGame({ size: SIZE, random });
    previous = null;
    renderer.reset(current);
    renderStatus();
    save();
    announcer.polite('새 게임을 시작했어요.');
    if (wasOverlayFocused) board.focus({ preventScroll: true });
  };

  // 진행 중이면 2단계 확인, 게임 오버면 즉시
  const requestNewGame = () => {
    if (current.over || current.score === 0 || confirmingNewGame) {
      startNewGame();
      return;
    }
    confirmingNewGame = true;
    newGameButton.textContent = NEW_GAME_CONFIRM_LABEL;
    announcer.polite('한 번 더 누르면 새 게임을 시작해요.');
    confirmTimer = setTimeout(resetNewGameButton, NEW_GAME_CONFIRM_MS);
  };

  // ----- 이동 -----
  const handleMove = (direction) => {
    if (isBlocked()) return;
    renderer.finish();
    const result = move(current, direction, random);
    if (!result.moved) return;

    resetNewGameButton();
    previous = current;
    current = result.state;
    updateBest();

    // 렌더 → 저장 → 알림
    renderer.update(current);
    renderStatus();
    showScoreGain(result.gained);
    save();

    const types = new Set(result.events.map((event) => event.type));
    if (types.has('over')) {
      const wonNote = types.has('won') ? `${TARGET}를 만들었어요! 하지만 ` : '';
      announcer.assertive(`${wonNote}더 이상 움직일 수 없어요. 최종 점수 ${formatNumber(current.score)}점`);
      focusOverlay();
    } else if (types.has('won')) {
      announcer.assertive(`${TARGET}를 만들었어요!`);
      focusOverlay();
    } else if (result.gained > 0) {
      announcer.polite(`점수 ${formatNumber(current.score)}점, ${formatNumber(result.gained)}점 얻음`);
    }
  };

  const undo = () => {
    if (!previous) return;
    resetNewGameButton();
    const wasOverlayFocused = overlay.contains(document.activeElement);
    // "계속하기"를 이미 골랐다면 되돌린 뒤에도 다시 묻지 않는다.
    const restored = current.keepPlaying
      ? { ...previous, won: true, keepPlaying: true }
      : previous;
    current = restored;
    previous = null;
    renderer.reset(current);
    renderStatus();
    save();
    announcer.polite(`되돌렸어요. 점수 ${formatNumber(current.score)}점`);
    if (wasOverlayFocused) board.focus({ preventScroll: true });
  };

  const keepPlaying = () => {
    current = continueGame(current);
    renderStatus();
    save();
    board.focus({ preventScroll: true });
    announcer.polite('계속 이어서 합니다.');
  };

  // ----- 키보드 -----
  const isTypingTarget = (target) =>
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.isComposing || isTypingTarget(event.target)) return;

    // Ctrl/⌘+Z: 되돌리기
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.code === 'KeyZ') {
      event.preventDefault();
      undo();
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    const direction = KEY_DIRECTIONS[event.key] || CODE_DIRECTIONS[event.code];
    if (direction) {
      event.preventDefault(); // 페이지·부모 스크롤 방지
      handleMove(direction);
      return;
    }
    if (event.code === 'KeyU') {
      event.preventDefault();
      undo();
    } else if (event.code === 'KeyN') {
      event.preventDefault();
      requestNewGame();
    }
  });

  // ----- 오버레이 포커스 가두기: 열려 있는 동안 Tab이 오버레이 버튼 안에서만 돈다 -----
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || overlay.hidden) return;
    const buttons = [...overlay.querySelectorAll('button')].filter((button) => !button.hidden);
    if (buttons.length === 0) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    const inside = overlay.contains(document.activeElement);
    if (!inside) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  // ----- 스와이프 -----
  let swipe = null;

  board.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    board.focus({ preventScroll: true });
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    try {
      board.setPointerCapture(event.pointerId);
    } catch {
      // 캡처를 지원하지 않아도 동작에는 문제없음
    }
  });

  board.addEventListener('pointerup', (event) => {
    if (!swipe || event.pointerId !== swipe.id) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    const elapsed = event.timeStamp - swipe.time;
    swipe = null;
    if (elapsed > SWIPE_MAX_TIME) return;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (ax >= SWIPE_MIN_DISTANCE && ax >= ay * SWIPE_AXIS_RATIO) {
      handleMove(dx > 0 ? 'right' : 'left');
    } else if (ay >= SWIPE_MIN_DISTANCE && ay >= ax * SWIPE_AXIS_RATIO) {
      handleMove(dy > 0 ? 'down' : 'up');
    }
  });

  board.addEventListener('pointercancel', () => {
    swipe = null;
  });

  // ----- 버튼 -----
  undoButton.addEventListener('click', undo);
  newGameButton.addEventListener('click', requestNewGame);
  overlayNew.addEventListener('click', startNewGame);
  overlayContinue.addEventListener('click', keepPlaying);

  // ----- 포커스 안내 (iframe 안에서 키 입력을 받으려면 포커스가 필요) -----
  window.addEventListener('focus', updateHint);
  window.addEventListener('blur', updateHint);

  // ----- 시작: 저장된 게임이 있으면 이어 하기 -----
  best = loadBest();
  const saved = storage.get(STORAGE_STATE);
  current = (saved && deserialize(saved, SIZE)) || createGame({ size: SIZE, random });
  updateBest();
  renderer.reset(current);
  renderStatus();
  save();
}

initTheme();
init();
