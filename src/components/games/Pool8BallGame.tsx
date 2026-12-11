import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { CircleDot, Play, RotateCcw } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';
import {
  MultiplayerTableStrip,
  humanDelayMs,
  pickDisplayFallbackName,
  useMultiplayerRoom,
} from '../../hooks/useMultiplayerRoom';

interface Ball {
  id: number; // 0 = cue, 8 = eight, 1..6 = solid, 9..14 = stripe
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  stripe: boolean;
  sunk: boolean;
}

const W = 640;
const H = 360;
const PAD = 24;
const R = 10;
const POCKET_R = 17;
const POCKETS = [
  { x: PAD + 2, y: PAD + 2 },
  { x: W / 2, y: PAD - 2 },
  { x: W - PAD - 2, y: PAD + 2 },
  { x: PAD + 2, y: H - PAD - 2 },
  { x: W / 2, y: H - PAD + 2 },
  { x: W - PAD - 2, y: H - PAD - 2 },
];

function createRack(): Ball[] {
  const balls: Ball[] = [
    { id: 0, x: 165, y: H / 2, vx: 0, vy: 0, color: '#ffffff', stripe: false, sunk: false },
  ];
  const palette: Array<{ id: number; color: string; stripe: boolean }> = [
    { id: 1, color: '#facc15', stripe: false },
    { id: 9, color: '#facc15', stripe: true },
    { id: 2, color: '#2563eb', stripe: false },
    { id: 8, color: '#111827', stripe: false },
    { id: 10, color: '#2563eb', stripe: true },
    { id: 3, color: '#dc2626', stripe: false },
    { id: 11, color: '#dc2626', stripe: true },
    { id: 4, color: '#7c3aed', stripe: false },
    { id: 12, color: '#7c3aed', stripe: true },
    { id: 5, color: '#ea580c', stripe: false },
    { id: 13, color: '#ea580c', stripe: true },
    { id: 6, color: '#16a34a', stripe: false },
    { id: 14, color: '#16a34a', stripe: true },
  ];

  const apexX = 445;
  const apexY = H / 2;
  const dx = R * 1.82;
  const dy = R * 1.06;
  let idx = 0;
  // 4-row tight rack (10 balls + 8-ball inside) -> place 13 total cleanly
  const rows = [1, 2, 3, 4, 3];
  for (let col = 0; col < rows.length && idx < palette.length; col++) {
    const count = rows[col];
    for (let r = 0; r < count && idx < palette.length; r++) {
      const p = palette[idx++];
      const bx = apexX + col * dx;
      const by = apexY + (r - (count - 1) / 2) * (dy * 2);
      balls.push({ ...p, x: bx, y: by, vx: 0, vy: 0, sunk: false });
    }
  }
  return balls;
}

export default function Pool8BallGame({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [turn, setTurn] = useState<'player' | 'ai'>('player');
  const [statusMsg, setStatusMsg] = useState<string>('Cue Ball-এ ড্র্যাগ করে শট নিন');
  const [playerSunk, setPlayerSunk] = useState<number>(0);
  const [aiSunk, setAiSunk] = useState<number>(0);
  const [powerPct, setPowerPct] = useState<number>(0);

  const { room, mySeatIndex, connected, opponentSeat } = useMultiplayerRoom({
    gameId: game.id,
    mode,
  });
  const oppLabel = opponentSeat?.name || pickDisplayFallbackName(1);
  const oppLabelRef = useRef(oppLabel);
  oppLabelRef.current = oppLabel;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballsRef = useRef<Ball[]>(createRack());
  const phaseRef = useRef<'idle' | 'playing' | 'ended'>('idle');
  const turnRef = useRef<'player' | 'ai'>('player');
  const movingRef = useRef<boolean>(false);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });
  const sunkThisShotRef = useRef<number[]>([]);
  const settledRef = useRef<boolean>(false);

  const finishMatch = async (won: boolean, reason: string) => {
    if (settledRef.current) return;
    settledRef.current = true;
    phaseRef.current = 'ended';
    setPhase('ended');
    setStatusMsg(reason);

    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ engine: 'pool_8ball', stake, won, multiplier: won ? 2.0 : 0 }),
      });
      const data = await res.json();
      const payout = Number(data.payout) || 0;
      const mult = Number(data.multiplier) || 0;
      if (won) {
        gameSound.playBigWin();
        toast.success(`8-Ball Pool জয়ী! +৳${payout.toFixed(2)}`);
      } else {
        gameSound.playLoss();
      }
      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: won ? 'win' : 'loss',
        summary: `8-Ball Pool • ${reason}`,
      });
    } catch {
      toast.error('ম্যাচ সেটেল করতে সমস্যা হয়েছে');
    }
  };

  useEffect(() => {
    let rafId = 0;
    let lastSoundMs = 0;

    const triggerAiShot = () => {
      if (phaseRef.current !== 'playing' || turnRef.current !== 'ai' || movingRef.current) return;
      const cue = ballsRef.current[0];
      if (!cue || cue.sunk) {
        cue.sunk = false;
        cue.x = 165;
        cue.y = H / 2;
      }
      const stripes = ballsRef.current.filter((b) => !b.sunk && b.id >= 9);
      const targets =
        stripes.length > 0 ? stripes : ballsRef.current.filter((b) => !b.sunk && b.id === 8);
      if (targets.length === 0) return;

      let bestAngle = 0;
      let bestScore = -Infinity;
      for (const b of targets) {
        for (const p of POCKETS) {
          const toPktX = p.x - b.x;
          const toPktY = p.y - b.y;
          const dP = Math.hypot(toPktX, toPktY) || 1;
          const aimX = b.x - (toPktX / dP) * (R * 1.9);
          const aimY = b.y - (toPktY / dP) * (R * 1.9);
          const dx = aimX - cue.x;
          const dy = aimY - cue.y;
          const dC = Math.hypot(dx, dy) || 1;
          const dot = (dx / dC) * (toPktX / dP) + (dy / dC) * (toPktY / dP);
          const sc = dot * 120 - dP * 0.15;
          if (sc > bestScore) {
            bestScore = sc;
            bestAngle = Math.atan2(dy, dx);
          }
        }
      }
      const jitter = (Math.random() - 0.5) * 0.09;
      const spd = 12.5 + Math.random() * 4;
      cue.vx = Math.cos(bestAngle + jitter) * spd;
      cue.vy = Math.sin(bestAngle + jitter) * spd;
      movingRef.current = true;
      sunkThisShotRef.current = [];
      gameSound.playBilliardsHit(0.85);
    };

    const stepPhysics = () => {
      const balls = ballsRef.current;
      let anyMoving = false;
      const nowMs = performance.now();

      for (let sub = 0; sub < 2; sub++) {
        for (const b of balls) {
          if (b.sunk) continue;
          b.x += b.vx * 0.5;
          b.y += b.vy * 0.5;

          let hitRail = false;
          if (b.x - R < PAD) {
            b.x = PAD + R;
            b.vx = Math.abs(b.vx) * 0.85;
            hitRail = true;
          } else if (b.x + R > W - PAD) {
            b.x = W - PAD - R;
            b.vx = -Math.abs(b.vx) * 0.85;
            hitRail = true;
          }
          if (b.y - R < PAD) {
            b.y = PAD + R;
            b.vy = Math.abs(b.vy) * 0.85;
            hitRail = true;
          } else if (b.y + R > H - PAD) {
            b.y = H - PAD - R;
            b.vy = -Math.abs(b.vy) * 0.85;
            hitRail = true;
          }
          if (hitRail && nowMs - lastSoundMs > 45 && Math.hypot(b.vx, b.vy) > 1.5) {
            lastSoundMs = nowMs;
            gameSound.playCarromStrike(Math.min(0.6, Math.hypot(b.vx, b.vy) / 18));
          }

          for (const p of POCKETS) {
            if (Math.hypot(b.x - p.x, b.y - p.y) < POCKET_R) {
              b.sunk = true;
              b.vx = 0;
              b.vy = 0;
              sunkThisShotRef.current.push(b.id);
              gameSound.playBallDrop();
              break;
            }
          }
        }

        // Ball-ball elastic collision
        for (let i = 0; i < balls.length; i++) {
          for (let j = i + 1; j < balls.length; j++) {
            const a = balls[i];
            const b = balls[j];
            if (a.sunk || b.sunk) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 0 && dist < R * 2) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = R * 2 - dist;
              a.x -= nx * (overlap * 0.5);
              a.y -= ny * (overlap * 0.5);
              b.x += nx * (overlap * 0.5);
              b.y += ny * (overlap * 0.5);

              const dvx = a.vx - b.vx;
              const dvy = a.vy - b.vy;
              const rel = dvx * nx + dvy * ny;
              if (rel > 0) {
                a.vx -= rel * nx * 0.94;
                a.vy -= rel * ny * 0.94;
                b.vx += rel * nx * 0.94;
                b.vy += rel * ny * 0.94;
                if (nowMs - lastSoundMs > 28 && rel > 0.85) {
                  lastSoundMs = nowMs;
                  gameSound.playBilliardsHit(Math.min(1, rel / 14));
                }
              }
            }
          }
        }
      }

      for (const b of balls) {
        if (b.sunk) continue;
        b.vx *= 0.985;
        b.vy *= 0.985;
        if (Math.hypot(b.vx, b.vy) < 0.08) {
          b.vx = 0;
          b.vy = 0;
        } else {
          anyMoving = true;
        }
      }

      if (movingRef.current && !anyMoving && phaseRef.current === 'playing') {
        movingRef.current = false;
        const sunkIds = sunkThisShotRef.current;
        sunkThisShotRef.current = [];

        const solidsRemaining = balls.filter((b) => !b.sunk && b.id >= 1 && b.id <= 6).length;
        const stripesRemaining = balls.filter((b) => !b.sunk && b.id >= 9).length;
        setPlayerSunk(6 - solidsRemaining);
        setAiSunk(6 - stripesRemaining);

        const cue = balls[0];
        const scratched = cue.sunk;
        if (scratched) {
          cue.sunk = false;
          cue.x = 165;
          cue.y = H / 2;
        }

        if (sunkIds.includes(8)) {
          const opp = oppLabelRef.current;
          if (turnRef.current === 'player') {
            if (!scratched && solidsRemaining === 0) {
              void finishMatch(true, '8-Ball পকেট! আপনি জিতেছেন');
            } else {
              void finishMatch(false, 'সময়ের আগে 8-Ball পকেট হয়ে গেছে');
            }
          } else {
            if (!scratched && stripesRemaining === 0) {
              void finishMatch(false, `${opp} 8-Ball পকেট করেছে`);
            } else {
              void finishMatch(true, `${opp} ফাউল করেছে — আপনি জয়ী!`);
            }
          }
          return;
        }

        const actor = turnRef.current;
        const opp = oppLabelRef.current;
        const scoredOwn =
          !scratched &&
          sunkIds.some((id) => (actor === 'player' ? id >= 1 && id <= 6 : id >= 9));

        if (!scoredOwn) {
          const nextActor = actor === 'player' ? 'ai' : 'player';
          turnRef.current = nextActor;
          setTurn(nextActor);
          setStatusMsg(nextActor === 'player' ? 'আপনার পালা — Solids পকেট করুন' : `${opp} শট নিচ্ছে...`);
          if (nextActor === 'ai') {
            window.setTimeout(triggerAiShot, humanDelayMs(850, 1750));
          }
        } else {
          setStatusMsg(actor === 'player' ? 'দারুণ শট! আবার খেলুন' : `${opp} পকেট করেছে, আবার খেলছে...`);
          if (actor === 'ai') {
            window.setTimeout(triggerAiShot, humanDelayMs(850, 1750));
          }
        }
      }
    };

    const draw = () => {
      stepPhysics();
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, W, H);
          // Mahogany outer rail
          ctx.fillStyle = '#451a03';
          ctx.fillRect(0, 0, W, H);
          ctx.strokeStyle = '#92400e';
          ctx.lineWidth = 4;
          ctx.strokeRect(2, 2, W - 4, H - 4);

          // Emerald tournament felt
          const felt = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 360);
          felt.addColorStop(0, '#047857');
          felt.addColorStop(1, '#064e3b');
          ctx.fillStyle = felt;
          ctx.fillRect(PAD, PAD, W - PAD * 2, H - PAD * 2);

          // Head string line
          ctx.strokeStyle = 'rgba(255,255,255,0.16)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(165, PAD);
          ctx.lineTo(165, H - PAD);
          ctx.stroke();

          // 6 Pockets
          for (const p of POCKETS) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, POCKET_R, 0, Math.PI * 2);
            ctx.fillStyle = '#09090b';
            ctx.fill();
            ctx.strokeStyle = '#d97706';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          // Balls
          for (const b of ballsRef.current) {
            if (b.sunk) continue;
            ctx.save();
            ctx.beginPath();
            ctx.arc(b.x, b.y, R, 0, Math.PI * 2);
            ctx.fillStyle = b.stripe ? '#ffffff' : b.color;
            ctx.fill();

            if (b.stripe) {
              ctx.beginPath();
              ctx.arc(b.x, b.y, R - 1, -0.55, 0.55);
              ctx.arc(b.x, b.y, R - 1, Math.PI - 0.55, Math.PI + 0.55);
              ctx.fillStyle = b.color;
              ctx.fill();
            }

            // Specular highlight
            ctx.beginPath();
            ctx.arc(b.x - 3, b.y - 3, 2.8, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,255,255,0.45)';
            ctx.fill();

            if (b.id > 0) {
              ctx.fillStyle = b.id === 8 ? '#ffffff' : '#0f172a';
              ctx.font = 'bold 8px monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(String(b.id), b.x, b.y + 0.5);
            }
            ctx.restore();
          }

          // Aiming cue stick + ghost line
          const cue = ballsRef.current[0];
          if (dragRef.current.active && cue && !cue.sunk && phaseRef.current === 'playing' && turnRef.current === 'player') {
            const dx = cue.x - dragRef.current.x;
            const dy = cue.y - dragRef.current.y;
            const dist = Math.min(130, Math.hypot(dx, dy));
            if (dist > 6) {
              const ang = Math.atan2(dy, dx);
              ctx.save();
              ctx.setLineDash([6, 6]);
              ctx.strokeStyle = 'rgba(255,204,0,0.85)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(cue.x, cue.y);
              ctx.lineTo(cue.x + Math.cos(ang) * 190, cue.y + Math.sin(ang) * 190);
              ctx.stroke();

              // Wooden cue stick behind cue ball
              ctx.setLineDash([]);
              const stickBack = 16 + dist * 0.45;
              ctx.strokeStyle = '#fbbf24';
              ctx.lineWidth = 5;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(cue.x - Math.cos(ang) * stickBack, cue.y - Math.sin(ang) * stickBack);
              ctx.lineTo(
                cue.x - Math.cos(ang) * (stickBack + 125),
                cue.y - Math.sin(ang) * (stickBack + 125)
              );
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const c = canvasRef.current;
    if (!c) return { x: 0, y: 0 };
    const rect = c.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing' || turnRef.current !== 'player' || movingRef.current) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    dragRef.current = { active: true, x: pt.x, y: pt.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    dragRef.current.x = pt.x;
    dragRef.current.y = pt.y;
    const cue = ballsRef.current[0];
    const dist = cue ? Math.min(130, Math.hypot(cue.x - pt.x, cue.y - pt.y)) : 0;
    setPowerPct(Math.round((dist / 130) * 100));
  };

  const handlePointerUp = () => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    setPowerPct(0);
    const cue = ballsRef.current[0];
    if (!cue || cue.sunk) return;
    const dx = cue.x - dragRef.current.x;
    const dy = cue.y - dragRef.current.y;
    const dist = Math.min(130, Math.hypot(dx, dy));
    if (dist < 10) return;

    const ang = Math.atan2(dy, dx);
    const speed = (dist / 130) * 17.5 + 2.5;
    cue.vx = Math.cos(ang) * speed;
    cue.vy = Math.sin(ang) * speed;
    movingRef.current = true;
    sunkThisShotRef.current = [];
    gameSound.playClick();
  };

  const handleStart = async () => {
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`বেট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }
    gameSound.playClick();
    const ok = await onPlaceWager(stake);
    if (!ok) {
      toast.error('ম্যাচ শুরু করা যায়নি');
      return;
    }

    ballsRef.current = createRack();
    settledRef.current = false;
    movingRef.current = false;
    sunkThisShotRef.current = [];
    phaseRef.current = 'playing';
    turnRef.current = 'player';
    setPhase('playing');
    setTurn('player');
    setPlayerSunk(0);
    setAiSunk(0);
    setStatusMsg('আপনার ব্রেক শট! Cue Ball থেকে পিছনে ড্র্যাগ করে ছাড়ুন');
  };

  return (
    <div className="space-y-4">
      <MultiplayerTableStrip room={room} mySeatIndex={mySeatIndex} connected={connected} />
      <div className="bg-stone-950 border-2 border-emerald-500/35 rounded-2xl p-3 sm:p-5 shadow-2xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3 font-mono tabular-nums font-black">
            <span className={turn === 'player' ? 'text-[#FFCC00]' : 'text-gray-400'}>
              You (Solids): {playerSunk}/6
            </span>
            <span className="text-white/25">·</span>
            <span className={turn === 'ai' ? 'text-rose-400' : 'text-gray-400'}>
              {oppLabel} (Stripes): {aiSunk}/6
            </span>
          </div>
          <div className="text-emerald-300 font-bold flex items-center gap-2">
            <CircleDot size={14} />
            <span>{statusMsg}</span>
            {powerPct > 0 && <span className="font-mono text-[#FFCC00]">{powerPct}%</span>}
          </div>
        </div>

        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="w-full max-w-[640px] mx-auto block rounded-xl border border-amber-700/60 touch-none cursor-crosshair shadow-2xl"
        />
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-8">
          <QuickStakeBar
            stake={stake}
            onChange={setStake}
            min={meta.minBet}
            max={meta.maxBet}
            disabled={phase === 'playing'}
          />
        </div>
        <div className="md:col-span-4">
          <button
            type="button"
            disabled={phase === 'playing'}
            onClick={handleStart}
            className="w-full py-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-base flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
          >
            {phase === 'ended' ? <RotateCcw size={17} /> : <Play size={17} />}
            <span>
              {phase === 'playing' ? 'POOL MATCH LIVE' : `PLAY 8-BALL POOL (৳${stake})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
