export const BOARD_ROWS = 20;
export const BOARD_COLS = 10;

export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

export type CellValue = TetrominoType | null;
export type TetrisBoard = CellValue[][];

export interface ActivePiece {
  type: TetrominoType;
  matrix: number[][];
  row: number;
  col: number;
}

export type GameStatus = 'playing' | 'paused' | 'gameover';

export interface SavedTetrisState {
  board: TetrisBoard;
  activePiece: ActivePiece;
  nextType: TetrominoType;
  score: number;
  lines: number;
  level: number;
  bestScore: number;
  status: GameStatus;
  savedAt: string;
}

export const TETROMINO_SHAPES: Record<TetrominoType, number[][]> = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
};

export const TETROMINO_COLORS: Record<
  TetrominoType,
  { fill: string; border: string; ghost: string }
> = {
  I: {
    fill: 'bg-cyan-500',
    border: 'border-cyan-300 dark:border-cyan-400',
    ghost: 'border-cyan-400/60 bg-cyan-500/15',
  },
  O: {
    fill: 'bg-amber-400',
    border: 'border-amber-200 dark:border-amber-300',
    ghost: 'border-amber-400/60 bg-amber-400/15',
  },
  T: {
    fill: 'bg-violet-500',
    border: 'border-violet-300 dark:border-violet-400',
    ghost: 'border-violet-400/60 bg-violet-500/15',
  },
  S: {
    fill: 'bg-emerald-500',
    border: 'border-emerald-300 dark:border-emerald-400',
    ghost: 'border-emerald-400/60 bg-emerald-500/15',
  },
  Z: {
    fill: 'bg-rose-500',
    border: 'border-rose-300 dark:border-rose-400',
    ghost: 'border-rose-400/60 bg-rose-500/15',
  },
  J: {
    fill: 'bg-blue-500',
    border: 'border-blue-300 dark:border-blue-400',
    ghost: 'border-blue-400/60 bg-blue-500/15',
  },
  L: {
    fill: 'bg-orange-500',
    border: 'border-orange-300 dark:border-orange-400',
    ghost: 'border-orange-400/60 bg-orange-500/15',
  },
};

const PIECE_TYPES: TetrominoType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

export function createEmptyBoard(): TetrisBoard {
  return Array.from({ length: BOARD_ROWS }, () =>
    Array.from({ length: BOARD_COLS }, () => null)
  );
}

export function randomPieceType(): TetrominoType {
  return PIECE_TYPES[Math.floor(Math.random() * PIECE_TYPES.length)];
}

export function createPiece(type: TetrominoType = randomPieceType()): ActivePiece {
  const matrix = TETROMINO_SHAPES[type].map((row) => [...row]);
  const col = Math.floor((BOARD_COLS - matrix[0].length) / 2);
  return {
    type,
    matrix,
    row: 0,
    col,
  };
}

export function rotateMatrixClockwise(matrix: number[][]): number[][] {
  const rows = matrix.length;
  const cols = matrix[0].length;
  return Array.from({ length: cols }, (_, c) =>
    Array.from({ length: rows }, (__, r) => matrix[rows - 1 - r][c])
  );
}

export function canPlacePiece(
  board: TetrisBoard,
  matrix: number[][],
  rowOffset: number,
  colOffset: number
): boolean {
  for (let r = 0; r < matrix.length; r += 1) {
    for (let c = 0; c < matrix[r].length; c += 1) {
      if (!matrix[r][c]) continue;
      const targetRow = rowOffset + r;
      const targetCol = colOffset + c;
      if (targetCol < 0 || targetCol >= BOARD_COLS || targetRow >= BOARD_ROWS) {
        return false;
      }
      if (targetRow >= 0 && board[targetRow][targetCol] !== null) {
        return false;
      }
    }
  }
  return true;
}

export function mergePiece(board: TetrisBoard, piece: ActivePiece): TetrisBoard {
  const next = board.map((row) => [...row]);
  for (let r = 0; r < piece.matrix.length; r += 1) {
    for (let c = 0; c < piece.matrix[r].length; c += 1) {
      if (!piece.matrix[r][c]) continue;
      const targetRow = piece.row + r;
      const targetCol = piece.col + c;
      if (
        targetRow >= 0 &&
        targetRow < BOARD_ROWS &&
        targetCol >= 0 &&
        targetCol >= 0 &&
        targetCol < BOARD_COLS
      ) {
        next[targetRow][targetCol] = piece.type;
      }
    }
  }
  return next;
}

export function clearCompletedLines(board: TetrisBoard): {
  board: TetrisBoard;
  clearedLines: number;
} {
  const remaining = board.filter((row) => row.some((cell) => cell === null));
  const clearedLines = BOARD_ROWS - remaining.length;
  const emptyRows = Array.from({ length: clearedLines }, () =>
    Array.from({ length: BOARD_COLS }, () => null as CellValue)
  );
  return {
    board: [...emptyRows, ...remaining],
    clearedLines,
  };
}

export function computeScoreDelta(clearedLines: number, level: number): number {
  const table: Record<number, number> = {
    0: 0,
    1: 100,
    2: 300,
    3: 500,
    4: 800,
  };
  return (table[clearedLines] ?? clearedLines * 250) * Math.max(1, level);
}

export function computeLevel(totalLines: number): number {
  return 1 + Math.floor(totalLines / 10);
}

export function computeDropIntervalMs(level: number): number {
  return Math.max(120, 750 - (level - 1) * 65);
}

export function getGhostRow(board: TetrisBoard, piece: ActivePiece): number {
  let row = piece.row;
  while (canPlacePiece(board, piece.matrix, row + 1, piece.col)) {
    row += 1;
  }
  return row;
}

export function parseSavedTetrisState(raw: string | null): SavedTetrisState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SavedTetrisState>;
    if (
      !Array.isArray(parsed.board) ||
      parsed.board.length !== BOARD_ROWS ||
      !parsed.activePiece ||
      !parsed.nextType ||
      typeof parsed.score !== 'number' ||
      typeof parsed.bestScore !== 'number'
    ) {
      return null;
    }
    return {
      board: parsed.board,
      activePiece: parsed.activePiece,
      nextType: parsed.nextType,
      score: Math.max(0, parsed.score),
      lines: Math.max(0, Number(parsed.lines || 0)),
      level: Math.max(1, Number(parsed.level || 1)),
      bestScore: Math.max(0, parsed.bestScore),
      status:
        parsed.status === 'playing' || parsed.status === 'paused' || parsed.status === 'gameover'
          ? parsed.status
          : 'paused',
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    };
  } catch {
    return null;
  }
}

export type TouchGestureAction = 'tap_rotate' | 'swipe_up_rotate' | 'flick_hard_drop' | 'none';

export function classifyPointerReleaseGesture(params: {
  totalDx: number;
  totalDy: number;
  elapsedMs: number;
  hadStepMove: boolean;
}): TouchGestureAction {
  const dist = Math.hypot(params.totalDx, params.totalDy);
  if (!params.hadStepMove && dist < 12) {
    return 'tap_rotate';
  }
  const velocityY = params.totalDy / Math.max(1, params.elapsedMs);
  if (
    params.totalDy > 60 &&
    Math.abs(params.totalDy) > Math.abs(params.totalDx) * 1.5 &&
    velocityY > 0.55
  ) {
    return 'flick_hard_drop';
  }
  if (
    params.totalDy < -36 &&
    Math.abs(params.totalDy) > Math.abs(params.totalDx) * 1.5
  ) {
    return 'swipe_up_rotate';
  }
  return 'none';
}
