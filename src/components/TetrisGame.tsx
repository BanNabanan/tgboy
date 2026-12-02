import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  ChevronsDown,
  Pause,
  Play,
  RotateCw,
  RotateCcw,
  Smartphone,
  Trophy,
} from 'lucide-react';
import {
  ActivePiece,
  BOARD_COLS,
  BOARD_ROWS,
  SavedTetrisState,
  TETROMINO_COLORS,
  TETROMINO_SHAPES,
  TetrominoType,
  TetrisBoard,
  canPlacePiece,
  classifyPointerReleaseGesture,
  clearCompletedLines,
  computeDropIntervalMs,
  computeLevel,
  computeScoreDelta,
  createEmptyBoard,
  createPiece,
  getGhostRow,
  mergePiece,
  parseSavedTetrisState,
  randomPieceType,
  rotateMatrixClockwise,
} from '../utils/tetrisLogic';

const STORAGE_KEY = 'santa-tetris-save-v1';

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function loadInitialGameState(): SavedTetrisState {
  if (typeof window !== 'undefined') {
    try {
      const parsed = parseSavedTetrisState(localStorage.getItem(STORAGE_KEY));
      if (parsed) {
        return {
          ...parsed,
          // Always resume paused after reload/tab switch so user starts safely on click
          status: parsed.status === 'gameover' ? 'gameover' : 'paused',
        };
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return {
    board: createEmptyBoard(),
    activePiece: createPiece(),
    nextType: randomPieceType(),
    score: 0,
    lines: 0,
    level: 1,
    bestScore: 0,
    status: 'playing',
    savedAt: nowTimeLabel(),
  };
}

interface TetrisGameProps {
  isActive?: boolean;
}

export const TetrisGame: React.FC<TetrisGameProps> = ({ isActive = true }) => {
  const initial = useMemo(() => loadInitialGameState(), []);
  const [board, setBoard] = useState<TetrisBoard>(initial.board);
  const [activePiece, setActivePiece] = useState<ActivePiece>(initial.activePiece);
  const [nextType, setNextType] = useState<TetrominoType>(initial.nextType);
  const [score, setScore] = useState<number>(initial.score);
  const [lines, setLines] = useState<number>(initial.lines);
  const [level, setLevel] = useState<number>(initial.level);
  const [bestScore, setBestScore] = useState<number>(initial.bestScore);
  const [status, setStatus] = useState<'playing' | 'paused' | 'gameover'>(initial.status);
  const [savedAt, setSavedAt] = useState<string>(initial.savedAt);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const persistSnapshot = useCallback(
    (override?: Partial<SavedTetrisState>) => {
      const nextBest = Math.max(bestScore, override?.bestScore ?? score);
      const snapshot: SavedTetrisState = {
        board: override?.board ?? board,
        activePiece: override?.activePiece ?? activePiece,
        nextType: override?.nextType ?? nextType,
        score: override?.score ?? score,
        lines: override?.lines ?? lines,
        level: override?.level ?? level,
        bestScore: nextBest,
        status: override?.status ?? status,
        savedAt: nowTimeLabel(),
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
        setSavedAt(snapshot.savedAt);
      } catch {
        // Ignore quota/storage errors
      }
    },
    [activePiece, bestScore, board, level, lines, nextType, score, status]
  );

  // Auto-save progress whenever score, board, status, or bestScore updates
  useEffect(() => {
    persistSnapshot();
  }, [persistSnapshot]);

  const lockPieceAndAdvance = useCallback(
    (pieceToLock: ActivePiece, bonusPoints = 0) => {
      const merged = mergePiece(board, pieceToLock);
      const { board: clearedBoard, clearedLines } = clearCompletedLines(merged);
      const nextLines = lines + clearedLines;
      const nextLevel = computeLevel(nextLines);
      const gained = computeScoreDelta(clearedLines, level) + bonusPoints;
      const nextScore = score + gained;
      const nextBest = Math.max(bestScore, nextScore);

      const upcoming = createPiece(nextType);
      const afterNext = randomPieceType();

      setBoard(clearedBoard);
      setLines(nextLines);
      setLevel(nextLevel);
      setScore(nextScore);
      setBestScore(nextBest);

      if (!canPlacePiece(clearedBoard, upcoming.matrix, upcoming.row, upcoming.col)) {
        setStatus('gameover');
        persistSnapshot({
          board: clearedBoard,
          activePiece: upcoming,
          nextType: afterNext,
          score: nextScore,
          lines: nextLines,
          level: nextLevel,
          bestScore: nextBest,
          status: 'gameover',
        });
        return;
      }

      setActivePiece(upcoming);
      setNextType(afterNext);
    },
    [bestScore, board, level, lines, nextType, persistSnapshot, score]
  );

  const gestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastStepX: number;
    lastStepY: number;
    startTime: number;
    hadStepMove: boolean;
  } | null>(null);

  const moveHorizontal = useCallback(
    (deltaCol: number) => {
      if (status !== 'playing') return;
      setActivePiece((prev) =>
        canPlacePiece(board, prev.matrix, prev.row, prev.col + deltaCol)
          ? { ...prev, col: prev.col + deltaCol }
          : prev
      );
    },
    [board, status]
  );

  const moveDown = useCallback(() => {
    if (status !== 'playing') return;
    if (canPlacePiece(board, activePiece.matrix, activePiece.row + 1, activePiece.col)) {
      setActivePiece((prev) => ({ ...prev, row: prev.row + 1 }));
    } else {
      lockPieceAndAdvance(activePiece);
    }
  }, [activePiece, board, lockPieceAndAdvance, status]);

  const rotatePiece = useCallback(() => {
    if (status !== 'playing') return;
    setActivePiece((prev) => {
      const rotated = rotateMatrixClockwise(prev.matrix);
      const kicks = [0, -1, 1, -2, 2];
      for (const kick of kicks) {
        if (canPlacePiece(board, rotated, prev.row, prev.col + kick)) {
          return { ...prev, matrix: rotated, col: prev.col + kick };
        }
      }
      return prev;
    });
  }, [board, status]);

  const hardDrop = useCallback(() => {
    if (status !== 'playing') return;
    const dropRow = getGhostRow(board, activePiece);
    const distance = Math.max(0, dropRow - activePiece.row);
    const droppedPiece = { ...activePiece, row: dropRow };
    lockPieceAndAdvance(droppedPiece, distance * 2);
  }, [activePiece, board, lockPieceAndAdvance, status]);

  const handleBoardPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (status !== 'playing') return;
      gestureRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastStepX: e.clientX,
        lastStepY: e.clientY,
        startTime: performance.now(),
        hadStepMove: false,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
    },
    [status]
  );

  const handleBoardPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const g = gestureRef.current;
      if (!g || g.pointerId !== e.pointerId || status !== 'playing') return;

      const STEP_X = 24;
      const STEP_Y = 28;

      let dx = e.clientX - g.lastStepX;
      while (dx >= STEP_X) {
        moveHorizontal(1);
        g.lastStepX += STEP_X;
        g.hadStepMove = true;
        dx -= STEP_X;
      }
      while (dx <= -STEP_X) {
        moveHorizontal(-1);
        g.lastStepX -= STEP_X;
        g.hadStepMove = true;
        dx += STEP_X;
      }

      const totalDx = Math.abs(e.clientX - g.startX);
      const totalDy = Math.abs(e.clientY - g.startY);
      if (totalDy > totalDx) {
        let dy = e.clientY - g.lastStepY;
        while (dy >= STEP_Y) {
          moveDown();
          g.lastStepY += STEP_Y;
          g.hadStepMove = true;
          dy -= STEP_Y;
        }
      }
    },
    [moveDown, moveHorizontal, status]
  );

  const handleBoardPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const g = gestureRef.current;
      if (!g || g.pointerId !== e.pointerId) return;
      gestureRef.current = null;
      if (status !== 'playing') return;

      const action = classifyPointerReleaseGesture({
        totalDx: e.clientX - g.startX,
        totalDy: e.clientY - g.startY,
        elapsedMs: performance.now() - g.startTime,
        hadStepMove: g.hadStepMove,
      });

      if (action === 'tap_rotate' || action === 'swipe_up_rotate') {
        rotatePiece();
      } else if (action === 'flick_hard_drop') {
        hardDrop();
      }
    },
    [hardDrop, rotatePiece, status]
  );

  const handleBoardPointerCancel = useCallback(() => {
    gestureRef.current = null;
  }, []);

  const handlePauseAndSave = useCallback(() => {
    if (status === 'gameover') return;
    if (status === 'playing') {
      setStatus('paused');
      persistSnapshot({ status: 'paused' });
      setSaveNotice('Пауза и счёт сохранены');
      setTimeout(() => setSaveNotice(null), 2000);
    } else {
      setStatus('playing');
      setSaveNotice(null);
    }
  }, [persistSnapshot, status]);

  const handleManualSaveScore = useCallback(() => {
    const nextBest = Math.max(bestScore, score);
    setBestScore(nextBest);
    persistSnapshot({ bestScore: nextBest });
    setSaveNotice('Счёт и позиция сохранены');
    setTimeout(() => setSaveNotice(null), 2000);
  }, [bestScore, persistSnapshot, score]);

  const handleNewGame = useCallback(() => {
    const freshBoard = createEmptyBoard();
    const freshPiece = createPiece();
    const freshNext = randomPieceType();
    setBoard(freshBoard);
    setActivePiece(freshPiece);
    setNextType(freshNext);
    setScore(0);
    setLines(0);
    setLevel(1);
    setStatus('playing');
    setSaveNotice(null);
    persistSnapshot({
      board: freshBoard,
      activePiece: freshPiece,
      nextType: freshNext,
      score: 0,
      lines: 0,
      level: 1,
      bestScore,
      status: 'playing',
    });
  }, [bestScore, persistSnapshot]);

  // Gravity loop
  useEffect(() => {
    if (status !== 'playing') return;
    const interval = window.setInterval(() => {
      moveDown();
    }, computeDropIntervalMs(level));
    return () => window.clearInterval(interval);
  }, [level, moveDown, status]);

  // Keyboard controls (only active when Tetris tab/slide is active)
  useEffect(() => {
    if (!isActive) return;
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        moveHorizontal(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        moveHorizontal(1);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        moveDown();
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        rotatePiece();
      } else if (e.key === ' ') {
        e.preventDefault();
        hardDrop();
      } else if (e.key === 'p' || e.key === 'P' || e.key === 'з' || e.key === 'З') {
        e.preventDefault();
        handlePauseAndSave();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePauseAndSave, hardDrop, isActive, moveDown, moveHorizontal, rotatePiece]);

  const ghostRow = useMemo(() => getGhostRow(board, activePiece), [activePiece, board]);

  const renderedBoard = useMemo(() => {
    const grid: Array<Array<{ type: TetrominoType | null; isGhost: boolean }>> = board.map((row) =>
      row.map((cell) => ({ type: cell, isGhost: false }))
    );

    if (status !== 'gameover') {
      // Ghost preview
      for (let r = 0; r < activePiece.matrix.length; r += 1) {
        for (let c = 0; c < activePiece.matrix[r].length; c += 1) {
          if (!activePiece.matrix[r][c]) continue;
          const gr = ghostRow + r;
          const gc = activePiece.col + c;
          if (gr >= 0 && gr < BOARD_ROWS && gc >= 0 && gc < BOARD_COLS && !grid[gr][gc].type) {
            grid[gr][gc] = { type: activePiece.type, isGhost: true };
          }
        }
      }

      // Active piece
      for (let r = 0; r < activePiece.matrix.length; r += 1) {
        for (let c = 0; c < activePiece.matrix[r].length; c += 1) {
          if (!activePiece.matrix[r][c]) continue;
          const pr = activePiece.row + r;
          const pc = activePiece.col + c;
          if (pr >= 0 && pr < BOARD_ROWS && pc >= 0 && pc < BOARD_COLS) {
            grid[pr][pc] = { type: activePiece.type, isGhost: false };
          }
        }
      }
    }
    return grid;
  }, [activePiece, board, ghostRow, status]);

  const nextShape = TETROMINO_SHAPES[nextType];

  return (
    <div
      data-testid="tetris-layout"
      className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-4 lg:gap-6 items-start"
    >
      {/* Board Column */}
      <section
        data-testid="tetris-board-panel"
        className="sm:col-span-7 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 lg:p-5 flex flex-col items-center gap-2.5 sm:gap-3 lg:gap-4"
      >
        <div className="w-full flex items-center justify-between gap-2 sm:gap-3">
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">Тетрис</h1>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
              Счёт и пауза сохраняются автоматически
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePauseAndSave}
              disabled={status === 'gameover'}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white transition-colors whitespace-nowrap"
            >
              {status === 'paused' ? (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Продолжить
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span className="hidden min-[360px]:inline">Пауза и сохранить</span>
                  <span className="min-[360px]:hidden">Пауза</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 10x20 Interactive Touch & Swipe Board */}
        <div
          onPointerDown={handleBoardPointerDown}
          onPointerMove={handleBoardPointerMove}
          onPointerUp={handleBoardPointerUp}
          onPointerCancel={handleBoardPointerCancel}
          className="relative p-2 sm:p-2.5 rounded-xl bg-slate-950 border-2 border-slate-800 shadow-inner touch-none select-none cursor-pointer"
          data-testid="tetris-touch-surface"
        >
          <div
            className="grid gap-[2px]"
            style={{
              gridTemplateColumns: `repeat(${BOARD_COLS}, minmax(0, 1fr))`,
            }}
            data-testid="tetris-board"
          >
            {renderedBoard.map((row, rIdx) =>
              row.map((cell, cIdx) => {
                if (cell.type && !cell.isGhost) {
                  const style = TETROMINO_COLORS[cell.type];
                  return (
                    <div
                      key={`${rIdx}-${cIdx}`}
                      className={`w-[20px] h-[20px] min-[375px]:w-[23px] min-[375px]:h-[23px] sm:w-[19px] sm:h-[19px] md:w-[22px] md:h-[22px] lg:w-7 lg:h-7 rounded-[4px] border ${style.fill} ${style.border} shadow-[inset_0_2px_0_rgba(255,255,255,0.35)]`}
                    />
                  );
                }
                if (cell.type && cell.isGhost) {
                  const style = TETROMINO_COLORS[cell.type];
                  return (
                    <div
                      key={`${rIdx}-${cIdx}`}
                      className={`w-[20px] h-[20px] min-[375px]:w-[23px] min-[375px]:h-[23px] sm:w-[19px] sm:h-[19px] md:w-[22px] md:h-[22px] lg:w-7 lg:h-7 rounded-[4px] border border-dashed ${style.ghost}`}
                    />
                  );
                }
                return (
                  <div
                    key={`${rIdx}-${cIdx}`}
                    className="w-[20px] h-[20px] min-[375px]:w-[23px] min-[375px]:h-[23px] sm:w-[19px] sm:h-[19px] md:w-[22px] md:h-[22px] lg:w-7 lg:h-7 rounded-[4px] bg-slate-900/90 border border-slate-800/50"
                  />
                );
              })
            )}
          </div>

          {status !== 'playing' && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute inset-0 rounded-xl bg-slate-950/80 backdrop-blur-xs flex flex-col items-center justify-center p-4 sm:p-6 text-center gap-3 cursor-default"
            >
              <div className="text-base font-bold text-white">
                {status === 'paused' ? 'Игра на паузе' : 'Игра окончена'}
              </div>
              <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
                {status === 'paused'
                  ? `Текущий счёт (${score}) и поле сохранены. Вы можете продолжить в любой момент.`
                  : `Ваш результат: ${score} · Лучший рекорд: ${bestScore}`}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {status === 'paused' && (
                  <button
                    type="button"
                    onClick={() => setStatus('playing')}
                    className="accent-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Продолжить
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleNewGame}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Новая игра
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Touch / Mouse Controls */}
        <div className="w-full max-w-[290px] sm:max-w-xs grid grid-cols-5 gap-1.5 sm:gap-2 touch-manipulation select-none">
          <button
            type="button"
            onClick={() => moveHorizontal(-1)}
            aria-label="Влево"
            className="py-3 sm:py-2.5 flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 active:scale-95 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={rotatePiece}
            aria-label="Повернуть"
            className="py-3 sm:py-2.5 flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 active:scale-95 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-all"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={moveDown}
            aria-label="Вниз"
            className="py-3 sm:py-2.5 flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 active:scale-95 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-all"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => moveHorizontal(1)}
            aria-label="Вправо"
            className="py-3 sm:py-2.5 flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 active:scale-95 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-all"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={hardDrop}
            aria-label="Сбросить вниз"
            title="Быстрый сброс (Пробел)"
            className="accent-btn py-3 sm:py-2.5 flex items-center justify-center rounded-lg active:scale-95 transition-all"
          >
            <ChevronsDown className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Score & Save HUD Column */}
      <aside data-testid="tetris-hud-panel" className="sm:col-span-5 min-w-0 space-y-3 sm:space-y-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 lg:p-5 space-y-3 sm:space-y-3.5">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 rounded-lg p-3">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Счёт</div>
              <div
                className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5 sm:mt-1"
                data-testid="tetris-score"
              >
                {score}
              </div>
            </div>
            <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 rounded-lg p-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
                <Trophy className="w-3.5 h-3.5" />
                Рекорд
              </div>
              <div
                className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-amber-900 dark:text-amber-200 mt-0.5 sm:mt-1"
                data-testid="tetris-best-score"
              >
                {bestScore}
              </div>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 rounded-lg p-3">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Линии</div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {lines}
              </div>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 rounded-lg p-3">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Уровень</div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {level}
              </div>
            </div>
          </div>

          {/* Next piece preview */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3.5 flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Следующая фигура
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Все 7 фигур со своими цветами
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 shrink-0">
              <div
                className="grid gap-[2px]"
                style={{ gridTemplateColumns: `repeat(${nextShape[0].length}, minmax(0, 1fr))` }}
              >
                {nextShape.map((row, r) =>
                  row.map((val, c) => {
                    const style = TETROMINO_COLORS[nextType];
                    return (
                      <div
                        key={`next-${r}-${c}`}
                        className={`w-4 h-4 rounded-[3px] ${
                          val
                            ? `${style.fill} border ${style.border} shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]`
                            : 'bg-transparent'
                        }`}
                      />
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-3.5 space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleManualSaveScore}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Сохранить</span>
              </button>
              <button
                type="button"
                onClick={handleNewGame}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Заново</span>
              </button>
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
              <span>{saveNotice || 'Автосохранение активно'}</span>
              {savedAt && <span className="font-mono tabular-nums">{savedAt}</span>}
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 lg:p-5 text-xs text-slate-600 dark:text-slate-400 space-y-2">
          <div>
            <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100 mb-1">
              <Smartphone className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Управление на телефоне (жесты по полю)
            </div>
            <p>Нажатие на поле или свайп вверх — поворот фигуры</p>
            <p>Сдвиг пальцем влево/вправо — движение · Вниз — ускорение · Быстрый свайп вниз — сброс</p>
          </div>
          <div className="h-px bg-slate-100 dark:bg-slate-800" />
          <div>
            <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">Управление с клавиатуры</div>
            <p>← → — перемещение · ↑ — поворот · ↓ — ускорить · Пробел — сброс · P — пауза</p>
          </div>
        </div>
      </aside>
    </div>
  );
};
