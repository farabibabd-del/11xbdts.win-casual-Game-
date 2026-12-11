import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Flame, Footprints, Sparkles, Trophy } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

type Difficulty = 'easy' | 'medium' | 'hard' | 'hardcore';

function RunnerTokenSvg({ isCricket }: { isCricket: boolean }) {
  if (isCricket) {
    return (
      <svg viewBox="0 0 32 32" className="w-6 h-6 drop-shadow">
        <circle cx="16" cy="16" r="12" fill="#dc2626" stroke="#fef08a" strokeWidth="1.5" />
        <path d="M9 10c4 4 10 8 14 12" stroke="#f8fafc" strokeWidth="1.6" strokeDasharray="2 2" fill="none" />
        <path d="M11 8c4 4 10 8 14 12" stroke="#f8fafc" strokeWidth="1.2" strokeDasharray="2 2" fill="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" className="w-6 h-6 drop-shadow">
      <circle cx="16" cy="17" r="10" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1.5" />
      <path d="M13 6l2-3 2 3 2-2 1 4h-8z" fill="#ef4444" />
      <circle cx="19" cy="14" r="1.5" fill="#0f172a" />
      <path d="M24 15l4 1.5-4 1.5z" fill="#f97316" />
    </svg>
  );
}

function ManholeCapSvg({ isCricket }: { isCricket: boolean }) {
  return (
    <svg viewBox="0 0 36 36" className="w-7 h-7 opacity-80">
      <circle cx="18" cy="18" r="15" fill={isCricket ? '#064e3b' : '#1e293b'} stroke={isCricket ? '#34d399' : '#64748b'} strokeWidth="2" />
      <circle cx="18" cy="18" r="10" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" strokeDasharray="3 2" />
      <line x1="10" y1="18" x2="26" y2="18" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
      <line x1="18" y1="10" x2="18" y2="26" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
    </svg>
  );
}

export default function RoadGame({
  game,
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const isCricket = game.id === 'cricket-road';
  const [stake, setStake] = useState<number>(50);
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');

  const [roundId, setRoundId] = useState<string | null>(null);
  const [lanesPerStep, setLanesPerStep] = useState<number>(4);
  const [multipliers, setMultipliers] = useState<number[]>([]);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [chosenLanes, setChosenLanes] = useState<Record<number, number>>({});
  const [revealedTraps, setRevealedTraps] = useState<Record<number, number[]>>({});
  const [status, setStatus] = useState<'idle' | 'playing' | 'won' | 'busted'>('idle');
  const [lastPayout, setLastPayout] = useState<number>(0);
  const [isBusy, setIsBusy] = useState(false);

  const handleStart = async () => {
    if (isBusy || status === 'playing') return;
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`বেট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }

    setIsBusy(true);
    gameSound.playChip();
    const ok = await onPlaceWager(stake);
    if (!ok) {
      setIsBusy(false);
      toast.error('বেট শুরু করা যায়নি');
      return;
    }

    try {
      const res = await fetch('/api/games/road/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betAmount: stake, difficulty, gameId: game.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');

      setRoundId(data.roundId);
      setLanesPerStep(data.lanesPerStep);
      setMultipliers(data.multipliers);
      setCurrentStep(0);
      setChosenLanes({});
      setRevealedTraps({});
      setLastPayout(0);
      setStatus('playing');
    } catch {
      toast.error('গেম শুরু করতে সমস্যা হয়েছে');
      setStatus('idle');
    } finally {
      setIsBusy(false);
    }
  };

  const handleStep = async (stepIdx: number, laneIdx: number) => {
    if (!roundId || status !== 'playing' || stepIdx !== currentStep || isBusy) return;
    setIsBusy(true);

    try {
      const res = await fetch('/api/games/road/step', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId, laneIndex: laneIdx }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Step failed');

      setChosenLanes((prev) => ({ ...prev, [stepIdx]: laneIdx }));

      if (data.status === 'busted') {
        const allMap: Record<number, number[]> = {};
        (data.allTraps || []).forEach((arr: number[], i: number) => {
          allMap[i] = arr;
        });
        setRevealedTraps(allMap);
        setStatus('busted');
        setRoundId(null);
        gameSound.playExplosion();
        toast.error('ট্র্যাপে পড়েছেন! এই রাউন্ড শেষ');
        await onSettleRound({
          betAmount: stake,
          payout: 0,
          multiplier: 0,
          outcome: 'loss',
          summary: `${difficulty.toUpperCase()} busted at step ${stepIdx + 1}`,
        });
      } else if (data.status === 'completed') {
        const allMap: Record<number, number[]> = {};
        (data.allTraps || []).forEach((arr: number[], i: number) => {
          allMap[i] = arr;
        });
        setRevealedTraps(allMap);
        setStatus('won');
        setLastPayout(data.payout);
        setRoundId(null);
        gameSound.playBigWin();
        toast.success(`সব ধাপ পার! জয় ৳${data.payout.toFixed(2)}`);
        await onSettleRound({
          betAmount: stake,
          payout: data.payout,
          multiplier: data.multiplier,
          outcome: 'win',
          summary: `Completed all 8 steps (${data.multiplier}x)`,
        });
      } else {
        setRevealedTraps((prev) => ({ ...prev, [stepIdx]: data.stepTraps || [] }));
        setCurrentStep(data.nextStep);
        gameSound.playGemFind(stepIdx);
      }
    } catch {
      toast.error('স্টেপ যাচাই ব্যর্থ হয়েছে');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCashout = async () => {
    if (!roundId || status !== 'playing' || currentStep === 0 || isBusy) return;
    setIsBusy(true);
    try {
      const res = await fetch('/api/games/road/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cashout failed');

      const allMap: Record<number, number[]> = {};
      (data.allTraps || []).forEach((arr: number[], i: number) => {
        allMap[i] = arr;
      });
      setRevealedTraps(allMap);
      setStatus('won');
      setLastPayout(data.payout);
      setRoundId(null);
      if (data.multiplier >= 3) gameSound.playBigWin();
      else gameSound.playCashout();
      toast.success(`ক্যাশ আউট সফল! ৳${data.payout.toFixed(2)} (${data.multiplier}x)`);
      await onSettleRound({
        betAmount: stake,
        payout: data.payout,
        multiplier: data.multiplier,
        outcome: 'win',
        summary: `Cashed out at step ${currentStep} (${data.multiplier}x)`,
      });
    } catch {
      toast.error('ক্যাশ আউট ব্যর্থ');
    } finally {
      setIsBusy(false);
    }
  };

  const currentMult = currentStep > 0 && multipliers[currentStep - 1] ? multipliers[currentStep - 1] : 1;

  return (
    <div className="space-y-4">
      {/* Difficulty & Live Multiplier */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-black/45 border border-white/10 rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['easy', 'medium', 'hard', 'hardcore'] as Difficulty[]).map((d) => (
            <button
              key={d}
              type="button"
              disabled={status === 'playing'}
              onClick={() => setDifficulty(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition cursor-pointer disabled:opacity-40 ${
                difficulty === d
                  ? 'bg-[#FFCC00] text-black'
                  : 'bg-white/5 text-gray-300 hover:bg-white/10'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
        <div className="text-xs sm:text-sm font-black font-mono tabular-nums text-[#FFCC00]">
          {status === 'playing'
            ? `Step ${currentStep}/8 · ${currentMult.toFixed(2)}x`
            : status === 'won'
            ? `WON ৳${lastPayout.toFixed(2)}`
            : '8 Lanes · Safe Path'}
        </div>
      </div>

      {/* Asphalt Highway / Cricket Pitch Arena */}
      <div
        className={`relative rounded-2xl border-2 p-3 sm:p-4 space-y-2 overflow-hidden ${
          isCricket
            ? 'bg-[linear-gradient(180deg,#052e16_0%,#064e3b_50%,#022c22_100%)] border-emerald-400/35'
            : 'bg-[linear-gradient(180deg,#18181b_0%,#27272a_50%,#18181b_100%)] border-amber-400/35'
        }`}
      >
        {(multipliers.length > 0 ? multipliers : [1.23, 1.57, 2.01, 2.58, 3.3, 4.22, 5.4, 6.91])
          .map((mult, stepIdx) => ({ mult, stepIdx }))
          .reverse()
          .map(({ mult, stepIdx }) => {
            const isActiveRow = status === 'playing' && stepIdx === currentStep;
            const traps = revealedTraps[stepIdx] || [];
            const chosen = chosenLanes[stepIdx];

            return (
              <div
                key={stepIdx}
                className={`flex items-center gap-2 sm:gap-3 p-2 rounded-xl border transition ${
                  isActiveRow
                    ? 'bg-amber-500/20 border-[#FFCC00] shadow-[0_0_20px_rgba(255,204,0,0.22)]'
                    : 'bg-black/35 border-white/10'
                }`}
              >
                <div className="w-18 sm:w-22 shrink-0 text-xs font-black font-mono tabular-nums text-[#FFCC00]">
                  L{stepIdx + 1} · {mult.toFixed(2)}x
                </div>
                <div
                  className="flex-1 grid gap-2"
                  style={{ gridTemplateColumns: `repeat(${lanesPerStep}, minmax(0, 1fr))` }}
                >
                  {Array.from({ length: lanesPerStep }, (_, laneIdx) => {
                    const isTrap = traps.includes(laneIdx);
                    const isPicked = chosen === laneIdx;
                    const showRunnerHere =
                      isPicked && !isTrap && stepIdx === currentStep - 1 && status === 'playing';
                    return (
                      <button
                        key={laneIdx}
                        type="button"
                        disabled={!isActiveRow || isBusy}
                        onClick={() => handleStep(stepIdx, laneIdx)}
                        className={`h-12 rounded-xl border font-bold text-xs flex items-center justify-center transition relative overflow-hidden ${
                          isPicked && isTrap
                            ? 'bg-gradient-to-b from-red-600 to-rose-900 border-red-300 text-white shadow-[0_0_16px_rgba(239,68,68,0.6)]'
                            : isPicked
                            ? 'bg-gradient-to-b from-emerald-500 to-emerald-800 border-emerald-200 text-white shadow-[0_0_14px_rgba(16,185,129,0.5)]'
                            : isTrap
                            ? 'bg-rose-950/85 border-rose-500/50 text-rose-300'
                            : isActiveRow
                            ? 'bg-white/10 hover:bg-[#FFCC00]/25 border-[#FFCC00]/60 text-white cursor-pointer'
                            : 'bg-black/45 border-white/10 text-gray-500'
                        }`}
                      >
                        {isPicked && isTrap ? (
                          <Flame size={20} className="text-amber-300" />
                        ) : showRunnerHere ? (
                          <RunnerTokenSvg isCricket={isCricket} />
                        ) : isPicked ? (
                          <Trophy size={18} className="text-[#FFCC00]" />
                        ) : isTrap ? (
                          <Flame size={16} />
                        ) : isActiveRow ? (
                          <Footprints size={17} className="text-[#FFCC00]" />
                        ) : (
                          <ManholeCapSvg isCricket={isCricket} />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
      </div>

      {/* Stake & Action */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4">
        <div className="md:col-span-7">
          <QuickStakeBar
            stake={stake}
            onChange={setStake}
            min={meta.minBet}
            max={meta.maxBet}
            disabled={status === 'playing'}
          />
        </div>
        <div className="md:col-span-5 flex items-stretch">
          {status === 'playing' ? (
            <button
              type="button"
              disabled={currentStep === 0 || isBusy}
              onClick={handleCashout}
              className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 text-black font-black text-base shadow-lg disabled:opacity-40 cursor-pointer flex flex-col items-center justify-center"
            >
              <span>CASH OUT</span>
              <span className="text-xs font-mono tabular-nums">
                {currentStep === 0 ? 'Pick Lane #1 First' : `৳${(stake * currentMult).toFixed(2)}`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={handleStart}
              className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-700 text-white font-black text-base shadow-lg hover:brightness-110 cursor-pointer flex items-center justify-center gap-2"
            >
              <Sparkles size={18} />
              <span>{status === 'idle' ? 'START ROAD' : 'PLAY AGAIN'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
