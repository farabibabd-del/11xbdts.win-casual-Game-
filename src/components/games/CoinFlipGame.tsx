import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Coins, Sparkles } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

export default function CoinFlipGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [side, setSide] = useState<'heads' | 'tails'>('heads');
  const [flipping, setFlipping] = useState(false);
  const [lastResult, setLastResult] = useState<{
    result: 'heads' | 'tails';
    won: boolean;
    payout: number;
  } | null>(null);
  const [streak, setStreak] = useState<Array<'H' | 'T'>>(['H', 'T', 'H', 'H', 'T']);

  const handleFlip = async () => {
    if (flipping) return;
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`বেট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }

    setFlipping(true);
    gameSound.playCoinFlip();
    const ok = await onPlaceWager(stake);
    if (!ok) {
      setFlipping(false);
      toast.error('বেট প্রক্রিয়া করা যায়নি');
      return;
    }

    try {
      const res = await fetch('/api/games/coin-flip/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betAmount: stake, side }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Coin flip error');

      window.setTimeout(async () => {
        setFlipping(false);
        const resultSide: 'heads' | 'tails' = data.result === 'tails' ? 'tails' : 'heads';
        const won = Boolean(data.won);
        const payout = Number(data.payout) || 0;
        setLastResult({ result: resultSide, won, payout });
        setStreak((prev) => [resultSide === 'heads' ? 'H' : 'T', ...prev].slice(0, 14));

        if (won) {
          gameSound.playWin();
          toast.success(`${resultSide.toUpperCase()}! জয় ৳${payout.toFixed(2)}`);
        } else {
          gameSound.playLoss();
        }

        await onSettleRound({
          betAmount: stake,
          payout,
          multiplier: Number(data.multiplier) || 0,
          outcome: won ? 'win' : 'loss',
          summary: `Coin Flip • Picked ${side.toUpperCase()}, Landed ${resultSide.toUpperCase()}`,
        });
      }, 720);
    } catch {
      setFlipping(false);
      toast.error('কয়েন ফ্লিপ করা যায়নি');
    }
  };

  const displayFace = flipping ? side : lastResult?.result || side;

  return (
    <div className="space-y-4">
      <div className="bg-[radial-gradient(circle_at_top,#78350f_0%,#1c1917_60%,#09090b_100%)] border-2 border-amber-400/35 rounded-2xl p-5 sm:p-7 shadow-2xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-black text-amber-300 flex items-center gap-1.5">
            <Coins size={16} /> 50/50 Golden Coin Toss · Pays 1.96x
          </span>
          <div className="flex items-center gap-1">
            {streak.map((s, idx) => (
              <span
                key={idx}
                className={`w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center ${
                  s === 'H' ? 'bg-amber-400 text-black' : 'bg-slate-700 text-white'
                }`}
              >
                {s}
              </span>
            ))}
          </div>
        </div>

        {/* 3D Gold Coin Visual */}
        <div className="flex flex-col items-center justify-center py-4 space-y-3">
          <div
            className={`w-36 h-36 sm:w-40 sm:h-40 rounded-full border-4 flex flex-col items-center justify-center shadow-[0_0_40px_rgba(250,204,21,0.35)] transition-transform duration-500 ${
              flipping ? 'animate-coin-flip' : ''
            } ${
              displayFace === 'heads'
                ? 'bg-gradient-to-br from-yellow-200 via-amber-400 to-amber-700 border-yellow-100 text-amber-950'
                : 'bg-gradient-to-br from-slate-200 via-slate-400 to-slate-700 border-white text-slate-950'
            }`}
          >
            <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full border-2 border-dashed border-current/40 flex flex-col items-center justify-center">
              <span className="text-4xl font-black font-serif leading-none">
                {displayFace === 'heads' ? 'H' : 'T'}
              </span>
              <span className="text-[10px] font-black uppercase tracking-widest mt-1">
                {displayFace}
              </span>
            </div>
          </div>

          {lastResult && !flipping && (
            <div
              className={`text-sm font-black px-4 py-1.5 rounded-xl border ${
                lastResult.won
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                  : 'bg-rose-500/20 border-rose-400/50 text-rose-300'
              }`}
            >
              {lastResult.won
                ? `জয়ী! ${lastResult.result.toUpperCase()} +৳${lastResult.payout.toFixed(2)}`
                : `মিস! ফলাফল ছিল ${lastResult.result.toUpperCase()}`}
            </div>
          )}
        </div>

        {/* Side Selector */}
        <div className="grid grid-cols-2 gap-3 max-w-md mx-auto">
          <button
            type="button"
            disabled={flipping}
            onClick={() => {
              gameSound.playClick();
              setSide('heads');
            }}
            className={`py-3.5 px-4 rounded-xl border-2 font-black text-sm transition cursor-pointer ${
              side === 'heads'
                ? 'bg-amber-400 border-yellow-200 text-black shadow-[0_0_20px_rgba(250,204,21,0.4)]'
                : 'bg-black/50 border-white/15 text-gray-200 hover:border-amber-400/50'
            }`}
          >
            HEADS (1.96x)
          </button>
          <button
            type="button"
            disabled={flipping}
            onClick={() => {
              gameSound.playClick();
              setSide('tails');
            }}
            className={`py-3.5 px-4 rounded-xl border-2 font-black text-sm transition cursor-pointer ${
              side === 'tails'
                ? 'bg-slate-200 border-white text-black shadow-[0_0_20px_rgba(255,255,255,0.3)]'
                : 'bg-black/50 border-white/15 text-gray-200 hover:border-slate-300/50'
            }`}
          >
            TAILS (1.96x)
          </button>
        </div>
      </div>

      {/* Bet Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-8">
          <QuickStakeBar
            stake={stake}
            onChange={setStake}
            min={meta.minBet}
            max={meta.maxBet}
            disabled={flipping}
          />
        </div>
        <div className="md:col-span-4">
          <button
            type="button"
            disabled={flipping}
            onClick={handleFlip}
            className="w-full py-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-base shadow-lg hover:brightness-105 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles size={17} />
            <span>{flipping ? 'FLIPPING...' : `FLIP COIN (৳${stake})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
