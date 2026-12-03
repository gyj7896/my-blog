// game.js 규칙 테스트 (spec 9장 "로직")
// 실행: node apps/number-merge/test/game.test.js  (외부 의존성 없음)
import assert from 'node:assert/strict';
import {
  createGame, move, canMove, continueGame, serialize, deserialize,
  fromValues, toValues, listTiles, TARGET, MAX_TILE,
} from '../game.js';

let passed = 0;
let failed = 0;

const test = (name, fn) => {
  try {
    fn();
    passed += 1;
    console.log(`  통과  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  실패  ${name}\n        ${error.message.split('\n').join('\n        ')}`);
  }
};

// 항상 같은 값을 돌려주는 난수
const fixed = (value) => () => value;

// 정해진 순서로 값을 돌려주는 난수
const sequence = (...values) => {
  let i = 0;
  return () => values[i++ % values.length];
};

// 새 타일을 제외한 보드 값 (spawn 이벤트의 칸을 0으로)
const withoutSpawn = (result) => {
  const values = toValues(result.state);
  const spawn = result.events.find((e) => e.type === 'spawn');
  if (spawn) values[spawn.tile.row][spawn.tile.col] = 0;
  return values;
};

const row = (cells) => [cells, [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];

console.log('숫자 합치기 로직 테스트');

test('[2,2,2,2] ← → [4,4,_,_], 점수 +8', () => {
  const r = move(fromValues(row([2, 2, 2, 2])), 'left', fixed(0.5));
  assert.equal(r.moved, true);
  assert.equal(r.gained, 8);
  assert.equal(r.state.score, 8);
  assert.deepEqual(withoutSpawn(r)[0], [4, 4, 0, 0]);
});

test('[2,2,4,_] ← → [4,4,_,_] (새 4가 다시 합쳐지지 않음)', () => {
  const r = move(fromValues(row([2, 2, 4, 0])), 'left', fixed(0.5));
  assert.deepEqual(withoutSpawn(r)[0], [4, 4, 0, 0]);
  assert.equal(r.gained, 4);
});

test('[8,8,8,8] ← → [16,16,_,_]', () => {
  const r = move(fromValues(row([8, 8, 8, 8])), 'left', fixed(0.5));
  assert.deepEqual(withoutSpawn(r)[0], [16, 16, 0, 0]);
  assert.equal(r.gained, 32);
});

test('[2,2,2,_] ← → [4,2,_,_]', () => {
  const r = move(fromValues(row([2, 2, 2, 0])), 'left', fixed(0.5));
  assert.deepEqual(withoutSpawn(r)[0], [4, 2, 0, 0]);
});

test('[4,_,4,8] → → [_,_,8,8]', () => {
  const r = move(fromValues(row([4, 0, 4, 8])), 'right', fixed(0.5));
  assert.deepEqual(withoutSpawn(r)[0], [0, 0, 8, 8]);
  assert.equal(r.gained, 8);
});

test('오른쪽은 왼쪽과 대칭: [2,2,2,_] → → [_,_,2,4]', () => {
  const r = move(fromValues(row([2, 2, 2, 0])), 'right', fixed(0.5));
  assert.deepEqual(withoutSpawn(r)[0], [0, 0, 2, 4]);
});

test('위쪽: 열 [2,2,2,_] ↑ → [4,2,_,_]', () => {
  const s = fromValues([[2, 0, 0, 0], [2, 0, 0, 0], [2, 0, 0, 0], [0, 0, 0, 0]]);
  const r = move(s, 'up', fixed(0.99));
  assert.deepEqual(withoutSpawn(r).map((x) => x[0]), [4, 2, 0, 0]);
});

test('아래쪽: 열 [2,2,2,_] ↓ → [_,_,2,4]', () => {
  const s = fromValues([[2, 0, 0, 0], [2, 0, 0, 0], [2, 0, 0, 0], [0, 0, 0, 0]]);
  const r = move(s, 'down', fixed(0.99));
  assert.deepEqual(withoutSpawn(r).map((x) => x[0]), [0, 0, 2, 4]);
});

test('네 방향 대칭: 무작위 보드에서 회전 결과 일치', () => {
  // 보드를 시계 방향으로 90도 돌린다.
  const rotate = (v) => v[0].map((_, c) => v.map((r) => r[c]).reverse());
  const seeds = [
    [[2, 2, 4, 0], [0, 4, 4, 4], [8, 0, 8, 2], [2, 2, 2, 2]],
    [[0, 0, 2, 2], [4, 0, 0, 4], [16, 16, 8, 8], [2, 4, 8, 16]],
  ];
  // 왼쪽 이동 후 시계 회전 == 시계 회전 후 위쪽 이동
  seeds.forEach((v) => {
    // 새 타일 위치가 달라질 수 있으므로 새 타일을 빼고 비교
    const strip = (state, dir) => {
      const r = move(fromValues(state), dir, fixed(0));
      return withoutSpawn(r);
    };
    assert.deepEqual(rotate(strip(v, 'left')), strip(rotate(v), 'up'));
    assert.deepEqual(rotate(strip(v, 'up')), strip(rotate(v), 'right'));
    assert.deepEqual(rotate(strip(v, 'right')), strip(rotate(v), 'down'));
    assert.deepEqual(rotate(strip(v, 'down')), strip(rotate(v), 'left'));
  });
});

test('움직이지 않는 이동은 moved=false, 같은 상태·새 타일 없음', () => {
  const s = fromValues(row([2, 4, 8, 16]));
  let calls = 0;
  const r = move(s, 'left', () => { calls += 1; return 0.5; });
  assert.equal(r.moved, false);
  assert.equal(r.state, s);
  assert.equal(r.gained, 0);
  assert.equal(r.events.length, 0);
  assert.equal(calls, 0);
  assert.equal(listTiles(r.state).length, 4);
});

test('이동이 일어나면 새 타일이 정확히 1개 생김', () => {
  const s = fromValues(row([0, 0, 0, 2]));
  const r = move(s, 'left', fixed(0.5));
  assert.equal(listTiles(r.state).length, 2);
  assert.equal(r.events.filter((e) => e.type === 'spawn').length, 1);
});

test('새 타일 확률 경계: 0.89 → 2, 0.9 → 4', () => {
  const s = fromValues(row([0, 0, 0, 2]));
  const a = move(s, 'left', fixed(0.89)).events.find((e) => e.type === 'spawn');
  const b = move(s, 'left', fixed(0.9)).events.find((e) => e.type === 'spawn');
  assert.equal(a.tile.value, 2);
  assert.equal(b.tile.value, 4);
});

test('createGame: 타일 2개, 점수 0', () => {
  const g = createGame({ random: sequence(0, 0.5, 0.99, 0.95) });
  const tiles = listTiles(g);
  assert.equal(tiles.length, 2);
  assert.equal(g.score, 0);
  assert.deepEqual(tiles.map((t) => t.value).sort(), [2, 4]);
  assert.throws(() => createGame({}));
});

test('꽉 찬 보드: 인접 같은 값 없을 때만 게임 오버', () => {
  const stuck = fromValues([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]]);
  assert.equal(canMove(stuck), false);
  assert.equal(stuck.over, true);
  const horizontal = fromValues([[2, 2, 8, 4], [4, 8, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]]);
  assert.equal(canMove(horizontal), true);
  const vertical = fromValues([[2, 4, 2, 4], [2, 8, 4, 2], [4, 2, 8, 4], [8, 4, 2, 8]]);
  assert.equal(canMove(vertical), true);
  const withEmpty = fromValues([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 0]]);
  assert.equal(canMove(withEmpty), true);
});

test('이동 결과로 막히면 over 이벤트', () => {
  // 오른쪽 이동 뒤 빈 칸 한 곳에 2가 생기면 더 이상 움직일 수 없는 보드
  const s = fromValues([[4, 8, 4, 0], [4, 8, 4, 8], [8, 4, 8, 4], [4, 8, 4, 8]]);
  const r = move(s, 'right', fixed(0));
  assert.equal(r.moved, true);
  assert.deepEqual(toValues(r.state)[0], [2, 4, 8, 4]);
  assert.equal(r.state.over, true);
  assert.ok(r.events.some((e) => e.type === 'over'));
});

test(`${TARGET} 생성 시 won 이벤트 한 번만, 계속하기 후 재알림 없음`, () => {
  const half = TARGET / 2;
  const s = fromValues([[half, half, 0, 0], [half, half, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  const first = move(s, 'left', fixed(0.99));
  assert.equal(first.events.filter((e) => e.type === 'won').length, 1);
  assert.equal(first.state.won, true);
  const continued = continueGame(first.state);
  assert.equal(continued.keepPlaying, true);
  // 두 번째 행에서 또 TARGET을 만들어도 이벤트 없음
  const second = move(continued, 'left', fixed(0.99));
  assert.equal(second.moved, true);
  assert.equal(second.events.filter((e) => e.type === 'won').length, 0);
  assert.equal(second.state.won, true);
  assert.equal(second.state.keepPlaying, true);
});

test('합쳐진 타일은 새 id와 mergedFrom을 가짐, 원본 상태는 불변', () => {
  const s = fromValues(row([2, 2, 0, 0]));
  const before = JSON.stringify(s);
  const r = move(s, 'left', fixed(0.99));
  const merged = r.state.cells[0][0];
  assert.deepEqual(merged.mergedFrom, [s.cells[0][0].id, s.cells[0][1].id]);
  assert.ok(merged.id >= s.nextId);
  assert.equal(JSON.stringify(s), before);
});

test('serialize → deserialize 왕복', () => {
  const s = fromValues([[2, 0, 4, 0], [0, 8, 0, 0], [0, 0, 16, 2], [0, 0, 0, 32]], { score: 128 });
  const back = deserialize(serialize(s));
  assert.deepEqual(toValues(back), toValues(s));
  assert.equal(back.score, 128);
  assert.equal(back.won, false);
});

test('deserialize: 깨진 JSON·잘못된 값 → null', () => {
  const good = JSON.parse(serialize(fromValues(row([2, 4, 0, 0]))));
  const bad = (patch) => JSON.stringify({ ...good, ...patch });
  assert.equal(deserialize('{깨진'), null);
  assert.equal(deserialize(''), null);
  assert.equal(deserialize('null'), null);
  assert.equal(deserialize('42'), null);
  assert.equal(deserialize(bad({ size: 5 })), null);
  assert.equal(deserialize(bad({ score: -1 })), null);
  assert.equal(deserialize(bad({ score: '10' })), null);
  assert.equal(deserialize(bad({ won: 'yes' })), null);
  assert.equal(deserialize(bad({ version: 99 })), null);
  assert.equal(deserialize(bad({ cells: row([3, 0, 0, 0]) })), null);
  assert.equal(deserialize(bad({ cells: row([1, 0, 0, 0]) })), null);
  assert.equal(deserialize(bad({ cells: row([2.5, 0, 0, 0]) })), null);
  assert.equal(deserialize(bad({ cells: row(['2', 0, 0, 0]) })), null);
  assert.equal(deserialize(bad({ cells: [[2, 0, 0], [0, 0, 0], [0, 0, 0]] })), null);
  assert.equal(deserialize(bad({ cells: row([0, 0, 0, 0]) })), null);
  assert.equal(deserialize(bad({ cells: 'x' })), null);
});

test('deserialize: 32비트를 넘는 값·허용 최댓값 초과 → null', () => {
  const good = JSON.parse(serialize(fromValues(row([2, 4, 0, 0]))));
  const withCell = (value) => JSON.stringify({ ...good, cells: row([value, 0, 0, 0]) });
  assert.equal(deserialize(withCell(2 ** 32 + 2)), null);
  assert.equal(deserialize(withCell(3 * 2 ** 32)), null);
  assert.equal(deserialize(withCell(2 ** 32)), null);
  assert.equal(deserialize(withCell(1e300)), null);
  assert.equal(deserialize(withCell(2 ** 18)), null);
  assert.equal(deserialize(withCell(MAX_TILE * 2)), null);
  // 허용 최댓값(2^17)과 그 아래 2의 거듭제곱은 복원됨
  assert.equal(MAX_TILE, 2 ** 17);
  assert.deepEqual(toValues(deserialize(withCell(MAX_TILE)))[0], [MAX_TILE, 0, 0, 0]);
  assert.deepEqual(toValues(deserialize(withCell(65536)))[0], [65536, 0, 0, 0]);
});

test(`${TARGET}를 만든 이동으로 바로 막히면 won·over 이벤트가 함께 나옴`, () => {
  const half = TARGET / 2;
  const s = fromValues([
    [half, half, 4, 8],
    [2, 8, 4, 16],
    [4, 2, 16, 4],
    [2, 4, 2, 16],
  ]);
  const r = move(s, 'left', fixed(0));
  assert.deepEqual(toValues(r.state)[0], [TARGET, 4, 8, 2]);
  const types = r.events.map((e) => e.type);
  assert.ok(types.includes('won'));
  assert.ok(types.includes('over'));
  assert.equal(r.state.won, true);
  assert.equal(r.state.keepPlaying, false);
  assert.equal(r.state.over, true);
});

test('알 수 없는 방향은 오류', () => {
  assert.throws(() => move(fromValues(row([2, 0, 0, 0])), 'diagonal', fixed(0)));
});

console.log(`\n결과: ${passed}개 통과, ${failed}개 실패`);
if (failed > 0) process.exitCode = 1;
