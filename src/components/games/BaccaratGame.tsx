import React, { useMemo, useState } from 'react';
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

export default function BaccaratGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(100);
  const [betSide, setBetSide] = useState<'player' | 'banker' | 'tie'>('player');
  const [dealing, setDealing] = useState(false);
  const [visiblePlayerCount, setVisiblePlayerCount] = useState(0);
  const [visibleBankerCount, setVisibleBankerCount] = useState(0);
  const [revealedOutcome, setRevealedOutcome] = useState(false);
  const [board, setBoard] = useState<{
    playerCards: PlayingCardData[];
    bankerCards: PlayingCardData[];
    playerScore: number;
    bankerScore: number;
    winner: 'player' | 'banker' | 'tie';
    payout: number;
  } | null>(null);
  const [road, setRoad] = useState<Array<'P' | 'B' | 'T'>>(['B', 'P', 'P', 'B', 'T', 'B', 'P', 'P']);

  // Build authentic Big Road columns from bead history (P/B streaks)
  const bigRoadCols = useMemo(() => {
    const cols: Array<Array<'P' | 'B' | 'T'>> = [];
    const chronological = [...road].reverse();
    let lastMain: 'P' | 'B' | null = null;
    chronological.forEach((r) => {
      if (r === 'T') {
        if (cols.length === 0) cols.push(['T']);
        else if (cols[cols.length - 1].length < 6) cols[cols.length - 1].push('T');
        return;
      }
      if (lastMain === r && cols.length > 0 && cols[cols.length - 1].length < 6) {
        cols[cols.length - 1].push(r);
      } else {
        cols.push([r]);
        lastMain = r;
      }
    });
    return cols.slice(-14);
  }, [road]);

  const handleDeal = async () => {
    if (dealing) return;
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`বেট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }

    setDealing(true);
    setRevealedOutcome(false);
    setVisiblePlayerCount(0);
    setVisibleBankerCount(0);
    gameSound.playChip();

    const ok = await onPlaceWager(stake);
    if (!ok) {
      setDealing(false);
      toast.error('বেট শুরু করা যায়নি');
      return;
    }

    try {
      const res = await fetch('/api/games/baccarat/deal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betSide, betAmount: stake }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Deal failed');

      setBoard(data);

      // Authentic staggered dealing sequence: P1 -> B1 -> P2 -> B2 -> 3rd cards
      const pLen = (data.playerCards || []).length;
      const bLen = (data.bankerCards || []).length;

      await new Promise((r) => window.setTimeout(r, 150));
      setVisiblePlayerCount(1);
      gameSound.playCardDeal();

      await new Promise((r) => window.setTimeout(r, 230));
      setVisibleBankerCount(1);
      gameSound.playCardDeal();

      await new Promise((r) => window.setTimeout(r, 230));
      setVisiblePlayerCount(2);
      gameSound.playCardDeal();

      await new Promise((r) => window.setTimeout(r, 230));
      setVisibleBankerCount(2);
      gameSound.playCardDeal();

      if (pLen > 2) {
        await new Promise((r) => window.setTimeout(r, 340));
        setVisiblePlayerCount(3);
        gameSound.playCardFlip();
      }
      if (bLen > 2) {
        await new Promise((r) => window.setTimeout(r, 340));
        setVisibleBankerCount(3);
        gameSound.playCardFlip();
      }

      await new Promise((r) => window.setTimeout(r, 220));
      setRevealedOutcome(true);

      const rChar = data.winner === 'player' ? 'P' : data.winner === 'banker' ? 'B' : 'T';
      setRoad((prev) => [rChar, ...prev].slice(0, 24));

      const payout = Number(data.payout) || 0;
      if (payout > stake) {
        if (payout >= stake * 5) gameSound.playBigWin();
        else gameSound.playWin();
        toast.success(`${data.winner.toUpperCase()} জিতেছে! ৳${payout.toFixed(2)}`);
      } else if (payout === stake) {
        gameSound.playClick();
        toast('Tie — Stake Returned (Push)');
      } else {
        gameSound.playLoss();
      }

      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: Number(data.multiplier) || 0,
        outcome: payout > stake ? 'win' : payout === stake ? 'push' : 'loss',
        summary: `P:${data.playerScore} vs B:${data.bankerScore} (${data.winner.toUpperCase()})`,
      });
    } catch {
      toast.error('কার্ড ডিল করতে সমস্যা হয়েছে');
    } finally {
      setDealing(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Casino Scoreboard: Bead Road + Big Road */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 bg-black/50 border border-white/10 rounded-xl p-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="text-[10px] font-black uppercase text-gray-400 mr-1 shrink-0">Bead Road</span>
          {road.slice(0, 12).map((r, i) => (
            <span
              key={i}
              className={`w-6 h-6 rounded-full text-[11px] font-black flex items-center justify-center shrink-0 border border-white/20 ${
                r === 'P' ? 'bg-blue-600 text-white' : r === 'B' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'
              } ${i === 0 ? 'ring-2 ring-[#FFCC00]' : ''}`}
            >
              {r}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar md:justify-end">
          <span className="text-[10px] font-black uppercase text-gray-400 mr-1 shrink-0">Big Road</span>
          <div className="flex gap-1">
            {bigRoadCols.map((col, cIdx) => (
              <div key={cIdx} className="flex flex-col gap-0.5">
                {col.map((cell, rIdx) => (
                  <span
                    key={rIdx}
                    className={`w-3.5 h-3.5 rounded-full border-2 ${
                      cell === 'P'
                        ? 'border-blue-400 bg-blue-950'
                        : cell === 'B'
                        ? 'border-red-400 bg-red-950'
                        : 'border-emerald-400 bg-emerald-950'
                    }`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Curved VIP Mahogany & Emerald Baize Table */}
      <div className="casino-felt border-4 border-[#3d2314] rounded-2xl p-4 sm:p-6 space-y-5 shadow-[inset_0_0_55px_rgba(0,0,0,0.8)]">
        <div className="text-center text-[10px] sm:text-xs font-bold tracking-[0.22em] text-amber-300/85 uppercase border-b border-amber-300/20 pb-2">
          VIP Punto Banco · Player Pays 1:1 · Tie Pays 8:1 · Banker Pays 0.95:1
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Player Zone */}
          <div
            className={`p-4 rounded-xl border-2 transition ${
              revealedOutcome && board?.winner === 'player'
                ? 'bg-blue-600/25 border-[#FFCC00] shadow-[0_0_24px_rgba(59,130,246,0.4)]'
                : 'bg-black/35 border-amber-200/25'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-black text-blue-300 tracking-wider">PLAYER</span>
              <span className="px-3 py-0.5 rounded bg-blue-600 text-white font-black text-sm font-mono tabular-nums border border-white/20">
                {revealedOutcome && board ? board.playerScore : dealing ? '...' : '-'}
              </span>
            </div>
            <div className="flex items-center gap-2.5 min-h-[118px] justify-center">
              {board ? (
                board.playerCards
                  .slice(0, visiblePlayerCount)
                  .map((c, idx) => <PlayingCardView key={`${c.label}-${idx}`} card={c} />)
              ) : (
                <>
                  <PlayingCardView hidden />
                  <PlayingCardView hidden />
                </>
              )}
            </div>
          </div>

          {/* Banker Zone */}
          <div
            className={`p-4 rounded-xl border-2 transition ${
              revealedOutcome && board?.winner === 'banker'
                ? 'bg-red-600/25 border-[#FFCC00] shadow-[0_0_24px_rgba(239,68,68,0.4)]'
                : 'bg-black/35 border-amber-200/25'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-black text-red-300 tracking-wider">BANKER</span>
              <span className="px-3 py-0.5 rounded bg-red-600 text-white font-black text-sm font-mono tabular-nums border border-white/20">
                {revealedOutcome && board ? board.bankerScore : dealing ? '...' : '-'}
              </span>
            </div>
            <div className="flex items-center gap-2.5 min-h-[118px] justify-center">
              {board ? (
                board.bankerCards
                  .slice(0, visibleBankerCount)
                  .map((c, idx) => <PlayingCardView key={`${c.label}-${idx}`} card={c} />)
              ) : (
                <>
                  <PlayingCardView hidden />
                  <PlayingCardView hidden />
                </>
              )}
            </div>
          </div>
        </div>

        {revealedOutcome && board && board.payout > 0 && (
          <div className="flex justify-center">
            <div className="px-4 py-1.5 rounded-full bg-black/75 border border-[#FFCC00]/60 text-xs sm:text-sm font-black text-emerald-300 flex items-center gap-2">
              <span>{board.winner.toUpperCase()} WINS</span>
              <AnimatedWinCounter value={board.payout} className="text-[#FFCC00]" />
            </div>
          </div>
        )}

        {/* Felt Betting Mat with Chip Stack */}
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { side: 'player' as const, label: 'PLAYER', pay: '1:1 (2x)', cls: 'border-blue-400 bg-blue-700/35' },
            { side: 'tie' as const, label: 'TIE', pay: '8:1 (9x)', cls: 'border-emerald-400 bg-emerald-700/35' },
            { side: 'banker' as const, label: 'BANKER', pay: '0.95:1', cls: 'border-red-400 bg-red-700/35' },
          ].map((opt) => {
            const active = betSide === opt.side;
            return (
              <button
                key={opt.side}
                type="button"
                disabled={dealing}
                onClick={() => {
                  gameSound.playChip();
                  setBetSide(opt.side);
                }}
                className={`relative py-3 px-2 rounded-xl border-2 text-center transition cursor-pointer flex flex-col items-center justify-center ${
                  active
                    ? `${opt.cls} ring-2 ring-[#FFCC00]`
                    : 'bg-black/35 border-amber-200/25 hover:bg-white/10'
                }`}
              >
                <div className="text-xs sm:text-sm font-black text-white">{opt.label}</div>
                <div className="text-[10px] sm:text-xs text-[#FFCC00] font-mono tabular-nums font-bold">
                  {opt.pay}
                </div>
                {active && (
                  <div className="mt-1">
                    <ChipStackBadge amount={stake} size="sm" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-8">
          <QuickStakeBar stake={stake} onChange={setStake} min={meta.minBet} max={meta.maxBet} disabled={dealing} />
        </div>
        <div className="md:col-span-4">
          <button
            type="button"
            disabled={dealing}
            onClick={handleDeal}
            className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-sm sm:text-base shadow-lg hover:brightness-105 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles size={17} />
            <span>{dealing ? 'DEALING CARDS...' : `DEAL (${betSide.toUpperCase()} · ৳${stake})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
