import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Check, Flag, TrendingUp } from 'lucide-react';
import {
  ChipStackBadge,
  GameComponentProps,
  PlayingCardData,
  PlayingCardView,
  QuickStakeBar,
} from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';
import {
  MultiplayerTableStrip,
  pickDisplayFallbackName,
  useMultiplayerRoom,
} from '../../hooks/useMultiplayerRoom';

export default function TexasHoldemGame({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [seatCount, setSeatCount] = useState<2 | 4>(4);
  const { room, mySeatIndex, connected, opponentSeat } = useMultiplayerRoom({
    gameId: game.id,
    mode,
    seatCount,
  });
  const [stake, setStake] = useState<number>(50);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'settled'>('idle');
  const [stage, setStage] = useState<string>('preflop');
  const [playerCards, setPlayerCards] = useState<PlayingCardData[]>([]);
  const [dealerCards, setDealerCards] = useState<PlayingCardData[]>([]);
  const [community, setCommunity] = useState<PlayingCardData[]>([]);
  const [totalStake, setTotalStake] = useState<number>(0);
  const [handHint, setHandHint] = useState<string>('');
  const [resultSummary, setResultSummary] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleDeal = async () => {
    if (busy) return;
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`অ্যান্টি ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }
    gameSound.playChip();
    const ok = await onPlaceWager(stake);
    if (!ok) {
      toast.error('অ্যান্টি প্লেস করা যায়নি');
      return;
    }

    setBusy(true);
    setResultSummary(null);
    setDealerCards([]);
    try {
      const res = await fetch('/api/games/holdem/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betAmount: stake }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Deal failed');
      gameSound.playCardDeal();
      setRoundId(data.roundId);
      setStage(data.stage);
      setPlayerCards(data.playerCards || []);
      setCommunity(data.revealedCommunity || []);
      setTotalStake(Number(data.totalStake) || stake);
      setHandHint(data.handHint || '');
      setPhase('playing');
    } catch {
      toast.error('পোকার ডিল করা যায়নি');
    } finally {
      setBusy(false);
    }
  };

  const handleAction = async (action: 'check' | 'raise' | 'fold') => {
    if (!roundId || phase !== 'playing' || busy) return;
    if (action === 'raise') {
      if (availableBalance < stake) {
        toast.error('রেইজ করার জন্য পর্যাপ্ত ব্যালেন্স নেই');
        return;
      }
      gameSound.playChip();
      const ok = await onPlaceWager(stake);
      if (!ok) {
        toast.error('রেইজ করা যায়নি');
        return;
      }
    }

    setBusy(true);
    try {
      const res = await fetch('/api/games/holdem/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action error');

      gameSound.playCardFlip();
      setTotalStake(Number(data.totalStake) || totalStake);
      setCommunity(data.revealedCommunity || []);

      if (data.status === 'settled') {
        setDealerCards(data.dealerCards || []);
        setStage('showdown');
        setPhase('settled');
        setRoundId(null);

        const payout = Number(data.payout) || 0;
        const mult = Number(data.multiplier) || 0;
        const outcome = (data.outcome || 'loss') as 'win' | 'loss' | 'push';
        const used = Number(data.totalStake) || totalStake;

        if (outcome === 'win') {
          if (mult >= 2.4) gameSound.playBigWin();
          else gameSound.playWin();
          const msg = `${data.playerHandName} জিতেছে! +৳${payout.toFixed(2)}`;
          setResultSummary(`${msg} (Dealer: ${data.dealerHandName})`);
          toast.success(msg);
        } else if (outcome === 'push') {
          gameSound.playClick();
          setResultSummary(`Split Pot (${data.playerHandName}) · ৳${payout.toFixed(2)}`);
        } else {
          gameSound.playLoss();
          setResultSummary(
            data.folded
              ? `Folded • Dealer had ${data.dealerHandName}`
              : `Dealer Wins (${data.dealerHandName} beats ${data.playerHandName})`
          );
        }

        await onSettleRound({
          betAmount: used,
          payout,
          multiplier: mult,
          outcome,
          summary: `Hold'em • ${data.playerHandName} vs ${data.dealerHandName}`,
        });
      } else {
        setStage(data.stage);
        setHandHint(data.handHint || '');
      }
    } catch {
      toast.error('অ্যাকশন ব্যর্থ হয়েছে');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <MultiplayerTableStrip
        room={room}
        mySeatIndex={mySeatIndex}
        connected={connected}
        seatCount={seatCount}
        onSeatCountChange={setSeatCount}
        lockSeatCount={phase === 'playing' || busy}
      />
      <div className="casino-felt border-4 border-[#5a3216] rounded-[36px] p-4 sm:p-6 shadow-[inset_0_0_55px_rgba(0,0,0,0.85),0_12px_30px_rgba(0,0,0,0.75)] space-y-5">
        <div className="flex items-center justify-between text-xs font-bold border-b border-amber-300/20 pb-2">
          <span className="uppercase tracking-wider text-emerald-300">
            Texas Hold&apos;em ({seatCount}P) · {stage}
          </span>
          <div className="flex items-center gap-2">
            <ChipStackBadge amount={totalStake || stake} size="sm" />
            <span className="font-mono tabular-nums text-[#FFCC00] font-black">
              POT: ৳{totalStake || stake}
            </span>
          </div>
        </div>

        {/* Opponent Hole Cards + Dealer Button */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase text-gray-300">
            <span>{opponentSeat?.name || pickDisplayFallbackName(1)}</span>
            <span className="w-5 h-5 rounded-full bg-white text-black font-black text-[10px] flex items-center justify-center border border-slate-400 shadow">
              D
            </span>
          </div>
          <div className="flex items-center gap-2">
            {dealerCards.length === 2 ? (
              dealerCards.map((c, i) => (
                <PlayingCardView key={`${c.label}-${i}`} card={c} dealDelayMs={i * 90} small />
              ))
            ) : (
              <>
                <PlayingCardView hidden small />
                <PlayingCardView hidden small />
              </>
            )}
          </div>
        </div>

        {/* 5 Community Board Cards */}
        <div className="bg-black/40 border border-amber-400/25 rounded-2xl p-3 flex items-center justify-center gap-1.5 sm:gap-2.5 flex-wrap">
          {Array.from({ length: 5 }, (_, idx) => {
            const c = community[idx];
            return c ? (
              <PlayingCardView key={`${c.label}-${idx}`} card={c} dealDelayMs={idx * 75} small />
            ) : (
              <div
                key={idx}
                className="w-12 h-[68px] rounded-xl border-2 border-dashed border-white/15 bg-black/25 flex items-center justify-center text-[10px] font-bold text-white/25"
              >
                {idx < 3 ? 'FLOP' : idx === 3 ? 'TURN' : 'RIV'}
              </div>
            );
          })}
        </div>

        {resultSummary ? (
          <div className="text-center text-xs sm:text-sm font-black text-[#FFCC00] bg-black/70 border border-[#FFCC00]/50 rounded-xl py-2 px-3">
            {resultSummary}
          </div>
        ) : (
          handHint && (
            <div className="text-center text-xs font-black text-emerald-300">
              Hand Strength: <span className="text-[#FFCC00]">{handHint}</span>
            </div>
          )
        )}

        {/* Player Hole Cards */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-2.5">
            {playerCards.length === 2 ? (
              playerCards.map((c, i) => (
                <PlayingCardView
                  key={`${c.label}-${i}`}
                  card={c}
                  dealDelayMs={i * 100}
                  highlight={phase === 'playing'}
                />
              ))
            ) : (
              <>
                <PlayingCardView hidden />
                <PlayingCardView hidden />
              </>
            )}
          </div>
          <div className="text-xs font-black uppercase text-white">Your Pocket Cards</div>
        </div>

        {phase === 'playing' && (
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleAction('fold')}
              className="px-5 py-3 rounded-xl bg-rose-700 hover:bg-rose-600 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Flag size={15} /> FOLD
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleAction('check')}
              className="px-6 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Check size={16} /> CHECK / NEXT
            </button>
            <button
              type="button"
              disabled={busy || availableBalance < stake}
              onClick={() => handleAction('raise')}
              className="px-6 py-3 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <TrendingUp size={16} /> RAISE +৳{stake}
            </button>
          </div>
        )}
      </div>

      {/* Ante Controls */}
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
            disabled={phase === 'playing' || busy}
            onClick={handleDeal}
            className="w-full py-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-base shadow-lg hover:brightness-105 disabled:opacity-40 cursor-pointer"
          >
            {phase === 'playing' ? 'HAND LIVE' : `DEAL HOLD'EM (৳${stake})`}
          </button>
        </div>
      </div>
    </div>
  );
}
