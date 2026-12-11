import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Crosshair, Play, Wind } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

const W = 500;
const H = 360;
const CX = W / 2;
const CY = H / 2;

export default function ArcheryGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [arrowsLeft, setArrowsLeft] = useState<number>(5);
  const [score, setScore] = useState<number>(0);
  const [wind, setWind] = useState<{ x: number; y: number }>({ x: 8, y: -4 });
  const [hits, setHits] = useState<Array<{ x: number; y: number; pts: number }>>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const aimRef = useRef<{ x: number; y: number }>({ x: CX, y: CY });
  const phaseRef = useRef<'idle' | 'playing' | 'ended'>('idle');
  const windRef = useRef<{ x: number; y: number }>({ x: 8, y: -4 });
  const hitsRef = useRef<Array<{ x: number; y: number; pts: number }>>([]);
  const scoreRef = useRef<number>(0);
  const leftRef = useRef<number>(5);
  const tRef = useRef<number>(0);

  const finishRound = async (finalScore: number) => {
    phaseRef.current = 'ended';
    setPhase('ended');
    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'archery',
          stake,
          won: finalScore >= 32,
          score: finalScore,
        }),
      });
      const data = await res.json();
      const payout = Number(data.payout) || 0;
      const mult = Number(data.multiplier) || 0;
      if (payout > 0) {
        if (mult >= 2) gameSound.playBigWin();
        else gameSound.playCashout();
        toast.success(`আর্চারি স্কোর ${finalScore}/50! +৳${payout.toFixed(2)}`);
      } else {
        gameSound.playLoss();
      }
      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: payout > 0 ? 'win' : 'loss',
        summary: `Archery • Total ${finalScore}/50 pts (${mult}x)`,
      });
    } catch {
      toast.error('স্কোর সেভ করা যায়নি');
    }
  };

  useEffect(() => {
    let rafId = 0;

    const draw = () => {
      tRef.current += 0.045;
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, W, H);
          const bg = ctx.createLinearGradient(0, 0, 0, H);
          bg.addColorStop(0, '#0c4a6e');
          bg.addColorStop(0.65, '#064e3b');
          bg.addColorStop(1, '#022c22');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, W, H);

          const rings = [
            { r: 132, color: '#f8fafc', pts: 2 },
            { r: 105, color: '#1e293b', pts: 4 },
            { r: 78, color: '#2563eb', pts: 6 },
            { r: 50, color: '#dc2626', pts: 8 },
            { r: 24, color: '#facc15', pts: 10 },
          ];
          for (const rg of rings) {
            ctx.beginPath();
            ctx.arc(CX, CY, rg.r, 0, Math.PI * 2);
            ctx.fillStyle = rg.color;
            ctx.fill();
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }

          for (const h of hitsRef.current) {
            ctx.beginPath();
            ctx.arc(h.x, h.y, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = '#0f172a';
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }

          if (phaseRef.current === 'playing') {
            const swayX = Math.sin(tRef.current * 1.4) * 12;
            const swayY = Math.cos(tRef.current * 1.9) * 10;
            const sx = aimRef.current.x + swayX;
            const sy = aimRef.current.y + swayY;

            ctx.save();
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(sx, sy, 16, 0, Math.PI * 2);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(sx - 22, sy);
            ctx.lineTo(sx + 22, sy);
            ctx.moveTo(sx, sy - 22);
            ctx.lineTo(sx, sy + 22);
            ctx.stroke();
            ctx.restore();
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const toCanvas = (clientX: number, clientY: number) => {
    const c = canvasRef.current;
    if (!c) return { x: CX, y: CY };
    const rect = c.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  };

  const shootArrow = (clientX: number, clientY: number) => {
    if (phaseRef.current !== 'playing' || leftRef.current <= 0) return;
    const pt = toCanvas(clientX, clientY);
    aimRef.current = pt;

    const swayX = Math.sin(tRef.current * 1.4) * 12;
    const swayY = Math.cos(tRef.current * 1.9) * 10;
    const landX = pt.x + swayX + windRef.current.x;
    const landY = pt.y + swayY + windRef.current.y;

    const dist = Math.hypot(landX - CX, landY - CY);
    const pts = dist <= 24 ? 10 : dist <= 50 ? 8 : dist <= 78 ? 6 : dist <= 105 ? 4 : dist <= 132 ? 2 : 0;

    gameSound.playArrowHit();
    if (pts === 10) gameSound.playGemFind(5);
    hitsRef.current = [...hitsRef.current, { x: landX, y: landY, pts }];
    setHits([...hitsRef.current]);
    scoreRef.current += pts;
    setScore(scoreRef.current);

    leftRef.current -= 1;
    setArrowsLeft(leftRef.current);

    if (leftRef.current <= 0) {
      void finishRound(scoreRef.current);
    } else {
      const nextWind = {
        x: Math.round((Math.random() - 0.5) * 26),
        y: Math.round((Math.random() - 0.5) * 18),
      };
      windRef.current = nextWind;
      setWind(nextWind);
    }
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
    hitsRef.current = [];
    scoreRef.current = 0;
    leftRef.current = 5;
    const w0 = { x: Math.round((Math.random() - 0.5) * 20), y: Math.round((Math.random() - 0.5) * 14) };
    windRef.current = w0;
    phaseRef.current = 'playing';
    setHits([]);
    setScore(0);
    setArrowsLeft(5);
    setWind(w0);
    setPhase('playing');
  };

  return (
    <div className="space-y-4">
      <div className="bg-slate-950 border-2 border-sky-500/35 rounded-2xl p-4 shadow-2xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums font-black">
          <span className="text-sky-300 font-sans flex items-center gap-1.5">
            <Crosshair size={15} /> Counter Wind Drift & Tap to Shoot (Target 32+ pts)
          </span>
          <div className="flex items-center gap-3">
            <span className="text-cyan-300 flex items-center gap-1">
              <Wind size={13} /> {wind.x >= 0 ? `R${wind.x}` : `L${Math.abs(wind.x)}`} / {wind.y >= 0 ? `D${wind.y}` : `U${Math.abs(wind.y)}`}
            </span>
            <span className="text-emerald-400">Pts: {score}/50</span>
            <span className="text-[#FFCC00]">Arrows: {arrowsLeft}</span>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerMove={(e) => {
            aimRef.current = toCanvas(e.clientX, e.clientY);
          }}
          onClick={(e) => shootArrow(e.clientX, e.clientY)}
          className="w-full max-w-[500px] mx-auto block rounded-xl border border-white/10 cursor-crosshair touch-none"
        />

        {hits.length > 0 && (
          <div className="flex items-center justify-center gap-2 text-xs font-mono tabular-nums">
            {hits.map((h, i) => (
              <span
                key={i}
                className={`px-2 py-1 rounded-md font-black ${
                  h.pts >= 8
                    ? 'bg-amber-400 text-black'
                    : h.pts >= 4
                    ? 'bg-sky-500 text-white'
                    : 'bg-white/10 text-gray-300'
                }`}
              >
                #{i + 1}: {h.pts}
              </span>
            ))}
          </div>
        )}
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
            <span>{phase === 'playing' ? 'SHOOT 5 ARROWS' : `PLAY ARCHERY (৳${stake})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
