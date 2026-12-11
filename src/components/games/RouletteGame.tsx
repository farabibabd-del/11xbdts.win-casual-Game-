import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Flame, Repeat, RotateCcw, RotateCw, Trash2 } from 'lucide-react';
import { ChipStackBadge, GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const RED_SET = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

const TABLE_ROWS = [
  [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36],
  [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35],
  [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34],
];

// Authentic French Wheel Sector Neighbour Bets
const SECTOR_BETS: Record<string, { label: string; numbers: number[] }> = {
  voisins: {
    label: 'Voisins',
    numbers: [0, 2, 3, 4, 7, 12, 15, 18, 19, 21, 22, 25, 26, 28, 29, 32, 35],
  },
  tiers: {
    label: 'Tiers',
    numbers: [5, 8, 10, 11, 13, 16, 23, 24, 27, 30, 33, 36],
  },
  orphelins: {
    label: 'Orphelins',
    numbers: [1, 6, 9, 14, 17, 20, 31, 34],
  },
};

interface RouletteBet {
  key: string;
  label: string;
  type: string;
  value?: number;
  amount: number;
}

export default function RouletteGame({
  game,
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const isFireBlaze = game.id === 'mega-fire-blaze-roulette';
  const [chip, setChip] = useState<number>(50);
  const [bets, setBets] = useState<RouletteBet[]>([]);
  const [undoStack, setUndoStack] = useState<RouletteBet[][]>([]);
  const [lastRoundBets, setLastRoundBets] = useState<RouletteBet[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [wheelAngle, setWheelAngle] = useState(0);
  const [ballAngle, setBallAngle] = useState(0);
  const [ballRadius, setBallRadius] = useState(86);
  const [result, setResult] = useState<{
    winningNumber: number;
    color: string;
    payout: number;
    fireNumbers: Record<number, number>;
  } | null>(null);
  const [recentNumbers, setRecentNumbers] = useState<number[]>([17, 0, 32, 8, 23, 14, 36]);

  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const totalStake = bets.reduce((s, b) => s + b.amount, 0);

  const pushHistory = (current: RouletteBet[]) => {
    setUndoStack((s) => [...s.slice(-15), current]);
  };

  const addBet = (key: string, label: string, type: string, value?: number) => {
    if (spinning) return;
    gameSound.playChip();
    pushHistory(bets);
    setBets((prev) => {
      const idx = prev.findIndex((b) => b.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], amount: next[idx].amount + chip };
        return next;
      }
      return [...prev, { key, label, type, value, amount: chip }];
    });
  };

  const addSectorBet = (sectorKey: string) => {
    if (spinning) return;
    const sec = SECTOR_BETS[sectorKey];
    if (!sec) return;
    gameSound.playChip();
    pushHistory(bets);
    setBets((prev) => {
      const next = [...prev];
      sec.numbers.forEach((n) => {
        const key = `n${n}`;
        const idx = next.findIndex((b) => b.key === key);
        if (idx >= 0) {
          next[idx] = { ...next[idx], amount: next[idx].amount + chip };
        } else {
          next.push({ key, label: `#${n}`, type: 'straight', value: n, amount: chip });
        }
      });
      return next;
    });
  };

  const handleUndo = () => {
    if (spinning || undoStack.length === 0) return;
    gameSound.playClick();
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setBets(prev);
  };

  const handleDouble = () => {
    if (spinning || bets.length === 0) return;
    gameSound.playChip();
    pushHistory(bets);
    setBets((prev) => prev.map((b) => ({ ...b, amount: Math.min(meta.maxBet, b.amount * 2) })));
  };

  const handleRebet = () => {
    if (spinning || lastRoundBets.length === 0) return;
    gameSound.playChip();
    pushHistory(bets);
    setBets(lastRoundBets);
  };

  const animateWheelAndBall = (
    startWheel: number,
    endWheel: number,
    winNumber: number,
    onDone: () => void
  ) => {
    const winIdx = WHEEL_ORDER.indexOf(winNumber);
    const sliceDeg = 360 / 37;
    const pocketWorldEnd = endWheel + winIdx * sliceDeg;
    const startBall = ballAngle;
    const endBall = pocketWorldEnd - 1800;

    const duration = 2600;
    const startTime = performance.now();
    let lastTickDeg = startBall;
    let droppedSoundPlayed = false;

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const curBall = startBall + (endBall - startBall) * ease;
      setWheelAngle(startWheel + (endWheel - startWheel) * ease);
      setBallAngle(curBall);

      // Sync roulette fret click ticks to angular motion
      if (Math.abs(curBall - lastTickDeg) > 48 && t < 0.88) {
        lastTickDeg = curBall;
        gameSound.playRouletteTick(1.15 - t * 0.35);
      }
      if (t >= 0.72 && !droppedSoundPlayed) {
        droppedSoundPlayed = true;
        gameSound.playBallDrop();
      }

      const dropT = t < 0.65 ? 0 : Math.min(1, (t - 0.65) / 0.35);
      const bounce = t > 0.72 && t < 0.94 ? Math.sin((t - 0.72) * 42) * (1 - dropT) * 4.5 : 0;
      setBallRadius(86 - dropT * 22 + bounce);

      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        setBallRadius(64);
        onDone();
      }
    };

    if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = window.requestAnimationFrame(step);
  };

  const handleSpin = async () => {
    if (spinning) return;
    if (bets.length === 0) {
      toast.error('কমপক্ষে একটি বেট বা নাম্বার সিলেক্ট করুন');
      return;
    }
    if (totalStake < meta.minBet || totalStake > meta.maxBet) {
      toast.error(`মোট বেট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < totalStake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }

    setLastRoundBets(bets);
    setSpinning(true);
    gameSound.playSpin();
    const ok = await onPlaceWager(totalStake);
    if (!ok) {
      setSpinning(false);
      toast.error('বেট প্রক্রিয়া করা যায়নি');
      return;
    }

    try {
      const res = await fetch('/api/games/roulette/spin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameId: game.id,
          bets: bets.map((b) => ({ type: b.type, value: b.value, amount: b.amount })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Spin error');

      const winIdx = WHEEL_ORDER.indexOf(data.winningNumber);
      const sliceDeg = 360 / 37;
      const startWheel = wheelAngle;
      const targetWheel = startWheel + 1080 + (360 - ((winIdx * sliceDeg) % 360));

      animateWheelAndBall(startWheel, targetWheel, data.winningNumber, async () => {
        setSpinning(false);
        setResult(data);
        setRecentNumbers((prev) => [data.winningNumber, ...prev].slice(0, 14));

        const payout = Number(data.payout) || 0;
        if (payout > 0) {
          if (payout >= totalStake * 5) gameSound.playBigWin();
          else gameSound.playWin();
          toast.success(`জিতেছেন ৳${payout.toFixed(2)}! নাম্বার: ${data.winningNumber}`);
        } else {
          gameSound.playLoss();
        }

        await onSettleRound({
          betAmount: totalStake,
          payout,
          multiplier: Number(data.multiplier) || 0,
          outcome: payout > 0 ? 'win' : 'loss',
          summary: `Number ${data.winningNumber} (${data.color.toUpperCase()})`,
        });
      });
    } catch {
      setSpinning(false);
      toast.error('রুলেট স্পিন ব্যর্থ হয়েছে');
    }
  };

  const getBetAmount = (key: string) => bets.find((b) => b.key === key)?.amount || 0;
  const ballRad = ((ballAngle - 90) * Math.PI) / 180;
  const ballX = 110 + ballRadius * Math.cos(ballRad);
  const ballY = 110 + ballRadius * Math.sin(ballRad);

  return (
    <div className="space-y-4">
      {/* Recent Numbers Marquee */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        <span className="text-[11px] font-bold text-gray-400 mr-1 shrink-0">History:</span>
        {recentNumbers.map((num, idx) => (
          <span
            key={idx}
            className={`w-7 h-7 rounded text-xs font-black font-mono tabular-nums flex items-center justify-center shrink-0 border border-white/15 ${
              num === 0
                ? 'bg-emerald-600 text-white'
                : RED_SET.has(num)
                ? 'bg-red-700 text-white'
                : 'bg-zinc-900 text-white'
            } ${idx === 0 ? 'ring-2 ring-[#FFCC00] scale-105' : ''}`}
          >
            {num}
          </span>
        ))}
        {isFireBlaze && (
          <span className="ml-auto text-[11px] font-bold text-amber-300 flex items-center gap-1 shrink-0">
            <Flame size={13} className="text-orange-400" />
            Fire Blaze up to 500x
          </span>
        )}
      </div>

      {/* Luxury Roulette Bowl + European Baize Felt */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center casino-felt border-4 border-[#3d2314] rounded-2xl p-4 sm:p-5 shadow-[inset_0_0_50px_rgba(0,0,0,0.82)]">
        {/* Precision Mahogany Wheel */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center relative">
          <div className="relative w-56 h-56 sm:w-64 sm:h-64">
            <svg viewBox="0 0 220 220" className="w-full h-full drop-shadow-[0_14px_28px_rgba(0,0,0,0.85)]">
              <defs>
                <radialGradient id="mahoganyBowl" cx="50%" cy="50%" r="50%">
                  <stop offset="72%" stopColor="#2a1409" />
                  <stop offset="88%" stopColor="#5a2c14" />
                  <stop offset="100%" stopColor="#1b0c05" />
                </radialGradient>
                <radialGradient id="brassTurret" cx="35%" cy="35%" r="65%">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="55%" stopColor="#d97706" />
                  <stop offset="100%" stopColor="#78350f" />
                </radialGradient>
              </defs>

              <circle cx="110" cy="110" r="107" fill="url(#mahoganyBowl)" stroke="#d4a02c" strokeWidth="2.5" />
              <circle cx="110" cy="110" r="92" fill="#17100c" stroke="#92400e" strokeWidth="1" />

              {Array.from({ length: 8 }, (_, idx) => {
                const ang = (idx * 45 * Math.PI) / 180;
                const dx = 110 + 98 * Math.cos(ang);
                const dy = 110 + 98 * Math.sin(ang);
                return (
                  <circle key={idx} cx={dx} cy={dy} r="2.6" fill="#facc15" stroke="#78350f" strokeWidth="0.6" />
                );
              })}

              <g transform={`rotate(${wheelAngle} 110 110)`}>
                {WHEEL_ORDER.map((num, i) => {
                  const start = (i * 360) / 37 - 90 - 180 / 37;
                  const end = ((i + 1) * 360) / 37 - 90 - 180 / 37;
                  const x1 = 110 + 82 * Math.cos((start * Math.PI) / 180);
                  const y1 = 110 + 82 * Math.sin((start * Math.PI) / 180);
                  const x2 = 110 + 82 * Math.cos((end * Math.PI) / 180);
                  const y2 = 110 + 82 * Math.sin((end * Math.PI) / 180);
                  const fill = num === 0 ? '#059669' : RED_SET.has(num) ? '#b91c1c' : '#0f172a';
                  const mid = ((start + end) / 2) * (Math.PI / 180);
                  const tx = 110 + 71 * Math.cos(mid);
                  const ty = 110 + 71 * Math.sin(mid);
                  return (
                    <g key={num}>
                      <path
                        d={`M 110 110 L ${x1} ${y1} A 82 82 0 0 1 ${x2} ${y2} Z`}
                        fill={fill}
                        stroke="#eab308"
                        strokeWidth="0.65"
                      />
                      <text
                        x={tx}
                        y={ty}
                        fill="#ffffff"
                        fontSize="6"
                        fontWeight="900"
                        textAnchor="middle"
                        dominantBaseline="central"
                      >
                        {num}
                      </text>
                    </g>
                  );
                })}
                <circle cx="110" cy="110" r="58" fill="none" stroke="#eab308" strokeWidth="1.5" />
                <circle cx="110" cy="110" r="52" fill="#1c1917" stroke="#b45309" strokeWidth="1.5" />
                <line x1="68" y1="110" x2="152" y2="110" stroke="url(#brassTurret)" strokeWidth="3.5" />
                <line x1="110" y1="68" x2="110" y2="152" stroke="url(#brassTurret)" strokeWidth="3.5" />
              </g>

              {/* Orbiting Ivory Ball */}
              <circle
                cx={ballX}
                cy={ballY}
                r="4.3"
                fill="#ffffff"
                stroke="#64748b"
                strokeWidth="0.8"
              />

              {/* Central Result Hub */}
              <circle cx="110" cy="110" r="22" fill="#09090b" stroke="url(#brassTurret)" strokeWidth="3" />
              <text
                x="110"
                y="110"
                fill="#FFCC00"
                fontSize="13"
                fontWeight="900"
                fontFamily="ui-monospace, monospace"
                textAnchor="middle"
                dominantBaseline="central"
              >
                {spinning ? '...' : result ? result.winningNumber : '0'}
              </text>
            </svg>
          </div>

          {/* French Racetrack Neighbour Quick Bets */}
          <div className="flex items-center gap-1.5 mt-2">
            {Object.entries(SECTOR_BETS).map(([k, s]) => (
              <button
                key={k}
                type="button"
                disabled={spinning}
                onClick={() => addSectorBet(k)}
                className="px-2.5 py-1 rounded-full bg-black/60 hover:bg-black/80 border border-amber-400/35 text-[10px] font-black text-amber-200 uppercase tracking-wide cursor-pointer disabled:opacity-40"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Classic Casino Baize Felt Table */}
        <div className="lg:col-span-7 space-y-2.5">
          <div className="overflow-x-auto pb-1">
            <div className="min-w-[440px] flex gap-1">
              <button
                type="button"
                onClick={() => addBet('n0', '0', 'straight', 0)}
                className={`relative w-12 rounded-l-lg border border-amber-300/45 font-black text-sm flex flex-col items-center justify-center cursor-pointer transition ${
                  result?.winningNumber === 0 && !spinning
                    ? 'bg-emerald-500 text-black ring-2 ring-[#FFCC00]'
                    : 'bg-emerald-700/90 hover:bg-emerald-600 text-white'
                }`}
              >
                <span>0</span>
                {getBetAmount('n0') > 0 && (
                  <div className="mt-1">
                    <ChipStackBadge amount={getBetAmount('n0')} size="sm" />
                  </div>
                )}
                {result?.winningNumber === 0 && !spinning && (
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-amber-300 border border-amber-900 shadow" />
                )}
              </button>

              <div className="flex-1 grid grid-rows-3 gap-1">
                {TABLE_ROWS.map((row, rIdx) => (
                  <div key={rIdx} className="grid grid-cols-12 gap-1">
                    {row.map((num) => {
                      const amt = getBetAmount(`n${num}`);
                      const fireMult = result?.fireNumbers?.[num];
                      const isWin = result?.winningNumber === num && !spinning;
                      return (
                        <button
                          key={num}
                          type="button"
                          onClick={() => addBet(`n${num}`, `#${num}`, 'straight', num)}
                          className={`relative h-11 rounded border text-xs font-black font-mono tabular-nums flex flex-col items-center justify-center transition cursor-pointer ${
                            isWin
                              ? 'ring-2 ring-[#FFCC00] bg-amber-400 text-black scale-105 z-10'
                              : RED_SET.has(num)
                              ? 'bg-red-700/95 hover:bg-red-600 text-white border-amber-200/35'
                              : 'bg-zinc-950/95 hover:bg-zinc-800 text-white border-amber-200/35'
                          }`}
                        >
                          <span>{num}</span>
                          {amt > 0 && (
                            <div className="absolute -top-2 -right-1.5 z-20">
                              <ChipStackBadge amount={amt} size="sm" />
                            </div>
                          )}
                          {fireMult && (
                            <span className="text-[8px] font-black text-amber-300 leading-none">
                              {fireMult}x
                            </span>
                          )}
                          {/* Brass Dolly Marker on winning pocket */}
                          {isWin && (
                            <span
                              title="Winning Number"
                              className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-gradient-to-b from-yellow-200 to-amber-600 border border-amber-950 shadow-md"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Dozens */}
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { key: 'dozen1', label: '1st 12 (3x)', type: 'dozen1' },
              { key: 'dozen2', label: '2nd 12 (3x)', type: 'dozen2' },
              { key: 'dozen3', label: '3rd 12 (3x)', type: 'dozen3' },
            ].map((b) => {
              const amt = getBetAmount(b.key);
              return (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => addBet(b.key, b.label, b.type)}
                  className="relative bg-emerald-950/85 hover:bg-emerald-800/80 py-2.5 rounded-lg border border-amber-300/35 text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>{b.label}</span>
                  {amt > 0 && <ChipStackBadge amount={amt} size="sm" />}
                </button>
              );
            })}
          </div>

          {/* Outside Bets */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {[
              { key: 'low', label: '1-18', type: 'low', cls: 'bg-emerald-950/85' },
              { key: 'even', label: 'EVEN', type: 'even', cls: 'bg-emerald-950/85' },
              { key: 'red', label: 'RED', type: 'red', cls: 'bg-red-700' },
              { key: 'black', label: 'BLACK', type: 'black', cls: 'bg-zinc-950' },
              { key: 'odd', label: 'ODD', type: 'odd', cls: 'bg-emerald-950/85' },
              { key: 'high', label: '19-36', type: 'high', cls: 'bg-emerald-950/85' },
            ].map((b) => {
              const amt = getBetAmount(b.key);
              return (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => addBet(b.key, b.label, b.type)}
                  className={`${b.cls} relative py-2.5 px-2 rounded-lg border border-amber-300/35 text-white text-xs font-black hover:brightness-110 cursor-pointer flex flex-col items-center justify-center gap-1`}
                >
                  <span>{b.label}</span>
                  {amt > 0 && <ChipStackBadge amount={amt} size="sm" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Chip Rack & Dealer Table Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="lg:col-span-6">
          <p className="text-[11px] text-gray-400 font-semibold mb-1.5">
            Select Chip · Total on Table:{' '}
            <strong className="text-[#FFCC00] font-mono tabular-nums">৳{totalStake}</strong>
          </p>
          <QuickStakeBar stake={chip} onChange={setChip} min={10} max={5000} disabled={spinning} />
        </div>
        <div className="lg:col-span-6 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={spinning || undoStack.length === 0}
            onClick={handleUndo}
            className="px-3 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-gray-200 font-bold text-xs flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw size={14} />
            Undo
          </button>
          <button
            type="button"
            disabled={spinning || lastRoundBets.length === 0}
            onClick={handleRebet}
            className="px-3 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-gray-200 font-bold text-xs flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <Repeat size={14} />
            Rebet
          </button>
          <button
            type="button"
            disabled={spinning || bets.length === 0}
            onClick={handleDouble}
            className="px-3 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-[#FFCC00] font-black text-xs disabled:opacity-40 cursor-pointer"
          >
            2x
          </button>
          <button
            type="button"
            disabled={spinning || bets.length === 0}
            onClick={() => {
              gameSound.playClick();
              pushHistory(bets);
              setBets([]);
            }}
            className="px-3 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-gray-200 font-bold text-xs flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <Trash2 size={14} />
            Clear
          </button>
          <button
            type="button"
            disabled={spinning || bets.length === 0}
            onClick={handleSpin}
            className="flex-1 min-w-[140px] py-3.5 px-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-sm sm:text-base shadow-lg hover:brightness-105 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCw size={17} className={spinning ? 'animate-spin' : ''} />
            <span>{spinning ? 'SPINNING...' : `SPIN (৳${totalStake})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
