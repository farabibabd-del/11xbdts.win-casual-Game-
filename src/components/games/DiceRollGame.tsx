import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Dices } from 'lucide-react';
import { AnimatedWinCounter, GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

export default function DiceRollGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [target, setTarget] = useState<number>(50);
  const [direction, setDirection] = useState<'over' | 'under'>('over');
  const [rolling, setRolling] = useState(false);
  const [displayRoll, setDisplayRoll] = useState<number>(50);
  const [recentRolls, setRecentRolls] = useState<Array<{ roll: number; won: boolean }>>([]);
  const [lastResult, setLastResult] = useState<{
    roll: number;
    won: boolean;
    payout: number;
    multiplier: number;
  } | null>(null);

  const animRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (animRef.current) window.clearInterval(animRef.current);
    };
  }, []);

  const winChance = direction === 'over' ? 100 - target : target;
  const multiplier = Math.round((98 / winChance) * 100) / 100;

  const handleRoll = async () => {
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
      toast.error('বেট প্রক্রিয়া করা যায়নি');
      return;
    }

    gameSound.playDiceRoll();
    if (animRef.current) window.clearInterval(animRef.current);
    animRef.current = window.setInterval(() => {
      setDisplayRoll(Math.round(Math.random() * 9999) / 100);
      gameSound.playCountTick();
    }, 65);

    try {
      const res = await fetch('/api/games/dice-roll/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betAmount: stake, target, direction }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dice error');

      window.setTimeout(async () => {
        if (animRef.current) {
          window.clearInterval(animRef.current);
          animRef.current = null;
        }
        setRolling(false);
        const payout = Number(data.payout) || 0;
        const won = Boolean(data.won);
        const finalRoll = Number(data.roll);
        setDisplayRoll(finalRoll);
        setRecentRolls((prev) => [{ roll: finalRoll, won }, ...prev].slice(0, 12));
        setLastResult({
          roll: finalRoll,
          won,
          payout,
          multiplier: Number(data.multiplier) || 0,
        });

        if (won) {
          if (multiplier >= 4) gameSound.playBigWin();
          else gameSound.playCashout();
          toast.success(`রোল ${finalRoll.toFixed(2)}! জয় ৳${payout.toFixed(2)}`);
        } else {
          gameSound.playLoss();
        }

        await onSettleRound({
          betAmount: stake,
          payout,
          multiplier: Number(data.multiplier) || 0,
          outcome: won ? 'win' : 'loss',
          summary: `Dice ${direction.toUpperCase()} ${target} • Rolled ${finalRoll}`,
        });
      }, 480);
    } catch {
      if (animRef.current) {
        window.clearInterval(animRef.current);
        animRef.current = null;
      }
      setRolling(false);
      toast.error('ডাইস রোল করতে সমস্যা হয়েছে');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[radial-gradient(circle_at_top,#1e293b_0%,#090d16_75%)] border-2 border-cyan-500/30 rounded-2xl p-5 sm:p-7 shadow-2xl space-y-5">
        {recentRolls.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {recentRolls.map((r, i) => (
              <span
                key={`${r.roll}-${i}`}
                className={`px-2.5 py-1 rounded-full text-[11px] font-mono tabular-nums font-black shrink-0 border ${
                  r.won
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                    : 'bg-white/5 border-white/10 text-gray-400'
                }`}
              >
                {r.roll.toFixed(2)}
              </span>
            ))}
          </div>
        )}

        {/* Big Digital Odometer Roll Display */}
        <div className="flex flex-col items-center justify-center py-2">
          <div
            className={`text-5xl sm:text-6xl font-black font-mono tabular-nums tracking-tight transition-colors ${
              rolling
                ? 'text-cyan-300'
                : lastResult
                ? lastResult.won
                  ? 'text-emerald-400 drop-shadow-[0_0_20px_rgba(16,185,129,0.45)]'
                  : 'text-rose-400'
                : 'text-white'
            }`}
          >
            {(rolling || lastResult ? displayRoll : target).toFixed(2)}
          </div>
          <div className="text-xs font-bold text-gray-300 mt-1.5 flex items-center gap-1.5">
            {lastResult && !rolling ? (
              lastResult.won ? (
                <span className="text-emerald-300 flex items-center gap-1">
                  জয়ী! +<AnimatedWinCounter value={Math.round(lastResult.payout)} /> ({lastResult.multiplier}x)
                </span>
              ) : (
                <span className="text-rose-300">
                  টার্গেট মিস ({direction === 'over' ? `> ${target}` : `< ${target}`})
                </span>
              )
            ) : (
              `রোল ${direction === 'over' ? `${target}.01 – 99.99` : `0.00 – ${target - 1}.99`} জিততে`
            )}
          </div>
        </div>

        {/* Visual Slider Bar */}
        <div className="space-y-3">
          <div className="relative h-6 rounded-full overflow-hidden bg-slate-900 border border-white/15 shadow-inner">
            {direction === 'under' ? (
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all"
                style={{ width: `${target}%` }}
              />
            ) : (
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-emerald-500 ml-auto transition-all"
                style={{ width: `${100 - target}%` }}
              />
            )}
            {(rolling || lastResult) && (
              <div
                className={`absolute top-0 bottom-0 w-1.5 -translate-x-1/2 rounded-full transition-all duration-75 ${
                  rolling
                    ? 'bg-cyan-200 shadow-[0_0_12px_#67e8f9]'
                    : lastResult?.won
                    ? 'bg-white shadow-[0_0_14px_#10b981]'
                    : 'bg-rose-300 shadow-[0_0_12px_#fb7185]'
                }`}
                style={{ left: `${Math.min(99, Math.max(1, displayRoll))}%` }}
              />
            )}
          </div>

          <input
            type="range"
            min={2}
            max={98}
            disabled={rolling}
            value={target}
            onChange={(e) => {
              setTarget(Number(e.target.value));
              gameSound.playClick();
            }}
            className="w-full accent-[#FFCC00] cursor-pointer"
          />

          <div className="grid grid-cols-3 gap-2.5 text-center bg-black/50 border border-white/10 rounded-xl p-3">
            <div>
              <div className="text-[10px] uppercase text-gray-400 font-bold">Multiplier</div>
              <div className="text-base sm:text-lg font-black font-mono tabular-nums text-[#FFCC00]">
                {multiplier.toFixed(2)}x
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-gray-400 font-bold">Target</div>
              <div className="text-base sm:text-lg font-black font-mono tabular-nums text-white">
                {direction === 'over' ? `>${target}` : `<${target}`}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-gray-400 font-bold">Win Chance</div>
              <div className="text-base sm:text-lg font-black font-mono tabular-nums text-emerald-400">
                {winChance}%
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bet & Roll Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={rolling}
            onClick={() => {
              gameSound.playClick();
              setDirection('under');
            }}
            className={`py-3 rounded-xl font-black text-xs cursor-pointer ${
              direction === 'under' ? 'bg-emerald-500 text-black' : 'bg-white/10 text-gray-200'
            }`}
          >
            Roll Under
          </button>
          <button
            type="button"
            disabled={rolling}
            onClick={() => {
              gameSound.playClick();
              setDirection('over');
            }}
            className={`py-3 rounded-xl font-black text-xs cursor-pointer ${
              direction === 'over' ? 'bg-cyan-500 text-black' : 'bg-white/10 text-gray-200'
            }`}
          >
            Roll Over
          </button>
        </div>

        <div className="md:col-span-6">
          <QuickStakeBar stake={stake} onChange={setStake} min={meta.minBet} max={meta.maxBet} disabled={rolling} />
        </div>

        <div className="md:col-span-3">
          <button
            type="button"
            disabled={rolling}
            onClick={handleRoll}
            className="w-full py-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-base shadow-lg hover:brightness-105 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Dices size={18} />
            <span>{rolling ? 'ROLLING...' : `ROLL (৳${stake})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
