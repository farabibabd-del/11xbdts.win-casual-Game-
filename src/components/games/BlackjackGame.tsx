import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Hand, Plus, ShieldCheck, Zap } from 'lucide-react';
import {
  ChipStackBadge,
  GameComponentProps,
  PlayingCardData,
  PlayingCardView,
  QuickStakeBar,
} from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

export default function BlackjackGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'settled'>('idle');
  const [playerHand, setPlayerHand] = useState<PlayingCardData[]>([]);
  const [dealerHand, setDealerHand] = useState<PlayingCardData[]>([]);
  const [playerTotal, setPlayerTotal] = useState<number>(0);
  const [dealerTotal, setDealerTotal] = useState<number>(0);
  const [totalBet, setTotalBet] = useState<number>(0);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const settleResponse = async (data: any) => {
    setPlayerHand(data.playerHand || []);
    setPlayerTotal(Number(data.playerTotal) || 0);

    // Reveal Dealer cards sequentially if Dealer drew cards on stand
    const finalDealerCards: PlayingCardData[] = data.dealerHand || [];
    if (finalDealerCards.length > 1) {
      setDealerHand(finalDealerCards.slice(0, 1));
      for (let i = 1; i < finalDealerCards.length; i++) {
        await new Promise((r) => window.setTimeout(r, 250));
        setDealerHand(finalDealerCards.slice(0, i + 1));
        gameSound.playCardFlip();
      }
    } else {
      setDealerHand(finalDealerCards);
    }

    setDealerTotal(Number(data.dealerTotal) || 0);
    setPhase('settled');
    setRoundId(null);

    const payout = Number(data.payout) || 0;
    const betUsed = Number(data.totalBet) || stake;
    const mult = Number(data.multiplier) || 0;
    const outcome = (data.outcome || 'loss') as 'win' | 'loss' | 'push';

    if (outcome === 'win') {
      if (data.isBlackjack) gameSound.playBigWin();
      else gameSound.playWin();
      const label = data.isBlackjack ? 'BLACKJACK 3:2!' : `জয়ী ৳${payout.toFixed(2)}`;
      setStatusBanner(`${label} (${data.playerTotal} vs ${data.dealerTotal})`);
      toast.success(label);
    } else if (outcome === 'push') {
      gameSound.playClick();
      setStatusBanner(`Push (Tie at ${data.playerTotal}) · ৳${payout.toFixed(2)} ফেরত`);
    } else {
      gameSound.playLoss();
      setStatusBanner(
        data.reason
          ? `${data.reason} (${data.playerTotal})`
          : `ডিলার জয়ী (${data.dealerTotal} vs ${data.playerTotal})`
      );
    }

    await onSettleRound({
      betAmount: betUsed,
      payout,
      multiplier: mult,
      outcome,
      summary: `Blackjack 21 • Player ${data.playerTotal} vs Dealer ${data.dealerTotal}`,
    });
  };

  const handleDeal = async () => {
    if (busy) return;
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
      toast.error('বেট প্রক্রিয়া করা যায়নি');
      return;
    }

    setBusy(true);
    setStatusBanner(null);
    try {
      const res = await fetch('/api/games/blackjack/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betAmount: stake }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Deal error');

      gameSound.playCardDeal();
      setTotalBet(Number(data.totalBet) || stake);

      if (data.status === 'settled') {
        await settleResponse(data);
      } else {
        setRoundId(data.roundId);
        setPlayerHand(data.playerHand || []);
        setDealerHand(data.dealerVisible || []);
        setPlayerTotal(Number(data.playerTotal) || 0);
        setDealerTotal(Number(data.dealerVisibleTotal) || 0);
        setPhase('playing');
      }
    } catch {
      toast.error('কার্ড ডিল করা যায়নি');
    } finally {
      setBusy(false);
    }
  };

  const handleAction = async (action: 'hit' | 'stand' | 'double') => {
    if (!roundId || phase !== 'playing' || busy) return;
    if (action === 'double') {
      if (playerHand.length !== 2) return;
      if (availableBalance < stake) {
        toast.error('ডাবল করার জন্য পর্যাপ্ত ব্যালেন্স নেই');
        return;
      }
      gameSound.playChip();
      const extraOk = await onPlaceWager(stake);
      if (!extraOk) {
        toast.error('ডাবল বেট করা যায়নি');
        return;
      }
    }

    setBusy(true);
    try {
      const res = await fetch('/api/games/blackjack/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed');

      gameSound.playCardDeal();
      setTotalBet(Number(data.totalBet) || totalBet);
      if (data.status === 'settled') {
        await settleResponse(data);
      } else {
        setPlayerHand(data.playerHand || []);
        setDealerHand(data.dealerVisible || []);
        setPlayerTotal(Number(data.playerTotal) || 0);
        setDealerTotal(Number(data.dealerVisibleTotal) || 0);
      }
    } catch {
      toast.error('অ্যাকশন সম্পন্ন হয়নি');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="casino-felt border-4 border-[#4d2f18] rounded-2xl p-4 sm:p-6 shadow-[inset_0_0_55px_rgba(0,0,0,0.82)] space-y-5">
        <div className="flex items-center justify-between text-xs font-bold text-amber-200/90 border-b border-amber-300/20 pb-2">
          <span className="flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-[#FFCC00]" /> BLACKJACK PAYS 3 TO 2 · DEALER STANDS ON 17
          </span>
          <div className="flex items-center gap-2">
            <ChipStackBadge amount={totalBet || stake} size="sm" />
            <span className="font-mono tabular-nums text-[#FFCC00] font-black">
              ৳{totalBet || stake}
            </span>
          </div>
        </div>

        {/* Dealer Hand */}
        <div className="flex flex-col items-center space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-emerald-200">
              Dealer
            </span>
            {dealerHand.length > 0 && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-black font-mono tabular-nums ${
                  dealerTotal > 21
                    ? 'bg-red-600 text-white'
                    : 'bg-black/70 text-[#FFCC00] border border-amber-400/40'
                }`}
              >
                {dealerTotal > 21 ? `BUST (${dealerTotal})` : dealerTotal}
              </span>
            )}
          </div>
          <div className="flex items-center justify-center gap-2 min-h-[98px] sm:min-h-[118px]">
            {dealerHand.length === 0 ? (
              <>
                <PlayingCardView hidden />
                <PlayingCardView hidden />
              </>
            ) : (
              <>
                {dealerHand.map((c, i) => (
                  <PlayingCardView key={`${c.label}-${i}`} card={c} dealDelayMs={i * 75} />
                ))}
                {phase === 'playing' && <PlayingCardView hidden />}
              </>
            )}
          </div>
        </div>

        {/* Center Felt Arc & Status */}
        <div className="text-center min-h-[34px] flex items-center justify-center">
          {statusBanner ? (
            <div className="inline-block px-4 py-1.5 rounded-xl bg-black/75 border border-[#FFCC00]/60 text-xs sm:text-sm font-black text-[#FFCC00] shadow-lg">
              {statusBanner}
            </div>
          ) : (
            <div className="text-[11px] uppercase tracking-[0.26em] text-amber-200/40 font-black">
              INSURANCE NOT OFFERED · SPLIT DISABLED
            </div>
          )}
        </div>

        {/* Player Hand */}
        <div className="flex flex-col items-center space-y-2">
          <div className="flex items-center justify-center gap-2 min-h-[98px] sm:min-h-[118px]">
            {playerHand.length === 0 ? (
              <>
                <PlayingCardView hidden />
                <PlayingCardView hidden />
              </>
            ) : (
              playerHand.map((c, i) => (
                <PlayingCardView
                  key={`${c.label}-${i}`}
                  card={c}
                  dealDelayMs={i * 85}
                  highlight={playerTotal === 21}
                />
              ))
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-white">Your Hand</span>
            {playerHand.length > 0 && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-black font-mono tabular-nums ${
                  playerTotal === 21
                    ? 'bg-[#FFCC00] text-black'
                    : playerTotal > 21
                    ? 'bg-red-600 text-white'
                    : 'bg-black/70 text-white border border-white/25'
                }`}
              >
                {playerTotal === 21 && playerHand.length === 2
                  ? 'BLACKJACK 21'
                  : playerTotal > 21
                  ? `BUST (${playerTotal})`
                  : playerTotal}
              </span>
            )}
          </div>
        </div>

        {phase === 'playing' && (
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleAction('hit')}
              className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shadow-md"
            >
              <Plus size={16} /> HIT
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleAction('stand')}
              className="px-6 py-3 rounded-xl bg-[#FFCC00] hover:brightness-105 text-black font-black text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shadow-md"
            >
              <Hand size={16} /> STAND
            </button>
            {playerHand.length === 2 && (
              <button
                type="button"
                disabled={busy || availableBalance < stake}
                onClick={() => handleAction('double')}
                className="px-5 py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shadow-md"
              >
                <Zap size={15} /> DOUBLE (2x)
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bet Bar */}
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
            {phase === 'playing' ? 'HAND IN PROGRESS' : `DEAL BLACKJACK (৳${stake})`}
          </button>
        </div>
      </div>
    </div>
  );
}
