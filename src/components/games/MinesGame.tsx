import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Bomb, Diamond, DollarSign, Play, ShieldAlert } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

type TileState = 'hidden' | 'gem' | 'mine';

export default function MinesGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [minesCount, setMinesCount] = useState<number>(3);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [tiles, setTiles] = useState<TileState[]>(Array(25).fill('hidden'));
  const [revealedCount, setRevealedCount] = useState(0);
  const [currentMult, setCurrentMult] = useState(1);
  const [nextMult, setNextMult] = useState(1.1);
  const [loadingTile, setLoadingTile] = useState<number | null>(null);
  const [lastOutcome, setLastOutcome] = useState<string | null>(null);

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

    try {
      const res = await fetch('/api/games/mines/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betAmount: stake, minesCount }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');

      setRoundId(data.roundId);
      setTiles(Array(25).fill('hidden'));
      setRevealedCount(0);
      setCurrentMult(1);
      setNextMult(Number(data.nextMultiplier) || 1.1);
      setLastOutcome(null);
      setPhase('playing');
    } catch {
      toast.error('গেম শুরু করতে সমস্যা হয়েছে');
    }
  };

  const handleTileClick = async (idx: number) => {
    if (phase !== 'playing' || !roundId || tiles[idx] !== 'hidden' || loadingTile !== null) return;
    setLoadingTile(idx);
    try {
      const res = await fetch('/api/games/mines/reveal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId, tileIndex: idx }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reveal error');

      if (data.status === 'busted') {
        gameSound.playExplosion();
        const mineSet = new Set<number>(data.mines || []);
        setTiles((prev) =>
          prev.map((t, i) => (mineSet.has(i) ? 'mine' : t === 'gem' ? 'gem' : 'hidden'))
        );
        setPhase('ended');
        setRoundId(null);
        setLastOutcome(`বম্বে হিট! ${minesCount} Mines বোর্ড শেষ`);
        await onSettleRound({
          betAmount: stake,
          payout: 0,
          multiplier: 0,
          outcome: 'loss',
          summary: `Mines (${minesCount} bombs) • Hit Bomb on pick #${revealedCount + 1}`,
        });
      } else if (data.status === 'completed') {
        gameSound.playBigWin();
        const mineSet = new Set<number>(data.mines || []);
        setTiles(
          Array.from({ length: 25 }, (_, i) => (mineSet.has(i) ? 'mine' : 'gem'))
        );
        const mult = Number(data.multiplier) || 1;
        const payout = Number(data.payout) || 0;
        setCurrentMult(mult);
        setRevealedCount(25 - minesCount);
        setPhase('ended');
        setRoundId(null);
        setLastOutcome(`সম্পূর্ণ গ্রিড ক্লিয়ার! জয় ৳${payout.toFixed(2)} (${mult}x)`);
        toast.success(`গ্রিড ক্লিয়ার! +৳${payout.toFixed(2)}`);
        await onSettleRound({
          betAmount: stake,
          payout,
          multiplier: mult,
          outcome: 'win',
          summary: `Mines Cleared All Gems (${mult}x)`,
        });
      } else {
        gameSound.playGemFind(revealedCount);
        setTiles((prev) => prev.map((t, i) => (i === idx ? 'gem' : t)));
        setRevealedCount((c) => c + 1);
        setCurrentMult(Number(data.multiplier) || 1);
        setNextMult(Number(data.nextMultiplier) || 1.2);
      }
    } catch {
      toast.error('টাইল ওপেন করতে সমস্যা হয়েছে');
    } finally {
      setLoadingTile(null);
    }
  };

  const handleCashout = async () => {
    if (phase !== 'playing' || !roundId || revealedCount === 0) return;
    try {
      const res = await fetch('/api/games/mines/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cashout error');

      const mineSet = new Set<number>(data.mines || []);
      setTiles((prev) => prev.map((t, i) => (mineSet.has(i) ? 'mine' : t)));
      const mult = Number(data.multiplier) || currentMult;
      const payout = Number(data.payout) || 0;
      setPhase('ended');
      setRoundId(null);
      gameSound.playCashout();
      if (mult >= 3) gameSound.playBigWin();
      setLastOutcome(`ক্যাশ আউট সফল: ৳${payout.toFixed(2)} (${mult}x)`);
      toast.success(`ক্যাশ আউট ৳${payout.toFixed(2)} (${mult}x)`);
      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: 'win',
        summary: `Mines ${revealedCount} Gems Cashed Out (${mult}x)`,
      });
    } catch {
      toast.error('ক্যাশ আউট করা যায়নি');
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* 5x5 Diamond Board */}
        <div className="lg:col-span-7 bg-[radial-gradient(circle_at_top,#0f2922_0%,#091318_60%,#05080b_100%)] border-2 border-emerald-500/35 rounded-2xl p-4 sm:p-6 shadow-2xl">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Diamond size={18} className="text-emerald-400" />
              <span className="text-sm font-black text-white">5x5 Diamond Vault</span>
            </div>
            <div className="flex items-center gap-3 font-mono tabular-nums text-xs">
              <span className="text-emerald-300 font-bold">Gems: {revealedCount}/{25 - minesCount}</span>
              <span className="text-amber-300 font-black">
                {phase === 'playing' && revealedCount > 0 ? `${currentMult.toFixed(2)}x` : `Next ${nextMult.toFixed(2)}x`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2 sm:gap-2.5 max-w-[400px] mx-auto">
            {tiles.map((t, idx) => (
              <button
                key={idx}
                type="button"
                disabled={phase !== 'playing' || t !== 'hidden' || loadingTile !== null}
                onClick={() => handleTileClick(idx)}
                className={`aspect-square rounded-xl border-2 flex items-center justify-center transition-all duration-200 ${
                  t === 'gem'
                    ? 'bg-emerald-500/20 border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.4)] scale-[0.98]'
                    : t === 'mine'
                    ? 'bg-rose-600/25 border-rose-500 shadow-[0_0_20px_rgba(244,63,94,0.45)]'
                    : phase === 'playing'
                    ? 'bg-slate-800/90 hover:bg-slate-700/90 border-white/15 hover:border-[#FFCC00] shadow-[inset_0_-4px_0_rgba(0,0,0,0.45)] cursor-pointer active:translate-y-0.5'
                    : 'bg-slate-900/80 border-white/10 opacity-75'
                }`}
              >
                {t === 'gem' ? (
                  <Diamond size={26} className="text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.9)]" fill="currentColor" />
                ) : t === 'mine' ? (
                  <Bomb size={26} className="text-rose-400 drop-shadow-[0_0_8px_rgba(251,113,133,0.9)]" />
                ) : (
                  <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                )}
              </button>
            ))}
          </div>

          {lastOutcome && (
            <div className="mt-4 text-center text-xs sm:text-sm font-black text-[#FFCC00] bg-black/55 border border-[#FFCC00]/30 rounded-xl py-2 px-3">
              {lastOutcome}
            </div>
          )}
        </div>

        {/* Control Panel */}
        <div className="lg:col-span-5 bg-black/45 border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-gray-300">
              <span className="flex items-center gap-1.5">
                <ShieldAlert size={14} className="text-rose-400" /> Mines (Bombs)
              </span>
              <span className="font-mono tabular-nums text-[#FFCC00] font-black">{minesCount} Mines</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {[1, 3, 5, 8, 10, 12].slice(0, 4).map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={phase === 'playing'}
                  onClick={() => setMinesCount(m)}
                  className={`py-2 rounded-xl text-xs font-black font-mono transition cursor-pointer disabled:opacity-40 ${
                    minesCount === m
                      ? 'bg-rose-500 text-white'
                      : 'bg-white/10 text-gray-300 hover:bg-white/15'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={1}
              max={12}
              disabled={phase === 'playing'}
              value={minesCount}
              onChange={(e) => setMinesCount(Number(e.target.value))}
              className="w-full accent-[#FFCC00] cursor-pointer disabled:opacity-40"
            />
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
              disabled={revealedCount === 0}
              onClick={handleCashout}
              className="w-full py-4 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 text-black font-black text-base shadow-[0_6px_22px_rgba(16,185,129,0.4)] hover:brightness-105 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
            >
              <DollarSign size={18} />
              <span className="font-mono tabular-nums">
                {revealedCount === 0
                  ? 'Pick a Safe Gem First'
                  : `CASH OUT ৳${(stake * currentMult).toFixed(2)} (${currentMult.toFixed(2)}x)`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStart}
              className="w-full py-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-base shadow-[0_6px_22px_rgba(255,204,0,0.35)] hover:brightness-105 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play size={18} />
              <span>START MINES ROUND (৳{stake})</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
