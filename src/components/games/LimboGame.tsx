import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Rocket } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

export default function LimboGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [targetMult, setTargetMult] = useState<number>(2.0);
  const [rolling, setRolling] = useState(false);
  const [displayRoll, setDisplayRoll] = useState<number | null>(null);
  const [lastResult, setLastResult] = useState<{
    rolledMultiplier: number;
    won: boolean;
    payout: number;
  } | null>(null);
  const [history, setHistory] = useState<number[]>([2.45, 1.18, 6.82, 1.74, 3.12, 14.5]);

  const winChance = Math.min(95, Math.round((97.5 / Math.max(1.05, targetMult)) * 100) / 100);

  const handlePlay = async () => {
    if (rolling) return;
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`বেট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }

    setRolling(true);
    gameSound.playChip();
    const ok = await onPlaceWager(stake);
    if (!ok) {
      setRolling(false);
      toast.error('বেট শুরু করা যায়নি');
      return;
    }

    try {
      const res = await fetch('/api/games/limbo/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betAmount: stake, targetMultiplier: targetMult }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Limbo error');

      const rolled = Number(data.rolledMultiplier) || 1;
      const won = Boolean(data.won);
      const payout = Number(data.payout) || 0;

      // Smooth rolling odometer sweep to target result
      const steps = 8;
      for (let s = 1; s <= steps; s++) {
        await new Promise((r) => window.setTimeout(r, 42));
        const val = 1 + ((rolled - 1) * s) / steps;
        setDisplayRoll(val);
        gameSound.playCountTick();
      }

      setRolling(false);
      setDisplayRoll(null);
      setLastResult({ rolledMultiplier: rolled, won, payout });
      setHistory((prev) => [rolled, ...prev].slice(0, 10));

      if (won) {
        if (targetMult >= 5) gameSound.playBigWin();
        else gameSound.playCashout();
        toast.success(`Limbo ${rolled.toFixed(2)}x! জয় ৳${payout.toFixed(2)}`);
      } else {
        gameSound.playLoss();
      }

      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: Number(data.multiplier) || 0,
        outcome: won ? 'win' : 'loss',
        summary: `Limbo Target ${targetMult.toFixed(2)}x • Rolled ${rolled.toFixed(2)}x`,
      });
    } catch {
      setRolling(false);
      setDisplayRoll(null);
      toast.error('লিম্বো রাউন্ড ব্যর্থ হয়েছে');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[radial-gradient(circle_at_top,#164e63_0%,#0f172a_65%,#05070c_100%)] border-2 border-cyan-400/35 rounded-2xl p-5 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {history.map((h, i) => (
            <span
              key={i}
              className={`px-2.5 py-1 rounded-lg font-mono tabular-nums text-xs font-black shrink-0 ${
                h >= 5
                  ? 'bg-amber-400 text-black'
                  : h >= 2
                  ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                  : 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
              }`}
            >
              {h.toFixed(2)}x
            </span>
          ))}
        </div>

        {/* Giant Multiplier Display */}
        <div className="py-5 flex flex-col items-center justify-center text-center">
          <div
            className={`text-5xl sm:text-7xl font-black font-mono tabular-nums tracking-tight ${
              rolling
                ? 'text-cyan-300'
                : lastResult
                ? lastResult.won
                  ? 'text-emerald-400'
                  : 'text-rose-400'
                : 'text-white'
            }`}
          >
            {rolling && displayRoll !== null
              ? `${displayRoll.toFixed(2)}x`
              : lastResult
              ? `${lastResult.rolledMultiplier.toFixed(2)}x`
              : `${targetMult.toFixed(2)}x`}
          </div>
          <div className="text-xs font-bold text-gray-300 mt-2">
            {lastResult && !rolling
              ? lastResult.won
                ? `টার্গেট ${targetMult.toFixed(2)}x হিট! জয় ৳${lastResult.payout.toFixed(2)}`
                : `টার্গেট ${targetMult.toFixed(2)}x এর নিচে নেমেছে`
              : `রোল ${targetMult.toFixed(2)}x বা তার বেশি হলে জয়ী`}
          </div>
        </div>

        {/* Target Multiplier & Presets */}
        <div className="max-w-lg mx-auto space-y-3 bg-black/45 border border-white/10 rounded-xl p-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-400 mb-1">
                Target Multiplier (1.05x – 1000x)
              </label>
              <input
                type="number"
                step="0.05"
                min={1.05}
                max={1000}
                disabled={rolling}
                value={targetMult}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) setTargetMult(Math.max(1.05, Math.min(1000, v)));
                }}
                className="w-full px-3 py-2 rounded-xl bg-black/75 border border-white/20 text-[#FFCC00] font-black font-mono tabular-nums text-base focus:outline-none focus:border-[#FFCC00]"
              />
            </div>
            <div>
              <div className="text-[11px] font-bold text-gray-400 mb-1">Win Chance</div>
              <div className="px-3 py-2 rounded-xl bg-black/55 border border-white/10 text-emerald-400 font-black font-mono tabular-nums text-base">
                {winChance.toFixed(2)}%
              </div>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {[1.5, 2, 5, 10, 50].map((m) => (
              <button
                key={m}
                type="button"
                disabled={rolling}
                onClick={() => setTargetMult(m)}
                className={`py-1.5 rounded-lg text-xs font-black font-mono cursor-pointer ${
                  targetMult === m ? 'bg-cyan-500 text-black' : 'bg-white/10 text-gray-200'
                }`}
              >
                {m}x
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-8">
          <QuickStakeBar
            stake={stake}
            onChange={setStake}
            min={meta.minBet}
            max={meta.maxBet}
            disabled={rolling}
          />
        </div>
        <div className="md:col-span-4">
          <button
            type="button"
            disabled={rolling}
            onClick={handlePlay}
            className="w-full py-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-base shadow-lg hover:brightness-105 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Rocket size={17} />
            <span>{rolling ? 'CALCULATING...' : `BET LIMBO (৳${stake})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
