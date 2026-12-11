import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Eye, Layers, RotateCcw, Sparkles, Swords } from 'lucide-react';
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

export default function TeenPattiInteractiveGame({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const isAK47 = game.id.includes('ak47');
  const isMuflis = game.id.includes('muflis');
  const isJoker = game.id.includes('joker') || game.id.includes('hukam');

  const [seatCount, setSeatCount] = useState<2 | 4>(4);
  const { room, mySeatIndex, connected, opponentSeat } = useMultiplayerRoom({
    gameId: game.id,
    mode,
    seatCount,
  });
  const dealerOrOppName = opponentSeat?.name || pickDisplayFallbackName(1);

  const [bootStake, setBootStake] = useState<number>(50);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [totalCommitted, setTotalCommitted] = useState<number>(0);
  const [potAmount, setPotAmount] = useState<number>(0);
  const [cardsSeen, setCardsSeen] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);

  const [playerHand, setPlayerHand] = useState<PlayingCardData[]>([]);
  const [dealerHand, setDealerHand] = useState<PlayingCardData[]>([]);
  const [hukamCard, setHukamCard] = useState<PlayingCardData | null>(null);
  const [playerRankName, setPlayerRankName] = useState<string>('');
  const [dealerRankName, setDealerRankName] = useState<string>('');
  const [showdownWinner, setShowdownWinner] = useState<'player' | 'dealer' | 'tie' | null>(null);

  // Authentic Teen Patti Rule: Blind Chaal = 1x boot, Seen Chaal = 2x boot
  const currentChaalAmount = cardsSeen ? bootStake * 2 : bootStake;
  const currentRaiseAmount = currentChaalAmount * 2;

  const handleDealTable = async () => {
    if (busy) return;
    if (bootStake < meta.minBet || bootStake > meta.maxBet) {
      toast.error(`বুট অ্যামাউন্ট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < bootStake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }

    setBusy(true);
    gameSound.playChip();
    const ok = await onPlaceWager(bootStake);
    if (!ok) {
      setBusy(false);
      toast.error('টেবিল শুরু করা যায়নি');
      return;
    }

    try {
      const res = await fetch('/api/games/teen-patti/deal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameId: game.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Deal failed');

      setRoundId(data.roundId);
      setPlayerHand(data.playerHand || []);
      setDealerHand([]);
      setHukamCard(data.hukamCard || null);
      setPlayerRankName(data.playerRankName || '');
      setDealerRankName('');
      setShowdownWinner(null);
      setCardsSeen(false);
      setTotalCommitted(bootStake);
      setPotAmount(bootStake * 2);
      gameSound.playCardDeal();
    } catch {
      toast.error('কার্ড ডিল করতে সমস্যা হয়েছে');
    } finally {
      setBusy(false);
    }
  };

  const handleChaalOrShow = async (action: 'chaal' | 'raise' | 'show' | 'fold') => {
    if (!roundId || busy || showdownWinner) return;

    if (action === 'chaal' || action === 'raise') {
      const addAmount = action === 'raise' ? currentRaiseAmount : currentChaalAmount;
      if (availableBalance < addAmount) {
        toast.error('চাল বাড়ানোর মতো পর্যাপ্ত ব্যালেন্স নেই — Showdown করুন');
        return;
      }
      setBusy(true);
      const ok = await onPlaceWager(addAmount);
      setBusy(false);
      if (!ok) return;

      setTotalCommitted((p) => p + addAmount);
      setPotAmount((p) => p + addAmount * 2);
      gameSound.playChip();
      toast.success(
        action === 'raise'
          ? `Raise! +৳${addAmount} পটে যোগ হয়েছে (Pot: ৳${potAmount + addAmount * 2})`
          : `${cardsSeen ? 'Chaal' : 'Blind'}! +৳${addAmount} পটে যোগ হয়েছে (Pot: ৳${potAmount + addAmount * 2})`
      );
      return;
    }

    // Showdown or Fold
    setBusy(true);
    try {
      const res = await fetch('/api/games/teen-patti/showdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roundId,
          totalStake: totalCommitted,
          fold: action === 'fold',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Showdown failed');

      gameSound.playCardFlip();
      setCardsSeen(true);
      setPlayerHand(data.playerHand || playerHand);
      setDealerHand(data.dealerHand || []);
      setPlayerRankName(data.playerRankName || playerRankName);
      setDealerRankName(data.dealerRankName || '');
      setShowdownWinner(data.winner);

      const payout = Number(data.payout) || 0;
      const mult = Number(data.multiplier) || 0;

      if (data.winner === 'player') {
        gameSound.playBigWin();
        toast.success(`শোডাউন জয়! পট ৳${payout.toFixed(2)} আপনার!`);
      } else if (data.winner === 'tie') {
        gameSound.playClick();
        toast(`টাই! ফেরত ৳${payout.toFixed(2)}`);
      } else {
        gameSound.playLoss();
        toast(action === 'fold' ? 'প্যাক/ফোল্ড করা হয়েছে' : 'ডিলারের হ্যান্ড শক্তিশালী ছিল!');
      }

      await onSettleRound({
        betAmount: totalCommitted,
        payout,
        multiplier: mult,
        outcome: data.winner === 'player' ? 'win' : data.winner === 'tie' ? 'push' : 'loss',
        summary: `${game.nameEn}: ${data.playerRankName} vs ${data.dealerRankName}`,
      });
    } catch {
      toast.error('শোডাউন সম্পন্ন করা যায়নি');
    } finally {
      setBusy(false);
    }
  };

  const activeRound = Boolean(roundId && !showdownWinner);

  return (
    <div className="space-y-4">
      <MultiplayerTableStrip
        room={room}
        mySeatIndex={mySeatIndex}
        connected={connected}
        seatCount={seatCount}
        onSeatCountChange={setSeatCount}
        lockSeatCount={activeRound || busy}
      />
      <div className="casino-felt border-4 border-[#3d2314] rounded-[28px] p-4 sm:p-6 space-y-5 shadow-[inset_0_0_55px_rgba(0,0,0,0.82)]">
        {/* Rule & Live Table Pot Banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-black/50 border border-amber-300/25 rounded-xl px-4 py-2.5">
          <div className="text-xs font-bold text-[#FFCC00]">
            {isAK47
              ? 'AK47 Wild: A, K, 4 ও 7 ওয়াইল্ড কার্ড!'
              : isMuflis
              ? 'Muflis Lowball: সবচেয়ে ছোট হ্যান্ড জয়ী!'
              : isJoker
              ? 'Joker / Hukam: ওপেন কার্ডের র‍্যাঙ্ক ওয়াইল্ড!'
              : 'Teen Patti Rules: Blind (1x) · Seen Chaal (2x) · Showdown'}
          </div>
          <div className="flex items-center gap-2 text-sm font-black font-mono tabular-nums text-emerald-300">
            <ChipStackBadge amount={potAmount || bootStake * 2} size="sm" />
            <span>POT: ৳{potAmount.toLocaleString()}</span>
          </div>
        </div>

        {/* Open Hukam Card for Joker Mode */}
        {isJoker && (
          <div className="flex flex-col items-center gap-1.5">
            <span className="text-[10px] font-black uppercase tracking-widest text-[#FFCC00]">
              OPEN HUKAM WILD CARD
            </span>
            <PlayingCardView card={hukamCard} hidden={!hukamCard} small highlight />
          </div>
        )}

        {/* Dealer vs Player Card Seats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div
            className={`p-4 rounded-xl border-2 transition ${
              showdownWinner === 'player'
                ? 'bg-emerald-500/20 border-[#FFCC00] shadow-[0_0_24px_rgba(255,204,0,0.3)]'
                : 'bg-black/35 border-amber-200/25'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black text-emerald-300 tracking-wider">
                YOUR SEAT {activeRound && !cardsSeen ? '(BLIND 1x)' : activeRound ? '(SEEN 2x)' : ''}
              </span>
              <span className="text-xs font-bold text-[#FFCC00]">
                {cardsSeen || showdownWinner ? playerRankName : activeRound ? 'Blind Play' : '3 Cards'}
              </span>
            </div>
            <div className="flex justify-center gap-2.5">
              {(playerHand.length === 3 ? playerHand : [null, null, null]).map((c, idx) => (
                <PlayingCardView
                  key={`p-${c?.label || idx}`}
                  card={c}
                  dealDelayMs={idx * 90}
                  hidden={!c || (!cardsSeen && !showdownWinner)}
                />
              ))}
            </div>
          </div>

          <div
            className={`p-4 rounded-xl border-2 transition ${
              showdownWinner === 'dealer'
                ? 'bg-rose-500/20 border-rose-400'
                : 'bg-black/35 border-amber-200/25'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black text-rose-300 tracking-wider truncate max-w-[160px]">{dealerOrOppName}</span>
              <span className="text-xs font-bold text-gray-300">
                {showdownWinner ? dealerRankName : activeRound ? 'In Hand' : '3 Cards'}
              </span>
            </div>
            <div className="flex justify-center gap-2.5">
              {(dealerHand.length === 3 ? dealerHand : [null, null, null]).map((c, idx) => (
                <PlayingCardView
                  key={`d-${c?.label || idx}`}
                  card={c}
                  dealDelayMs={idx * 90}
                  hidden={!showdownWinner}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Active Round Actions */}
        {activeRound && (
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {!cardsSeen && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setCardsSeen(true);
                  gameSound.playCardFlip();
                }}
                className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-black font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Eye size={15} /> SEE CARDS
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => handleChaalOrShow('chaal')}
              className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Layers size={15} /> {cardsSeen ? `CHAAL (+৳${currentChaalAmount})` : `BLIND (+৳${currentChaalAmount})`}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleChaalOrShow('raise')}
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles size={15} /> RAISE (+৳{currentRaiseAmount})
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleChaalOrShow('show')}
              className="px-5 py-2.5 rounded-xl bg-[#FFCC00] hover:brightness-105 text-black font-black text-xs inline-flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <Swords size={15} /> SHOWDOWN
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleChaalOrShow('fold')}
              className="px-4 py-2.5 rounded-xl bg-rose-600/80 hover:bg-rose-500 text-white font-black text-xs cursor-pointer"
            >
              PACK
            </button>
          </div>
        )}
      </div>

      {/* Bottom Boot Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-8">
          <QuickStakeBar
            stake={bootStake}
            onChange={setBootStake}
            min={meta.minBet}
            max={meta.maxBet}
            disabled={activeRound || busy}
          />
        </div>
        <div className="md:col-span-4">
          <button
            type="button"
            disabled={activeRound || busy}
            onClick={handleDealTable}
            className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-sm shadow-lg hover:brightness-105 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
          >
            {showdownWinner ? <RotateCcw size={17} /> : <Sparkles size={17} />}
            <span>
              {activeRound
                ? `POT ACTIVE (৳${potAmount})`
                : showdownWinner
                ? `PLAY NEXT HAND (৳${bootStake})`
                : `DEAL TABLE (৳${bootStake})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
