import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Grid3X3, Play } from 'lucide-react';
import { GameComponentProps, QuickStakeBar, RoundResultData, RoundResultModal } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

type ShapeMatrix = number[][];

const SHAPES: Array<{ matrix: ShapeMatrix; color: string }> = [
  { matrix: [[1]], color: 'bg-amber-400 border-amber-200' },
  { matrix: [[1, 1]], color: 'bg-sky-400 border-sky-200' },
  { matrix: [[1], [1]], color: 'bg-sky-400 border-sky-200' },
  { matrix: [[1, 1, 1]], color: 'bg-emerald-400 border-emerald-200' },
  { matrix: [[1], [1], [1]], color: 'bg-emerald-400 border-emerald-200' },
  { matrix: [[1, 1], [1, 1]], color: 'bg-rose-400 border-rose-200' },
  { matrix: [[1, 0], [1, 1]], color: 'bg-purple-400 border-purple-200' },
  { matrix: [[0, 1], [1, 1]], color: 'bg-purple-400 border-purple-200' },
  { matrix: [[1, 1, 1], [0, 1, 0]], color: 'bg-orange-400 border-orange-200' },
  { matrix: [[1, 1, 1, 1]], color: 'bg-cyan-400 border-cyan-200' },
];

interface TrayPiece {
  id: number;
  matrix: ShapeMatrix;
  color: string;
}

function emptyGrid(): (string | null)[][] {
  return Array.from({ length: 10 }, () => Array(10).fill(null));
}

function randomTray(seedBase: number): TrayPiece[] {
  return Array.from({ length: 3 }, (_, i) => {
    const s = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    return { id: seedBase + i, matrix: s.matrix, color: s.color };
  });
}

function canPlaceAt(grid: (string | null)[][], matrix: ShapeMatrix, r0: number, c0: number): boolean {
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[0].length; c++) {
      if (!matrix[r][c]) continue;
      const nr = r0 + r;
      const nc = c0 + c;
      if (nr < 0 || nr >= 10 || nc < 0 || nc >= 10 || grid[nr][nc] !== null) return false;
    }
  }
  return true;
}

function anyPieceFits(grid: (string | null)[][], tray: TrayPiece[]): boolean {
  for (const piece of tray) {
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        if (canPlaceAt(grid, piece.matrix, r, c)) return true;
      }
    }
  }
  return false;
}

export default function BlockPuzzleGame({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState(50);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [grid, setGrid] = useState<(string | null)[][]>(emptyGrid);
  const [tray, setTray] = useState<TrayPiece[]>(() => randomTray(1));
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [hoverCell, setHoverCell] = useState<[number, number] | null>(null);
  const [score, setScore] = useState(0);
  const [linesCleared, setLinesCleared] = useState(0);
  const [resultModal, setResultModal] = useState<RoundResultData | null>(null);

  const selectedPiece = tray[selectedIdx] || null;

  const previewSet = useMemo(() => {
    if (!hoverCell || !selectedPiece || phase !== 'playing') return { cells: new Set<string>(), valid: false };
    const [r0, c0] = hoverCell;
    const valid = canPlaceAt(grid, selectedPiece.matrix, r0, c0);
    const cells = new Set<string>();
    for (let r = 0; r < selectedPiece.matrix.length; r++) {
      for (let c = 0; c < selectedPiece.matrix[0].length; c++) {
        if (selectedPiece.matrix[r][c]) cells.add(`${r0 + r},${c0 + c}`);
      }
    }
    return { cells, valid };
  }, [grid, hoverCell, phase, selectedPiece]);

  const finishGame = async (finalScore: number, totalLines: number) => {
    setPhase('ended');
    const won = finalScore >= 420;
    const reqMult = won ? Math.min(2.8, Math.round((finalScore / 420) * 100) / 100) : finalScore >= 260 ? 0.6 : 0;

    let payout = 0;
    let mult = 0;
    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'block_puzzle',
          stake,
          won,
          score: finalScore,
          multiplier: reqMult,
        }),
      });
      const data = await res.json();
      payout = Number(data.payout) || 0;
      mult = Number(data.multiplier) || 0;
    } catch {
      mult = reqMult;
      payout = Math.round(stake * reqMult * 100) / 100;
    }

    if (payout >= stake) gameSound.playBigWin();
    else gameSound.playLoss();

    setResultModal({
      outcome: payout >= stake ? 'win' : 'loss',
      betAmount: stake,
      payout,
      multiplier: mult,
      summary: won
        ? `দারুণ! ${totalLines}টি লাইন ক্লিয়ার করে ${finalScore} পয়েন্ট করেছেন!`
        : `আর কোনো ব্লক বসানোর জায়গা নেই (স্কোর ${finalScore}, জিততে ৪২০+ স্কোর)।`,
      scoreLabel: `স্কোর: ${finalScore} · লাইন ক্লিয়ার: ${totalLines}`,
    });

    await onSettleRound({
      betAmount: stake,
      payout,
      multiplier: mult,
      outcome: payout >= stake ? 'win' : 'loss',
      summary: `Block Puzzle: ${finalScore} pts (${totalLines} lines)`,
      skipArenaModal: true,
    });
  };

  const startGame = async () => {
    if (stake < meta.minBet || stake > availableBalance) {
      toast.error('ব্যালেন্স পর্যাপ্ত নয়');
      return;
    }
    const ok = await onPlaceWager(stake);
    if (!ok) return;
    gameSound.playChip();
    setGrid(emptyGrid());
    setTray(randomTray(Date.now()));
    setSelectedIdx(0);
    setScore(0);
    setLinesCleared(0);
    setResultModal(null);
    setPhase('playing');
  };

  const placeAt = (r0: number, c0: number) => {
    if (phase !== 'playing' || !selectedPiece) return;
    if (!canPlaceAt(grid, selectedPiece.matrix, r0, c0)) {
      gameSound.playLoss();
      return;
    }

    const nextGrid = grid.map((row) => [...row]);
    let blockCount = 0;
    for (let r = 0; r < selectedPiece.matrix.length; r++) {
      for (let c = 0; c < selectedPiece.matrix[0].length; c++) {
        if (selectedPiece.matrix[r][c]) {
          nextGrid[r0 + r][c0 + c] = selectedPiece.color;
          blockCount += 1;
        }
      }
    }

    // Check full rows & cols
    const fullRows: number[] = [];
    const fullCols: number[] = [];
    for (let r = 0; r < 10; r++) {
      if (nextGrid[r].every((cell) => cell !== null)) fullRows.push(r);
    }
    for (let c = 0; c < 10; c++) {
      if (nextGrid.every((row) => row[c] !== null)) fullCols.push(c);
    }

    for (const r of fullRows) {
      for (let c = 0; c < 10; c++) nextGrid[r][c] = null;
    }
    for (const c of fullCols) {
      for (let r = 0; r < 10; r++) nextGrid[r][c] = null;
    }

    const clearedCount = fullRows.length + fullCols.length;
    const gained = blockCount * 10 + (clearedCount > 0 ? clearedCount * clearedCount * 85 : 0);
    const nextScore = score + gained;
    const nextLines = linesCleared + clearedCount;

    if (clearedCount > 0) gameSound.playGemFind(Math.min(7, clearedCount + 2));
    else gameSound.playChessMove();

    const remainingTray = tray.filter((_, i) => i !== selectedIdx);
    const nextTray = remainingTray.length > 0 ? remainingTray : randomTray(Date.now());

    setGrid(nextGrid);
    setTray(nextTray);
    setSelectedIdx(0);
    setHoverCell(null);
    setScore(nextScore);
    setLinesCleared(nextLines);

    if (!anyPieceFits(nextGrid, nextTray)) {
      void finishGame(nextScore, nextLines);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div className="lg:col-span-8 bg-[#0b1322] border border-white/10 rounded-2xl p-3 sm:p-5 flex flex-col items-center space-y-4">
        <div className="w-full max-w-md flex items-center justify-between text-xs">
          <span className="font-black text-[#FFCC00]">স্কোর: {score}</span>
          <span className="text-slate-300">নিচ থেকে ব্লক বেছে বোর্ডে বসান</span>
          <span className="font-black text-emerald-400">লাইন: {linesCleared}</span>
        </div>

        {/* 10x10 Woodoku Grid */}
        <div
          onMouseLeave={() => setHoverCell(null)}
          className="w-full max-w-[360px] aspect-square bg-[#1a130e] border-4 border-[#5a3921] rounded-xl p-1.5 grid grid-cols-10 grid-rows-10 gap-1"
        >
          {grid.map((row, r) =>
            row.map((cellColor, c) => {
              const inPrev = previewSet.cells.has(`${r},${c}`);
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onMouseEnter={() => setHoverCell([r, c])}
                  onClick={() => placeAt(r, c)}
                  disabled={phase !== 'playing'}
                  className={`rounded-[3px] border transition ${
                    cellColor
                      ? `${cellColor} shadow-inner`
                      : inPrev
                      ? previewSet.valid
                        ? 'bg-emerald-400/50 border-emerald-300'
                        : 'bg-rose-500/45 border-rose-300'
                      : 'bg-stone-900/70 border-stone-800 hover:border-amber-400/40 cursor-pointer'
                  }`}
                />
              );
            })
          )}
        </div>

        {/* 3 Piece Tray */}
        <div className="w-full max-w-md grid grid-cols-3 gap-2.5">
          {tray.map((piece, idx) => (
            <button
              key={piece.id}
              type="button"
              disabled={phase !== 'playing'}
              onClick={() => {
                setSelectedIdx(idx);
                gameSound.playChip();
              }}
              className={`h-20 rounded-xl border flex items-center justify-center p-2 cursor-pointer transition ${
                selectedIdx === idx
                  ? 'bg-amber-500/20 border-[#FFCC00] ring-2 ring-[#FFCC00]/50'
                  : 'bg-black/45 border-white/10 hover:border-white/30'
              }`}
            >
              <div
                className="grid gap-1"
                style={{ gridTemplateColumns: `repeat(${piece.matrix[0].length}, 14px)` }}
              >
                {piece.matrix.flatMap((row, r) =>
                  row.map((val, c) => (
                    <span
                      key={`${r}-${c}`}
                      className={`w-3.5 h-3.5 rounded-[2px] border ${
                        val ? piece.color : 'border-transparent bg-transparent'
                      }`}
                    />
                  ))
                )}
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-4 bg-[#0b1322] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Grid3X3 size={16} className="text-[#FFCC00]" />
          <h3 className="text-sm font-black text-white">10x10 Block Puzzle</h3>
        </div>
        <p className="text-xs text-slate-400">
          পূর্ণ সারি বা কলাম মিলিয়ে ব্লক ক্লিয়ার করুন। ৪২০+ পয়েন্ট করলে ১.০x–২.৮x পুরস্কার!
        </p>

        <QuickStakeBar
          stake={stake}
          onChange={setStake}
          min={meta.minBet}
          max={meta.maxBet}
          disabled={phase === 'playing'}
        />

        <button
          type="button"
          onClick={() => void startGame()}
          disabled={phase === 'playing'}
          className="w-full py-3 rounded-xl bg-[#FFCC00] hover:bg-[#ffd633] text-black font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
        >
          <Play size={16} className="fill-current" />
          {phase === 'playing' ? 'খেলা চলছে...' : 'গেম শুরু করুন'}
        </button>
      </div>

      {resultModal && (
        <RoundResultModal
          open={Boolean(resultModal)}
          gameName={game.nameEn}
          outcome={resultModal.outcome}
          betAmount={resultModal.betAmount}
          payout={resultModal.payout}
          multiplier={resultModal.multiplier}
          summary={resultModal.summary}
          scoreLabel={resultModal.scoreLabel}
          mode={mode}
          onClose={() => setResultModal(null)}
          onPlayAgain={() => {
            setResultModal(null);
            void startGame();
          }}
        />
      )}
    </div>
  );
}
