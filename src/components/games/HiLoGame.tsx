import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowDown, ArrowUp, DollarSign, Play, SkipForward } from 'lucide-react';
import { GameComponentProps, PlayingCardData, PlayingCardView, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

interface HiLoOptions {
  highLabel: string;
  highMult: number;
  lowLabel: string;
  lowMult: number;
}

export default function HiLoGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [currentCard, setCurrentCard] = useState<PlayingCardData | null>(null);
  const [history, setHistory] = useState<PlayingCardData[]>([]);
  const [multiplier, setMultiplier] = useState<number>(1.0);
  const [streak, setStreak] = useState<number>(0);
  const [skipsLeft, setSkipsLeft] = useState<number>(3);
  const [options, setOptions] = useState<HiLoOptions>({
    highLabel: 'Higher or Same',
    highMult: 1.5,
    lowLabel: 'Lower or Same',
    lowMult: 1.5,
  });
  const [busy, setBusy] = useState(false);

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
      const res = await fetch('/api/games/hilo/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betAmount: stake }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'HiLo error');

      gameSound.playCardDeal();
      setRoundId(data.roundId);
      setCurrentCard(data.currentCard);
      setHistory(data.history || [data.currentCard]);
      setMultiplier(1.0);
      setStreak(0);
      setSkipsLeft(data.skipsLeft ?? 3);
      setOptions(data.options);
      setPhase('playing');
    } catch {
      toast.error('গেম শুরু করা যায়নি');
    } finally {
      setBusy(false);
    }
  };

  const handleGuess = async (choice: 'high' | 'low') => {
    if (!roundId || phase !== 'playing' || busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/games/hilo/guess', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId, choice }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Guess failed');

      gameSound.playCardFlip();
      setCurrentCard(data.nextCard);
      setHistory(data.history || []);

      if (data.status === 'lost') {
        gameSound.playLoss();
        setPhase('ended');
        setRoundId(null);
        await onSettleRound({
          betAmount: stake,
          payout: 0,
          multiplier: 0,
          outcome: 'loss',
          summary: `Hi-Lo Streak (${streak}) • Missed on ${data.nextCard?.label}`,
        });
      } else {
        const nextStreak = data.streak || streak + 1;
        gameSound.playGemFind(nextStreak);
        setStreak(nextStreak);
        setMultiplier(Number(data.multiplier) || 1);
        setOptions(data.options);
      }
    } catch {
      toast.error('প্রেডিকশন প্রক্রিয়া করা যায়নি');
    } finally {
      setBusy(false);
    }
  };

  const handleSkip = async () => {
    if (!roundId || phase !== 'playing' || skipsLeft <= 0 || busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/games/hilo/skip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Skip failed');
      gameSound.playCardDeal();
      setCurrentCard(data.currentCard);
      setHistory(data.history || []);
      setSkipsLeft(data.skipsLeft);
      setOptions(data.options);
    } catch {
      toast.error('স্কিপ করা যায়নি');
    } finally {
      setBusy(false);
    }
  };

  const handleCashout = async () => {
    if (!roundId || phase !== 'playing' || streak === 0 || busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/games/hilo/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cashout failed');
      const payout = Number(data.payout) || 0;
      const mult = Number(data.multiplier) || multiplier;
      setPhase('ended');
      setRoundId(null);
      if (mult >= 3) gameSound.playBigWin();
      else gameSound.playCashout();
      toast.success(`Hi-Lo ক্যাশ আউট ৳${payout.toFixed(2)} (${mult}x)`);
      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: 'win',
        summary: `Hi-Lo ${streak} Card Streak (${mult}x)`,
      });
    } catch {
      toast.error('ক্যাশ আউট করা যায়নি');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="casino-felt border-4 border-[#3d2314] rounded-2xl p-5 sm:p-6 shadow-[inset_0_0_50px_rgba(0,0,0,0.65),0_18px_40px_rgba(0,0,0,0.7)] space-y-5">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-emerald-200 bg-black/40 border border-white/10 px-2.5 py-1 rounded-lg">
            Card Streak: {streak}
          </span>
          <span className="font-mono tabular-nums text-[#FFCC00] text-base font-black bg-black/40 border border-[#FFCC00]/30 px-3 py-0.5 rounded-lg">
            {multiplier.toFixed(2)}x
          </span>
        </div>

        <div className="flex flex-col items-center justify-center py-2">
          <PlayingCardView card={currentCard} hidden={!currentCard} highlight={phase === 'playing'} />
        </div>

        {phase === 'playing' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-xl mx-auto">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleGuess('high')}
              className="py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm flex flex-col items-center cursor-pointer disabled:opacity-40"
            >
              <span className="flex items-center gap-1">
                <ArrowUp size={16} /> {options.highLabel}
              </span>
              <span className="font-mono tabular-nums text-[11px] text-emerald-100 mt-0.5">
                {options.highMult.toFixed(2)}x
              </span>
            </button>

            <button
              type="button"
              disabled={busy || skipsLeft <= 0}
              onClick={handleSkip}
              className="py-3 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-gray-100 font-black text-xs sm:text-sm flex flex-col items-center justify-center cursor-pointer disabled:opacity-40"
            >
              <span className="flex items-center gap-1">
                <SkipForward size={15} /> Skip Card
              </span>
              <span className="text-[11px] text-gray-400 mt-0.5">{skipsLeft} Left</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleGuess('low')}
              className="py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs sm:text-sm flex flex-col items-center cursor-pointer disabled:opacity-40"
            >
              <span className="flex items-center gap-1">
                <ArrowDown size={16} /> {options.lowLabel}
              </span>
              <span className="font-mono tabular-nums text-[11px] text-rose-100 mt-0.5">
                {options.lowMult.toFixed(2)}x
              </span>
            </button>
          </div>
        )}

        {history.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 justify-center">
            {history.map((c, idx) => (
              <div key={`${c.label}-${idx}`} className="opacity-85">
                <PlayingCardView card={c} small />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Controls */}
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
          {phase === 'playing' ? (
            <button
              type="button"
              disabled={streak === 0 || busy}
              onClick={handleCashout}
              className="w-full py-4 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 text-black font-black text-base flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
            >
              <DollarSign size={18} />
              <span className="font-mono tabular-nums">
                {streak === 0
                  ? 'Guess Next Card First'
                  : `CASH OUT ৳${(stake * multiplier).toFixed(2)}`}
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
              <span>DEAL HI-LO CARD (৳{stake})</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
