import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Sparkles } from 'lucide-react';
import {
  AnimatedWinCounter,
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

export default function CardShowdownGame({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const engine = meta.engineType; // 'andar_bahar' | 'dragon_tiger' | 'teen_patti' | 'rummy'
  const [seatCount, setSeatCount] = useState<2 | 4>(4);
  const { room, mySeatIndex, connected, opponentSeat } = useMultiplayerRoom({
    gameId: engine === 'rummy' ? game.id : '',
    mode,
    seatCount,
  });
  const [stake, setStake] = useState<number>(100);
  const [side, setSide] = useState<string>(
    engine === 'andar_bahar' ? 'andar' : engine === 'dragon_tiger' ? 'dragon' : 'player'
  );
  const [busy, setBusy] = useState(false);

  const [abResult, setAbResult] = useState<{
    jokerCard: PlayingCardData;
    dealtCards: Array<{ side: 'andar' | 'bahar'; card: PlayingCardData }>;
    winner: 'andar' | 'bahar';
    payout: number;
  } | null>(null);
  const [abVisibleCount, setAbVisibleCount] = useState<number>(0);
  const [abFinished, setAbFinished] = useState<boolean>(false);

  const [dtResult, setDtResult] = useState<{
    dragonCard: PlayingCardData;
    tigerCard: PlayingCardData;
    winner: 'dragon' | 'tiger' | 'tie';
    payout: number;
  } | null>(null);
  const [dtShowTiger, setDtShowTiger] = useState<boolean>(false);

  const [tpResult, setTpResult] = useState<{
    playerHand: PlayingCardData[];
    dealerHand: PlayingCardData[];
    playerRankName: string;
    dealerRankName: string;
    winner: 'player' | 'dealer' | 'tie';
    payout: number;
  } | null>(null);

  const [rummyResult, setRummyResult] = useState<{
    playerHand: PlayingCardData[];
    dealerHand: PlayingCardData[];
    playerPoints: number;
    dealerPoints: number;
    playerMelds: number;
    dealerMelds: number;
    winner: 'player' | 'dealer' | 'tie';
    payout: number;
  } | null>(null);

  const handlePlay = async () => {
    if (busy) return;
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`বেট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }

    setBusy(true);
    setAbVisibleCount(0);
    setAbFinished(false);
    setDtShowTiger(false);
    gameSound.playChip();

    const ok = await onPlaceWager(stake);
    if (!ok) {
      setBusy(false);
      toast.error('বেট প্রক্রিয়া করা যায়নি');
      return;
    }

    try {
      let endpoint = '/api/games/teen-patti/play';
      let payload: Record<string, unknown> = { gameId: game.id, betAmount: stake };
      if (engine === 'andar_bahar') {
        endpoint = '/api/games/andar-bahar/deal';
        payload = { betSide: side, betAmount: stake };
      } else if (engine === 'dragon_tiger') {
        endpoint = '/api/games/dragon-tiger/deal';
        payload = { betSide: side, betAmount: stake };
      } else if (engine === 'rummy') {
        endpoint = '/api/games/rummy/play';
        payload = { betAmount: stake };
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error');

      if (engine === 'andar_bahar') {
        setAbResult(data);
        gameSound.playCardFlip();
        const cardsList: Array<{ side: 'andar' | 'bahar'; card: PlayingCardData }> =
          data.dealtCards || [];
        const stepDelay = cardsList.length > 14 ? 115 : 175;
        for (let i = 0; i < cardsList.length; i++) {
          await new Promise((r) => window.setTimeout(r, stepDelay));
          setAbVisibleCount(i + 1);
          gameSound.playCardDeal();
        }
        setAbFinished(true);
      } else if (engine === 'dragon_tiger') {
        setDtResult(data);
        gameSound.playCardDeal();
        await new Promise((r) => window.setTimeout(r, 380));
        setDtShowTiger(true);
        gameSound.playCardFlip();
        await new Promise((r) => window.setTimeout(r, 180));
      } else if (engine === 'rummy') {
        setRummyResult(data);
        gameSound.playCardDeal();
        await new Promise((r) => window.setTimeout(r, 320));
      } else {
        setTpResult(data);
        gameSound.playCardDeal();
        await new Promise((r) => window.setTimeout(r, 320));
      }

      const payout = Number(data.payout) || 0;
      const mult = Number(data.multiplier) || 0;
      if (payout > stake) {
        if (mult >= 5) gameSound.playBigWin();
        else gameSound.playWin();
        toast.success(`দারুণ জয়! ৳${payout.toFixed(2)}`);
      } else if (payout > 0 && payout <= stake) {
        gameSound.playClick();
        toast(`Return ৳${payout.toFixed(2)}`);
      } else {
        gameSound.playLoss();
      }

      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: payout > stake ? 'win' : payout === stake ? 'push' : 'loss',
        summary: `Winner: ${String(data.winner).toUpperCase()} (${mult}x)`,
      });
    } catch {
      toast.error('কার্ড রাউন্ড সম্পন্ন করা যায়নি');
    } finally {
      setBusy(false);
    }
  };

  const abVisibleCards = abResult ? abResult.dealtCards.slice(0, abVisibleCount) : [];

  return (
    <div className="space-y-4">
      {engine === 'rummy' && (
        <MultiplayerTableStrip
          room={room}
          mySeatIndex={mySeatIndex}
          connected={connected}
          seatCount={seatCount}
          onSeatCountChange={setSeatCount}
          lockSeatCount={busy}
        />
      )}
      <div className="casino-felt border-4 border-[#3d2314] rounded-2xl p-4 sm:p-6 space-y-5 shadow-[inset_0_0_55px_rgba(0,0,0,0.82)]">
        {engine === 'andar_bahar' && (
          <>
            <div className="flex flex-col items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-[0.22em] text-[#FFCC00]">
                House Joker Card
              </span>
              <PlayingCardView card={abResult?.jokerCard} hidden={!abResult} highlight />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(['andar', 'bahar'] as const).map((s) => {
                const cards = abVisibleCards.filter((d) => d.side === s).map((d) => d.card);
                const isWinner = abFinished && abResult?.winner === s;
                return (
                  <div
                    key={s}
                    className={`p-3.5 rounded-xl border-2 transition ${
                      isWinner
                        ? 'bg-emerald-500/20 border-[#FFCC00] shadow-[0_0_24px_rgba(255,204,0,0.3)]'
                        : 'bg-black/35 border-amber-200/25'
                    }`}
                  >
                    <div className="text-xs font-black uppercase text-white mb-2 flex justify-between">
                      <span>{s} · Pays {s === 'andar' ? '1.9x' : '2.0x'}</span>
                      {isWinner && <span className="text-[#FFCC00]">MATCH WINNER</span>}
                    </div>
                    <div className="flex flex-wrap gap-1.5 min-h-[72px]">
                      {cards.slice(-7).map((c, idx) => (
                        <PlayingCardView
                          key={`${c.label}-${idx}`}
                          card={c}
                          small
                          highlight={isWinner && idx === cards.slice(-7).length - 1}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {(['andar', 'bahar'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    gameSound.playChip();
                    setSide(s);
                  }}
                  className={`py-3 rounded-xl border-2 font-black uppercase text-sm cursor-pointer flex items-center justify-center gap-2 ${
                    side === s
                      ? 'bg-[#FFCC00] text-black border-[#FFCC00]'
                      : 'bg-black/40 text-white border-amber-200/25 hover:bg-white/10'
                  }`}
                >
                  <span>Bet {s}</span>
                  {side === s && <ChipStackBadge amount={stake} size="sm" />}
                </button>
              ))}
            </div>
          </>
        )}

        {engine === 'dragon_tiger' && (
          <>
            <div className="text-center text-[11px] font-bold tracking-[0.22em] text-amber-300/85 uppercase border-b border-amber-300/20 pb-2">
              High Card Duel · Dragon Pays 1:1 · Tie Pays 8:1 · Tiger Pays 1:1
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div
                className={`p-4 rounded-xl border-2 text-center transition ${
                  dtShowTiger && dtResult?.winner === 'dragon'
                    ? 'bg-red-600/25 border-[#FFCC00] shadow-[0_0_24px_rgba(255,204,0,0.3)]'
                    : 'bg-black/35 border-amber-200/25'
                }`}
              >
                <div className="text-sm font-black text-red-400 tracking-wider mb-3">DRAGON</div>
                <div className="flex justify-center">
                  <PlayingCardView card={dtResult?.dragonCard} hidden={!dtResult} />
                </div>
              </div>
              <div
                className={`p-4 rounded-xl border-2 text-center transition ${
                  dtShowTiger && dtResult?.winner === 'tiger'
                    ? 'bg-amber-600/25 border-[#FFCC00] shadow-[0_0_24px_rgba(255,204,0,0.3)]'
                    : 'bg-black/35 border-amber-200/25'
                }`}
              >
                <div className="text-sm font-black text-amber-300 tracking-wider mb-3">TIGER</div>
                <div className="flex justify-center">
                  <PlayingCardView card={dtResult?.tigerCard} hidden={!dtResult || !dtShowTiger} />
                </div>
              </div>
            </div>

            {dtShowTiger && dtResult && dtResult.payout > 0 && (
              <div className="flex justify-center">
                <div className="px-4 py-1 rounded-full bg-black/75 border border-[#FFCC00]/60 text-xs font-black text-emerald-300 flex items-center gap-2">
                  <span>{dtResult.winner.toUpperCase()} WINS</span>
                  <AnimatedWinCounter value={dtResult.payout} className="text-[#FFCC00]" />
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2.5">
              {[
                { key: 'dragon', label: 'DRAGON (2x)' },
                { key: 'tie', label: 'TIE (9x)' },
                { key: 'tiger', label: 'TIGER (2x)' },
              ].map((b) => (
                <button
                  key={b.key}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    gameSound.playChip();
                    setSide(b.key);
                  }}
                  className={`py-3 rounded-xl border-2 text-xs sm:text-sm font-black cursor-pointer flex items-center justify-center gap-1.5 ${
                    side === b.key
                      ? 'bg-[#FFCC00] text-black border-[#FFCC00]'
                      : 'bg-black/40 text-white border-amber-200/25 hover:bg-white/10'
                  }`}
                >
                  <span>{b.label}</span>
                  {side === b.key && <ChipStackBadge amount={stake} size="sm" />}
                </button>
              ))}
            </div>
          </>
        )}

        {engine === 'teen_patti' && (
          <div className="space-y-4">
            {game.id === 'ak47' && (
              <div className="text-center text-xs font-bold text-[#FFCC00] bg-black/50 border border-[#FFCC00]/40 rounded-lg py-1.5">
                AK47 Wild Rules Active · A, K, 4, and 7 act as Wild Jokers
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div
                className={`p-4 rounded-xl border-2 ${
                  tpResult?.winner === 'player'
                    ? 'bg-emerald-500/20 border-[#FFCC00]'
                    : 'bg-black/35 border-amber-200/25'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-black text-emerald-300 tracking-wider">YOUR HAND</span>
                  <span className="text-xs font-bold text-[#FFCC00]">
                    {tpResult?.playerRankName || '3 Cards'}
                  </span>
                </div>
                <div className="flex justify-center gap-2">
                  {(tpResult?.playerHand || [null, null, null]).map((c, idx) => (
                    <PlayingCardView key={`${c?.label || 'h'}-${idx}`} card={c} dealDelayMs={idx * 85} hidden={!c} />
                  ))}
                </div>
              </div>
              <div
                className={`p-4 rounded-xl border-2 ${
                  tpResult?.winner === 'dealer'
                    ? 'bg-rose-500/20 border-rose-400'
                    : 'bg-black/35 border-amber-200/25'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-black text-rose-300 tracking-wider">DEALER HAND</span>
                  <span className="text-xs font-bold text-gray-300">
                    {tpResult?.dealerRankName || '3 Cards'}
                  </span>
                </div>
                <div className="flex justify-center gap-2">
                  {(tpResult?.dealerHand || [null, null, null]).map((c, idx) => (
                    <PlayingCardView key={`${c?.label || 'd'}-${idx}`} card={c} dealDelayMs={idx * 85} hidden={!c} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {engine === 'rummy' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4">
              <div
                className={`p-4 rounded-xl border-2 transition ${
                  rummyResult?.winner === 'player'
                    ? 'bg-emerald-500/20 border-[#FFCC00]'
                    : 'bg-black/35 border-amber-200/25'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-black text-emerald-300">YOUR 7-CARD RUMMY HAND</span>
                  <span className="text-xs font-bold text-[#FFCC00] font-mono tabular-nums">
                    {rummyResult
                      ? `Deadwood: ${rummyResult.playerPoints} pts · Melds: ${rummyResult.playerMelds}`
                      : 'Lowest Deadwood Wins'}
                  </span>
                </div>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {(rummyResult?.playerHand || Array(7).fill(null)).map((c, idx) => (
                    <PlayingCardView
                      key={`${c?.label || 'rp'}-${idx}`}
                      card={c}
                      dealDelayMs={idx * 55}
                      hidden={!c}
                      small
                    />
                  ))}
                </div>
              </div>

              <div
                className={`p-4 rounded-xl border-2 transition ${
                  rummyResult?.winner === 'dealer'
                    ? 'bg-rose-500/20 border-rose-400'
                    : 'bg-black/35 border-amber-200/25'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-black text-rose-300">
                    {opponentSeat?.name || pickDisplayFallbackName(1)} HAND
                  </span>
                  <span className="text-xs font-bold text-gray-300 font-mono tabular-nums">
                    {rummyResult
                      ? `Deadwood: ${rummyResult.dealerPoints} pts · Melds: ${rummyResult.dealerMelds}`
                      : '7 Cards'}
                  </span>
                </div>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {(rummyResult?.dealerHand || Array(7).fill(null)).map((c, idx) => (
                    <PlayingCardView
                      key={`${c?.label || 'rd'}-${idx}`}
                      card={c}
                      dealDelayMs={idx * 55}
                      hidden={!c}
                      small
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-8">
          <QuickStakeBar stake={stake} onChange={setStake} min={meta.minBet} max={meta.maxBet} disabled={busy} />
        </div>
        <div className="md:col-span-4">
          <button
            type="button"
            disabled={busy}
            onClick={handlePlay}
            className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-sm sm:text-base shadow-lg hover:brightness-105 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles size={17} />
            <span>{busy ? 'DEALING...' : `DEAL & PLAY (৳${stake})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
