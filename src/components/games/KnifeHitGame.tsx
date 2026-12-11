import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Play, Sword } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

const W = 440;
const H = 400;
const CX = W / 2;
const CY = 148;
const LOG_R = 68;

export default function KnifeHitGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [stage, setStage] = useState<number>(1);
  const [score, setScore] = useState<number>(0);
  const [knivesLeft, setKnivesLeft] = useState<number>(7);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const angleRef = useRef<number>(0);
  const stuckAnglesRef = useRef<number[]>([0.7, 2.8]);
  const flyingYRef = useRef<number | null>(null);
  const stageRef = useRef<number>(1);
  const scoreRef = useRef<number>(0);
  const leftRef = useRef<number>(7);
  const phaseRef = useRef<'idle' | 'playing' | 'ended'>('idle');
  const settledRef = useRef<boolean>(false);

  const finishRound = async (won: boolean, reason: string) => {
    if (settledRef.current) return;
    settledRef.current = true;
    phaseRef.current = 'ended';
    setPhase('ended');
    const finalScore = scoreRef.current;

    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'knife_hit',
          stake,
          won,
          score: finalScore,
          multiplier: won ? Math.min(3.0, 1.2 + stageRef.current * 0.55) : 0,
        }),
      });
      const data = await res.json();
      const payout = Number(data.payout) || 0;
      const mult = Number(data.multiplier) || 0;
      if (payout > 0) {
        if (mult >= 2) gameSound.playBigWin();
        else gameSound.playCashout();
        toast.success(`${reason} +৳${payout.toFixed(2)}`);
      } else {
        gameSound.playLoss();
      }
      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: payout > 0 ? 'win' : 'loss',
        summary: `Knife Hit Stage ${stageRef.current} · Score ${finalScore}`,
      });
    } catch {
      toast.error('স্কোর সেটেল করা যায়নি');
    }
  };

  useEffect(() => {
    let rafId = 0;

    const draw = () => {
      if (phaseRef.current === 'playing') {
        const dir = stageRef.current % 2 === 0 ? -1 : 1;
        angleRef.current += dir * (0.032 + stageRef.current * 0.009);
      } else {
        angleRef.current += 0.015;
      }

      if (flyingYRef.current !== null && phaseRef.current === 'playing') {
        flyingYRef.current -= 24;
        if (flyingYRef.current <= CY + LOG_R + 12) {
          flyingYRef.current = null;
          const hitRel = ((Math.PI / 2 - angleRef.current) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
          const collided = stuckAnglesRef.current.some((a) => {
            const diff = Math.abs(((a - hitRel + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
            return diff < 0.24;
          });

          if (collided) {
            gameSound.playExplosion();
            void finishRound(false, 'ছুরি ধাক্কা লেগেছে!');
          } else {
            gameSound.playCarromStrike(0.85);
            stuckAnglesRef.current.push(hitRel);
            scoreRef.current += 3;
            setScore(scoreRef.current);
            leftRef.current -= 1;
            setKnivesLeft(leftRef.current);

            if (leftRef.current <= 0) {
              if (stageRef.current >= 3) {
                scoreRef.current += 12;
                setScore(scoreRef.current);
                void finishRound(true, 'সব স্টেজ ক্লিয়ার!');
              } else {
                stageRef.current += 1;
                setStage(stageRef.current);
                scoreRef.current += 8;
                setScore(scoreRef.current);
                leftRef.current = 7 + stageRef.current;
                setKnivesLeft(leftRef.current);
                stuckAnglesRef.current = [0.5, 2.2, 4.1].slice(0, stageRef.current);
                gameSound.playGemFind(stageRef.current + 2);
              }
            }
          }
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, W, H);
          const bg = ctx.createRadialGradient(CX, CY, 20, CX, CY, 300);
          bg.addColorStop(0, '#451a03');
          bg.addColorStop(1, '#09090b');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, W, H);

          // Embedded knives rotating with log
          for (const rel of stuckAnglesRef.current) {
            const a = rel + angleRef.current;
            ctx.save();
            ctx.translate(CX, CY);
            ctx.rotate(a);
            ctx.fillStyle = '#cbd5e1';
            ctx.fillRect(LOG_R - 6, -3, 36, 6);
            ctx.fillStyle = '#78350f';
            ctx.fillRect(LOG_R + 28, -4.5, 22, 9);
            ctx.restore();
          }

          // Wooden Log
          ctx.beginPath();
          ctx.arc(CX, CY, LOG_R, 0, Math.PI * 2);
          ctx.fillStyle = '#92400e';
          ctx.fill();
          ctx.lineWidth = 6;
          ctx.strokeStyle = '#451a03';
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(CX, CY, LOG_R - 14, 0, Math.PI * 2);
          ctx.fillStyle = '#d97706';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(CX, CY, LOG_R - 30, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(120,53,15,0.45)';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Flying knife
          if (flyingYRef.current !== null) {
            const y = flyingYRef.current;
            ctx.fillStyle = '#f8fafc';
            ctx.beginPath();
            ctx.moveTo(CX, y - 28);
            ctx.lineTo(CX + 5, y);
            ctx.lineTo(CX - 5, y);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#b45309';
            ctx.fillRect(CX - 4, y, 8, 22);
          } else if (phaseRef.current === 'playing') {
            const y = H - 56;
            ctx.fillStyle = '#f8fafc';
            ctx.beginPath();
            ctx.moveTo(CX, y - 28);
            ctx.lineTo(CX + 5, y);
            ctx.lineTo(CX - 5, y);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#b45309';
            ctx.fillRect(CX - 4, y, 8, 22);
          }
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const throwKnife = () => {
    if (phaseRef.current !== 'playing' || flyingYRef.current !== null) return;
    flyingYRef.current = H - 56;
    gameSound.playSlice();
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
    stageRef.current = 1;
    scoreRef.current = 0;
    leftRef.current = 7;
    stuckAnglesRef.current = [0.8, 3.4];
    flyingYRef.current = null;
    settledRef.current = false;
    phaseRef.current = 'playing';
    setStage(1);
    setScore(0);
    setKnivesLeft(7);
    setPhase('playing');
  };

  return (
    <div className="space-y-4">
      <div className="bg-stone-950 border-2 border-amber-500/35 rounded-2xl p-4 shadow-2xl space-y-3">
        <div className="flex items-center justify-between text-xs font-mono tabular-nums font-black">
          <span className="text-amber-300 font-sans flex items-center gap-1.5">
            <Sword size={15} /> Tap Board to Throw Knife · Avoid Stuck Blades
          </span>
          <div className="flex items-center gap-3">
            <span className="text-white">Stage {stage}/3</span>
            <span className="text-emerald-400">Score: {score}</span>
            <span className="text-[#FFCC00]">Knives: {knivesLeft}</span>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onClick={throwKnife}
          className="w-full max-w-[440px] mx-auto block rounded-xl border border-white/10 cursor-pointer touch-manipulation"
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
            <span>{phase === 'playing' ? 'THROWING...' : `PLAY KNIFE HIT (৳${stake})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
