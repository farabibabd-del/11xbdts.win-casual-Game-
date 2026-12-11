import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Play, Swords } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

interface FlyingItem {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  kind: 'watermelon' | 'orange' | 'pineapple' | 'apple' | 'bomb';
  color: string;
  inner: string;
  sliced: boolean;
}

interface SplashParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
}

const W = 600;
const H = 370;

export default function FruitSliceGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [score, setScore] = useState<number>(0);
  const [timeLeft, setTimeLeft] = useState<number>(30);
  const [lives, setLives] = useState<number>(3);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const itemsRef = useRef<FlyingItem[]>([]);
  const particlesRef = useRef<SplashParticle[]>([]);
  const trailRef = useRef<Array<{ x: number; y: number; life: number }>>([]);
  const pointerDownRef = useRef<boolean>(false);
  const phaseRef = useRef<'idle' | 'playing' | 'ended'>('idle');
  const scoreRef = useRef<number>(0);
  const livesRef = useRef<number>(3);
  const settledRef = useRef<boolean>(false);

  const finishGame = async (reason: string) => {
    if (settledRef.current) return;
    settledRef.current = true;
    phaseRef.current = 'ended';
    setPhase('ended');
    const finalScore = scoreRef.current;

    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ engine: 'fruit_slice', stake, won: finalScore >= 15, score: finalScore }),
      });
      const data = await res.json();
      const payout = Number(data.payout) || 0;
      const mult = Number(data.multiplier) || 0;
      if (payout > 0) {
        if (mult >= 2) gameSound.playBigWin();
        else gameSound.playCashout();
        toast.success(`${reason} স্কোর ${finalScore}! +৳${payout.toFixed(2)}`);
      } else {
        gameSound.playLoss();
      }
      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: payout > 0 ? 'win' : 'loss',
        summary: `Fruit Slice • Score ${finalScore} (${mult}x)`,
      });
    } catch {
      toast.error('স্কোর সেটেল করা যায়নি');
    }
  };

  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          void finishGame('Time Up!');
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    let rafId = 0;
    let frame = 0;

    const spawnWave = () => {
      const count = 1 + Math.floor(Math.random() * 3);
      const fruits: Array<{ kind: FlyingItem['kind']; color: string; inner: string; r: number }> = [
        { kind: 'watermelon', color: '#16a34a', inner: '#ef4444', r: 24 },
        { kind: 'orange', color: '#ea580c', inner: '#fb923c', r: 20 },
        { kind: 'pineapple', color: '#ca8a04', inner: '#fde047', r: 23 },
        { kind: 'apple', color: '#dc2626', inner: '#fef2f2', r: 19 },
        { kind: 'bomb', color: '#18181b', inner: '#ef4444', r: 20 },
      ];
      for (let i = 0; i < count; i++) {
        const isBomb = Math.random() < 0.17;
        const f = isBomb ? fruits[4] : fruits[Math.floor(Math.random() * 4)];
        const x = 90 + Math.random() * (W - 180);
        const vx = ((W / 2 - x) / W) * 4 + (Math.random() - 0.5) * 2.5;
        itemsRef.current.push({
          id: Math.random(),
          x,
          y: H + 25,
          vx,
          vy: -(11.5 + Math.random() * 3.2),
          r: f.r,
          kind: f.kind,
          color: f.color,
          inner: f.inner,
          sliced: false,
        });
      }
    };

    const draw = () => {
      frame++;
      if (phaseRef.current === 'playing' && frame % 58 === 0) {
        spawnWave();
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, W, H);
          const bg = ctx.createLinearGradient(0, 0, 0, H);
          bg.addColorStop(0, '#431407');
          bg.addColorStop(1, '#1c1917');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, W, H);

          itemsRef.current.forEach((it) => {
            it.x += it.vx;
            it.y += it.vy;
            it.vy += 0.28;

            ctx.save();
            ctx.beginPath();
            ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
            ctx.fillStyle = it.color;
            ctx.fill();
            ctx.strokeStyle = it.kind === 'bomb' ? '#ef4444' : 'rgba(255,255,255,0.4)';
            ctx.lineWidth = 2.5;
            ctx.stroke();

            if (it.kind !== 'bomb') {
              ctx.beginPath();
              ctx.arc(it.x, it.y, it.r * 0.7, 0, Math.PI * 2);
              ctx.fillStyle = it.inner;
              ctx.fill();
            } else {
              ctx.fillStyle = '#facc15';
              ctx.font = 'bold 11px monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('BOMB', it.x, it.y);
            }
            ctx.restore();
          });

          itemsRef.current = itemsRef.current.filter((it) => !it.sliced && it.y < H + 60);

          particlesRef.current.forEach((p) => {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.2;
            p.life -= 1;
            ctx.globalAlpha = Math.max(0, p.life / 24);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          });
          particlesRef.current = particlesRef.current.filter((p) => p.life > 0);

          trailRef.current.forEach((pt) => (pt.life -= 1));
          trailRef.current = trailRef.current.filter((pt) => pt.life > 0);
          if (trailRef.current.length >= 2) {
            ctx.beginPath();
            ctx.moveTo(trailRef.current[0].x, trailRef.current[0].y);
            for (let i = 1; i < trailRef.current.length; i++) {
              ctx.lineTo(trailRef.current[i].x, trailRef.current[i].y);
            }
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 5;
            ctx.lineCap = 'round';
            ctx.stroke();
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const checkSliceAt = (cx: number, cy: number) => {
    if (phaseRef.current !== 'playing') return;
    trailRef.current.push({ x: cx, y: cy, life: 10 });

    for (const it of itemsRef.current) {
      if (it.sliced) continue;
      if (Math.hypot(it.x - cx, it.y - cy) <= it.r + 12) {
        it.sliced = true;
        if (it.kind === 'bomb') {
          gameSound.playExplosion();
          const nextLives = livesRef.current - 1;
          livesRef.current = nextLives;
          setLives(nextLives);
          if (nextLives <= 0) {
            void finishGame('বম্ব হিট!');
          }
        } else {
          gameSound.playSlice();
          scoreRef.current += 3;
          setScore(scoreRef.current);
          for (let k = 0; k < 10; k++) {
            particlesRef.current.push({
              x: it.x,
              y: it.y,
              vx: (Math.random() - 0.5) * 8,
              vy: (Math.random() - 0.5) * 8,
              color: it.inner,
              life: 24,
            });
          }
        }
      }
    }
  };

  const toCanvas = (clientX: number, clientY: number) => {
    const c = canvasRef.current;
    if (!c) return { x: 0, y: 0 };
    const rect = c.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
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
    gameSound.playChip();
    const ok = await onPlaceWager(stake);
    if (!ok) {
      toast.error('গেম শুরু করা যায়নি');
      return;
    }
    itemsRef.current = [];
    particlesRef.current = [];
    trailRef.current = [];
    scoreRef.current = 0;
    livesRef.current = 3;
    settledRef.current = false;
    phaseRef.current = 'playing';
    setScore(0);
    setLives(3);
    setTimeLeft(30);
    setPhase('playing');
  };

  return (
    <div className="space-y-4">
      <div className="bg-stone-950 border-2 border-orange-500/35 rounded-2xl p-3 sm:p-5 shadow-2xl space-y-3">
        <div className="flex items-center justify-between text-xs font-mono tabular-nums font-black">
          <span className="text-orange-300 flex items-center gap-1.5 font-sans">
            <Swords size={15} /> Swipe or Drag Blade to Slice Fruits
          </span>
          <div className="flex items-center gap-3">
            <span className="text-rose-400">Lives: {lives}/3</span>
            <span className="text-emerald-400">Score: {score}</span>
            <span className="text-[#FFCC00]">{timeLeft}s</span>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={(e) => {
            pointerDownRef.current = true;
            const pt = toCanvas(e.clientX, e.clientY);
            checkSliceAt(pt.x, pt.y);
          }}
          onPointerMove={(e) => {
            if (!pointerDownRef.current && e.pointerType !== 'mouse') return;
            const pt = toCanvas(e.clientX, e.clientY);
            checkSliceAt(pt.x, pt.y);
          }}
          onPointerUp={() => {
            pointerDownRef.current = false;
          }}
          className="w-full max-w-[600px] mx-auto block rounded-xl border border-white/10 touch-none cursor-crosshair"
        />
      </div>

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
            <Play size={17} />
            <span>{phase === 'playing' ? 'SLICING LIVE' : `PLAY FRUIT SLICE (৳${stake})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
