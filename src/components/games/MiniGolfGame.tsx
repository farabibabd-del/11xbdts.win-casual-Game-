import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Flag, Play } from 'lucide-react';
import { GameComponentProps, QuickStakeBar, RoundResultData, RoundResultModal } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

const W = 560;
const H = 360;

interface WallRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface GolfHole {
  par: number;
  tee: { x: number; y: number };
  cup: { x: number; y: number };
  walls: WallRect[];
  sand?: WallRect;
}

const HOLES: GolfHole[] = [
  {
    par: 3,
    tee: { x: 85, y: 180 },
    cup: { x: 470, y: 180 },
    walls: [{ x: 265, y: 110, w: 22, h: 140 }],
  },
  {
    par: 3,
    tee: { x: 85, y: 275 },
    cup: { x: 470, y: 85 },
    walls: [
      { x: 205, y: 150, w: 22, h: 180 },
      { x: 350, y: 30, w: 22, h: 185 },
    ],
    sand: { x: 255, y: 220, w: 68, h: 68 },
  },
  {
    par: 3,
    tee: { x: 85, y: 90 },
    cup: { x: 470, y: 270 },
    walls: [
      { x: 185, y: 30, w: 22, h: 165 },
      { x: 295, y: 165, w: 22, h: 165 },
      { x: 400, y: 30, w: 22, h: 155 },
    ],
    sand: { x: 220, y: 70, w: 55, h: 55 },
  },
];

export default function MiniGolfGame({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stake, setStake] = useState(50);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [hud, setHud] = useState({ hole: 1, strokes: 0, totalStrokes: 0 });
  const [resultModal, setResultModal] = useState<RoundResultData | null>(null);

  const stRef = useRef({
    active: false,
    holeIdx: 0,
    strokes: 0,
    totalStrokes: 0,
    bx: HOLES[0].tee.x,
    by: HOLES[0].tee.y,
    vx: 0,
    vy: 0,
    dragStart: null as { x: number; y: number } | null,
    dragCur: null as { x: number; y: number } | null,
  });

  const finishCourse = useCallback(
    async (totalStrokes: number) => {
      stRef.current.active = false;
      setPhase('ended');
      // 3 holes Par = 9 total
      const won = totalStrokes <= 9;
      const reqMult =
        totalStrokes <= 6
          ? 2.6
          : totalStrokes <= 8
          ? 2.0
          : totalStrokes === 9
          ? 1.5
          : 0;

      let payout = 0;
      let mult = 0;
      try {
        const res = await fetch('/api/games/casual/settle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            engine: 'mini_golf',
            stake,
            won,
            score: totalStrokes,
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

      if (won) gameSound.playBigWin();
      else gameSound.playLoss();

      setResultModal({
        outcome: won ? 'win' : 'loss',
        betAmount: stake,
        payout,
        multiplier: mult,
        summary: won
          ? `৩ হোল পার-৯ কোর্সে মাত্র ${totalStrokes} শটে সম্পন্ন করেছেন!`
          : `মোট ${totalStrokes} শট লেগেছে (জিততে ৯ বা কম শটে শেষ করুন)।`,
        scoreLabel: `মোট শট: ${totalStrokes} (Par 9)`,
      });

      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: won ? 'win' : 'loss',
        summary: `Mini Golf: ${totalStrokes} Strokes / Par 9 (${mult}x)`,
        skipArenaModal: true,
      });
    },
    [onSettleRound, stake]
  );

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.03, (now - last) / 1000);
      last = now;
      const s = stRef.current;
      const hole = HOLES[s.holeIdx] || HOLES[0];

      if (s.active) {
        s.bx += s.vx * dt;
        s.by += s.vy * dt;

        const inSand =
          hole.sand &&
          s.bx > hole.sand.x &&
          s.bx < hole.sand.x + hole.sand.w &&
          s.by > hole.sand.y &&
          s.by < hole.sand.y + hole.sand.h;

        const friction = Math.pow(inSand ? 0.08 : 0.34, dt);
        s.vx *= friction;
        s.vy *= friction;
        if (Math.hypot(s.vx, s.vy) < 8) {
          s.vx = 0;
          s.vy = 0;
        }

        // Outer border bounce (padding 24)
        if (s.bx < 32) {
          s.bx = 32;
          s.vx = Math.abs(s.vx) * 0.85;
          gameSound.playCarromStrike(0.4);
        } else if (s.bx > W - 32) {
          s.bx = W - 32;
          s.vx = -Math.abs(s.vx) * 0.85;
          gameSound.playCarromStrike(0.4);
        }
        if (s.by < 32) {
          s.by = 32;
          s.vy = Math.abs(s.vy) * 0.85;
          gameSound.playCarromStrike(0.4);
        } else if (s.by > H - 32) {
          s.by = H - 32;
          s.vy = -Math.abs(s.vy) * 0.85;
          gameSound.playCarromStrike(0.4);
        }

        // Obstacle walls
        for (const w of hole.walls) {
          const cx = Math.max(w.x, Math.min(s.bx, w.x + w.w));
          const cy = Math.max(w.y, Math.min(s.by, w.y + w.h));
          const dx = s.bx - cx;
          const dy = s.by - cy;
          const d = Math.hypot(dx, dy);
          if (d < 9 && d > 0.01) {
            const nx = dx / d;
            const ny = dy / d;
            s.bx = cx + nx * 9.5;
            s.by = cy + ny * 9.5;
            const dot = s.vx * nx + s.vy * ny;
            if (dot < 0) {
              s.vx -= 1.8 * dot * nx;
              s.vy -= 1.8 * dot * ny;
              gameSound.playCarromStrike(0.5);
            }
          }
        }

        // Cup detection
        const cupDist = Math.hypot(s.bx - hole.cup.x, s.by - hole.cup.y);
        if (cupDist < 15 && Math.hypot(s.vx, s.vy) < 280) {
          gameSound.playBallDrop();
          toast.success(`হোল ${s.holeIdx + 1} সম্পন্ন! (${s.strokes} শট)`);
          if (s.holeIdx >= HOLES.length - 1) {
            void finishCourse(s.totalStrokes);
          } else {
            s.holeIdx += 1;
            s.strokes = 0;
            const nextH = HOLES[s.holeIdx];
            s.bx = nextH.tee.x;
            s.by = nextH.tee.y;
            s.vx = 0;
            s.vy = 0;
            setHud({ hole: s.holeIdx + 1, strokes: 0, totalStrokes: s.totalStrokes });
          }
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        // Wood border
        ctx.fillStyle = '#5c3317';
        ctx.fillRect(0, 0, W, H);
        // Emerald green turf
        ctx.fillStyle = '#15803d';
        ctx.fillRect(22, 22, W - 44, H - 44);
        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        for (let x = 22; x < W - 22; x += 36) {
          ctx.fillRect(x, 22, 18, H - 44);
        }

        if (hole.sand) {
          ctx.fillStyle = '#fde68a';
          ctx.beginPath();
          ctx.roundRect(hole.sand.x, hole.sand.y, hole.sand.w, hole.sand.h, 14);
          ctx.fill();
        }

        // Walls
        ctx.fillStyle = '#78350f';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.5;
        for (const w of hole.walls) {
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.strokeRect(w.x, w.y, w.w, w.h);
        }

        // Cup & Flag
        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(hole.cup.x, hole.cup.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Aim line
        if (s.active && s.vx === 0 && s.vy === 0 && s.dragStart && s.dragCur) {
          const dx = s.dragStart.x - s.dragCur.x;
          const dy = s.dragStart.y - s.dragCur.y;
          const len = Math.min(160, Math.hypot(dx, dy));
          const ang = Math.atan2(dy, dx);
          ctx.strokeStyle = '#FFCC00';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(s.bx, s.by);
          ctx.lineTo(s.bx + Math.cos(ang) * len, s.by + Math.sin(ang) * len);
          ctx.stroke();
        }

        // Golf ball
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(s.bx, s.by, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [finishCourse]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stRef.current;
    if (!s.active || s.vx !== 0 || s.vy !== 0) return;
    const pt = getPoint(e);
    s.dragStart = pt;
    s.dragCur = pt;
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!stRef.current.dragStart) return;
    stRef.current.dragCur = getPoint(e);
  };

  const handleUp = () => {
    const s = stRef.current;
    if (!s.active || !s.dragStart || !s.dragCur) {
      s.dragStart = null;
      s.dragCur = null;
      return;
    }
    const dx = s.dragStart.x - s.dragCur.x;
    const dy = s.dragStart.y - s.dragCur.y;
    s.dragStart = null;
    s.dragCur = null;
    if (Math.hypot(dx, dy) < 10) return;

    const power = Math.min(620, Math.hypot(dx, dy) * 3.8);
    const ang = Math.atan2(dy, dx);
    s.vx = Math.cos(ang) * power;
    s.vy = Math.sin(ang) * power;
    s.strokes += 1;
    s.totalStrokes += 1;
    setHud({ hole: s.holeIdx + 1, strokes: s.strokes, totalStrokes: s.totalStrokes });
    gameSound.playBilliardsHit(0.75);
  };

  const startCourse = async () => {
    if (stake < meta.minBet || stake > availableBalance) {
      toast.error('ব্যালেন্স পর্যাপ্ত নয়');
      return;
    }
    const ok = await onPlaceWager(stake);
    if (!ok) return;
    gameSound.playChip();
    const s = stRef.current;
    s.active = true;
    s.holeIdx = 0;
    s.strokes = 0;
    s.totalStrokes = 0;
    s.bx = HOLES[0].tee.x;
    s.by = HOLES[0].tee.y;
    s.vx = 0;
    s.vy = 0;
    setHud({ hole: 1, strokes: 0, totalStrokes: 0 });
    setResultModal(null);
    setPhase('playing');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div className="lg:col-span-8 bg-[#0b1322] border border-white/10 rounded-2xl p-3 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs px-1">
          <span className="font-black text-emerald-400">হোল {hud.hole}/3 (Par 3)</span>
          <span className="text-slate-300 font-semibold">বল টেনে ধরে পেছন দিকে টান দিয়ে শট নিন</span>
          <span className="font-black text-[#FFCC00]">শট: {hud.totalStrokes}/9</span>
        </div>

        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
          className="w-full h-auto rounded-xl border border-white/15 touch-none cursor-crosshair select-none"
        />
      </div>

      <div className="lg:col-span-4 bg-[#0b1322] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Flag size={16} className="text-emerald-400" />
          <h3 className="text-sm font-black text-white">Mini Golf 3-Hole</h3>
        </div>
        <p className="text-xs text-slate-400">
          ৩ হোল মিলিয়ে ৯ বা কম শটে শেষ করলে জয়: ৬ শট = ২.৬x, ৮ শট = ২.০x, ৯ শট = ১.৫x!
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
          onClick={() => void startCourse()}
          disabled={phase === 'playing'}
          className="w-full py-3 rounded-xl bg-[#FFCC00] hover:bg-[#ffd633] text-black font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
        >
          <Play size={16} className="fill-current" />
          {phase === 'playing' ? 'কোর্স চলছে...' : 'কোর্স শুরু করুন'}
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
            void startCourse();
          }}
        />
      )}
    </div>
  );
}
