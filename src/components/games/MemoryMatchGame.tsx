import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Brain, Play } from 'lucide-react';
import { GameComponentProps, QuickStakeBar, RoundResultData, RoundResultModal } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

const SYMBOLS = ['🏆', '👑', '💎', '⚽', '🎯', '♞', '🎲', '🎱'];

interface MemCard {
  id: number;
  symbol: string;
  matched: boolean;
}

function createShuffledCards(): MemCard[] {
  const pool = [...SYMBOLS, ...SYMBOLS].map((symbol, idx) => ({
    id: idx,
    symbol,
    matched: false,
  }));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

export default function MemoryMatchGame({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState(50);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [cards, setCards] = useState<MemCard[]>(createShuffledCards);
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [movesLeft, setMovesLeft] = useState(16);
  const [locked, setLocked] = useState(false);
  const [resultModal, setResultModal] = useState<RoundResultData | null>(null);

  const matchedPairs = cards.filter((c) => c.matched).length / 2;

  const finishGame = async (won: boolean, remainingMoves: number, pairs: number) => {
    setPhase('ended');
    const reqMult = won ? Math.min(2.5, Math.round((1.5 + remainingMoves * 0.18) * 100) / 100) : 0;

    let payout = 0;
    let mult = 0;
    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'memory_match',
          stake,
          won,
          score: pairs,
          multiplier: reqMult,
        }),
      });
      const data = await res.json();
      payout = Number(data.payout) || 0;
      mult = Number(data.multiplier) || 0;
    } catch {
      mult = reqMult;
      payout = won ? Math.round(stake * reqMult * 100) / 100 : 0;
    }

    if (won) gameSound.playBigWin();
    else gameSound.playLoss();

    setResultModal({
      outcome: won ? 'win' : 'loss',
      betAmount: stake,
      payout,
      multiplier: mult,
      summary: won
        ? `১৬ চালের মধ্যেই সব ৮ জোড়া মিলিয়ে ফেলেছেন (বাকি চাল: ${remainingMoves})!`
        : `চাল শেষ হয়েছে (${pairs}/8 জোড়া মিলেছে)।`,
      scoreLabel: `ম্যাচড জোড়া: ${pairs} / 8`,
    });

    await onSettleRound({
      betAmount: stake,
      payout,
      multiplier: mult,
      outcome: won ? 'win' : 'loss',
      summary: `Memory Match: ${pairs}/8 Pairs (${mult}x)`,
      skipArenaModal: true,
    });
  };

  useEffect(() => {
    if (flippedIndices.length !== 2) return;
    setLocked(true);
    const [i1, i2] = flippedIndices;
    const isMatch = cards[i1].symbol === cards[i2].symbol;
    const nextMoves = movesLeft - 1;

    const timer = window.setTimeout(() => {
      if (isMatch) {
        const nextCards = cards.map((c, idx) =>
          idx === i1 || idx === i2 ? { ...c, matched: true } : c
        );
        setCards(nextCards);
        setMovesLeft(nextMoves);
        setFlippedIndices([]);
        setLocked(false);
        const totalPairs = nextCards.filter((c) => c.matched).length / 2;
        gameSound.playGemFind(totalPairs);

        if (totalPairs === 8) {
          void finishGame(true, nextMoves, 8);
        } else if (nextMoves <= 0) {
          void finishGame(false, 0, totalPairs);
        }
      } else {
        gameSound.playCardFlip();
        setMovesLeft(nextMoves);
        setFlippedIndices([]);
        setLocked(false);
        if (nextMoves <= 0) {
          void finishGame(false, 0, matchedPairs);
        }
      }
    }, 520);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flippedIndices]);

  const startGame = async () => {
    if (stake < meta.minBet || stake > availableBalance) {
      toast.error('ব্যালেন্স পর্যাপ্ত নয়');
      return;
    }
    const ok = await onPlaceWager(stake);
    if (!ok) return;
    gameSound.playCardDeal();
    setCards(createShuffledCards());
    setFlippedIndices([]);
    setMovesLeft(16);
    setLocked(false);
    setResultModal(null);
    setPhase('playing');
  };

  const handleCardTap = (idx: number) => {
    if (phase !== 'playing' || locked || movesLeft <= 0) return;
    if (cards[idx].matched || flippedIndices.includes(idx)) return;
    gameSound.playCardFlip();
    setFlippedIndices((prev) => [...prev, idx]);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div className="lg:col-span-8 bg-[#0b1322] border border-white/10 rounded-2xl p-4 sm:p-6 flex flex-col items-center space-y-4">
        <div className="w-full max-w-sm flex items-center justify-between text-xs bg-black/40 border border-white/10 rounded-xl px-4 py-2.5">
          <span className="font-black text-emerald-400">জোড়া: {matchedPairs}/8</span>
          <span className="font-black text-[#FFCC00]">বাকি চাল: {movesLeft}</span>
        </div>

        <div className="grid grid-cols-4 gap-2.5 sm:gap-3 w-full max-w-[360px]">
          {cards.map((c, idx) => {
            const revealed = c.matched || flippedIndices.includes(idx);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleCardTap(idx)}
                disabled={phase !== 'playing' || revealed || locked}
                className={`aspect-square rounded-2xl border-2 flex items-center justify-center text-3xl sm:text-4xl transition-all duration-200 cursor-pointer disabled:cursor-default ${
                  c.matched
                    ? 'bg-emerald-500/20 border-emerald-400 scale-95'
                    : revealed
                    ? 'bg-slate-800 border-[#FFCC00] scale-105'
                    : 'bg-gradient-to-br from-slate-800 to-slate-950 border-white/15 hover:border-amber-400/60'
                }`}
              >
                {revealed ? c.symbol : <span className="text-lg font-black text-amber-400/50">?</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="lg:col-span-4 bg-[#0b1322] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Brain size={16} className="text-[#FFCC00]" />
          <h3 className="text-sm font-black text-white">Memory Card Match</h3>
        </div>
        <p className="text-xs text-slate-400">
          ১৬ চালের মধ্যে সব ৮ জোড়া মিলিয়ে ফেলুন। কম চালে শেষ করলে ২.৫x পর্যন্ত পুরস্কার!
        </p>

        <QuickStakeBar
          stake={stake}
          onChange={setStake}
          min={meta.minBet}
          max={meta.maxBet}
          disabled={phase === 'playing'}
        />

        <button
          type="button"
          onClick={() => void startGame()}
          disabled={phase === 'playing'}
          className="w-full py-3 rounded-xl bg-[#FFCC00] hover:bg-[#ffd633] text-black font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
        >
          <Play size={16} className="fill-current" />
          {phase === 'playing' ? 'খেলা চলছে...' : 'গেম শুরু করুন'}
        </button>
      </div>

      {resultModal && (
        <RoundResultModal
          open={Boolean(resultModal)}
          gameName={game.nameEn}
          outcome={resultModal.outcome}
          betAmount={resultModal.betAmount}
          payout={resultModal.payout}
          multiplier={resultModal.multiplier}
          summary={resultModal.summary}
          scoreLabel={resultModal.scoreLabel}
          mode={mode}
          onClose={() => setResultModal(null)}
          onPlayAgain={() => {
            setResultModal(null);
            void startGame();
          }}
        />
      )}
    </div>
  );
}
