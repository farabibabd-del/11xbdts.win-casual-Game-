import React, { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Crown, Dices, RotateCcw, Sparkles } from 'lucide-react';
import { DiceFace, GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';
import {
  MultiplayerTableStrip,
  humanDelayMs,
  pickDisplayFallbackName,
  useMultiplayerRoom,
} from '../../hooks/useMultiplayerRoom';

type LudoColor = 'red' | 'green' | 'yellow' | 'blue';
type TokenMap = Record<LudoColor, number[]>;

/**
 * Authentic 15x15 Ludo Cross Board Track Coordinates (row, col)
 * 52-cell outer loop starting at Red's exit square (row 13, col 6) going clockwise
 */
const OUTER_TRACK: Array<[number, number]> = [
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
];

const HOME_PATHS: Record<LudoColor, Array<[number, number]>> = {
  red: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]],
  green: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
  yellow: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
  blue: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],
};

const START_OFFSETS: Record<LudoColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

const YARD_SLOTS: Record<LudoColor, Array<[number, number]>> = {
  red: [[10.5, 1.5], [10.5, 3.5], [12.5, 1.5], [12.5, 3.5]],
  green: [[1.5, 1.5], [1.5, 3.5], [3.5, 1.5], [3.5, 3.5]],
  yellow: [[1.5, 10.5], [1.5, 12.5], [3.5, 10.5], [3.5, 12.5]],
  blue: [[10.5, 10.5], [10.5, 12.5], [12.5, 10.5], [12.5, 12.5]],
};

const COLOR_BADGE: Record<LudoColor, { dot: string; active: string; token: string }> = {
  red: {
    dot: 'bg-red-500',
    active: 'bg-red-600/25 border-red-400',
    token: 'bg-[radial-gradient(circle_at_35%_30%,#fca5a5,#dc2626,#7f1d1d)]',
  },
  green: {
    dot: 'bg-emerald-500',
    active: 'bg-emerald-600/25 border-emerald-400',
    token: 'bg-[radial-gradient(circle_at_35%_30%,#86efac,#16a34a,#14532d)]',
  },
  yellow: {
    dot: 'bg-amber-400',
    active: 'bg-amber-500/25 border-amber-300',
    token: 'bg-[radial-gradient(circle_at_35%_30%,#fef08a,#eab308,#854d0e)]',
  },
  blue: {
    dot: 'bg-blue-500',
    active: 'bg-blue-600/25 border-blue-400',
    token: 'bg-[radial-gradient(circle_at_35%_30%,#93c5fd,#2563eb,#1e3a8a)]',
  },
};

const SAFE_GLOBAL_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const STAR_CELL_KEYS = new Set(
  [8, 21, 34, 47].map((i) => `${OUTER_TRACK[i][0]}-${OUTER_TRACK[i][1]}`)
);
const FINISH_PROGRESS = 56;

const INITIAL_TOKENS = (): TokenMap => ({
  red: [0, -1, -1, -1],
  green: [0, -1, -1, -1],
  yellow: [0, -1, -1, -1],
  blue: [0, -1, -1, -1],
});

function progressToGlobalIndex(color: LudoColor, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (START_OFFSETS[color] + progress) % 52;
}

function getTokenCoord(color: LudoColor, tokenIdx: number, progress: number): [number, number] {
  if (progress < 0) return YARD_SLOTS[color][tokenIdx];
  if (progress <= 50) {
    const gIdx = progressToGlobalIndex(color, progress)!;
    return OUTER_TRACK[gIdx];
  }
  const homeIdx = Math.min(5, progress - 51);
  return HOME_PATHS[color][homeIdx];
}

export default function LudoBoardGame({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [seatCount, setSeatCount] = useState<2 | 4>(4);
  const [stake, setStake] = useState<number>(50);
  const [matchActive, setMatchActive] = useState(false);
  const [turn, setTurn] = useState<LudoColor>('red');
  const [diceVal, setDiceVal] = useState<number>(6);
  const [rolling, setRolling] = useState(false);
  const [rolledReady, setRolledReady] = useState(false);
  const [tokens, setTokens] = useState<TokenMap>(INITIAL_TOKENS);
  const [statusLog, setStatusLog] = useState<string>(
    'Match শুরু করতে "START MATCH" চাপুন — ২ জন বা ৪ জন টেবিল সিলেক্ট করুন!'
  );
  const [winner, setWinner] = useState<LudoColor | null>(null);

  const turnTimerRef = useRef<number | null>(null);
  const matchActiveRef = useRef(matchActive);
  matchActiveRef.current = matchActive;
  const settledRef = useRef(false);
  const mySideRef = useRef<LudoColor>('red');

  const activeColors: LudoColor[] = useMemo(
    () => (seatCount === 2 ? ['red', 'yellow'] : ['red', 'green', 'yellow', 'blue']),
    [seatCount]
  );

  useEffect(() => {
    return () => {
      if (turnTimerRef.current) window.clearTimeout(turnTimerRef.current);
    };
  }, []);

  const canMoveToken = (arr: number[], idx: number, roll: number): boolean => {
    const p = arr[idx];
    if (p === FINISH_PROGRESS) return false;
    if (p === -1) return roll === 6;
    return p + roll <= FINISH_PROGRESS;
  };

  const winMultiplier = seatCount === 4 ? 3.5 : 1.96;

  const finishMatch = async (winSide: LudoColor, notifyRemote = false) => {
    if (settledRef.current) return;
    settledRef.current = true;
    setWinner(winSide);
    setMatchActive(false);
    setRoomPhase('lobby');
    if (notifyRemote) {
      sendMove({ finishedWinner: winSide });
    }
    const won = winSide === mySideRef.current;
    const reqMult = won ? winMultiplier : 0;
    let payout = 0;
    let mult = 0;

    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'ludo',
          stake,
          won,
          multiplier: reqMult,
        }),
      });
      const data = await res.json();
      payout = Number(data.payout) || 0;
      mult = Number(data.multiplier) || 0;
    } catch {
      payout = won ? Math.round(stake * reqMult * 100) / 100 : 0;
      mult = reqMult;
    }

    if (won) {
      gameSound.playBigWin();
      toast.success(`লুডু চ্যাম্পিয়ন! জিতেছেন ৳${payout.toFixed(2)}`);
      setStatusLog(`আপনি জিতেছেন! সব টোকেন HOME-এ পৌঁছেছে (+৳${payout.toFixed(2)})`);
    } else {
      gameSound.playLoss();
      toast.error(`${getSeatNameForColor(winSide)} আগে HOME-এ পৌঁছেছে!`);
      setStatusLog(`${getSeatNameForColor(winSide)} জিতেছে — আবার খেলুন!`);
    }

    await onSettleRound({
      betAmount: stake,
      payout,
      multiplier: mult,
      outcome: won ? 'win' : 'loss',
      summary: won ? `Ludo King ${seatCount}P Victory (${mult}x)` : `Ludo King ${seatCount}P Loss`,
    });
  };

  const {
    room,
    mySeatIndex,
    connected,
    sendMove,
    syncState,
    setRoomPhase,
    username,
  } = useMultiplayerRoom({
    gameId: game.id,
    mode,
    seatCount,
    onRemoteMove: (move) => {
      if (!move || !matchActiveRef.current) return;
      if (move.finishedWinner) {
        void finishMatch(move.finishedWinner, false);
        return;
      }
      if (typeof move.diceVal === 'number') setDiceVal(move.diceVal);
      if (move.tokens && typeof move.tokens === 'object') {
        setTokens(move.tokens);
      }
      if (move.turn) {
        setTurn(move.turn);
        setRolledReady(false);
      }
      if (move.sound === 'capture') gameSound.playChessCapture();
      else if (move.sound === 'home') gameSound.playGemFind(4);
      else if (move.sound === 'dice') gameSound.playDiceRoll();
      else gameSound.playChessMove();
      if (move.statusLog) setStatusLog(move.statusLog);
    },
    onStateSync: (st) => {
      if (!st || typeof st !== 'object') return;
      if (st.action === 'sync_ludo' && matchActiveRef.current) {
        if (st.tokens) setTokens(st.tokens);
        if (st.turn) setTurn(st.turn);
      }
    },
  });

  const clampedSeatIdx = Math.min(seatCount - 1, mySeatIndex);
  const myColor: LudoColor = activeColors[clampedSeatIdx] || 'red';
  mySideRef.current = myColor;

  const getSeatForColor = (color: LudoColor) => {
    const idx = activeColors.indexOf(color);
    if (idx === -1) return null;
    return room?.seats[idx] || null;
  };

  const getSeatNameForColor = (color: LudoColor) => {
    if (color === myColor) return username || 'আপনি';
    const seat = getSeatForColor(color);
    const idx = activeColors.indexOf(color);
    return seat?.name || pickDisplayFallbackName(idx);
  };

  const validMyIndices = useMemo(() => {
    if (!matchActive || turn !== myColor || !rolledReady || winner) return [];
    const myArr = tokens[myColor];
    return myArr
      .map((_, i) => (canMoveToken(myArr, i, diceVal) ? i : -1))
      .filter((i) => i !== -1);
  }, [matchActive, turn, myColor, rolledReady, tokens, diceVal, winner]);

  const getNextColor = (current: LudoColor): LudoColor => {
    const idx = activeColors.indexOf(current);
    return activeColors[(idx + 1) % activeColors.length];
  };

  const executeMove = (
    actor: LudoColor,
    tokenIdx: number,
    roll: number,
    currentTokens: TokenMap
  ) => {
    const nextTokens: TokenMap = {
      red: [...currentTokens.red],
      green: [...currentTokens.green],
      yellow: [...currentTokens.yellow],
      blue: [...currentTokens.blue],
    };

    const movingArr = nextTokens[actor];
    const oldPos = movingArr[tokenIdx];
    const newPos = oldPos === -1 ? 0 : oldPos + roll;
    movingArr[tokenIdx] = newPos;

    let captured = false;
    const reachedHome = newPos === FINISH_PROGRESS;

    if (newPos >= 0 && newPos <= 50) {
      const gIdx = progressToGlobalIndex(actor, newPos);
      if (gIdx !== null && !SAFE_GLOBAL_INDICES.has(gIdx)) {
        for (const otherColor of activeColors) {
          if (otherColor === actor) continue;
          const oppArr = nextTokens[otherColor];
          oppArr.forEach((opPos, oIdx) => {
            if (opPos >= 0 && opPos <= 50) {
              const opG = progressToGlobalIndex(otherColor, opPos);
              if (opG === gIdx) {
                oppArr[oIdx] = -1;
                captured = true;
              }
            }
          });
        }
      }
    }

    setTokens(nextTokens);

    if (captured) gameSound.playChessCapture();
    else if (reachedHome) gameSound.playGemFind(4);
    else gameSound.playChessMove();

    const allFinished = movingArr.every((p) => p === FINISH_PROGRESS);
    if (allFinished) {
      sendMove({ tokens: nextTokens, diceVal: roll });
      void finishMatch(actor, true);
      return;
    }

    const bonusTurn = roll === 6 || captured || reachedHome;
    const actorLabel = actor === myColor ? 'আপনি' : getSeatNameForColor(actor);
    const nextTurn: LudoColor = bonusTurn ? actor : getNextColor(actor);

    let nextMsg = '';
    if (captured) {
      nextMsg = `${actorLabel} ${roll} খেলে গুটি কেটেছে! বোনাস চাল!`;
    } else if (reachedHome) {
      nextMsg = `${actorLabel} একটি গুটি HOME-এ নিয়েছে! বোনাস চাল!`;
    } else if (roll === 6) {
      nextMsg = `${actorLabel} ৬ পেয়েছে — আবার চাল!`;
    } else {
      nextMsg =
        nextTurn === myColor
          ? 'এবার আপনার পালা!'
          : `${getSeatNameForColor(nextTurn)}-এর চাল...`;
    }

    setStatusLog(nextMsg);
    setTurn(nextTurn);
    setRolledReady(false);

    if (actor === myColor) {
      sendMove({
        tokens: nextTokens,
        diceVal: roll,
        turn: nextTurn,
        sound: captured ? 'capture' : reachedHome ? 'home' : 'move',
        statusLog: nextMsg,
      });
    }
  };

  // Automated turn for seats without an active remote client (natural human-paced timing)
  useEffect(() => {
    if (!matchActive || winner || turn === myColor) return;
    const turnSeat = getSeatForColor(turn);
    const isRemoteRealPlayer = Boolean(turnSeat && !turnSeat.isBot && turnSeat.connected);
    if (isRemoteRealPlayer) return;

    if (turnTimerRef.current) window.clearTimeout(turnTimerRef.current);
    const thinkDelay = humanDelayMs(760, 1750);
    const rollDuration = humanDelayMs(420, 740);

    turnTimerRef.current = window.setTimeout(() => {
      setRolling(true);
      gameSound.playDiceRoll();
      turnTimerRef.current = window.setTimeout(() => {
        const roll = Math.floor(Math.random() * 6) + 1;
        setDiceVal(roll);
        setRolling(false);

        const curArr = tokens[turn];
        const validIndices = curArr
          .map((_, i) => (canMoveToken(curArr, i, roll) ? i : -1))
          .filter((i) => i !== -1);

        const actorName = getSeatNameForColor(turn);
        if (validIndices.length === 0) {
          const nextTurn = getNextColor(turn);
          setStatusLog(
            nextTurn === myColor
              ? `${actorName} ${roll} পেয়েছে (চাল নেই) — আপনার পালা!`
              : `${actorName} ${roll} পেয়েছে — ${getSeatNameForColor(nextTurn)}-এর চাল`
          );
          setTurn(nextTurn);
          setRolledReady(false);
          return;
        }

        // Human-like tactical decision with occasional natural variation
        let bestIdx = validIndices[0];
        let bestScore = -999;
        for (const idx of validIndices) {
          const oldP = curArr[idx];
          const nextP = oldP === -1 ? 0 : oldP + roll;
          let sc = nextP + Math.random() * 35;
          if (nextP === FINISH_PROGRESS) sc += 520;
          if (oldP === -1) sc += 160;
          const gIdx = progressToGlobalIndex(turn, nextP);
          if (gIdx !== null && !SAFE_GLOBAL_INDICES.has(gIdx)) {
            const canCapture = activeColors.some(
              (other) =>
                other !== turn &&
                tokens[other].some((rp) => progressToGlobalIndex(other, rp) === gIdx)
            );
            if (canCapture) sc += 410;
          }
          if (gIdx !== null && SAFE_GLOBAL_INDICES.has(gIdx)) sc += 65;
          if (sc > bestScore) {
            bestScore = sc;
            bestIdx = idx;
          }
        }

        executeMove(turn, bestIdx, roll, tokens);
      }, rollDuration);
    }, thinkDelay);

    return () => {
      if (turnTimerRef.current) window.clearTimeout(turnTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchActive, winner, turn, myColor, room, tokens, activeColors]);

  const handleStartMatch = async () => {
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`এন্ট্রি স্টেক ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }
    gameSound.playChip();
    const ok = await onPlaceWager(stake);
    if (!ok) {
      toast.error('ম্যাচ শুরু করা যায়নি');
      return;
    }
    settledRef.current = false;
    const initTokens = INITIAL_TOKENS();
    setTokens(initTokens);
    setTurn('red');
    setRolledReady(false);
    setWinner(null);
    setMatchActive(true);
    setRoomPhase('playing');
    setStatusLog(
      myColor === 'red'
        ? 'ম্যাচ শুরু হয়েছে! ছক্কা ঘোরান (Roll Dice)।'
        : `ম্যাচ শুরু! ${getSeatNameForColor('red')} প্রথম চাল দিচ্ছে...`
    );
    syncState({ action: 'sync_ludo', tokens: initTokens, turn: 'red' });
  };

  const handlePlayerRoll = () => {
    if (!matchActive || turn !== myColor || rolling || rolledReady || winner) return;
    setRolling(true);
    gameSound.playDiceRoll();
    window.setTimeout(() => {
      const roll = Math.floor(Math.random() * 6) + 1;
      setDiceVal(roll);
      setRolling(false);

      const myArr = tokens[myColor];
      const valid = myArr
        .map((_, i) => (canMoveToken(myArr, i, roll) ? i : -1))
        .filter((i) => i !== -1);

      if (valid.length === 0) {
        const nextTurn = getNextColor(myColor);
        const nextName = getSeatNameForColor(nextTurn);
        setStatusLog(`আপনি ${roll} পেয়েছেন — কোনো বৈধ চাল নেই! ${nextName}-এর পালা।`);
        setTurn(nextTurn);
        setRolledReady(false);
        sendMove({
          diceVal: roll,
          turn: nextTurn,
          sound: 'dice',
          statusLog: `${username} ${roll} পেয়েছে (চাল নেই) — ${nextName}-এর পালা!`,
        });
        return;
      }

      if (valid.length === 1) {
        executeMove(myColor, valid[0], roll, tokens);
      } else {
        setRolledReady(true);
        setStatusLog(`আপনি ${roll} পেয়েছেন! হাইলাইট করা গুটি থেকে একটি সিলেক্ট করুন।`);
      }
    }, 420);
  };

  const getCellStyle = (r: number, c: number): string => {
    if (c === 7 && r >= 9 && r <= 13) return 'bg-red-500 border-red-700/40';
    if (r === 13 && c === 6) return 'bg-red-500 border-red-700/40';
    if (r === 7 && c >= 1 && c <= 5) return 'bg-emerald-500 border-emerald-700/40';
    if (r === 6 && c === 1) return 'bg-emerald-500 border-emerald-700/40';
    if (c === 7 && r >= 1 && r <= 5) return 'bg-amber-400 border-amber-600/40';
    if (r === 1 && c === 8) return 'bg-amber-400 border-amber-600/40';
    if (r === 7 && c >= 9 && c <= 13) return 'bg-blue-500 border-blue-700/40';
    if (r === 8 && c === 13) return 'bg-blue-500 border-blue-700/40';
    return 'bg-[#fefcf7] border-slate-300/80';
  };

  return (
    <div className="space-y-4">
      <MultiplayerTableStrip
        room={room}
        mySeatIndex={mySeatIndex}
        connected={connected}
        seatCount={seatCount}
        onSeatCountChange={setSeatCount}
        lockSeatCount={matchActive}
      />

      <div className="bg-[radial-gradient(ellipse_at_top,#1e293b_0%,#0f172a_70%,#020617_100%)] border-2 border-amber-400/35 rounded-2xl p-3 sm:p-5 shadow-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-black/50 border border-white/10 rounded-xl px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {activeColors.map((color) => {
              const homeCount = tokens[color].filter((p) => p === FINISH_PROGRESS).length;
              const style = COLOR_BADGE[color];
              const isCurrentTurn = turn === color && matchActive;
              return (
                <div
                  key={color}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                    isCurrentTurn ? style.active : 'bg-white/5 border-white/10'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${style.dot} ring-2 ring-white/70`} />
                  <span className="text-[11px] font-black text-white truncate max-w-[90px]">
                    {color === myColor ? 'YOU' : getSeatNameForColor(color)}
                  </span>
                  <span className="text-[10px] font-mono text-slate-300">({homeCount}/4)</span>
                </div>
              );
            })}
          </div>

          <div className="text-xs font-semibold text-[#FFCC00] truncate max-w-full">
            {statusLog}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-8 flex justify-center">
            <div className="relative w-full max-w-[440px] aspect-square rounded-xl p-2 bg-gradient-to-br from-[#5c3018] via-[#3a1c0c] to-[#231006] border-2 border-amber-500/45 shadow-[0_18px_40px_rgba(0,0,0,0.8)]">
              <div className="relative w-full h-full rounded-lg overflow-hidden border border-slate-800 bg-white">
                <div
                  className="grid grid-cols-15 grid-rows-15 w-full h-full"
                  style={{
                    gridTemplateColumns: 'repeat(15, minmax(0, 1fr))',
                    gridTemplateRows: 'repeat(15, minmax(0, 1fr))',
                  }}
                >
                  {Array.from({ length: 225 }, (_, idx) => {
                    const r = Math.floor(idx / 15);
                    const c = idx % 15;
                    const inTopLeft = r < 6 && c < 6;
                    const inTopRight = r < 6 && c > 8;
                    const inBotLeft = r > 8 && c < 6;
                    const inBotRight = r > 8 && c > 8;
                    const inCenter = r >= 6 && r <= 8 && c >= 6 && c <= 8;

                    if (inTopLeft || inTopRight || inBotLeft || inBotRight || inCenter) {
                      return <div key={idx} className="pointer-events-none" />;
                    }

                    const isStar = STAR_CELL_KEYS.has(`${r}-${c}`);
                    const isStart =
                      (r === 13 && c === 6) ||
                      (r === 6 && c === 1) ||
                      (r === 1 && c === 8) ||
                      (r === 8 && c === 13);

                    return (
                      <div
                        key={idx}
                        className={`border-[0.5px] flex items-center justify-center text-[9px] sm:text-[11px] font-black select-none ${getCellStyle(
                          r,
                          c
                        )}`}
                      >
                        {(isStar || isStart) && (
                          <span className={isStart ? 'text-white' : 'text-slate-500'}>★</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Four Corner Home Yards */}
                <div className="absolute top-0 left-0 w-[40%] h-[40%] bg-emerald-600 p-[6%] border-r border-b border-slate-700/60">
                  <div className="w-full h-full rounded-xl bg-[#fefcf7] shadow-inner grid grid-cols-2 grid-rows-2 gap-[14%] p-[16%]">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="rounded-full bg-emerald-600/20 border-2 border-emerald-600/60" />
                    ))}
                  </div>
                </div>

                <div className="absolute top-0 right-0 w-[40%] h-[40%] bg-amber-400 p-[6%] border-l border-b border-slate-700/60">
                  <div className="w-full h-full rounded-xl bg-[#fefcf7] shadow-inner grid grid-cols-2 grid-rows-2 gap-[14%] p-[16%]">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="rounded-full bg-amber-400/25 border-2 border-amber-500/70" />
                    ))}
                  </div>
                </div>

                <div className="absolute bottom-0 left-0 w-[40%] h-[40%] bg-red-600 p-[6%] border-r border-t border-slate-700/60">
                  <div className="w-full h-full rounded-xl bg-[#fefcf7] shadow-inner grid grid-cols-2 grid-rows-2 gap-[14%] p-[16%]">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="rounded-full bg-red-600/20 border-2 border-red-600/70" />
                    ))}
                  </div>
                </div>

                <div className="absolute bottom-0 right-0 w-[40%] h-[40%] bg-blue-600 p-[6%] border-l border-t border-slate-700/60">
                  <div className="w-full h-full rounded-xl bg-[#fefcf7] shadow-inner grid grid-cols-2 grid-rows-2 gap-[14%] p-[16%]">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="rounded-full bg-blue-600/20 border-2 border-blue-600/60" />
                    ))}
                  </div>
                </div>

                {/* Center Crown Goal */}
                <div className="absolute top-[40%] left-[40%] w-[20%] h-[20%] border border-slate-700 overflow-hidden">
                  <svg viewBox="0 0 100 100" className="w-full h-full">
                    <polygon points="0,0 50,50 0,100" fill="#10b981" />
                    <polygon points="0,0 100,0 50,50" fill="#facc15" />
                    <polygon points="100,0 100,100 50,50" fill="#3b82f6" />
                    <polygon points="0,100 100,100 50,50" fill="#ef4444" />
                    <circle cx="50" cy="50" r="14" fill="#fef3c7" stroke="#78350f" strokeWidth="3" />
                  </svg>
                  <Crown
                    size={14}
                    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-amber-800 pointer-events-none"
                  />
                </div>

                {/* Active Player Tokens */}
                {activeColors.flatMap((side) =>
                  tokens[side].map((pos, idx) => {
                    const [r, c] = getTokenCoord(side, idx, pos);
                    const isClickable = side === myColor && validMyIndices.includes(idx);
                    const sideBiasX =
                      side === 'red' ? -0.07 : side === 'green' ? 0.07 : side === 'yellow' ? 0.07 : -0.07;
                    const sideBiasY =
                      side === 'red' ? 0.07 : side === 'green' ? -0.07 : side === 'yellow' ? 0.07 : -0.07;
                    const nudgeX = sideBiasX + ((idx % 2) - 0.5) * 0.09;
                    const nudgeY = sideBiasY + (Math.floor(idx / 2) - 0.5) * 0.09;
                    const leftPct = ((c + 0.5 + (pos >= 0 ? nudgeX : 0)) / 15) * 100;
                    const topPct = ((r + 0.5 + (pos >= 0 ? nudgeY : 0)) / 15) * 100;

                    return (
                      <button
                        key={`${side}-${idx}`}
                        type="button"
                        disabled={!isClickable}
                        onClick={() => isClickable && executeMove(myColor, idx, diceVal, tokens)}
                        style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 w-[5.6%] h-[5.6%] rounded-full transition-all duration-300 flex items-center justify-center border-2 border-white shadow-[0_3px_8px_rgba(0,0,0,0.65)] ${
                          COLOR_BADGE[side].token
                        } ${
                          isClickable
                            ? 'z-30 scale-125 ring-4 ring-[#FFCC00] cursor-pointer animate-bounce'
                            : 'z-20 cursor-default'
                        }`}
                        aria-label={`${side} token ${idx + 1}`}
                      >
                        <span className="w-[40%] h-[40%] rounded-full bg-white/40" />
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-4">
            <div className="bg-black/55 border border-white/10 rounded-2xl p-4 flex flex-col items-center gap-3 text-center">
              <div className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
                {matchActive
                  ? turn === myColor
                    ? `আপনার পালা — ${myColor.toUpperCase()} TURN`
                    : `${getSeatNameForColor(turn)} খেলছে...`
                  : `LUDO ROYAL CLUB (${seatCount}P)`}
              </div>

              <DiceFace value={diceVal} size="lg" rolling={rolling} />

              {matchActive ? (
                <button
                  type="button"
                  disabled={turn !== myColor || rolling || rolledReady}
                  onClick={handlePlayerRoll}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-sm shadow-lg hover:brightness-105 disabled:opacity-45 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Dices size={18} />
                  <span>
                    {rolling
                      ? 'ROLLING...'
                      : rolledReady
                      ? 'গুটি সিলেক্ট করুন'
                      : turn !== myColor
                      ? `${getSeatNameForColor(turn)} খেলছে...`
                      : 'ROLL DICE'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartMatch}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 text-black font-black text-sm shadow-lg hover:brightness-105 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {winner ? <RotateCcw size={17} /> : <Sparkles size={17} />}
                  <span>{winner ? `PLAY AGAIN (৳${stake})` : `START MATCH (৳${stake})`}</span>
                </button>
              )}

              <p className="text-[11px] text-gray-400 leading-relaxed">
                ৬ উঠলে নতুন গুটি বের করুন অথবা বোনাস চাল নিন। {seatCount} জনের ম্যাচে জয়ী হলে{' '}
                <span className="text-[#FFCC00] font-bold">{winMultiplier}x</span> পুরস্কার!
              </p>
            </div>

            <div className="bg-black/45 border border-white/10 rounded-2xl p-3.5">
              <div className="text-[11px] font-bold text-gray-400 uppercase mb-2">
                Match Entry Stake
              </div>
              <QuickStakeBar
                stake={stake}
                onChange={setStake}
                min={meta.minBet}
                max={meta.maxBet}
                disabled={matchActive}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
