import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Dices, RotateCcw, Sparkles } from 'lucide-react';
import { DiceFace, GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';
import {
  MultiplayerTableStrip,
  humanDelayMs,
  pickDisplayFallbackName,
  useMultiplayerRoom,
} from '../../hooks/useMultiplayerRoom';

const LADDERS: Record<number, number> = {
  4: 25,
  13: 46,
  33: 49,
  42: 63,
  50: 69,
  74: 92,
};

const SNAKES: Record<number, number> = {
  27: 5,
  40: 3,
  43: 18,
  54: 31,
  66: 45,
  89: 53,
  97: 78,
};

const SNAKE_PALETTE = ['#15803d', '#b91c1c', '#7e22ce', '#0f766e', '#c2410c', '#0369a1', '#be123c'];

const PAWN_COLORS = [
  { fill: '#0284c7', inner: '#bae6fd', badge: 'text-sky-300 bg-sky-500/15 border-sky-400/30', dot: 'bg-sky-400' },
  { fill: '#e11d48', inner: '#fecdd3', badge: 'text-rose-300 bg-rose-500/15 border-rose-400/30', dot: 'bg-rose-500' },
  { fill: '#10b981', inner: '#a7f3d0', badge: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30', dot: 'bg-emerald-400' },
  { fill: '#f59e0b', inner: '#fde68a', badge: 'text-amber-300 bg-amber-500/15 border-amber-400/30', dot: 'bg-amber-400' },
];

const SEAT_OFFSETS: Array<[number, number]> = [
  [-15, -13],
  [15, -13],
  [-15, 13],
  [15, 13],
];

function tileToXY(tile: number): [number, number] {
  const clamped = Math.max(1, Math.min(100, tile));
  const zeroBased = clamped - 1;
  const rowFromBottom = Math.floor(zeroBased / 10);
  const colInRow = zeroBased % 10;
  const col = rowFromBottom % 2 === 0 ? colInRow : 9 - colInRow;
  const rowFromTop = 9 - rowFromBottom;
  return [col * 100 + 50, rowFromTop * 100 + 50];
}

export default function SnakeLudoGame({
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
  const [turnSeat, setTurnSeat] = useState<number>(0);
  const [positions, setPositions] = useState<number[]>([1, 1, 1, 1]);
  const [diceVal, setDiceVal] = useState<number>(6);
  const [rolling, setRolling] = useState(false);
  const [winnerSeat, setWinnerSeat] = useState<number | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string>(
    'সাপ লুডু খেলতে START চাপুন — ২ জন বা ৪ জন টেবিল বেছে নিন!'
  );

  const timerRef = useRef<number | null>(null);
  const matchActiveRef = useRef(matchActive);
  matchActiveRef.current = matchActive;
  const settledRef = useRef(false);
  const mySeatRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const winMultiplier = seatCount === 4 ? 3.5 : 1.96;

  const finishMatch = async (winIdx: number, notifyRemote = false) => {
    if (settledRef.current) return;
    settledRef.current = true;
    setWinnerSeat(winIdx);
    setMatchActive(false);
    setRoomPhase('lobby');
    if (notifyRemote) {
      sendMove({ finishedSeat: winIdx });
    }
    const won = winIdx === mySeatRef.current;
    const reqMult = won ? winMultiplier : 0;
    let payout = 0;
    let mult = 0;
    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'snake_ludo',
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

    const winName = getSeatName(winIdx);
    if (won) {
      gameSound.playBigWin();
      toast.success(`১০০-তে বিজয়! জিতেছেন ৳${payout.toFixed(2)}`);
      setBannerMsg(`অভিনন্দন! আপনি ১০০ ঘরে পৌঁছেছেন (+৳${payout.toFixed(2)})`);
    } else {
      gameSound.playLoss();
      toast.error(`${winName} আগে ১০০ ঘরে পৌঁছে গেছে!`);
      setBannerMsg(`${winName} জিতেছে — আবার চেষ্টা করুন!`);
    }

    await onSettleRound({
      betAmount: stake,
      payout,
      multiplier: mult,
      outcome: won ? 'win' : 'loss',
      summary: won ? `Snake Ludo ${seatCount}P 100 Finish (${mult}x)` : `Snake Ludo ${seatCount}P Loss`,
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
      if (typeof move.finishedSeat === 'number') {
        void finishMatch(move.finishedSeat, false);
        return;
      }
      if (typeof move.diceVal === 'number') setDiceVal(move.diceVal);
      if (Array.isArray(move.positions)) setPositions(move.positions);
      if (typeof move.turnSeat === 'number') setTurnSeat(move.turnSeat);
      if (move.sound === 'ladder') gameSound.playGemFind(4);
      else if (move.sound === 'snake') gameSound.playLoss();
      else gameSound.playChessMove();
      if (move.bannerMsg) setBannerMsg(move.bannerMsg);
    },
    onStateSync: (st) => {
      if (!st || typeof st !== 'object') return;
      if (st.action === 'sync_snake' && matchActiveRef.current) {
        if (Array.isArray(st.positions)) setPositions(st.positions);
        if (typeof st.turnSeat === 'number') setTurnSeat(st.turnSeat);
      }
    },
  });

  const clampedMySeat = Math.min(seatCount - 1, mySeatIndex);
  mySeatRef.current = clampedMySeat;

  const getSeatName = (idx: number) => {
    if (idx === clampedMySeat) return username || 'আপনি';
    return room?.seats[idx]?.name || pickDisplayFallbackName(idx);
  };

  const resolveStep = (actorIdx: number, roll: number, curPositions: number[]) => {
    const start = curPositions[actorIdx] ?? 1;
    const landed = start + roll <= 100 ? start + roll : start;
    let finalPos = landed;
    let eventNote = '';
    let soundKind: 'move' | 'ladder' | 'snake' = 'move';

    if (LADDERS[landed]) {
      finalPos = LADDERS[landed];
      eventNote = `মই পেয়ে ${landed} → ${finalPos}!`;
      soundKind = 'ladder';
      gameSound.playGemFind(4);
    } else if (SNAKES[landed]) {
      finalPos = SNAKES[landed];
      eventNote = `সাপে কেটেছে ${landed} → ${finalPos}!`;
      soundKind = 'snake';
      gameSound.playLoss();
    } else {
      gameSound.playChessMove();
    }

    const nextPositions = [...curPositions];
    nextPositions[actorIdx] = finalPos;
    setPositions(nextPositions);

    if (finalPos === 100) {
      sendMove({ diceVal: roll, positions: nextPositions, sound: soundKind });
      void finishMatch(actorIdx, true);
      return;
    }

    const who = actorIdx === clampedMySeat ? 'আপনি' : getSeatName(actorIdx);
    const extraSix = roll === 6;
    const nextTurn = extraSix ? actorIdx : (actorIdx + 1) % seatCount;
    const msg = `${who} ${roll} পেয়েছে (${landed})${eventNote ? ` · ${eventNote}` : ''}${
      extraSix ? ' · ৬ পাওয়ায় বোনাস চাল!' : ''
    }`;
    setBannerMsg(msg);
    setTurnSeat(nextTurn);

    if (actorIdx === clampedMySeat) {
      sendMove({
        diceVal: roll,
        positions: nextPositions,
        turnSeat: nextTurn,
        sound: soundKind,
        bannerMsg: msg,
      });
    }
  };

  useEffect(() => {
    if (!matchActive || winnerSeat !== null || turnSeat === clampedMySeat) return;
    const activeSeat = room?.seats[turnSeat];
    const isRemoteRealPlayer = Boolean(activeSeat && !activeSeat.isBot && activeSeat.connected);
    if (isRemoteRealPlayer) return;

    if (timerRef.current) window.clearTimeout(timerRef.current);
    const thinkDelay = humanDelayMs(740, 1750);
    const rollDuration = humanDelayMs(420, 720);

    timerRef.current = window.setTimeout(() => {
      setRolling(true);
      gameSound.playDiceRoll();
      timerRef.current = window.setTimeout(() => {
        const roll = Math.floor(Math.random() * 6) + 1;
        setDiceVal(roll);
        setRolling(false);
        resolveStep(turnSeat, roll, positions);
      }, rollDuration);
    }, thinkDelay);

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchActive, winnerSeat, turnSeat, clampedMySeat, room, positions, seatCount]);

  const handleStart = async () => {
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`স্টেক ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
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
    const initPos = [1, 1, 1, 1];
    setPositions(initPos);
    setWinnerSeat(null);
    setTurnSeat(0);
    setMatchActive(true);
    setRoomPhase('playing');
    setBannerMsg(
      clampedMySeat === 0
        ? 'গেম শুরু! Roll Dice চাপুন।'
        : `গেম শুরু! ${getSeatName(0)} প্রথম রোল করছে...`
    );
    syncState({ action: 'sync_snake', positions: initPos, turnSeat: 0 });
  };

  const handleRoll = () => {
    if (!matchActive || turnSeat !== clampedMySeat || rolling || winnerSeat !== null) return;
    setRolling(true);
    gameSound.playDiceRoll();
    window.setTimeout(() => {
      const roll = Math.floor(Math.random() * 6) + 1;
      setDiceVal(roll);
      setRolling(false);
      resolveStep(clampedMySeat, roll, positions);
    }, 440);
  };

  const gridTiles: number[] = [];
  for (let rTop = 0; rTop < 10; rTop++) {
    const rBot = 9 - rTop;
    for (let c = 0; c < 10; c++) {
      const num = rBot % 2 === 0 ? rBot * 10 + c + 1 : rBot * 10 + (9 - c) + 1;
      gridTiles.push(num);
    }
  }

  const activeSeatIndices = Array.from({ length: seatCount }, (_, i) => i);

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

      <div className="bg-[radial-gradient(ellipse_at_top,#064e3b_0%,#0f172a_72%,#020617_100%)] border-2 border-emerald-400/35 rounded-2xl p-3 sm:p-5 shadow-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-black/50 border border-white/10 rounded-xl px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {activeSeatIndices.map((idx) => {
              const style = PAWN_COLORS[idx];
              const active = matchActive && turnSeat === idx;
              return (
                <span
                  key={idx}
                  className={`inline-flex items-center gap-1.5 text-[11px] font-black border px-2.5 py-1 rounded-lg font-mono tabular-nums ${
                    style.badge
                  } ${active ? 'ring-2 ring-[#FFCC00]' : ''}`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${style.dot}`} />
                  <span className="truncate max-w-[85px]">
                    {idx === clampedMySeat ? 'YOU' : getSeatName(idx)}: #{positions[idx] ?? 1}
                  </span>
                </span>
              );
            })}
          </div>
          <div className="text-xs font-semibold text-[#FFCC00]">{bannerMsg}</div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-8 flex justify-center">
            <div className="relative w-full max-w-[460px] aspect-square rounded-xl p-2 bg-gradient-to-br from-[#5c3018] via-[#3a1c0c] to-[#1e0e05] border-2 border-amber-500/50 shadow-[0_18px_40px_rgba(0,0,0,0.85)]">
              <div className="relative w-full h-full rounded-lg overflow-hidden border border-amber-900">
                <div className="grid grid-cols-10 grid-rows-10 w-full h-full">
                  {gridTiles.map((num) => {
                    const isEven = (Math.floor((num - 1) / 10) + num) % 2 === 0;
                    const hasLadder = Boolean(LADDERS[num]);
                    const hasSnake = Boolean(SNAKES[num]);
                    return (
                      <div
                        key={num}
                        className={`relative border-[0.5px] border-amber-900/25 flex items-start justify-start p-0.5 sm:p-1 select-none ${
                          num === 100
                            ? 'bg-gradient-to-br from-amber-300 to-yellow-500 text-black'
                            : num === 1
                            ? 'bg-emerald-200 text-emerald-950'
                            : hasLadder
                            ? 'bg-emerald-100 text-emerald-900'
                            : hasSnake
                            ? 'bg-rose-100 text-rose-900'
                            : isEven
                            ? 'bg-[#fef7e0] text-amber-950'
                            : 'bg-[#f4e2b8] text-amber-950'
                        }`}
                      >
                        <span className="text-[8px] sm:text-[10px] font-black font-mono tabular-nums leading-none">
                          {num}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <svg viewBox="0 0 1000 1000" className="absolute inset-0 w-full h-full pointer-events-none">
                  {Object.entries(LADDERS).map(([fromStr, toNum]) => {
                    const [x1, y1] = tileToXY(Number(fromStr));
                    const [x2, y2] = tileToXY(toNum);
                    const dx = x2 - x1;
                    const dy = y2 - y1;
                    const len = Math.hypot(dx, dy) || 1;
                    const nx = (-dy / len) * 14;
                    const ny = (dx / len) * 14;
                    const steps = Math.max(4, Math.floor(len / 42));

                    return (
                      <g key={`lad-${fromStr}`} opacity="0.92">
                        <line x1={x1 + nx + 4} y1={y1 + ny + 4} x2={x2 + nx + 4} y2={y2 + ny + 4} stroke="rgba(0,0,0,0.35)" strokeWidth="8" strokeLinecap="round" />
                        <line x1={x1 - nx + 4} y1={y1 - ny + 4} x2={x2 - nx + 4} y2={y2 - ny + 4} stroke="rgba(0,0,0,0.35)" strokeWidth="8" strokeLinecap="round" />
                        <line x1={x1 + nx} y1={y1 + ny} x2={x2 + nx} y2={y2 + ny} stroke="#78350f" strokeWidth="8" strokeLinecap="round" />
                        <line x1={x1 - nx} y1={y1 - ny} x2={x2 - nx} y2={y2 - ny} stroke="#92400e" strokeWidth="8" strokeLinecap="round" />
                        {Array.from({ length: steps }, (_, s) => {
                          const t = (s + 1) / (steps + 1);
                          const rx = x1 + dx * t;
                          const ry = y1 + dy * t;
                          return (
                            <line
                              key={s}
                              x1={rx + nx}
                              y1={ry + ny}
                              x2={rx - nx}
                              y2={ry - ny}
                              stroke="#b45309"
                              strokeWidth="6"
                              strokeLinecap="round"
                            />
                          );
                        })}
                      </g>
                    );
                  })}

                  {Object.entries(SNAKES).map(([headStr, tailNum], idx) => {
                    const [hx, hy] = tileToXY(Number(headStr));
                    const [tx, ty] = tileToXY(tailNum);
                    const mx = (hx + tx) / 2;
                    const my = (hy + ty) / 2;
                    const dx = tx - hx;
                    const dy = ty - hy;
                    const len = Math.hypot(dx, dy) || 1;
                    const perpX = (-dy / len) * 58;
                    const perpY = (dx / len) * 58;
                    const c1x = hx + dx * 0.28 + perpX;
                    const c1y = hy + dy * 0.28 + perpY;
                    const c2x = mx - perpX * 1.1;
                    const c2y = my - perpY * 1.1;
                    const color = SNAKE_PALETTE[idx % SNAKE_PALETTE.length];

                    return (
                      <g key={`snk-${headStr}`} opacity="0.93">
                        <path d={`M ${hx} ${hy} C ${c1x + 5} ${c1y + 5}, ${c2x + 5} ${c2y + 5}, ${tx} ${ty}`} fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth="19" strokeLinecap="round" />
                        <path d={`M ${hx} ${hy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tx} ${ty}`} fill="none" stroke={color} strokeWidth="16" strokeLinecap="round" />
                        <path d={`M ${hx} ${hy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tx} ${ty}`} fill="none" stroke="#fef08a" strokeOpacity="0.65" strokeWidth="6" strokeDasharray="10 14" strokeLinecap="round" />
                        <circle cx={hx} cy={hy} r="14" fill={color} stroke="#111827" strokeWidth="2.5" />
                        <circle cx={hx - 4.5} cy={hy - 4} r="3" fill="#ffffff" />
                        <circle cx={hx + 4.5} cy={hy - 4} r="3" fill="#ffffff" />
                        <circle cx={hx - 4.5} cy={hy - 4} r="1.4" fill="#000000" />
                        <circle cx={hx + 4.5} cy={hy - 4} r="1.4" fill="#000000" />
                      </g>
                    );
                  })}

                  {activeSeatIndices.map((idx) => {
                    const pos = positions[idx] ?? 1;
                    const [px, py] = tileToXY(pos);
                    const shared = activeSeatIndices.some((other) => other !== idx && (positions[other] ?? 1) === pos);
                    const [ox, oy] = shared ? SEAT_OFFSETS[idx] : [0, 0];
                    const style = PAWN_COLORS[idx];

                    return (
                      <g key={idx} transform={`translate(${px + ox}, ${py + oy})`} className="transition-all duration-500">
                        <circle r={idx === clampedMySeat ? 22 : 19} fill={style.fill} stroke="#ffffff" strokeWidth="4.5" />
                        <circle r={idx === clampedMySeat ? 9 : 8} fill={style.inner} />
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-4">
            <div className="bg-black/55 border border-white/10 rounded-2xl p-4 flex flex-col items-center gap-3 text-center">
              <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-300">
                {matchActive
                  ? turnSeat === clampedMySeat
                    ? 'আপনার পালা — ROLL DICE'
                    : `${getSeatName(turnSeat)} খেলছে...`
                  : `SNAKE LUDO (${seatCount} জন)`}
              </div>

              <DiceFace value={diceVal} size="lg" rolling={rolling} />

              {matchActive ? (
                <button
                  type="button"
                  disabled={turnSeat !== clampedMySeat || rolling}
                  onClick={handleRoll}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-sm shadow-lg hover:brightness-105 disabled:opacity-45 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Dices size={18} />
                  <span>
                    {rolling
                      ? 'ROLLING...'
                      : turnSeat === clampedMySeat
                      ? 'ROLL DICE'
                      : `${getSeatName(turnSeat)} খেলছে...`}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStart}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 text-black font-black text-sm shadow-lg hover:brightness-105 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {winnerSeat !== null ? <RotateCcw size={17} /> : <Sparkles size={17} />}
                  <span>{winnerSeat !== null ? `PLAY AGAIN (৳${stake})` : `START MATCH (৳${stake})`}</span>
                </button>
              )}

              <p className="text-[11px] text-gray-400 leading-relaxed">
                সবুজ মইয়ে দ্রুত উপরে উঠুন এবং সাপ এড়িয়ে ১০০ নম্বরে পৌঁছে জিতুন{' '}
                <span className="text-[#FFCC00] font-bold">{winMultiplier}x</span>!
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
