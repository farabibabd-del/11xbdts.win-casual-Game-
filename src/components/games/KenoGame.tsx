import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Grid3X3, Shuffle, Sparkles, Trash2 } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

export default function KenoGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [picks, setPicks] = useState<number[]>([7, 14, 21, 28, 35]);
  const [drawing, setDrawing] = useState(false);
  const [drawn, setDrawn] = useState<number[]>([]);
  const [lastResult, setLastResult] = useState<{
    hitCount: number;
    multiplier: number;
    payout: number;
  } | null>(null);

  const toggleNumber = (n: number) => {
    if (drawing) return;
    gameSound.playClick();
    setPicks((prev) => {
      if (prev.includes(n)) return prev.filter((x) => x !== n);
      if (prev.length >= 10) {
        toast.error('সর্বোচ্চ ১০টি নম্বর সিলেক্ট করতে পারবেন');
        return prev;
      }
      return [...prev, n].sort((a, b) => a - b);
    });
  };

  const quickPick = () => {
    if (drawing) return;
    gameSound.playClick();
    const pool = Array.from({ length: 40 }, (_, i) => i + 1);
    const chosen: number[] = [];
    for (let i = 0; i < 6; i++) {
      const idx = Math.floor(Math.random() * pool.length);
      chosen.push(pool.splice(idx, 1)[0]);
    }
    setPicks(chosen.sort((a, b) => a - b));
    setDrawn([]);
    setLastResult(null);
  };

  const handlePlay = async () => {
    if (drawing) return;
    if (picks.length === 0) {
      toast.error('কমপক্ষে ১টি নম্বর সিলেক্ট করুন');
      return;
    }
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`বেট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }

    setDrawing(true);
    setDrawn([]);
    setLastResult(null);
    gameSound.playChip();
    const ok = await onPlaceWager(stake);
    if (!ok) {
      setDrawing(false);
      toast.error('বেট প্রক্রিয়া করা যায়নি');
      return;
    }

    try {
      const res = await fetch('/api/games/keno/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betAmount: stake, picks }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Keno error');

      const drawnNums: number[] = data.drawn || [];
      const currentPickSet = new Set(picks);
      let hitProgress = 0;

      for (let i = 0; i < drawnNums.length; i++) {
        await new Promise((r) => window.setTimeout(r, 125));
        const num = drawnNums[i];
        setDrawn((prev) => [...prev, num]);
        if (currentPickSet.has(num)) {
          gameSound.playGemFind(hitProgress);
          hitProgress += 1;
        } else {
          gameSound.playRouletteTick(0.95);
        }
      }

      setDrawing(false);
      const payout = Number(data.payout) || 0;
      const mult = Number(data.multiplier) || 0;
      const hitCount = Number(data.hitCount) || 0;
      setLastResult({ hitCount, multiplier: mult, payout });

      if (payout > 0) {
        if (mult >= 5) gameSound.playBigWin();
        else gameSound.playWin();
        toast.success(`${hitCount} Hits (${mult}x)! জয় ৳${payout.toFixed(2)}`);
      } else {
        gameSound.playLoss();
      }

      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: payout > 0 ? (mult === 1 ? 'push' : 'win') : 'loss',
        summary: `Keno (${picks.length} picks) • ${hitCount} Hits (${mult}x)`,
      });
    } catch {
      setDrawing(false);
      toast.error('কেনো ড্র ব্যর্থ হয়েছে');
    }
  };

  const drawnSet = new Set(drawn);
  const pickSet = new Set(picks);

  return (
    <div className="space-y-4">
      <div className="bg-[radial-gradient(circle_at_top,#4c1d95_0%,#0f172a_70%,#05070c_100%)] border-2 border-purple-500/35 rounded-2xl p-4 sm:p-6 shadow-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-black text-purple-200 flex items-center gap-1.5">
            <Grid3X3 size={16} /> Pick 1–10 Numbers (40-Ball Draw · Up to 750x)
          </span>
          <div className="flex items-center gap-2">
            <span className="font-mono tabular-nums font-bold text-[#FFCC00]">
              Selected: {picks.length}/10
            </span>
            <button
              type="button"
              disabled={drawing}
              onClick={quickPick}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold flex items-center gap-1 cursor-pointer"
            >
              <Shuffle size={12} /> Auto 6
            </button>
            <button
              type="button"
              disabled={drawing}
              onClick={() => {
                setPicks([]);
                setDrawn([]);
                setLastResult(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-gray-200 font-bold flex items-center gap-1 cursor-pointer"
            >
              <Trash2 size={12} /> Clear
            </button>
          </div>
        </div>

        {/* 8x5 Number Grid (1..40) */}
        <div className="grid grid-cols-8 gap-1.5 sm:gap-2 max-w-[540px] mx-auto">
          {Array.from({ length: 40 }, (_, i) => i + 1).map((n) => {
            const isPicked = pickSet.has(n);
            const isDrawn = drawnSet.has(n);
            const isHit = isPicked && isDrawn;

            return (
              <button
                key={n}
                type="button"
                disabled={drawing}
                onClick={() => toggleNumber(n)}
                className={`aspect-square rounded-xl border-2 font-mono tabular-nums font-black text-xs sm:text-sm transition cursor-pointer ${
                  isHit
                    ? 'bg-emerald-500 border-white text-black shadow-[0_0_16px_rgba(16,185,129,0.75)] scale-105'
                    : isPicked
                    ? 'bg-[#FFCC00] border-yellow-200 text-black'
                    : isDrawn
                    ? 'bg-rose-500/25 border-rose-400/60 text-rose-200'
                    : 'bg-slate-900/85 hover:bg-slate-800 border-white/15 text-gray-200'
                }`}
              >
                {String(n).padStart(2, '0')}
              </button>
            );
          })}
        </div>

        {lastResult && (
          <div className="text-center text-xs sm:text-sm font-black text-[#FFCC00] bg-black/60 border border-[#FFCC00]/35 rounded-xl py-2 px-3">
            {lastResult.hitCount} টি নম্বর মিলেছে ({lastResult.multiplier}x) · জয় ৳{lastResult.payout.toFixed(2)}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-8">
          <QuickStakeBar
            stake={stake}
            onChange={setStake}
            min={meta.minBet}
            max={meta.maxBet}
            disabled={drawing}
          />
        </div>
        <div className="md:col-span-4">
          <button
            type="button"
            disabled={drawing || picks.length === 0}
            onClick={handlePlay}
            className="w-full py-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-base shadow-lg hover:brightness-105 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles size={17} />
            <span>{drawing ? 'DRAWING 10 BALLS...' : `PLAY KENO (৳${stake})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
