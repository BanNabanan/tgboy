import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOARD_COLS,
  BOARD_ROWS,
  canPlacePiece,
  classifyPointerReleaseGesture,
  clearCompletedLines,
  computeLevel,
  computeScoreDelta,
  createEmptyBoard,
  createPiece,
  getGhostRow,
  mergePiece,
  parseSavedTetrisState,
  rotateMatrixClockwise,
} from './tetrisLogic';

test('createEmptyBoard returns 20x10 empty matrix', () => {
  const board = createEmptyBoard();
  assert.equal(board.length, BOARD_ROWS);
  assert.equal(board[0].length, BOARD_COLS);
  assert.equal(board[0][0], null);
});

test('rotateMatrixClockwise rotates T piece cleanly', () => {
  const piece = createPiece('T');
  const rotated = rotateMatrixClockwise(piece.matrix);
  assert.deepEqual(rotated, [
    [0, 1, 0],
    [0, 1, 1],
    [0, 1, 0],
  ]);
});

test('clearCompletedLines removes full rows and shifts board down', () => {
  const board = createEmptyBoard();
  board[BOARD_ROWS - 1] = Array.from({ length: BOARD_COLS }, () => 'I');
  board[BOARD_ROWS - 2][0] = 'T';

  const result = clearCompletedLines(board);
  assert.equal(result.clearedLines, 1);
  assert.equal(result.board[BOARD_ROWS - 1][0], 'T');
  assert.equal(result.board[BOARD_ROWS - 1][1], null);
});

test('computeScoreDelta and computeLevel scale correctly', () => {
  assert.equal(computeScoreDelta(1, 1), 100);
  assert.equal(computeScoreDelta(4, 2), 1600);
  assert.equal(computeLevel(0), 1);
  assert.equal(computeLevel(15), 2);
});

test('getGhostRow finds lowest valid row before collision', () => {
  const board = createEmptyBoard();
  board[BOARD_ROWS - 1][4] = 'O';
  const piece = createPiece('O');
  const ghostRow = getGhostRow(board, piece);
  assert.equal(ghostRow, BOARD_ROWS - 3);
  assert.equal(canPlacePiece(board, piece.matrix, ghostRow, piece.col), true);
  assert.equal(canPlacePiece(board, piece.matrix, ghostRow + 1, piece.col), false);
});

test('parseSavedTetrisState validates and restores saved score and paused state', () => {
  const board = mergePiece(createEmptyBoard(), createPiece('L'));
  const serialized = JSON.stringify({
    board,
    activePiece: createPiece('T'),
    nextType: 'S',
    score: 1250,
    lines: 6,
    level: 1,
    bestScore: 2400,
    status: 'paused',
    savedAt: '18:10',
  });
  const restored = parseSavedTetrisState(serialized);
  assert.ok(restored);
  assert.equal(restored.score, 1250);
  assert.equal(restored.bestScore, 2400);
  assert.equal(restored.status, 'paused');
  assert.equal(parseSavedTetrisState('{bad json'), null);
});

test('classifyPointerReleaseGesture detects tap, flick hard drop, and swipe up rotate', () => {
  assert.equal(
    classifyPointerReleaseGesture({ totalDx: 3, totalDy: -4, elapsedMs: 90, hadStepMove: false }),
    'tap_rotate'
  );
  assert.equal(
    classifyPointerReleaseGesture({ totalDx: 5, totalDy: 120, elapsedMs: 110, hadStepMove: true }),
    'flick_hard_drop'
  );
  assert.equal(
    classifyPointerReleaseGesture({ totalDx: 4, totalDy: -60, elapsedMs: 160, hadStepMove: false }),
    'swipe_up_rotate'
  );
  assert.equal(
    classifyPointerReleaseGesture({ totalDx: 55, totalDy: 4, elapsedMs: 220, hadStepMove: true }),
    'none'
  );
});
