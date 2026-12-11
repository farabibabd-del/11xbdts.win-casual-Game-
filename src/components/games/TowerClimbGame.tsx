import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Building2, DollarSign, Gem, Play, Skull } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

type TowerDiff = 'easy' | 'medium' | 'hard';

const DEFAULT_MULTS: Record<TowerDiff, number[]> = {
  easy: [1.29, 1.72, 2.3, 3.07, 4.09, 5.45, 7.27, 9.69],
  medium: [1.46, 2.18, 3.27, 4.91, 7.37, 11.05, 16.57, 24.86],
  hard: [1.94, 3.88, 7.76, 15.52, 31.04, 62.08, 124.16, 248.32],
};

export default function TowerClimbGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [difficulty, setDifficulty] = useState<TowerDiff>('medium');
  const [roundId, setRoundId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [currentFloor, setCurrentFloor] = useState<number>(0);
  const [multipliers, setMultipliers] = useState<number[]>(DEFAULT_MULTS.medium);
  const [pickedCols, setPickedCols] = useState<Record<number, number>>({});
  const [revealedTraps, setRevealedTraps] = useState<number[][]>([]);
  const [busy, setBusy] = useState(false);

  const cols = difficulty === 'easy' ? 4 : difficulty === 'medium' ? 3 : 2;
  const activeMult = currentFloor > 0 ? multipliers[currentFloor - 1] || 1 : 1;

  const handleDiffChange = (d: TowerDiff) => {
    if (phase === 'playing') return;
    setDifficulty(d);
    setMultipliers(DEFAULT_MULTS[d]);
    setPickedCols({});
    setRevealedTraps([]);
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
      toast.error('বেট শুরু করা যায়নি');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/games/tower/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betAmount: stake, difficulty }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Tower error');
      setRoundId(data.roundId);
      setMultipliers(data.multipliers || DEFAULT_MULTS[difficulty]);
      setCurrentFloor(0);
      setPickedCols({});
      setRevealedTraps([]);
      setPhase('playing');
    } catch {
      toast.error('টাওয়ার শুরু করা যায়নি');
    } finally {
      setBusy(false);
    }
  };

  const handleStep = async (floorIdx: number, colIdx: number) => {
    if (phase !== 'playing' || !roundId || floorIdx !== currentFloor || busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/games/tower/step', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId, colIndex: colIdx }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Step failed');

      setPickedCols((prev) => ({ ...prev, [floorIdx]: colIdx }));

      if (data.status === 'busted') {
        gameSound.playExplosion();
        setRevealedTraps(data.allTraps || []);
        setPhase('ended');
        setRoundId(null);
        await onSettleRound({
          betAmount: stake,
          payout: 0,
          multiplier: 0,
          outcome: 'loss',
          summary: `Tower Climb (${difficulty}) • Hit Trap at Floor ${floorIdx + 1}`,
        });
      } else if (data.status === 'completed') {
        gameSound.playBigWin();
        const mult = Number(data.multiplier) || 1;
        const payout = Number(data.payout) || 0;
        setCurrentFloor(8);
        setRevealedTraps(data.allTraps || []);
        setPhase('ended');
        setRoundId(null);
        toast.success(`টাওয়ার টপ! +৳${payout.toFixed(2)}`);
        await onSettleRound({
          betAmount: stake,
          payout,
          multiplier: mult,
          outcome: 'win',
          summary: `Tower Climb Reached Top Floor 8 (${mult}x)`,
        });
      } else {
        gameSound.playGemFind(floorIdx);
        setCurrentFloor(Number(data.nextFloor));
      }
    } catch {
      toast.error('ধাপ প্রক্রিয়া করা যায়নি');
    } finally {
      setBusy(false);
    }
  };

  const handleCashout = async () => {
    if (phase !== 'playing' || !roundId || currentFloor === 0 || busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/games/tower/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cashout error');
      const mult = Number(data.multiplier) || activeMult;
      const payout = Number(data.payout) || 0;
      setRevealedTraps(data.allTraps || []);
      setPhase('ended');
      setRoundId(null);
      if (mult >= 3) gameSound.playBigWin();
      else gameSound.playCashout();
      toast.success(`টাওয়ার ক্যাশ আউট ৳${payout.toFixed(2)} (${mult}x)`);
      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: 'win',
        summary: `Tower Climb Floor ${currentFloor} Cashed Out (${mult}x)`,
      });
    } catch {
      toast.error('ক্যাশ আউট করা যায়নি');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* 8-Floor Vertical Tower (Rendered Top-to-Bottom: Floor 8 at top, Floor 1 at bottom) */}
        <div className="lg:col-span-7 bg-[radial-gradient(circle_at_top,#2e1065_0%,#0f172a_65%,#05070c_100%)] border-2 border-violet-500/35 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-2">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-black text-violet-300 flex items-center gap-1.5">
              <Building2 size={16} /> 8-Floor Treasure Tower ({difficulty.toUpperCase()})
            </span>
            <span className="font-mono tabular-nums font-black text-[#FFCC00]">
              Floor {currentFloor}/8 · {activeMult.toFixed(2)}x
            </span>
          </div>

          <div className="space-y-1.5 max-w-[440px] mx-auto">
            {Array.from({ length: 8 }, (_, rev) => 7 - rev).map((fIdx) => {
              const isCurrent = phase === 'playing' && currentFloor === fIdx;
              const isCleared = pickedCols[fIdx] !== undefined && !(revealedTraps[fIdx] || []).includes(pickedCols[fIdx]);
              const floorTrapList = revealedTraps[fIdx] || [];
              const mult = multipliers[fIdx] || 1;

              return (
                <div
                  key={fIdx}
                  className={`flex items-center gap-2 p-1.5 rounded-xl border transition ${
                    isCurrent
                      ? 'bg-violet-500/20 border-[#FFCC00] shadow-[0_0_16px_rgba(255,204,0,0.2)]'
                      : isCleared
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : 'bg-black/45 border-white/10'
                  }`}
                >
                  <div className="w-16 text-right pr-1 font-mono tabular-nums text-[11px] font-black text-amber-300 shrink-0">
                    {mult.toFixed(2)}x
                  </div>
                  <div className="flex-1 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                    {Array.from({ length: cols }, (_, cIdx) => {
                      const wasPicked = pickedCols[fIdx] === cIdx;
                      const isTrap = floorTrapList.includes(cIdx);
                      return (
                        <button
                          key={cIdx}
                          type="button"
                          disabled={!isCurrent || busy}
                          onClick={() => handleStep(fIdx, cIdx)}
                          className={`h-9 rounded-lg border flex items-center justify-center transition shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_3px_0_rgba(0,0,0,0.55)] ${
                            wasPicked && isTrap
                              ? 'bg-rose-600/35 border-rose-400 text-rose-200'
                              : wasPicked
                              ? 'bg-emerald-500/30 border-emerald-400 text-emerald-200'
                              : isTrap && phase === 'ended'
                              ? 'bg-rose-950/60 border-rose-500/40 text-rose-400'
                              : isCurrent
                              ? 'bg-slate-800 hover:bg-violet-700/60 border-white/25 hover:border-[#FFCC00] cursor-pointer active:translate-y-0.5'
                              : 'bg-slate-900/75 border-white/10 opacity-70'
                          }`}
                        >
                          {wasPicked && isTrap ? (
                            <Skull size={16} />
                          ) : wasPicked ? (
                            <Gem size={16} />
                          ) : isTrap && phase === 'ended' ? (
                            <Skull size={14} className="opacity-70" />
                          ) : (
                            <span className="text-[10px] font-bold text-gray-500">F{fIdx + 1}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Control Panel */}
        <div className="lg:col-span-5 bg-black/45 border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
          <div>
            <div className="text-xs font-bold text-gray-300 mb-1.5">Tower Mode</div>
            <div className="grid grid-cols-3 gap-2">
              {(['easy', 'medium', 'hard'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={phase === 'playing'}
                  onClick={() => handleDiffChange(d)}
                  className={`py-2.5 rounded-xl text-xs font-black capitalize cursor-pointer disabled:opacity-40 ${
                    difficulty === d ? 'bg-violet-500 text-white' : 'bg-white/10 text-gray-300'
                  }`}
                >
                  {d} ({d === 'easy' ? '4 Doors' : d === 'medium' ? '3 Doors' : '2 Doors'})
                </button>
              ))}
            </div>
          </div>

          <QuickStakeBar
            stake={stake}
            onChange={setStake}
            min={meta.minBet}
            max={meta.maxBet}
            disabled={phase === 'playing'}
          />

          {phase === 'playing' ? (
            <button
              type="button"
              disabled={currentFloor === 0 || busy}
              onClick={handleCashout}
              className="w-full py-4 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 text-black font-black text-base flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
            >
              <DollarSign size={18} />
              <span className="font-mono tabular-nums">
                {currentFloor === 0
                  ? 'Pick a Door on Floor 1'
                  : `CASH OUT ৳${(stake * activeMult).toFixed(2)} (${activeMult.toFixed(2)}x)`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={handleStart}
              className="w-full py-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-base flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play size={18} />
              <span>START CLIMB (৳{stake})</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
