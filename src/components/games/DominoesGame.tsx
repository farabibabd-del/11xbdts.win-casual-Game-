import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Layers, Play } from 'lucide-react';
import { GameComponentProps, QuickStakeBar, RoundResultData, RoundResultModal } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';
import {
  MultiplayerTableStrip,
  humanDelayMs,
  pickDisplayFallbackName,
  useMultiplayerRoom,
} from '../../hooks/useMultiplayerRoom';

interface DominoTile {
  id: string;
  a: number;
  b: number;
}

function createDominoDeck(): DominoTile[] {
  const deck: DominoTile[] = [];
  for (let i = 0; i <= 6; i++) {
    for (let j = i; j <= 6; j++) {
      deck.push({ id: `${i}-${j}`, a: i, b: j });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[k]] = [deck[k], deck[i]];
  }
  return deck;
}

function tilePipsTotal(tiles: DominoTile[]): number {
  return tiles.reduce((acc, t) => acc + t.a + t.b, 0);
}

const DominoPips: React.FC<{ val: number }> = ({ val }) => {
  const map: Record<number, number[]> = {
    0: [],
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  const set = new Set(map[val] || []);
  return (
    <div className="grid grid-cols-3 grid-rows-3 gap-[1.5px] w-5 h-5 sm:w-6 sm:h-6 p-0.5">
      {Array.from({ length: 9 }, (_, idx) => (
        <span key={idx} className="flex items-center justify-center">
          {set.has(idx) && <span className="w-1.5 h-1.5 rounded-full bg-slate-900" />}
        </span>
      ))}
    </div>
  );
};

export default function DominoesGame({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [seatCount, setSeatCount] = useState<2 | 4>(2);
  const [stake, setStake] = useState(50);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [hands, setHands] = useState<DominoTile[][]>([[], []]);
  const [boneyard, setBoneyard] = useState<DominoTile[]>([]);
  const [chain, setChain] = useState<DominoTile[]>([]);
  const [activeSeat, setActiveSeat] = useState<number>(0);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [passStreak, setPassStreak] = useState(0);
  const [status, setStatus] = useState('টাইলস মেলাতে ম্যাচ শুরু করুন');
  const [resultModal, setResultModal] = useState<RoundResultData | null>(null);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const settledRef = useRef(false);

  const leftEnd = chain.length > 0 ? chain[0].a : null;
  const rightEnd = chain.length > 0 ? chain[chain.length - 1].b : null;
  const winMultiplier = seatCount === 4 ? 3.5 : 2.1;

  const canPlayTile = (t: DominoTile, curChain = chain): { left: boolean; right: boolean } => {
    if (curChain.length === 0) return { left: true, right: true };
    const l = curChain[0].a;
    const r = curChain[curChain.length - 1].b;
    return {
      left: t.a === l || t.b === l,
      right: t.a === r || t.b === r,
    };
  };

  const finishMatch = async (
    outcome: 'win' | 'loss' | 'push',
    reason: string,
    notifyRemote = false,
    finalHands = hands
  ) => {
    if (settledRef.current) return;
    settledRef.current = true;
    setPhase('ended');
    setRoomPhase('lobby');
    if (notifyRemote) {
      sendMove({ finished: true, senderOutcome: outcome, reason });
    }
    const reqMult = outcome === 'win' ? winMultiplier : outcome === 'push' ? 1.0 : 0;
    let payout = 0;
    let mult = 0;
    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'dominoes',
          stake,
          won: outcome === 'win',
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

    if (outcome === 'win') gameSound.playBigWin();
    else if (outcome === 'push') gameSound.playCashout();
    else gameSound.playLoss();

    const myPips = tilePipsTotal(finalHands[clampedMySeat] || []);
    const otherBest = Math.min(
      ...finalHands
        .filter((_, i) => i !== clampedMySeat)
        .map((h) => tilePipsTotal(h))
    );

    setResultModal({
      outcome,
      betAmount: stake,
      payout,
      multiplier: mult,
      summary: reason,
      scoreLabel: `বাকি পিপ: আপনি ${myPips} · সেরা প্রতিপক্ষ ${Number.isFinite(otherBest) ? otherBest : 0}`,
    });

    await onSettleRound({
      betAmount: stake,
      payout,
      multiplier: mult,
      outcome,
      summary: `Dominoes ${seatCount}P: ${reason}`,
      skipArenaModal: true,
    });
  };

  const {
    room,
    mySeatIndex,
    connected,
    sendMove,
    setRoomPhase,
    username,
  } = useMultiplayerRoom({
    gameId: game.id,
    mode,
    seatCount,
    onRemoteMove: (move) => {
      if (!move || phaseRef.current !== 'playing') return;
      if (move.finished) {
        const oppRes = move.senderOutcome as 'win' | 'loss' | 'push';
        const myRes: 'win' | 'loss' | 'push' =
          oppRes === 'win' ? 'loss' : oppRes === 'loss' ? 'win' : 'push';
        void finishMatch(myRes, move.reason || 'ম্যাচ সমাপ্ত হয়েছে', false);
        return;
      }
      if (Array.isArray(move.chain)) setChain(move.chain);
      if (Array.isArray(move.boneyard)) setBoneyard(move.boneyard);
      if (typeof move.senderSeat === 'number' && typeof move.senderHandCount === 'number') {
        setHands((prev) =>
          prev.map((h, idx) =>
            idx === move.senderSeat ? h.slice(0, move.senderHandCount) : h
          )
        );
      }
      if (typeof move.passStreak === 'number') setPassStreak(move.passStreak);
      if (typeof move.activeSeat === 'number') setActiveSeat(move.activeSeat);
      if (move.sound === 'deal') gameSound.playCardDeal();
      else gameSound.playChessMove();
      if (move.statusText) setStatus(move.statusText);
    },
  });

  const clampedMySeat = Math.min(seatCount - 1, mySeatIndex);
  const playerHand = hands[clampedMySeat] || [];
  const isMyTurn = phase === 'playing' && activeSeat === clampedMySeat;

  const getSeatName = (idx: number) => {
    if (idx === clampedMySeat) return username || 'আপনি';
    return room?.seats[idx]?.name || pickDisplayFallbackName(idx);
  };

  const placeOnChain = (
    currentChain: DominoTile[],
    tile: DominoTile,
    side: 'left' | 'right'
  ): DominoTile[] => {
    if (currentChain.length === 0) return [tile];
    if (side === 'left') {
      const target = currentChain[0].a;
      const oriented = tile.b === target ? tile : { ...tile, a: tile.b, b: tile.a };
      return [oriented, ...currentChain];
    }
    const target = currentChain[currentChain.length - 1].b;
    const oriented = tile.a === target ? tile : { ...tile, a: tile.b, b: tile.a };
    return [...currentChain, oriented];
  };

  const resolveBlockedRound = (curHands: DominoTile[][], notify = false) => {
    const pipTotals = curHands.map((h) => tilePipsTotal(h));
    const minPip = Math.min(...pipTotals);
    const winners = pipTotals
      .map((p, idx) => (p === minPip ? idx : -1))
      .filter((idx) => idx !== -1);

    if (winners.includes(clampedMySeat) && winners.length === 1) {
      void finishMatch('win', 'বোর্ড ব্লক হয়েছে — আপনার পিপ সবচেয়ে কম থাকায় আপনি জয়ী!', notify, curHands);
    } else if (winners.includes(clampedMySeat)) {
      void finishMatch('push', 'বোর্ড ব্লক হয়েছে — সমান সর্বনিম্ন পিপ থাকায় ড্র!', notify, curHands);
    } else {
      const wName = getSeatName(winners[0]);
      void finishMatch('loss', `বোর্ড ব্লক হয়েছে — ${wName}-এর পিপ সবচেয়ে কম।`, notify, curHands);
    }
  };

  // Automated turn for seats without a connected remote player (natural human delay)
  useEffect(() => {
    if (phase !== 'playing' || activeSeat === clampedMySeat) return;
    const seatMeta = room?.seats[activeSeat];
    const isRemoteReal = Boolean(seatMeta && !seatMeta.isBot && seatMeta.connected);
    if (isRemoteReal) return;

    const thinkDelay = humanDelayMs(780, 1820);
    const t = window.setTimeout(() => {
      const hand = [...(hands[activeSeat] || [])];
      const yard = [...boneyard];
      const actorName = getSeatName(activeSeat);

      const findPlayable = (h: DominoTile[]) => {
        for (const tile of h) {
          const fit = canPlayTile(tile, chain);
          if (fit.left) return { tile, side: 'left' as const };
          if (fit.right) return { tile, side: 'right' as const };
        }
        return null;
      };

      let chosen = findPlayable(hand);
      while (!chosen && yard.length > 0) {
        const drawn = yard.shift()!;
        hand.push(drawn);
        chosen = findPlayable([drawn]);
      }

      const nextHands = hands.map((h, idx) => (idx === activeSeat ? hand : h));
      const nextTurn = (activeSeat + 1) % seatCount;

      if (!chosen) {
        gameSound.playChip();
        const nextPass = passStreak + 1;
        setHands(nextHands);
        setBoneyard(yard);
        setPassStreak(nextPass);
        if (nextPass >= seatCount) {
          resolveBlockedRound(nextHands, false);
          return;
        }
        setActiveSeat(nextTurn);
        setStatus(
          nextTurn === clampedMySeat
            ? `${actorName} পাস করেছে — এবার আপনার চাল!`
            : `${actorName} পাস করেছে — ${getSeatName(nextTurn)}-এর চাল...`
        );
        return;
      }

      const nextActorHand = hand.filter((x) => x.id !== chosen!.tile.id);
      const updatedHands = nextHands.map((h, idx) => (idx === activeSeat ? nextActorHand : h));
      const nextChain = placeOnChain(chain, chosen.tile, chosen.side);
      gameSound.playChessMove();
      setHands(updatedHands);
      setBoneyard(yard);
      setChain(nextChain);
      setPassStreak(0);

      if (nextActorHand.length === 0) {
        void finishMatch('loss', `${actorName} সব টাইল শেষ করেছে।`, false, updatedHands);
      } else {
        setActiveSeat(nextTurn);
        setStatus(
          nextTurn === clampedMySeat
            ? 'আপনার চাল — একটি টাইল সিলেক্ট করে প্রান্তে বসান।'
            : `${actorName} টাইল বসিয়েছে — ${getSeatName(nextTurn)} খেলছে...`
        );
      }
    }, thinkDelay);

    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, activeSeat, clampedMySeat, room, hands, boneyard, chain, passStreak, seatCount]);

  const startMatch = async () => {
    if (stake < meta.minBet || stake > availableBalance) {
      toast.error('ব্যালেন্স পর্যাপ্ত নয়');
      return;
    }
    const ok = await onPlaceWager(stake);
    if (!ok) return;
    gameSound.playCardDeal();
    settledRef.current = false;
    const deck = createDominoDeck();
    const tilesPerPlayer = seatCount === 4 ? 5 : 7;
    const dealtHands: DominoTile[][] = [];
    for (let i = 0; i < seatCount; i++) {
      dealtHands.push(deck.slice(i * tilesPerPlayer, (i + 1) * tilesPerPlayer));
    }
    setHands(dealtHands);
    setBoneyard(deck.slice(seatCount * tilesPerPlayer));
    setChain([]);
    setSelectedTileId(null);
    setPassStreak(0);
    setResultModal(null);
    setActiveSeat(0);
    setPhase('playing');
    setRoomPhase('playing');
    setStatus(
      clampedMySeat === 0
        ? 'যেকোনো টাইল দিয়ে বোর্ড শুরু করুন।'
        : `${getSeatName(0)} প্রথম টাইল বসাচ্ছে...`
    );
  };

  const playSelectedOnSide = (side: 'left' | 'right', directTile?: DominoTile) => {
    if (!isMyTurn) return;
    const tile = directTile || playerHand.find((t) => t.id === selectedTileId);
    if (!tile) return;

    const fit = canPlayTile(tile);
    if ((side === 'left' && !fit.left) || (side === 'right' && !fit.right)) {
      toast.error('এই প্রান্তে সংখ্যা মিলছে না');
      return;
    }

    const nextMyHand = playerHand.filter((t) => t.id !== tile.id);
    const nextHands = hands.map((h, idx) => (idx === clampedMySeat ? nextMyHand : h));
    const nextChain = placeOnChain(chain, tile, side);
    gameSound.playChessMove();
    setHands(nextHands);
    setChain(nextChain);
    setSelectedTileId(null);
    setPassStreak(0);

    if (nextMyHand.length === 0) {
      sendMove({
        chain: nextChain,
        boneyard,
        senderSeat: clampedMySeat,
        senderHandCount: 0,
        passStreak: 0,
      });
      void finishMatch('win', 'আপনি সব টাইল শেষ করে ডোমিনো জিতেছেন!', true, nextHands);
    } else {
      const nextTurn = (clampedMySeat + 1) % seatCount;
      const nextName = getSeatName(nextTurn);
      setActiveSeat(nextTurn);
      setStatus(`${nextName} টাইল খুঁজছে...`);
      sendMove({
        chain: nextChain,
        boneyard,
        senderSeat: clampedMySeat,
        senderHandCount: nextMyHand.length,
        passStreak: 0,
        activeSeat: nextTurn,
        statusText: `${nextName}-এর চাল`,
      });
    }
  };

  const handleDrawOrPass = () => {
    if (!isMyTurn) return;
    if (boneyard.length > 0) {
      const nextYard = [...boneyard];
      const drawn = nextYard.shift()!;
      gameSound.playCardDeal();
      setBoneyard(nextYard);
      const nextMyHand = [...playerHand, drawn];
      setHands((prev) => prev.map((h, idx) => (idx === clampedMySeat ? nextMyHand : h)));
      setStatus(`নতুন টাইল [${drawn.a}|${drawn.b}] নেওয়া হয়েছে`);
      sendMove({
        boneyard: nextYard,
        senderSeat: clampedMySeat,
        senderHandCount: nextMyHand.length,
        sound: 'deal',
      });
      return;
    }
    const nextPass = passStreak + 1;
    setPassStreak(nextPass);
    if (nextPass >= seatCount) {
      resolveBlockedRound(hands, true);
      return;
    }
    const nextTurn = (clampedMySeat + 1) % seatCount;
    const nextName = getSeatName(nextTurn);
    setActiveSeat(nextTurn);
    setStatus(`আপনি পাস করেছেন — ${nextName}-এর চাল।`);
    sendMove({
      passStreak: nextPass,
      activeSeat: nextTurn,
      statusText: `${username} পাস করেছে — ${nextName}-এর চাল।`,
    });
  };

  const playerHasMove = playerHand.some((t) => {
    const f = canPlayTile(t);
    return f.left || f.right;
  });

  return (
    <div className="space-y-3">
      <MultiplayerTableStrip
        room={room}
        mySeatIndex={mySeatIndex}
        connected={connected}
        seatCount={seatCount}
        onSeatCountChange={setSeatCount}
        lockSeatCount={phase === 'playing'}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 bg-[#0b1322] border border-white/10 rounded-2xl p-3 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {Array.from({ length: seatCount }, (_, idx) => {
                if (idx === clampedMySeat) return null;
                return (
                  <span
                    key={idx}
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${
                      phase === 'playing' && activeSeat === idx
                        ? 'bg-[#FFCC00]/15 border-[#FFCC00]/50 text-[#FFCC00]'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    {getSeatName(idx)}: {hands[idx]?.length ?? 0}
                  </span>
                );
              })}
            </div>
            <span className="font-semibold text-amber-300">{status}</span>
            <span className="font-bold text-slate-300">বোর্ডের বাইরে: {boneyard.length}</span>
          </div>

          <div className="casino-felt rounded-2xl border-4 border-[#4b2e19] p-4 min-h-[175px] flex flex-col items-center justify-center gap-3 overflow-x-auto">
            {chain.length === 0 ? (
              <p className="text-xs text-emerald-200/80 font-medium">
                {phase === 'playing'
                  ? 'বোর্ডে প্রথম টাইল বসাতে নিচের হাতে থাকা টাইল চাপুন'
                  : 'ম্যাচ শুরু করতে পাশে Start চাপুন'}
              </p>
            ) : (
              <div className="flex items-center gap-1.5 flex-wrap justify-center">
                {selectedTileId &&
                  (() => {
                    const sel = playerHand.find((t) => t.id === selectedTileId);
                    return sel && canPlayTile(sel).left ? (
                      <button
                        type="button"
                        onClick={() => playSelectedOnSide('left')}
                        className="px-2.5 py-2 rounded-lg bg-emerald-400 text-black font-black text-xs animate-pulse cursor-pointer"
                      >
                        + বাম ({leftEnd})
                      </button>
                    ) : null;
                  })()}

                {chain.map((t, idx) => (
                  <div
                    key={`${t.id}-${idx}`}
                    className="inline-flex items-center bg-[#fcfaf2] rounded-lg border-2 border-stone-300 shadow-md p-0.5"
                  >
                    <DominoPips val={t.a} />
                    <div className="w-[1.5px] h-5 bg-stone-400 mx-0.5" />
                    <DominoPips val={t.b} />
                  </div>
                ))}

                {selectedTileId &&
                  (() => {
                    const sel = playerHand.find((t) => t.id === selectedTileId);
                    return sel && canPlayTile(sel).right ? (
                      <button
                        type="button"
                        onClick={() => playSelectedOnSide('right')}
                        className="px-2.5 py-2 rounded-lg bg-emerald-400 text-black font-black text-xs animate-pulse cursor-pointer"
                      >
                        + ডান ({rightEnd})
                      </button>
                    ) : null;
                  })()}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="font-bold">আপনার টাইলস ({playerHand.length})</span>
              {isMyTurn && !playerHasMove && (
                <button
                  type="button"
                  onClick={handleDrawOrPass}
                  className="px-3 py-1 rounded-lg bg-amber-500 text-black font-black cursor-pointer"
                >
                  {boneyard.length > 0 ? 'নতুন টাইল নিন' : 'পাস করুন'}
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {playerHand.map((t) => {
                const fit = canPlayTile(t);
                const playable = isMyTurn && (fit.left || fit.right);
                const isSel = selectedTileId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!playable}
                    onClick={() => {
                      if (chain.length === 0) {
                        playSelectedOnSide('right', t);
                      } else if (fit.left && !fit.right) {
                        playSelectedOnSide('left', t);
                      } else if (!fit.left && fit.right) {
                        playSelectedOnSide('right', t);
                      } else {
                        gameSound.playChip();
                        setSelectedTileId(isSel ? null : t.id);
                      }
                    }}
                    className={`flex flex-col items-center bg-[#fcfaf2] rounded-lg border-2 p-1 transition ${
                      isSel
                        ? 'border-[#FFCC00] ring-2 ring-[#FFCC00] -translate-y-1'
                        : playable
                        ? 'border-emerald-400 hover:-translate-y-0.5 cursor-pointer'
                        : 'border-stone-500 opacity-50 cursor-not-allowed'
                    }`}
                  >
                    <DominoPips val={t.a} />
                    <div className="h-[1.5px] w-5 bg-stone-400 my-0.5" />
                    <DominoPips val={t.b} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#0b1322] border border-white/10 rounded-2xl p-4 space-y-4">
          <div className="flex items-center gap-2">
            <Layers size={16} className="text-[#FFCC00]" />
            <h3 className="text-sm font-black text-white">Dominoes ({seatCount} জন)</h3>
          </div>
          <p className="text-xs text-slate-400">
            সবার আগে হাতের সব টাইল মিলিয়ে শেষ করলে জিতে নিন{' '}
            <span className="text-[#FFCC00] font-bold">{winMultiplier}x</span> পুরস্কার!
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
            onClick={() => void startMatch()}
            disabled={phase === 'playing'}
            className="w-full py-3 rounded-xl bg-[#FFCC00] hover:bg-[#ffd633] text-black font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
          >
            <Play size={16} className="fill-current" />
            {phase === 'playing' ? 'ম্যাচ চলছে...' : 'ম্যাচ শুরু করুন'}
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
              void startMatch();
            }}
          />
        )}
      </div>
    </div>
  );
}
