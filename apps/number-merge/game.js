// 숫자 합치기 — 순수 게임 로직
// DOM, localStorage, Math.random에 직접 의존하지 않는다. 난수 함수는 인자로 받는다.
// 모든 공개 함수는 입력 상태를 바꾸지 않고 새 상태를 돌려준다.

export const SIZE = 4;
export const TARGET = 1024;
export const DIRECTIONS = ['up', 'down', 'left', 'right'];

const NEW_TILE_TWO_CHANCE = 0.9;
const SAVE_VERSION = 1;
// 복원 시 허용하는 타일 최댓값 (2^17). 4×4 보드에서 실제로 나올 수 있는 최대치
export const MAX_TILE = 2 ** 17;

// 빈 보드(모든 칸 null)를 만든다.
const emptyCells = (size) =>
  Array.from({ length: size }, () => Array.from({ length: size }, () => null));

// 빈 칸 좌표 목록 (행 우선 순서)
const emptyPositions = (cells) => {
  const list = [];
  cells.forEach((row, r) => {
    row.forEach((tile, c) => {
      if (!tile) list.push({ row: r, col: c });
    });
  });
  return list;
};

// 난수 [0, 1)로 0 ~ length-1 사이 인덱스를 고른다.
const pickIndex = (random, length) => {
  const index = Math.floor(random() * length);
  return Math.min(Math.max(index, 0), length - 1);
};

const assertRandom = (random) => {
  if (typeof random !== 'function') {
    throw new TypeError('random 함수가 필요합니다.');
  }
};

// 빈 칸 한 곳에 새 타일을 놓는다. 빈 칸이 없으면 그대로 돌려준다.
// cells는 호출한 쪽에서 이미 복사한 배열이어야 한다(여기서 직접 수정).
const spawnTile = (cells, nextId, random) => {
  const empty = emptyPositions(cells);
  if (empty.length === 0) return { tile: null, nextId };
  const { row, col } = empty[pickIndex(random, empty.length)];
  const value = random() < NEW_TILE_TWO_CHANCE ? 2 : 4;
  const tile = { id: nextId, value, row, col, isNew: true };
  cells[row][col] = tile;
  return { tile, nextId: nextId + 1 };
};

// 방향별로 "앞쪽부터" 읽는 줄 좌표 목록을 만든다.
const lineCoords = (size, direction, index) => {
  const coords = [];
  for (let k = 0; k < size; k += 1) {
    if (direction === 'left') coords.push({ row: index, col: k });
    else if (direction === 'right') coords.push({ row: index, col: size - 1 - k });
    else if (direction === 'up') coords.push({ row: k, col: index });
    else coords.push({ row: size - 1 - k, col: index });
  }
  return coords;
};

// 게임을 새로 만든다. 빈 보드에 타일 2개를 놓는다.
export function createGame({ size = SIZE, random } = {}) {
  assertRandom(random);
  const cells = emptyCells(size);
  let nextId = 1;
  for (let i = 0; i < 2; i += 1) {
    ({ nextId } = spawnTile(cells, nextId, random));
  }
  return { size, cells, score: 0, won: false, keepPlaying: false, over: false, nextId };
}

// 빈 칸이 있거나 가로·세로로 인접한 같은 값이 있으면 true
export function canMove(state) {
  const { cells, size } = state;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const tile = cells[r][c];
      if (!tile) return true;
      const right = c + 1 < size ? cells[r][c + 1] : null;
      const down = r + 1 < size ? cells[r + 1][c] : null;
      if (right && right.value === tile.value) return true;
      if (down && down.value === tile.value) return true;
    }
  }
  return false;
}

// 한 방향으로 이동한다.
// 반환: { state, moved, gained, events }
// events: { type: 'merge', tile } / { type: 'spawn', tile } / { type: 'won', value } / { type: 'over' }
export function move(state, direction, random) {
  if (!DIRECTIONS.includes(direction)) {
    throw new RangeError(`알 수 없는 방향: ${direction}`);
  }
  assertRandom(random);

  const { size } = state;
  const cells = emptyCells(size);
  const events = [];
  let nextId = state.nextId;
  let gained = 0;
  let moved = false;
  let maxMerged = 0;

  for (let i = 0; i < size; i += 1) {
    const coords = lineCoords(size, direction, i);
    const tiles = coords
      .map(({ row, col }) => state.cells[row][col])
      .filter(Boolean);

    // 결과 목록: { value, sources: [tile, ...], merged }
    const result = [];
    tiles.forEach((tile) => {
      const last = result[result.length - 1];
      if (last && !last.merged && last.value === tile.value) {
        last.value *= 2;
        last.sources.push(tile);
        last.merged = true;
      } else {
        result.push({ value: tile.value, sources: [tile], merged: false });
      }
    });

    result.forEach((entry, k) => {
      const { row, col } = coords[k];
      if (entry.merged) {
        const [a, b] = entry.sources;
        const tile = { id: nextId, value: entry.value, row, col, mergedFrom: [a.id, b.id] };
        nextId += 1;
        gained += entry.value;
        maxMerged = Math.max(maxMerged, entry.value);
        moved = true;
        cells[row][col] = tile;
        events.push({ type: 'merge', tile });
      } else {
        const source = entry.sources[0];
        if (source.row !== row || source.col !== col) moved = true;
        cells[row][col] = { id: source.id, value: source.value, row, col };
      }
    });
  }

  if (!moved) {
    return { state, moved: false, gained: 0, events: [] };
  }

  const spawned = spawnTile(cells, nextId, random);
  nextId = spawned.nextId;
  if (spawned.tile) events.push({ type: 'spawn', tile: spawned.tile });

  let won = state.won;
  if (!won && maxMerged >= TARGET) {
    won = true;
    events.push({ type: 'won', value: maxMerged });
  }

  const next = {
    size,
    cells,
    score: state.score + gained,
    won,
    keepPlaying: state.keepPlaying,
    over: false,
    nextId,
  };
  next.over = !canMove(next);
  if (next.over) events.push({ type: 'over' });

  return { state: next, moved: true, gained, events };
}

// 목표 달성 후 "계속하기"를 고른 상태를 만든다.
export function continueGame(state) {
  return { ...state, keepPlaying: true };
}

// 저장용 JSON 문자열을 만든다. 타일 id는 저장하지 않는다.
export function serialize(state) {
  return JSON.stringify({
    version: SAVE_VERSION,
    size: state.size,
    cells: state.cells.map((row) => row.map((tile) => (tile ? tile.value : 0))),
    score: state.score,
    won: state.won,
    keepPlaying: state.keepPlaying,
  });
}

// 비트 연산은 32비트로 잘리므로 쓰지 않고, 2로 나눠 가며 판별한다.
const isTileValue = (n) => {
  if (!Number.isSafeInteger(n) || n < 2 || n > MAX_TILE) return false;
  let v = n;
  while (v % 2 === 0) v /= 2;
  return v === 1;
};
const isNonNegativeInt = (n) => Number.isSafeInteger(n) && n >= 0;

// 저장된 JSON에서 상태를 복원한다. 형식이 맞지 않으면 null.
export function deserialize(json, expectedSize = SIZE) {
  let data;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  if (data.version !== SAVE_VERSION) return null;
  if (data.size !== expectedSize) return null;
  if (!isNonNegativeInt(data.score)) return null;
  if (typeof data.won !== 'boolean' || typeof data.keepPlaying !== 'boolean') return null;
  if (!Array.isArray(data.cells) || data.cells.length !== expectedSize) return null;

  const cells = emptyCells(expectedSize);
  let nextId = 1;
  let count = 0;
  for (let r = 0; r < expectedSize; r += 1) {
    const row = data.cells[r];
    if (!Array.isArray(row) || row.length !== expectedSize) return null;
    for (let c = 0; c < expectedSize; c += 1) {
      const value = row[c];
      if (value === 0) continue;
      if (!isTileValue(value)) return null;
      cells[r][c] = { id: nextId, value, row: r, col: c };
      nextId += 1;
      count += 1;
    }
  }
  if (count === 0) return null;

  const state = {
    size: expectedSize,
    cells,
    score: data.score,
    won: data.won,
    keepPlaying: data.won && data.keepPlaying,
    over: false,
    nextId,
  };
  state.over = !canMove(state);
  return state;
}

// 보드 안 모든 타일을 행 우선 순서로 돌려준다 (렌더링 보조).
export function listTiles(state) {
  return state.cells.flat().filter(Boolean);
}

// 테스트·디버그용: 숫자 2차원 배열(0 = 빈 칸)로 상태를 만든다.
export function fromValues(values, extra = {}) {
  const size = values.length;
  const cells = emptyCells(size);
  let nextId = 1;
  values.forEach((row, r) => {
    row.forEach((value, c) => {
      if (value) {
        cells[r][c] = { id: nextId, value, row: r, col: c };
        nextId += 1;
      }
    });
  });
  const state = { size, cells, score: 0, won: false, keepPlaying: false, over: false, nextId, ...extra };
  state.over = !canMove(state);
  return state;
}

// 테스트·디버그용: 상태를 숫자 2차원 배열로 바꾼다.
export function toValues(state) {
  return state.cells.map((row) => row.map((tile) => (tile ? tile.value : 0)));
}

