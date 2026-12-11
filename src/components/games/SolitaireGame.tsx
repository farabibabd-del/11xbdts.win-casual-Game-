import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Flag, Play, RotateCcw } from 'lucide-react';
import { GameComponentProps, QuickStakeBar, RoundResultData, RoundResultModal } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
const SUITS: Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUIT_SYM: Record<Suit, string> = { spades: '♠', hearts: '♥', clubs: '♣', diamonds: '♦' };

interface SolCard {
  id: string;
  suit: Suit;
  rankIdx: number; // 0..12
  faceUp: boolean;
}

function isRedSuit(s: Suit) {
  return s === 'hearts' || s === 'diamonds';
}

function dealSolitaire() {
  const deck: SolCard[] = [];
  for (const suit of SUITS) {
    for (let r = 0; r < 13; r++) {
      deck.push({ id: `${suit}-${r}`, suit, rankIdx: r, faceUp: false });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const tableau: SolCard[][] = Array.from({ length: 7 }, () => []);
  let cursor = 0;
  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      const card = { ...deck[cursor++], faceUp: row === col };
      tableau[col].push(card);
    }
  }
  return {
    tableau,
    stock: deck.slice(cursor),
    waste: [] as SolCard[],
    foundations: [[], [], [], []] as SolCard[][],
  };
}

export default function SolitaireGame({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState(50);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [tableau, setTableau] = useState<SolCard[][]>(() => dealSolitaire().tableau);
  const [stock, setStock] = useState<SolCard[]>([]);
  const [waste, setWaste] = useState<SolCard[]>([]);
  const [foundations, setFoundations] = useState<SolCard[][]>([[], [], [], []]);
  const [selected, setSelected] = useState<
    { source: 'waste' } | { source: 'tableau'; col: number; cardIdx: number } | null
  >(null);
  const [resultModal, setResultModal] = useState<RoundResultData | null>(null);

  const totalFoundationCards = useMemo(
    () => foundations.reduce((acc, f) => acc + f.length, 0),
    [foundations]
  );

  const settleGame = async (won: boolean, foundCount: number) => {
    setPhase('ended');
    const reqMult = won ? 3.0 : foundCount >= 28 ? 1.4 : foundCount >= 16 ? 0.6 : 0;

    let payout = 0;
    let mult = 0;
    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'solitaire',
          stake,
          won,
          score: foundCount,
          multiplier: reqMult,
        }),
      });
      const data = await res.json();
      payout = Number(data.payout) || 0;
      mult = Number(data.multiplier) || 0;
    } catch {
      mult = reqMult;
      payout = Math.round(stake * reqMult * 100) / 100;
    }

    if (payout >= stake) gameSound.playBigWin();
    else gameSound.playLoss();

    setResultModal({
      outcome: payout >= stake ? 'win' : 'loss',
      betAmount: stake,
      payout,
      multiplier: mult,
      summary: won
        ? 'অসাধারণ! ৫২টি কার্ডই ফাউন্ডেশনে সাজিয়ে সলিটেয়ার জিতেছেন!'
        : `ফাউন্ডেশনে ${foundCount}/52 কার্ড জমেছে (২৮+ কার্ডে জয়, ৫২ কার্ডে ৩.০x)।`,
      scoreLabel: `ফাউন্ডেশন: ${foundCount} / 52 কার্ড`,
    });

    await onSettleRound({
      betAmount: stake,
      payout,
      multiplier: mult,
      outcome: payout >= stake ? 'win' : 'loss',
      summary: `Solitaire: ${foundCount}/52 Foundation (${mult}x)`,
      skipArenaModal: true,
    });
  };

  const startGame = async () => {
    if (stake < meta.minBet || stake > availableBalance) {
      toast.error('ব্যালেন্স পর্যাপ্ত নয়');
      return;
    }
    const ok = await onPlaceWager(stake);
    if (!ok) return;
    gameSound.playCardDeal();
    const d = dealSolitaire();
    setTableau(d.tableau);
    setStock(d.stock);
    setWaste([]);
    setFoundations(d.foundations);
    setSelected(null);
    setResultModal(null);
    setPhase('playing');
  };

  const drawFromStock = () => {
    if (phase !== 'playing') return;
    setSelected(null);
    if (stock.length === 0) {
      if (waste.length === 0) return;
      setStock([...waste].reverse().map((c) => ({ ...c, faceUp: false })));
      setWaste([]);
      gameSound.playCardFlip();
      return;
    }
    const nextStock = [...stock];
    const drawn = { ...nextStock.pop()!, faceUp: true };
    setStock(nextStock);
    setWaste((w) => [...w, drawn]);
    gameSound.playCardDeal();
  };

  const tryMoveToFoundation = (card: SolCard, removeFn: () => void) => {
    const fIdx = SUITS.indexOf(card.suit);
    const targetPile = foundations[fIdx];
    const neededRank = targetPile.length;
    if (card.rankIdx !== neededRank) return false;

    const nextF = foundations.map((p, i) => (i === fIdx ? [...p, card] : p));
    setFoundations(nextF);
    removeFn();
    setSelected(null);
    gameSound.playGemFind(Math.min(7, (card.rankIdx % 6) + 1));

    const newTotal = nextF.reduce((acc, f) => acc + f.length, 0);
    if (newTotal === 52) {
      void settleGame(true, 52);
    }
    return true;
  };

  const handleFoundationClick = (fIdx: number) => {
    if (phase !== 'playing' || !selected) return;
    if (selected.source === 'waste') {
      const top = waste[waste.length - 1];
      if (top && SUITS.indexOf(top.suit) === fIdx) {
        tryMoveToFoundation(top, () => setWaste((w) => w.slice(0, -1)));
      }
    } else {
      const col = tableau[selected.col];
      if (selected.cardIdx !== col.length - 1) return;
      const top = col[col.length - 1];
      if (top && SUITS.indexOf(top.suit) === fIdx) {
        tryMoveToFoundation(top, () => {
          setTableau((prev) =>
            prev.map((c, idx) => {
              if (idx !== selected.col) return c;
              const trimmed = c.slice(0, -1);
              if (trimmed.length > 0) trimmed[trimmed.length - 1] = { ...trimmed[trimmed.length - 1], faceUp: true };
              return trimmed;
            })
          );
        });
      }
    }
  };

  const handleTableauClick = (targetColIdx: number, clickedCardIdx?: number) => {
    if (phase !== 'playing') return;
    const targetCol = tableau[targetColIdx];

    // If nothing selected -> select card or stack
    if (!selected) {
      if (clickedCardIdx === undefined || !targetCol[clickedCardIdx]?.faceUp) return;
      // Double-friendly fast check: if single top card fits foundation, send if tapped twice
      setSelected({ source: 'tableau', col: targetColIdx, cardIdx: clickedCardIdx });
      gameSound.playChip();
      return;
    }

    // Same card clicked again -> try auto-send top card to foundation
    if (
      selected.source === 'tableau' &&
      selected.col === targetColIdx &&
      selected.cardIdx === targetCol.length - 1
    ) {
      const top = targetCol[targetCol.length - 1];
      const moved = tryMoveToFoundation(top, () => {
        setTableau((prev) =>
          prev.map((c, idx) => {
            if (idx !== targetColIdx) return c;
            const trimmed = c.slice(0, -1);
            if (trimmed.length > 0) trimmed[trimmed.length - 1] = { ...trimmed[trimmed.length - 1], faceUp: true };
            return trimmed;
          })
        );
      });
      if (!moved) setSelected(null);
      return;
    }

    // Attempt move onto targetCol
    const movingCards: SolCard[] =
      selected.source === 'waste'
        ? waste.length > 0
          ? [waste[waste.length - 1]]
          : []
        : tableau[selected.col].slice(selected.cardIdx);

    if (movingCards.length === 0) {
      setSelected(null);
      return;
    }

    const lead = movingCards[0];
    const destTop = targetCol[targetCol.length - 1];
    const canDrop = destTop
      ? destTop.faceUp && isRedSuit(lead.suit) !== isRedSuit(destTop.suit) && lead.rankIdx === destTop.rankIdx - 1
      : lead.rankIdx === 12; // King on empty column

    if (!canDrop) {
      if (clickedCardIdx !== undefined && targetCol[clickedCardIdx]?.faceUp) {
        setSelected({ source: 'tableau', col: targetColIdx, cardIdx: clickedCardIdx });
        gameSound.playChip();
      } else {
        setSelected(null);
      }
      return;
    }

    if (selected.source === 'waste') {
      setWaste((w) => w.slice(0, -1));
      setTableau((prev) => prev.map((c, i) => (i === targetColIdx ? [...c, ...movingCards] : c)));
    } else {
      const srcCol = selected.col;
      const srcIdx = selected.cardIdx;
      setTableau((prev) =>
        prev.map((c, i) => {
          if (i === srcCol) {
            const rem = c.slice(0, srcIdx);
            if (rem.length > 0) rem[rem.length - 1] = { ...rem[rem.length - 1], faceUp: true };
            return rem;
          }
          if (i === targetColIdx) return [...c, ...movingCards];
          return c;
        })
      );
    }
    setSelected(null);
    gameSound.playCardDeal();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div className="lg:col-span-8 casino-felt border-4 border-[#4d2f18] rounded-2xl p-3 sm:p-4 space-y-4">
        {/* Top Row: Stock, Waste & 4 Foundations */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={drawFromStock}
              disabled={phase !== 'playing'}
              className="w-11 h-16 sm:w-14 sm:h-20 rounded-lg border-2 border-amber-300/70 bg-[#0b192e] flex flex-col items-center justify-center text-xs font-black text-amber-300 cursor-pointer hover:brightness-110"
            >
              {stock.length > 0 ? (
                <>
                  <span>11X</span>
                  <span className="text-[10px] text-white/70">{stock.length}</span>
                </>
              ) : (
                <RotateCcw size={16} />
              )}
            </button>

            <button
              type="button"
              disabled={phase !== 'playing' || waste.length === 0}
              onClick={() => {
                const top = waste[waste.length - 1];
                if (!top) return;
                if (selected?.source === 'waste') {
                  const moved = tryMoveToFoundation(top, () => setWaste((w) => w.slice(0, -1)));
                  if (!moved) setSelected(null);
                } else {
                  setSelected({ source: 'waste' });
                  gameSound.playChip();
                }
              }}
              className={`w-11 h-16 sm:w-14 sm:h-20 rounded-lg border-2 flex flex-col items-center justify-center font-black transition cursor-pointer ${
                waste.length > 0
                  ? `bg-[#fcfaf2] ${
                      selected?.source === 'waste'
                        ? 'border-[#FFCC00] ring-2 ring-[#FFCC00]'
                        : 'border-stone-300'
                    } ${isRedSuit(waste[waste.length - 1].suit) ? 'text-red-600' : 'text-slate-900'}`
                  : 'border-white/15 bg-black/25 text-white/25'
              }`}
            >
              {waste.length > 0 && (
                <>
                  <span className="text-xs sm:text-sm">{RANKS[waste[waste.length - 1].rankIdx]}</span>
                  <span className="text-sm sm:text-base">{SUIT_SYM[waste[waste.length - 1].suit]}</span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {SUITS.map((s, fIdx) => {
              const pile = foundations[fIdx];
              const top = pile[pile.length - 1];
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => handleFoundationClick(fIdx)}
                  className={`w-11 h-16 sm:w-14 sm:h-20 rounded-lg border-2 flex flex-col items-center justify-center font-black cursor-pointer transition ${
                    top
                      ? `bg-[#fcfaf2] border-amber-400 ${isRedSuit(top.suit) ? 'text-red-600' : 'text-slate-900'}`
                      : 'border-emerald-300/35 bg-black/25 text-emerald-200/50'
                  }`}
                >
                  {top ? (
                    <>
                      <span className="text-xs sm:text-sm">{RANKS[top.rankIdx]}</span>
                      <span className="text-sm sm:text-base">{SUIT_SYM[top.suit]}</span>
                    </>
                  ) : (
                    <span className="text-base">{SUIT_SYM[s]}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 7 Tableau Columns */}
        <div className="grid grid-cols-7 gap-1 sm:gap-2 min-h-[240px]">
          {tableau.map((col, colIdx) => (
            <div key={colIdx} className="flex flex-col items-center">
              {col.length === 0 ? (
                <button
                  type="button"
                  onClick={() => handleTableauClick(colIdx)}
                  className="w-full h-14 sm:h-16 rounded-lg border border-dashed border-white/25 bg-black/20 text-[10px] text-white/40 cursor-pointer"
                >
                  K
                </button>
              ) : (
                col.map((card, cIdx) => {
                  const isSel =
                    selected?.source === 'tableau' &&
                    selected.col === colIdx &&
                    cIdx >= selected.cardIdx;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      disabled={phase !== 'playing' || !card.faceUp}
                      onClick={() => handleTableauClick(colIdx, cIdx)}
                      style={{ marginTop: cIdx === 0 ? 0 : card.faceUp ? '-36px' : '-44px' }}
                      className={`w-full h-14 sm:h-[72px] rounded-md sm:rounded-lg border px-1 py-0.5 flex flex-col items-start justify-start font-black text-[10px] sm:text-xs shadow-md transition ${
                        card.faceUp
                          ? `bg-[#fcfaf2] cursor-pointer ${
                              isSel ? 'border-[#FFCC00] ring-2 ring-[#FFCC00]' : 'border-stone-400'
                            } ${isRedSuit(card.suit) ? 'text-red-600' : 'text-slate-900'}`
                          : 'bg-[#0b192e] border-amber-400/50 cursor-default'
                      }`}
                    >
                      {card.faceUp && (
                        <span className="leading-none">
                          {RANKS[card.rankIdx]}
                          {SUIT_SYM[card.suit]}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-4 bg-[#0b1322] border border-white/10 rounded-2xl p-4 space-y-4">
        <div>
          <h3 className="text-sm font-black text-white">Klondike Solitaire</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            ফাউন্ডেশন: {totalFoundationCards}/52 · ট্যাপ করে সিলেক্ট করুন, দ্বিতীয়বার ট্যাপে ফাউন্ডেশনে পাঠান।
          </p>
        </div>

        <QuickStakeBar
          stake={stake}
          onChange={setStake}
          min={meta.minBet}
          max={meta.maxBet}
          disabled={phase === 'playing'}
        />

        {phase !== 'playing' ? (
          <button
            type="button"
            onClick={() => void startGame()}
            className="w-full py-3 rounded-xl bg-[#FFCC00] hover:bg-[#ffd633] text-black font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <Play size={16} className="fill-current" />
            খেলা শুরু করুন (Win 3.0x)
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void settleGame(totalFoundationCards === 52, totalFoundationCards)}
            className="w-full py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 text-emerald-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
          >
            <Flag size={14} />
            রাউন্ড সম্পন্ন করুন ({totalFoundationCards}/52)
          </button>
        )}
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
