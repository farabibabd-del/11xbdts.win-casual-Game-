import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Candy, Play } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

const SIZE = 8;
const TYPES = 6;

const CANDY_STYLES: Array<{ bg: string; border: string; shape: 'diamond' | 'circle' | 'hex' | 'star' | 'pill' | 'square' }> = [
  { bg: 'from-rose-400 to-red-600', border: 'border-rose-300', shape: 'diamond' },
  { bg: 'from-emerald-400 to-green-600', border: 'border-emerald-300', shape: 'circle' },
  { bg: 'from-sky-400 to-blue-600', border: 'border-sky-300', shape: 'hex' },
  { bg: 'from-amber-300 to-orange-500', border: 'border-amber-200', shape: 'star' },
  { bg: 'from-fuchsia-400 to-purple-600', border: 'border-fuchsia-300', shape: 'square' },
  { bg: 'from-cyan-300 to-teal-500', border: 'border-cyan-200', shape: 'pill' },
];

function findMatches(grid: number[][]): Set<string> {
  const matched = new Set<string>();
  // Horizontal
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c <= SIZE - 3; c++) {
      const v = grid[r][c];
      if (v >= 0 && v === grid[r][c + 1] && v === grid[r][c + 2]) {
        let k = c;
        while (k < SIZE && grid[r][k] === v) {
          matched.add(`${r}-${k}`);
          k++;
        }
      }
    }
  }
  // Vertical
  for (let c = 0; c < SIZE; c++) {
    for (let r = 0; r <= SIZE - 3; r++) {
      const v = grid[r][c];
      if (v >= 0 && v === grid[r + 1][c] && v === grid[r + 2][c]) {
        let k = r;
        while (k < SIZE && grid[k][c] === v) {
          matched.add(`${k}-${c}`);
          k++;
        }
      }
    }
  }
  return matched;
}

function createCleanGrid(): number[][] {
  const g: number[][] = Array.from({ length: SIZE }, () =>
    Array.from({ length: SIZE }, () => Math.floor(Math.random() * TYPES))
  );
  // Eliminate initial matches
  for (let pass = 0; pass < 10; pass++) {
    const m = findMatches(g);
    if (m.size === 0) break;
    m.forEach((key) => {
      const [r, c] = key.split('-').map(Number);
      g[r][c] = Math.floor(Math.random() * TYPES);
    });
  }
  return g;
}

function collapseAndRefill(grid: number[][], matches: Set<string>): number[][] {
  const next = grid.map((row) => [...row]);
  matches.forEach((k) => {
    const [r, c] = k.split('-').map(Number);
    next[r][c] = -1;
  });

  for (let c = 0; c < SIZE; c++) {
    const colVals: number[] = [];
    for (let r = SIZE - 1; r >= 0; r--) {
      if (next[r][c] !== -1) colVals.push(next[r][c]);
    }
    while (colVals.length < SIZE) {
      colVals.push(Math.floor(Math.random() * TYPES));
    }
    for (let r = SIZE - 1; r >= 0; r--) {
      next[r][c] = colVals[SIZE - 1 - r];
    }
  }
  return next;
}

export default function CandyMatchGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [grid, setGrid] = useState<number[][]>(createCleanGrid);
  const [selected, setSelected] = useState<{ r: number; c: number } | null>(null);
  const [score, setScore] = useState<number>(0);
  const [movesLeft, setMovesLeft] = useState<number>(15);

  const settleMatch = async (finalScore: number) => {
    setPhase('ended');
    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'candy_match',
          stake,
          won: finalScore >= 450,
          score: finalScore,
        }),
      });
      const data = await res.json();
      const payout = Number(data.payout) || 0;
      const mult = Number(data.multiplier) || 0;
      if (payout > 0) {
        if (mult >= 1.8) gameSound.playBigWin();
        else gameSound.playCashout();
        toast.success(`Candy Match স্কোর ${finalScore}! +৳${payout.toFixed(2)}`);
      } else {
        gameSound.playLoss();
      }
      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: payout > 0 ? 'win' : 'loss',
        summary: `Candy Match • Score ${finalScore} (${mult}x)`,
      });
    } catch {
      toast.error('স্কোর সেটেল করা যায়নি');
    }
  };

  const handleCellClick = (r: number, c: number) => {
    if (phase !== 'playing') return;
    if (!selected) {
      gameSound.playClick();
      setSelected({ r, c });
      return;
    }

    if (selected.r === r && selected.c === c) {
      setSelected(null);
      return;
    }

    const isAdjacent = Math.abs(selected.r - r) + Math.abs(selected.c - c) === 1;
    if (!isAdjacent) {
      setSelected({ r, c });
      return;
    }

    const swapped = grid.map((row) => [...row]);
    const tmp = swapped[r][c];
    swapped[r][c] = swapped[selected.r][selected.c];
    swapped[selected.r][selected.c] = tmp;

    let matches = findMatches(swapped);
    if (matches.size === 0) {
      gameSound.playLoss();
      setSelected(null);
      return;
    }

    let curGrid = swapped;
    let gained = 0;
    let combo = 1;
    while (matches.size > 0) {
      gained += matches.size * 25 * combo;
      curGrid = collapseAndRefill(curGrid, matches);
      matches = findMatches(curGrid);
      combo++;
    }

    gameSound.playGemFind(combo);
    const newScore = score + gained;
    const newMoves = movesLeft - 1;
    setGrid(curGrid);
    setSelected(null);
    setScore(newScore);
    setMovesLeft(newMoves);

    if (newMoves <= 0) {
      void settleMatch(newScore);
    }
  };

  const handleStart = async () => {
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`বেট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }
    gameSound.playChip();
    const ok = await onPlaceWager(stake);
    if (!ok) {
      toast.error('গেম শুরু করা যায়নি');
      return;
    }
    setGrid(createCleanGrid());
    setSelected(null);
    setScore(0);
    setMovesLeft(15);
    setPhase('playing');
  };

  return (
    <div className="space-y-4">
      <div className="bg-[radial-gradient(circle_at_top,#4a044e_0%,#1e1b4b_65%,#09090b_100%)] border-2 border-fuchsia-500/35 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums font-black">
          <span className="text-fuchsia-300 font-sans flex items-center gap-1.5">
            <Candy size={16} /> Match 3+ Candies · Target 450+ pts in 15 Moves
          </span>
          <div className="flex items-center gap-3">
            <span className="text-emerald-400">Score: {score}</span>
            <span className="text-[#FFCC00]">Moves: {movesLeft}</span>
          </div>
        </div>

        <div className="max-w-[390px] mx-auto grid grid-cols-8 gap-1 sm:gap-1.5 bg-black/50 p-2 rounded-2xl border border-white/15">
          {grid.map((row, r) =>
            row.map((val, c) => {
              const st = CANDY_STYLES[val] || CANDY_STYLES[0];
              const isSel = selected?.r === r && selected?.c === c;
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  disabled={phase !== 'playing'}
                  onClick={() => handleCellClick(r, c)}
                  className={`aspect-square rounded-lg bg-gradient-to-br ${st.bg} border ${st.border} flex items-center justify-center shadow-md transition-transform ${
                    isSel ? 'scale-110 ring-2 ring-white z-10' : 'hover:scale-105'
                  } ${phase === 'playing' ? 'cursor-pointer' : 'opacity-80'}`}
                >
                  <span
                    className={`w-3.5 h-3.5 sm:w-4 sm:h-4 bg-white/35 ${
                      st.shape === 'circle'
                        ? 'rounded-full'
                        : st.shape === 'diamond'
                        ? 'rotate-45 rounded-xs'
                        : st.shape === 'pill'
                        ? 'rounded-full w-4 h-2'
                        : 'rounded-sm'
                    }`}
                  />
                </button>
              );
            })
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-8">
          <QuickStakeBar
            stake={stake}
            onChange={setStake}
            min={meta.minBet}
            max={meta.maxBet}
            disabled={phase === 'playing'}
          />
        </div>
        <div className="md:col-span-4">
          <button
            type="button"
            disabled={phase === 'playing'}
            onClick={handleStart}
            className="w-full py-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-base flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
          >
            <Play size={17} />
            <span>{phase === 'playing' ? 'MATCHING LIVE' : `PLAY CANDY MATCH (৳${stake})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
