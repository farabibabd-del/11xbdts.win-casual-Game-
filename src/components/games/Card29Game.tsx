import React, { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Crown, Eye, RotateCcw, Sparkles } from 'lucide-react';
import { GameComponentProps, PlayingCardData, PlayingCardView, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';
import {
  MultiplayerTableStrip,
  humanDelayMs,
  pickDisplayFallbackName,
  useMultiplayerRoom,
} from '../../hooks/useMultiplayerRoom';

type Suit = PlayingCardData['suit'];
type Seat = 'south' | 'west' | 'north' | 'east';

interface Card29 extends PlayingCardData {
  points: number;
  power: number;
}

const SUIT_SYMBOL: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

const SUIT_NAME: Record<Suit, string> = {
  spades: 'Spades ♠',
  hearts: 'Hearts ♥',
  diamonds: 'Diamonds ♦',
  clubs: 'Clubs ♣',
};

const SEATS: Seat[] = ['south', 'west', 'north', 'east'];

function nextSeat(s: Seat): Seat {
  return SEATS[(SEATS.indexOf(s) + 1) % 4];
}

function isSameTeam(a: Seat, b: Seat): boolean {
  return (a === 'south' || a === 'north') === (b === 'south' || b === 'north');
}

function createDeck29(): Card29[] {
  const specs: Array<{ rank: string; points: number; power: number }> = [
    { rank: 'J', points: 3, power: 8 },
    { rank: '9', points: 2, power: 7 },
    { rank: 'A', points: 1, power: 6 },
    { rank: '10', points: 1, power: 5 },
    { rank: 'K', points: 0, power: 4 },
    { rank: 'Q', points: 0, power: 3 },
    { rank: '8', points: 0, power: 2 },
    { rank: '7', points: 0, power: 1 },
  ];
  const deck: Card29[] = [];
  (['spades', 'hearts', 'diamonds', 'clubs'] as Suit[]).forEach((suit) => {
    specs.forEach((sp) => {
      deck.push({
        rank: sp.rank,
        suit,
        label: `${sp.rank}${SUIT_SYMBOL[suit]}`,
        points: sp.points,
        power: sp.power,
      });
    });
  });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function createCallBridgeDeck(): Card29[] {
  const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const deck: Card29[] = [];
  (['spades', 'hearts', 'diamonds', 'clubs'] as Suit[]).forEach((suit) => {
    ranks.forEach((rank, idx) => {
      deck.push({
        rank,
        suit,
        label: `${rank}${SUIT_SYMBOL[suit]}`,
        points: 0,
        power: idx + 2,
      });
    });
  });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function pickTrickWinner(
  plays: Array<{ seat: Seat; card: Card29 }>,
  ledSuit: Suit,
  trump: Suit | null,
  trumpOpen: boolean
): Seat {
  let best = plays[0];
  for (let i = 1; i < plays.length; i++) {
    const cur = plays[i];
    const bestIsTrump = trumpOpen && trump !== null && best.card.suit === trump;
    const curIsTrump = trumpOpen && trump !== null && cur.card.suit === trump;

    if (curIsTrump && !bestIsTrump) {
      best = cur;
    } else if (curIsTrump && bestIsTrump) {
      if (cur.card.power > best.card.power) best = cur;
    } else if (!bestIsTrump && cur.card.suit === ledSuit) {
      if (best.card.suit !== ledSuit || cur.card.power > best.card.power) {
        best = cur;
      }
    }
  }
  return best.seat;
}

export default function Card29Game({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const isCallBridge = game.id.includes('bridge') || game.id.includes('break');
  const isMarriageMode = game.id.includes('marriage');

  const [seatCount, setSeatCount] = useState<2 | 4>(4);
  const { room, mySeatIndex, connected, setRoomPhase } = useMultiplayerRoom({
    gameId: game.id,
    mode,
    seatCount,
  });
  const westName = room?.seats?.[1]?.name || pickDisplayFallbackName(1);
  const northName = room?.seats?.[seatCount === 2 ? 1 : 2]?.name || pickDisplayFallbackName(2);
  const eastName = room?.seats?.[3]?.name || pickDisplayFallbackName(3);
  const activeSeats: Seat[] = seatCount === 2 ? ['south', 'north'] : SEATS;

  const getNextActiveSeat = (s: Seat): Seat => {
    const idx = activeSeats.indexOf(s);
    return activeSeats[(idx + 1) % activeSeats.length];
  };

  const isOurSeat = (s: Seat): boolean =>
    seatCount === 2 ? s === 'south' : isSameTeam(s, 'south');

  const seatDisplayName = (s: Seat): string =>
    s === 'south' ? 'আপনি' : s === 'west' ? westName : s === 'north' ? northName : eastName;

  const [stake, setStake] = useState<number>(50);
  const [phase, setPhase] = useState<'idle' | 'bidding' | 'pick_trump' | 'playing' | 'finished'>('idle');

  const [hands, setHands] = useState<Record<Seat, Card29[]>>({
    south: [],
    west: [],
    north: [],
    east: [],
  });
  const [reservePool, setReservePool] = useState<Card29[]>([]);

  // Bidding & Trump State
  const [bidTarget, setBidTarget] = useState<number>(isCallBridge ? 3 : 17);
  const [bidderSeat, setBidderSeat] = useState<Seat>('south');
  const [trumpSuit, setTrumpSuit] = useState<Suit | null>(isCallBridge ? 'spades' : null);
  const [trumpRevealed, setTrumpRevealed] = useState<boolean>(isCallBridge);
  const [marriageBonusUsed, setMarriageBonusUsed] = useState<boolean>(false);

  // Trick State
  const [turnSeat, setTurnSeat] = useState<Seat>('south');
  const [currentTrick, setCurrentTrick] = useState<Array<{ seat: Seat; card: Card29 }>>([]);
  const [ourPoints, setOurPoints] = useState<number>(0);
  const [oppPoints, setOppPoints] = useState<number>(0);
  const [ourTricks, setOurTricks] = useState<number>(0);
  const [oppTricks, setOppTricks] = useState<number>(0);
  const [tricksCompleted, setTricksCompleted] = useState<number>(0);
  const [statusMsg, setStatusMsg] = useState<string>(
    isCallBridge
      ? 'Call Bridge খেলতে DEAL HANDS চাপুন — Spades (♠) সর্বদা Trump!'
      : '29 কার্ড গেম খেলতে DEAL HANDS চাপুন — ৪ কার্ড দেখে বিড ও Trump সেট করুন!'
  );

  const timerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const ledSuit: Suit | null = currentTrick.length > 0 ? currentTrick[0].card.suit : null;

  const legalSouthCardIndices = useMemo(() => {
    if (phase !== 'playing' || turnSeat !== 'south') return new Set<number>();
    const myHand = hands.south;
    if (!ledSuit) return new Set(myHand.map((_, i) => i));
    const hasLed = myHand.some((c) => c.suit === ledSuit);
    if (hasLed) {
      return new Set(
        myHand.map((c, i) => (c.suit === ledSuit ? i : -1)).filter((i) => i !== -1)
      );
    }
    return new Set(myHand.map((_, i) => i));
  }, [phase, turnSeat, hands.south, ledSuit]);

  const finishMatch = async (
    finalOurPts: number,
    finalOppPts: number,
    finalOurTricks: number,
    finalOppTricks: number,
    effectiveTarget: number,
    bSeat: Seat
  ) => {
    setPhase('finished');
    setRoomPhase('lobby');

    let won = false;
    let mult = 0;

    if (isCallBridge) {
      won = finalOurTricks >= effectiveTarget && finalOurTricks >= finalOppTricks;
      mult = won ? (effectiveTarget >= 5 ? 2.4 : 2.0) : 0;
    } else {
      const weBid = isOurSeat(bSeat);
      won = weBid ? finalOurPts >= effectiveTarget : finalOppPts < effectiveTarget;
      mult = won ? (effectiveTarget >= 20 ? 2.4 : 2.0) : 0;
    }

    let payout = 0;
    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'card_29',
          stake,
          won,
          multiplier: mult,
        }),
      });
      const data = await res.json();
      payout = Number(data.payout) || 0;
      mult = Number(data.multiplier) || 0;
    } catch {
      payout = won ? Math.round(stake * mult * 100) / 100 : 0;
    }

    if (won) {
      gameSound.playBigWin();
      toast.success(`রাউন্ড জিতেছেন! ৳${payout.toFixed(2)}`);
      setStatusMsg(
        isCallBridge
          ? `চমৎকার! ${finalOurTricks} ট্রিক জিতে টার্গেট পূরণ (+৳${payout.toFixed(2)})`
          : `জয়! আপনাদের পয়েন্ট ${finalOurPts} (Target ${effectiveTarget}) (+৳${payout.toFixed(2)})`
      );
    } else {
      gameSound.playLoss();
      toast.error('প্রতিপক্ষ রাউন্ড জিতেছে!');
      setStatusMsg(
        isCallBridge
          ? `টার্গেট পূরণ হয়নি (${finalOurTricks}/${effectiveTarget} ট্রিক)`
          : `পরাজয়! আপনার টিম ${finalOurPts} vs প্রতিপক্ষ ${finalOppPts}`
      );
    }

    await onSettleRound({
      betAmount: stake,
      payout,
      multiplier: mult,
      outcome: won ? 'win' : 'loss',
      summary: isCallBridge
        ? `Call Bridge ${finalOurTricks}/${effectiveTarget} Tricks`
        : `29 Card ${finalOurPts} vs ${finalOppPts} (Bid ${effectiveTarget})`,
    });
  };

  const playCardFromSeat = (
    seat: Seat,
    cardIndex: number,
    curHands: Record<Seat, Card29[]>,
    curTrick: Array<{ seat: Seat; card: Card29 }>,
    curOurPts: number,
    curOppPts: number,
    curOurTricks: number,
    curOppTricks: number,
    curCompleted: number,
    curTrump: Suit | null,
    curTrumpOpen: boolean,
    curTarget: number,
    curBidder: Seat
  ) => {
    const hand = [...curHands[seat]];
    const [played] = hand.splice(cardIndex, 1);
    const nextHands = { ...curHands, [seat]: hand };
    const nextTrick = [...curTrick, { seat, card: played }];

    gameSound.playCardDeal();
    setHands(nextHands);
    setCurrentTrick(nextTrick);

    let nextTrumpOpen = curTrumpOpen;
    if (!curTrumpOpen && curTrump && curTrick.length > 0 && played.suit === curTrump) {
      // If opponent is void in led suit and plays trump suit card, reveal trump
      const hadLed = curHands[seat].some((c) => c.suit === curTrick[0].card.suit);
      if (!hadLed) {
        nextTrumpOpen = true;
        setTrumpRevealed(true);
        gameSound.playCardFlip();
        toast(`Trump Revealed: ${SUIT_NAME[curTrump]}`);
      }
    }

    if (nextTrick.length < activeSeats.length) {
      const nxt = getNextActiveSeat(seat);
      setTurnSeat(nxt);
      if (nxt !== 'south') {
        scheduleAiPlay(
          nxt,
          nextHands,
          nextTrick,
          curOurPts,
          curOppPts,
          curOurTricks,
          curOppTricks,
          curCompleted,
          curTrump,
          nextTrumpOpen,
          curTarget,
          curBidder
        );
      }
      return;
    }

    // Complete trick
    const trickLedSuit = nextTrick[0].card.suit;
    const winSeat = pickTrickWinner(nextTrick, trickLedSuit, curTrump, nextTrumpOpen);
    const trickPts = nextTrick.reduce((s, p) => s + p.card.points, 0);
    const nextCompleted = curCompleted + 1;
    const lastTrickBonus = !isCallBridge && nextCompleted === 8 ? 1 : 0;

    const ourWon = isOurSeat(winSeat);
    const nextOurPts = curOurPts + (ourWon ? trickPts + lastTrickBonus : 0);
    const nextOppPts = curOppPts + (!ourWon ? trickPts + lastTrickBonus : 0);
    const nextOurTricks = curOurTricks + (ourWon ? 1 : 0);
    const nextOppTricks = curOppTricks + (!ourWon ? 1 : 0);

    setStatusMsg(
      `${seatDisplayName(winSeat)} ট্রিক জিতেছে (+${trickPts + lastTrickBonus} pts)`
    );

    timerRef.current = window.setTimeout(() => {
      if (ourWon) gameSound.playChip();
      setOurPoints(nextOurPts);
      setOppPoints(nextOppPts);
      setOurTricks(nextOurTricks);
      setOppTricks(nextOppTricks);
      setTricksCompleted(nextCompleted);
      setCurrentTrick([]);

      if (nextCompleted >= 8) {
        void finishMatch(
          nextOurPts,
          nextOppPts,
          nextOurTricks,
          nextOppTricks,
          curTarget,
          curBidder
        );
        return;
      }

      setTurnSeat(winSeat);
      if (winSeat !== 'south') {
        scheduleAiPlay(
          winSeat,
          nextHands,
          [],
          nextOurPts,
          nextOppPts,
          nextOurTricks,
          nextOppTricks,
          nextCompleted,
          curTrump,
          nextTrumpOpen,
          curTarget,
          curBidder
        );
      }
    }, 850);
  };

  const scheduleAiPlay = (
    seat: Seat,
    curHands: Record<Seat, Card29[]>,
    curTrick: Array<{ seat: Seat; card: Card29 }>,
    curOurPts: number,
    curOppPts: number,
    curOurTricks: number,
    curOppTricks: number,
    curCompleted: number,
    curTrump: Suit | null,
    curTrumpOpen: boolean,
    curTarget: number,
    curBidder: Seat
  ) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      const hand = curHands[seat];
      if (!hand || hand.length === 0) return;

      let idx = 0;
      if (curTrick.length > 0) {
        const lSuit = curTrick[0].card.suit;
        const followIdx = hand.findIndex((c) => c.suit === lSuit);
        if (followIdx !== -1) {
          // Pick highest matching card if trying to win, else lowest
          const allMatching = hand
            .map((c, i) => ({ c, i }))
            .filter((x) => x.c.suit === lSuit)
            .sort((a, b) => b.c.power - a.c.power);
          idx = allMatching[0].i;
        } else if (curTrump && hand.some((c) => c.suit === curTrump)) {
          idx = hand.findIndex((c) => c.suit === curTrump);
        } else {
          // Discard lowest point card
          const sorted = hand.map((c, i) => ({ c, i })).sort((a, b) => a.c.points - b.c.points || a.c.power - b.c.power);
          idx = sorted[0].i;
        }
      } else {
        // Lead highest power card
        const sorted = hand.map((c, i) => ({ c, i })).sort((a, b) => b.c.power - a.c.power);
        idx = sorted[0].i;
      }

      playCardFromSeat(
        seat,
        idx,
        curHands,
        curTrick,
        curOurPts,
        curOppPts,
        curOurTricks,
        curOppTricks,
        curCompleted,
        curTrump,
        curTrumpOpen,
        curTarget,
        curBidder
      );
    }, humanDelayMs(740, 1620));
  };

  const handleDealHands = async () => {
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`স্টেক ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }
    const ok = await onPlaceWager(stake);
    if (!ok) {
      toast.error('হ্যান্ড ডিল করা যায়নি');
      return;
    }

    gameSound.playChip();
    gameSound.playCardDeal();
    setOurPoints(0);
    setOppPoints(0);
    setOurTricks(0);
    setOppTricks(0);
    setTricksCompleted(0);
    setCurrentTrick([]);
    setMarriageBonusUsed(false);

    setRoomPhase('playing');

    if (isCallBridge) {
      const deck = createCallBridgeDeck();
      const dealt: Record<Seat, Card29[]> = {
        south: deck.slice(0, 8).sort((a, b) => a.suit.localeCompare(b.suit) || b.power - a.power),
        west: seatCount === 4 ? deck.slice(8, 16) : [],
        north: seatCount === 2 ? deck.slice(8, 16) : deck.slice(16, 24),
        east: seatCount === 4 ? deck.slice(24, 32) : [],
      };
      setHands(dealt);
      setReservePool([]);
      setTrumpSuit('spades');
      setTrumpRevealed(true);
      setBidderSeat('south');
      setPhase('bidding');
      setStatusMsg('আপনার ৮ কার্ড দেখে কল দিন কত ট্রিক জিতবেন (Call 2–6 Tricks)!');
    } else {
      const deck = createDeck29();
      const dealt: Record<Seat, Card29[]> = {
        south: deck.slice(0, 4).sort((a, b) => a.suit.localeCompare(b.suit) || b.power - a.power),
        west: seatCount === 4 ? deck.slice(4, 8) : [],
        north: seatCount === 2 ? deck.slice(4, 8) : deck.slice(8, 12),
        east: seatCount === 4 ? deck.slice(12, 16) : [],
      };
      setHands(dealt);
      setReservePool(deck.slice(16, 32));
      setTrumpSuit(null);
      setTrumpRevealed(false);
      setPhase('bidding');
      setStatusMsg('প্রথম ৪ কার্ড দেখে বিড (16–22) করুন অথবা Pass চাপুন!');
    }
  };

  const handleConfirmBid = (chosenBid: number | 'pass') => {
    if (isCallBridge) {
      const bid = typeof chosenBid === 'number' ? chosenBid : 3;
      setBidTarget(bid);
      setBidderSeat('south');
      setPhase('playing');
      setTurnSeat('south');
      setStatusMsg(`টার্গেট ${bid} ট্রিক — কার্ড ফেলে খেলা শুরু করুন!`);
      return;
    }

    if (chosenBid === 'pass') {
      const aiBid = 16 + Math.floor(Math.random() * 2);
      const fullHands: Record<Seat, Card29[]> = {
        south: [...hands.south, ...reservePool.slice(0, 4)].sort((a, b) => a.suit.localeCompare(b.suit) || b.power - a.power),
        west: seatCount === 4 ? [...hands.west, ...reservePool.slice(4, 8)] : [],
        north: seatCount === 2 ? [...hands.north, ...reservePool.slice(4, 8)] : [...hands.north, ...reservePool.slice(8, 12)],
        east: seatCount === 4 ? [...hands.east, ...reservePool.slice(12, 16)] : [],
      };
      const suits: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
      const oppTrump = suits[Math.floor(Math.random() * suits.length)];
      const oppBidSeat: Seat = seatCount === 2 ? 'north' : 'west';
      setHands(fullHands);
      setBidTarget(aiBid);
      setBidderSeat(oppBidSeat);
      setTrumpSuit(oppTrump);
      setTrumpRevealed(false);
      setPhase('playing');
      setTurnSeat('south');
      setStatusMsg(`${seatDisplayName(oppBidSeat)} বিড করেছে ${aiBid} · ট্রাম্প গোপন আছে — আপনি লিড করুন!`);
      return;
    }

    setBidTarget(chosenBid);
    setBidderSeat('south');
    setPhase('pick_trump');
    setStatusMsg(`আপনার বিড ${chosenBid}! এখন গোপন Trump Suit (রং) সিলেক্ট করুন।`);
  };

  const handlePickTrump = (suit: Suit) => {
    const fullHands: Record<Seat, Card29[]> = {
      south: [...hands.south, ...reservePool.slice(0, 4)].sort((a, b) => a.suit.localeCompare(b.suit) || b.power - a.power),
      west: [...hands.west, ...reservePool.slice(4, 8)],
      north: [...hands.north, ...reservePool.slice(8, 12)],
      east: [...hands.east, ...reservePool.slice(12, 16)],
    };
    setHands(fullHands);
    setTrumpSuit(suit);
    setTrumpRevealed(false);
    setPhase('playing');
    setTurnSeat('south');
    setStatusMsg(`Trump সেট হয়েছে (${SUIT_NAME[suit]})! এখন প্রথম কার্ড খেলুন।`);
    gameSound.playCardDeal();
  };

  const handleRevealTrump = () => {
    if (trumpRevealed || !trumpSuit) return;
    setTrumpRevealed(true);
    gameSound.playCardFlip();
    toast.success(`Trump খোলা হয়েছে: ${SUIT_NAME[trumpSuit]}`);
  };

  const handleDeclareMarriage = () => {
    if (!isMarriageMode || marriageBonusUsed || !trumpRevealed || !trumpSuit) return;
    const hasK = hands.south.some((c) => c.suit === trumpSuit && c.rank === 'K');
    const hasQ = hands.south.some((c) => c.suit === trumpSuit && c.rank === 'Q');
    if (!hasK || !hasQ) {
      toast.error('Marriage বোনাসের জন্য হাতে Trump-এর K এবং Q দুটোই থাকতে হবে!');
      return;
    }
    setMarriageBonusUsed(true);
    if (isSameTeam(bidderSeat, 'south')) {
      setBidTarget((b) => Math.max(12, b - 4));
      toast.success('Marriage Declared! আমাদের টার্গেট -৪ কমেছে!');
    } else {
      setBidTarget((b) => Math.min(28, b + 4));
      toast.success('Marriage Declared! প্রতিপক্ষের টার্গেট +৪ বেড়েছে!');
    }
    gameSound.playWin();
  };

  const cardBySeat = (s: Seat) => currentTrick.find((p) => p.seat === s)?.card;

  return (
    <div className="space-y-4">
      <MultiplayerTableStrip
        room={room}
        mySeatIndex={mySeatIndex}
        connected={connected}
        seatCount={seatCount}
        onSeatCountChange={setSeatCount}
        lockSeatCount={phase !== 'idle' && phase !== 'finished'}
      />
      <div className="casino-felt border-4 border-[#3d2314] rounded-2xl p-3.5 sm:p-5 shadow-[inset_0_0_55px_rgba(0,0,0,0.82)] space-y-4">
        {/* Live Score & Trump Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-black/55 border border-amber-300/20 rounded-xl px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
            <span className="font-black text-emerald-300">
              {isCallBridge ? `OUR TRICKS: ${ourTricks}` : `OUR TEAM: ${ourPoints} pts`}
            </span>
            <span className="font-black text-rose-300">
              {isCallBridge ? `OPP: ${oppTricks}` : `OPP TEAM: ${oppPoints} pts`}
            </span>
            {phase !== 'idle' && (
              <span className="font-black text-[#FFCC00]">
                {isCallBridge ? `CALL: ${bidTarget}` : `BID: ${bidTarget} (${bidderSeat.toUpperCase()})`}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {trumpSuit && (
              <span className="px-2.5 py-1 rounded-lg bg-black/60 border border-[#FFCC00]/45 font-bold text-[#FFCC00]">
                {trumpRevealed ? `Trump: ${SUIT_NAME[trumpSuit]}` : 'Trump: Hidden'}
              </span>
            )}
            {phase === 'playing' && !trumpRevealed && turnSeat === 'south' && currentTrick.length > 0 && (
              <button
                type="button"
                onClick={handleRevealTrump}
                className="px-2.5 py-1 rounded-lg bg-[#FFCC00] text-black font-black inline-flex items-center gap-1 cursor-pointer"
              >
                <Eye size={13} /> Reveal Trump
              </button>
            )}
            {isMarriageMode && phase === 'playing' && trumpRevealed && !marriageBonusUsed && (
              <button
                type="button"
                onClick={handleDeclareMarriage}
                className="px-2.5 py-1 rounded-lg bg-purple-600 text-white font-black inline-flex items-center gap-1 cursor-pointer"
              >
                <Crown size={13} /> Marriage
              </button>
            )}
          </div>
        </div>

        <div className="text-center text-xs font-bold text-amber-200">{statusMsg}</div>

        {/* 4-Seat Table Arena */}
        <div className="relative bg-black/30 border border-white/10 rounded-2xl p-4 min-h-[260px] flex flex-col justify-between gap-4">
          {/* North Partner */}
          <div className="flex flex-col items-center gap-1">
            <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded ${turnSeat === 'north' && phase === 'playing' ? 'bg-[#FFCC00] text-black' : 'text-emerald-300'}`}>
              {northName} · {hands.north.length}
            </span>
            <div className="flex -space-x-5">
              {hands.north.slice(0, 4).map((_, i) => (
                <div key={i} className="w-8 h-11 rounded-md bg-[#0b192e] border border-amber-400/60 shadow" />
              ))}
            </div>
          </div>

          {/* Middle Row: West Seat + Center Trick Felt + East Seat */}
          <div className="grid grid-cols-3 items-center gap-2">
            {seatCount === 4 ? (
              <div className="flex flex-col items-center gap-1">
                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${turnSeat === 'west' && phase === 'playing' ? 'bg-[#FFCC00] text-black' : 'text-rose-300'}`}>
                  {westName} ({hands.west.length})
                </span>
                {cardBySeat('west') && <PlayingCardView card={cardBySeat('west')} small />}
              </div>
            ) : (
              <div />
            )}

            {/* Center Trick Cross */}
            <div className="flex flex-col items-center justify-center gap-2 min-h-[120px] rounded-xl bg-emerald-950/50 border border-amber-300/20 p-2">
              {cardBySeat('north') && <PlayingCardView card={cardBySeat('north')} small />}
              <div className="text-[10px] font-mono tabular-nums text-amber-200/75">
                {phase === 'playing' ? `TRICK ${tricksCompleted + 1} / 8` : `29 CLUB (${seatCount}P)`}
              </div>
              {cardBySeat('south') && <PlayingCardView card={cardBySeat('south')} small highlight />}
            </div>

            {seatCount === 4 ? (
              <div className="flex flex-col items-center gap-1">
                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${turnSeat === 'east' && phase === 'playing' ? 'bg-[#FFCC00] text-black' : 'text-rose-300'}`}>
                  {eastName} ({hands.east.length})
                </span>
                {cardBySeat('east') && <PlayingCardView card={cardBySeat('east')} small />}
              </div>
            ) : (
              <div />
            )}
          </div>

          {/* Bidding / Trump Picker Overlay */}
          {phase === 'bidding' && (
            <div className="bg-black/80 border border-[#FFCC00]/50 rounded-xl p-3 text-center space-y-2">
              <div className="text-xs font-black text-[#FFCC00]">
                {isCallBridge ? 'আপনার কল সিলেক্ট করুন (Tricks)' : 'আপনার বিড সিলেক্ট করুন (16–22)'}
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {(isCallBridge ? [2, 3, 4, 5, 6] : [16, 17, 18, 19, 20, 21]).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => handleConfirmBid(b)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#FFCC00] text-black font-black text-xs hover:brightness-105 cursor-pointer"
                  >
                    {isCallBridge ? `Call ${b}` : `Bid ${b}`}
                  </button>
                ))}
                {!isCallBridge && (
                  <button
                    type="button"
                    onClick={() => handleConfirmBid('pass')}
                    className="px-3.5 py-1.5 rounded-lg bg-white/15 text-white font-bold text-xs hover:bg-white/25 cursor-pointer"
                  >
                    Pass
                  </button>
                )}
              </div>
            </div>
          )}

          {phase === 'pick_trump' && (
            <div className="bg-black/80 border border-[#FFCC00]/50 rounded-xl p-3 text-center space-y-2">
              <div className="text-xs font-black text-[#FFCC00]">
                গোপন Trump Suit সিলেক্ট করুন
              </div>
              <div className="grid grid-cols-4 gap-2 max-w-md mx-auto">
                {(['spades', 'hearts', 'diamonds', 'clubs'] as Suit[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handlePickTrump(s)}
                    className={`py-2 rounded-lg bg-white font-black text-xs sm:text-sm cursor-pointer hover:scale-105 transition ${
                      s === 'hearts' || s === 'diamonds' ? 'text-red-600' : 'text-slate-900'
                    }`}
                  >
                    {SUIT_NAME[s]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* South (YOU) Interactive Hand */}
          <div className="space-y-2">
            <div className="text-center">
              <span className={`text-[11px] font-black uppercase px-2.5 py-0.5 rounded ${turnSeat === 'south' && phase === 'playing' ? 'bg-[#FFCC00] text-black' : 'text-white/80'}`}>
                YOUR HAND (Click a Highlighted Card to Play)
              </span>
            </div>
            <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2 min-h-[100px]">
              {hands.south.map((card, idx) => {
                const canPlay = phase === 'playing' && turnSeat === 'south' && legalSouthCardIndices.has(idx);
                return (
                  <button
                    key={card.label}
                    type="button"
                    disabled={!canPlay}
                    onClick={() =>
                      canPlay &&
                      playCardFromSeat(
                        'south',
                        idx,
                        hands,
                        currentTrick,
                        ourPoints,
                        oppPoints,
                        ourTricks,
                        oppTricks,
                        tricksCompleted,
                        trumpSuit,
                        trumpRevealed,
                        bidTarget,
                        bidderSeat
                      )
                    }
                    className={`transition-transform ${
                      canPlay
                        ? 'cursor-pointer hover:-translate-y-2.5 active:scale-95'
                        : 'opacity-70 cursor-not-allowed'
                    }`}
                  >
                    <PlayingCardView card={card} highlight={canPlay} small={hands.south.length > 5} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-8">
          <QuickStakeBar
            stake={stake}
            onChange={setStake}
            min={meta.minBet}
            max={meta.maxBet}
            disabled={phase !== 'idle' && phase !== 'finished'}
          />
        </div>
        <div className="md:col-span-4">
          <button
            type="button"
            disabled={phase !== 'idle' && phase !== 'finished'}
            onClick={handleDealHands}
            className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-sm shadow-lg hover:brightness-105 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
          >
            {phase === 'finished' ? <RotateCcw size={17} /> : <Sparkles size={17} />}
            <span>
              {phase === 'finished'
                ? `DEAL NEW ROUND (৳${stake})`
                : `DEAL HANDS (৳${stake})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
