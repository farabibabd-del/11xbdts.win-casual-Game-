import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Feather, Play } from 'lucide-react';
import { GameComponentProps, QuickStakeBar, RoundResultData, RoundResultModal } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

const W = 540;
const H = 400;

interface Pipe {
  x: number;
  gapY: number;
  gapH: number;
  passed: boolean;
}

export default function FlappyBirdGame({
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
  const [score, setScore] = useState(0);
  const [resultModal, setResultModal] = useState<RoundResultData | null>(null);

  const stRef = useRef({
    active: false,
    birdY: H / 2,
    vy: 0,
    pipes: [] as Pipe[],
    spawnTimer: 0,
    score: 0,
  });

  const endRun = useCallback(
    async (finalScore: number) => {
      stRef.current.active = false;
      setPhase('ended');
      gameSound.playExplosion();
      const won = finalScore >= 5;
      const reqMult = won ? Math.min(3.0, Math.round((1 + (finalScore - 5) * 0.14) * 100) / 100) : 0;

      let payout = 0;
      let mult = 0;
      try {
        const res = await fetch('/api/games/casual/settle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            engine: 'flappy_bird',
            stake,
            won,
            score: finalScore,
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
          ? `${finalScore}টি গেট অতিক্রম করেছেন! চমৎকার ফ্লাইট!`
          : `${finalScore}টি গেট অতিক্রম হয়েছে (জিততে ৫+ গেট পার করুন)।`,
        scoreLabel: `মোট গেট: ${finalScore}`,
      });

      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: won ? 'win' : 'loss',
        summary: `Flappy Dash: ${finalScore} Pipes (${mult}x)`,
        skipArenaModal: true,
      });
    },
    [onSettleRound, stake]
  );

  const flap = useCallback(() => {
    const s = stRef.current;
    if (!s.active) return;
    s.vy = -285;
    gameSound.playSlice();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        if (stRef.current.active) {
          e.preventDefault();
          flap();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flap]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.03, (now - last) / 1000);
      last = now;
      const s = stRef.current;

      if (s.active) {
        s.vy += 760 * dt;
        s.birdY += s.vy * dt;

        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          s.spawnTimer = 1.45;
          const gapH = Math.max(108, 134 - s.score * 1.4);
          const gapY = 85 + Math.random() * (H - 190);
          s.pipes.push({ x: W + 40, gapY, gapH, passed: false });
        }

        const bx = 135;
        const br = 14;
        for (const p of s.pipes) {
          p.x -= (185 + Math.min(90, s.score * 3.5)) * dt;
          if (!p.passed && p.x + 28 < bx) {
            p.passed = true;
            s.score += 1;
            setScore(s.score);
            gameSound.playGemFind(Math.min(7, (s.score % 6) + 1));
          }
          // Collision
          const halfGap = p.gapH / 2;
          if (bx + br > p.x && bx - br < p.x + 54) {
            if (s.birdY - br < p.gapY - halfGap || s.birdY + br > p.gapY + halfGap) {
              void endRun(s.score);
              break;
            }
          }
        }
        s.pipes = s.pipes.filter((p) => p.x > -70);

        if (s.active && (s.birdY < 14 || s.birdY > H - 28)) {
          void endRun(s.score);
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#0f172a');
        sky.addColorStop(0.75, '#1e3a5f');
        sky.addColorStop(1, '#064e3b');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Pipes
        for (const p of s.pipes) {
          const topH = p.gapY - p.gapH / 2;
          const botY = p.gapY + p.gapH / 2;
          ctx.fillStyle = '#10b981';
          ctx.strokeStyle = '#065f46';
          ctx.lineWidth = 2;
          ctx.fillRect(p.x, 0, 54, topH);
          ctx.strokeRect(p.x, 0, 54, topH);
          ctx.fillRect(p.x - 4, topH - 18, 62, 18);

          ctx.fillRect(p.x, botY, 54, H - botY - 22);
          ctx.strokeRect(p.x, botY, 54, H - botY - 22);
          ctx.fillRect(p.x - 4, botY, 62, 18);
        }

        // Ground strip
        ctx.fillStyle = '#065f46';
        ctx.fillRect(0, H - 22, W, 22);

        // Bird
        ctx.save();
        ctx.translate(135, s.birdY);
        ctx.rotate(Math.max(-0.45, Math.min(0.65, s.vy / 450)));
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Eye & Beak
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(6, -4, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(7.5, -4, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(12, -2);
        ctx.lineTo(22, 2);
        ctx.lineTo(12, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [endRun]);

  const startFlight = async () => {
    if (stake < meta.minBet || stake > availableBalance) {
      toast.error('ব্যালেন্স পর্যাপ্ত নয়');
      return;
    }
    const ok = await onPlaceWager(stake);
    if (!ok) return;
    gameSound.playTakeoff();
    const s = stRef.current;
    s.active = true;
    s.birdY = H / 2;
    s.vy = -180;
    s.pipes = [];
    s.spawnTimer = 0.6;
    s.score = 0;
    setScore(0);
    setResultModal(null);
    setPhase('playing');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div className="lg:col-span-8 bg-[#0b1322] border border-white/10 rounded-2xl p-3 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs px-1">
          <span className="font-black text-[#FFCC00]">গেট অতিক্রম: {score}</span>
          <span className="text-slate-300 font-semibold">ট্যাপ / ক্লিক / Spacebar দিয়ে উড়ুন (৫+ গেটে জয়)</span>
        </div>

        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={flap}
          className="w-full h-auto rounded-xl border border-white/15 touch-none cursor-pointer select-none"
        />
      </div>

      <div className="lg:col-span-4 bg-[#0b1322] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Feather size={16} className="text-[#FFCC00]" />
          <h3 className="text-sm font-black text-white">Flappy Dash</h3>
        </div>
        <p className="text-xs text-slate-400">
          ৫+ পাইপ গেট পার হলে ১.০x–৩.০x পর্যন্ত রিওয়ার্ড!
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
          onClick={() => void startFlight()}
          disabled={phase === 'playing'}
          className="w-full py-3 rounded-xl bg-[#FFCC00] hover:bg-[#ffd633] text-black font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
        >
          <Play size={16} className="fill-current" />
          {phase === 'playing' ? 'উড়ান চলছে...' : 'ফ্লাইট শুরু করুন'}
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
            void startFlight();
          }}
        />
      )}
    </div>
  );
}
