import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, DollarSign, Grid2x2, Play } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

type Board2048 = number[][];

function spawnTile(b: Board2048): Board2048 {
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (b[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return b;
  const [rr, cc] = empty[Math.floor(Math.random() * empty.length)];
  const next = b.map((row) => [...row]);
  next[rr][cc] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function createInitial2048(): Board2048 {
  const empty = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  return spawnTile(spawnTile(empty));
}

function slideLine(line: number[]): { out: number[]; gained: number } {
  const nonZero = line.filter((n) => n !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < nonZero.length; i++) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const merged = nonZero[i] * 2;
      out.push(merged);
      gained += merged;
      i++;
    } else {
      out.push(nonZero[i]);
    }
  }
  while (out.length < 4) out.push(0);
  return { out, gained };
}

function moveBoard(
  b: Board2048,
  dir: 'left' | 'right' | 'up' | 'down'
): { next: Board2048; gained: number; moved: boolean } {
  let next = b.map((row) => [...row]);
  let gained = 0;

  if (dir === 'left' || dir === 'right') {
    for (let r = 0; r < 4; r++) {
      const line = dir === 'right' ? [...next[r]].reverse() : [...next[r]];
      const res = slideLine(line);
      gained += res.gained;
      next[r] = dir === 'right' ? res.out.reverse() : res.out;
    }
  } else {
    for (let c = 0; c < 4; c++) {
      const col = [next[0][c], next[1][c], next[2][c], next[3][c]];
      const line = dir === 'down' ? [...col].reverse() : col;
      const res = slideLine(line);
      gained += res.gained;
      const finalCol = dir === 'down' ? res.out.reverse() : res.out;
      for (let r = 0; r < 4; r++) next[r][c] = finalCol[r];
    }
  }

  let moved = false;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (next[r][c] !== b[r][c]) moved = true;
    }
  }
  if (moved) next = spawnTile(next);
  return { next, gained, moved };
}

function canMoveAny(b: Board2048): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (b[r][c] === 0) return true;
      if (r < 3 && b[r][c] === b[r + 1][c]) return true;
      if (c < 3 && b[r][c] === b[r][c + 1]) return true;
    }
  }
  return false;
}

const TILE_COLOR: Record<number, string> = {
  0: 'bg-slate-800/75 text-transparent border-white/5',
  2: 'bg-stone-200 text-stone-900 border-stone-300',
  4: 'bg-amber-100 text-stone-900 border-amber-200',
  8: 'bg-orange-400 text-white border-orange-300',
  16: 'bg-orange-600 text-white border-orange-400',
  32: 'bg-rose-500 text-white border-rose-300',
  64: 'bg-red-600 text-white border-red-400',
  128: 'bg-yellow-400 text-stone-950 border-yellow-200',
  256: 'bg-yellow-500 text-stone-950 border-yellow-300',
  512: 'bg-emerald-500 text-white border-emerald-300',
  1024: 'bg-cyan-500 text-white border-cyan-300',
  2048: 'bg-gradient-to-br from-amber-300 via-yellow-400 to-orange-500 text-black border-white',
};

export default function Game2048({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [board, setBoard] = useState<Board2048>(createInitial2048);
  const [score, setScore] = useState<number>(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const maxTile = Math.max(...board.flat());
  const currentMult =
    maxTile >= 2048
      ? 3.0
      : maxTile >= 1024
      ? 2.6
      : maxTile >= 512
      ? 2.0
      : maxTile >= 256 || score >= 1800
      ? 1.4
      : 0;

  const finish2048 = async (finalScore: number, bestTile: number, manualCashout = false) => {
    setPhase('ended');
    const mult =
      bestTile >= 2048
        ? 3.0
        : bestTile >= 1024
        ? 2.6
        : bestTile >= 512
        ? 2.0
        : bestTile >= 256 || finalScore >= 1800
        ? 1.4
        : 0;

    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'puzzle_2048',
          stake,
          won: mult >= 1.1,
          score: finalScore,
          multiplier: mult,
        }),
      });
      const data = await res.json();
      const payout = Number(data.payout) || 0;
      const finalMult = Number(data.multiplier) || 0;
      if (payout > 0) {
        if (finalMult >= 2) gameSound.playBigWin();
        else gameSound.playCashout();
        toast.success(`${manualCashout ? 'Cash Out' : '2048 Complete'}! Tile ${bestTile} · +৳${payout.toFixed(2)}`);
      } else {
        gameSound.playLoss();
      }
      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: finalMult,
        outcome: payout > 0 ? 'win' : 'loss',
        summary: `2048 • Best Tile ${bestTile} · Score ${finalScore} (${finalMult}x)`,
      });
    } catch {
      toast.error('স্কোর সেটেল করা যায়নি');
    }
  };

  const triggerMove = (dir: 'left' | 'right' | 'up' | 'down') => {
    if (phase !== 'playing') return;
    const { next, gained, moved } = moveBoard(board, dir);
    if (!moved) return;
    if (gained > 0) gameSound.playGemFind(Math.min(10, Math.floor(Math.log2(Math.max(2, gained)))));
    else gameSound.playChessMove();

    const newScore = score + gained;
    const best = Math.max(...next.flat());
    setBoard(next);
    setScore(newScore);

    if (best >= 2048 || !canMoveAny(next)) {
      void finish2048(newScore, best);
    }
  };

  useEffect(() => {
    if (phase !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') {
        e.preventDefault();
        triggerMove('left');
      } else if (e.key === 'ArrowRight' || e.key === 'd') {
        e.preventDefault();
        triggerMove('right');
      } else if (e.key === 'ArrowUp' || e.key === 'w') {
        e.preventDefault();
        triggerMove('up');
      } else if (e.key === 'ArrowDown' || e.key === 's') {
        e.preventDefault();
        triggerMove('down');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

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
    setBoard(createInitial2048());
    setScore(0);
    setPhase('playing');
  };

  return (
    <div className="space-y-4">
      <div className="bg-stone-950 border-2 border-amber-500/35 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums font-black">
          <span className="text-amber-300 font-sans flex items-center gap-1.5">
            <Grid2x2 size={16} /> Reach Tile 256 (1.4x) · 512 (2x) · 1024 (2.6x) · 2048 (3x)
          </span>
          <div className="flex items-center gap-3">
            <span className="text-emerald-400">Best Tile: {maxTile}</span>
            <span className="text-[#FFCC00]">Score: {score}</span>
          </div>
        </div>

        <div
          onTouchStart={(e) => {
            const t = e.touches[0];
            touchStartRef.current = { x: t.clientX, y: t.clientY };
          }}
          onTouchEnd={(e) => {
            if (!touchStartRef.current) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - touchStartRef.current.x;
            const dy = t.clientY - touchStartRef.current.y;
            touchStartRef.current = null;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
            if (Math.abs(dx) > Math.abs(dy)) {
              triggerMove(dx > 0 ? 'right' : 'left');
            } else {
              triggerMove(dy > 0 ? 'down' : 'up');
            }
          }}
          className="max-w-[340px] mx-auto bg-slate-900 border border-white/15 rounded-2xl p-2.5 grid grid-cols-4 gap-2 touch-none select-none"
        >
          {board.map((row, r) =>
            row.map((val, c) => (
              <div
                key={`${r}-${c}`}
                className={`aspect-square rounded-xl border-2 flex items-center justify-center font-mono tabular-nums font-black text-xl sm:text-2xl shadow-md transition-all ${
                  TILE_COLOR[val] || 'bg-amber-500 text-black border-white'
                }`}
              >
                {val > 0 ? val : ''}
              </div>
            ))
          )}
        </div>

        {/* Touch/Click Directional Pad */}
        {phase === 'playing' && (
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => triggerMove('up')}
              className="w-12 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
            >
              <ArrowUp size={18} />
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => triggerMove('left')}
                className="w-12 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <ArrowLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => triggerMove('down')}
                className="w-12 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <ArrowDown size={18} />
              </button>
              <button
                type="button"
                onClick={() => triggerMove('right')}
                className="w-12 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <ArrowRight size={18} />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-7">
          <QuickStakeBar
            stake={stake}
            onChange={setStake}
            min={meta.minBet}
            max={meta.maxBet}
            disabled={phase === 'playing'}
          />
        </div>
        <div className="md:col-span-5">
          {phase === 'playing' && currentMult > 0 ? (
            <button
              type="button"
              onClick={() => void finish2048(score, maxTile, true)}
              className="w-full py-4 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 text-black font-black text-base flex items-center justify-center gap-2 cursor-pointer"
            >
              <DollarSign size={18} />
              <span className="font-mono tabular-nums">
                CASH OUT ৳{(stake * currentMult).toFixed(2)} ({currentMult}x)
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={phase === 'playing'}
              onClick={handleStart}
              className="w-full py-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-base flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
            >
              <Play size={17} />
              <span>{phase === 'playing' ? 'REACH 256+ TO CASH OUT' : `PLAY 2048 (৳${stake})`}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
