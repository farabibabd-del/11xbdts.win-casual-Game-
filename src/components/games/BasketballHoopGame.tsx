import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Flame, Play } from 'lucide-react';
import { GameComponentProps, QuickStakeBar, RoundResultData, RoundResultModal } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

const CW = 560;
const CH = 420;

export default function BasketballHoopGame({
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
  const [hud, setHud] = useState({ score: 0, timeLeft: 45, streak: 0 });
  const [resultModal, setResultModal] = useState<RoundResultData | null>(null);

  const stateRef = useRef({
    active: false,
    score: 0,
    streak: 0,
    timeLeft: 45,
    hoopX: 390,
    hoopDir: 1,
    ballX: 115,
    ballY: 320,
    vx: 0,
    vy: 0,
    flying: false,
    scoredThisShot: false,
    rimHitThisShot: false,
    dragStart: null as { x: number; y: number } | null,
    dragCur: null as { x: number; y: number } | null,
    swishTimer: 0,
  });

  const endRound = useCallback(
    async (finalScore: number) => {
      stateRef.current.active = false;
      setPhase('ended');
      const won = finalScore >= 12;
      const reqMult = won ? Math.min(2.8, Math.round((1 + (finalScore - 12) * 0.09) * 100) / 100) : 0;

      let payout = 0;
      let mult = 0;
      try {
        const res = await fetch('/api/games/casual/settle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            engine: 'basketball_hoop',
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
          ? `৪৫ সেকেন্ডে ${finalScore} পয়েন্ট সংগ্রহ করেছেন!`
          : `স্কোর ${finalScore} পয়েন্ট। জিততে অন্তত ১২ পয়েন্ট প্রয়োজন।`,
        scoreLabel: `মোট স্কোর: ${finalScore} পয়েন্ট`,
      });

      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: won ? 'win' : 'loss',
        summary: `Basketball Hoop: ${finalScore} pts (${mult}x)`,
        skipArenaModal: true,
      });
    },
    [onSettleRound, stake]
  );

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let hudTick = 0;

    const resetBall = () => {
      const s = stateRef.current;
      s.ballX = 95 + Math.random() * 55;
      s.ballY = 305 + Math.random() * 30;
      s.vx = 0;
      s.vy = 0;
      s.flying = false;
      s.scoredThisShot = false;
      s.rimHitThisShot = false;
    };

    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const s = stateRef.current;

      if (s.active) {
        s.timeLeft = Math.max(0, s.timeLeft - dt);
        if (s.score >= 6) {
          s.hoopX += s.hoopDir * 55 * dt;
          if (s.hoopX > 460) {
            s.hoopX = 460;
            s.hoopDir = -1;
          } else if (s.hoopX < 320) {
            s.hoopX = 320;
            s.hoopDir = 1;
          }
        }
        if (s.swishTimer > 0) s.swishTimer -= dt;

        if (s.flying) {
          s.vy += 880 * dt;
          s.ballX += s.vx * dt;
          s.ballY += s.vy * dt;

          const hoopY = 175;
          const rimLeftX = s.hoopX - 30;
          const rimRightX = s.hoopX + 30;
          const boardX = s.hoopX + 38;

          // Backboard bounce
          if (
            s.ballX + 16 > boardX &&
            s.ballX - 16 < boardX + 12 &&
            s.ballY > hoopY - 68 &&
            s.ballY < hoopY + 14 &&
            s.vx > 0
          ) {
            s.ballX = boardX - 16;
            s.vx = -s.vx * 0.65;
            s.rimHitThisShot = true;
            gameSound.playCarromStrike(0.6);
          }

          // Rim corners bounce
          for (const rx of [rimLeftX, rimRightX]) {
            const dx = s.ballX - rx;
            const dy = s.ballY - hoopY;
            const d = Math.hypot(dx, dy);
            if (d < 20 && d > 0.1) {
              const nx = dx / d;
              const ny = dy / d;
              const dot = s.vx * nx + s.vy * ny;
              if (dot < 0) {
                s.vx -= 1.65 * dot * nx;
                s.vy -= 1.65 * dot * ny;
                s.ballX = rx + nx * 21;
                s.ballY = hoopY + ny * 21;
                s.rimHitThisShot = true;
                gameSound.playPlinkoPeg(3);
              }
            }
          }

          // Basket score detection
          if (
            !s.scoredThisShot &&
            s.vy > 0 &&
            s.ballX > rimLeftX + 6 &&
            s.ballX < rimRightX - 6 &&
            Math.abs(s.ballY - hoopY) < 15
          ) {
            s.scoredThisShot = true;
            s.streak += 1;
            const pts = s.rimHitThisShot ? 2 : 3;
            s.score += pts;
            s.swishTimer = 0.65;
            gameSound.playGemFind(Math.min(7, s.streak));
          }

          if (s.ballY > CH + 40 || s.ballX > CW + 40 || s.ballX < -40) {
            if (!s.scoredThisShot) s.streak = 0;
            resetBall();
          }
        }

        hudTick += dt;
        if (hudTick > 0.1 || s.timeLeft <= 0) {
          hudTick = 0;
          setHud({ score: s.score, timeLeft: Math.ceil(s.timeLeft), streak: s.streak });
        }

        if (s.timeLeft <= 0) {
          void endRound(s.score);
        }
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        // Court background
        const bg = ctx.createLinearGradient(0, 0, 0, CH);
        bg.addColorStop(0, '#0f172a');
        bg.addColorStop(0.74, '#1e293b');
        bg.addColorStop(1, '#78350f');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, CW, CH);

        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, CH * 0.74);
        ctx.lineTo(CW, CH * 0.74);
        ctx.stroke();

        // Backboard & Pole
        const hx = s.hoopX;
        const hy = 175;
        ctx.fillStyle = '#334155';
        ctx.fillRect(hx + 44, hy - 30, 12, CH - (hy - 30));

        ctx.fillStyle = 'rgba(248,250,252,0.92)';
        ctx.fillRect(hx + 36, hy - 68, 10, 82);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.strokeRect(hx + 35, hy - 42, 6, 36);

        // Net
        ctx.strokeStyle = s.swishTimer > 0 ? '#fde047' : 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.6;
        for (let i = 0; i <= 5; i++) {
          const tx = hx - 28 + i * 11.2;
          const bx = hx - 18 + i * 7.2;
          ctx.beginPath();
          ctx.moveTo(tx, hy + 2);
          ctx.lineTo(bx, hy + 42);
          ctx.stroke();
        }

        // Rim
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(hx - 30, hy);
        ctx.lineTo(hx + 34, hy);
        ctx.stroke();

        // Aim guide when dragging
        if (s.active && !s.flying && s.dragStart && s.dragCur) {
          const dx = s.dragStart.x - s.dragCur.x;
          const dy = s.dragStart.y - s.dragCur.y;
          const vx = Math.max(-900, Math.min(900, dx * 5.2));
          const vy = Math.max(-1050, Math.min(-180, dy * 5.6));
          ctx.fillStyle = 'rgba(255, 204, 0, 0.75)';
          for (let step = 1; step <= 11; step++) {
            const t = step * 0.065;
            const px = s.ballX + vx * t;
            const py = s.ballY + vy * t + 0.5 * 880 * t * t;
            if (py > CH) break;
            ctx.beginPath();
            ctx.arc(px, py, Math.max(2, 4.5 - step * 0.25), 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Basketball
        const g = ctx.createRadialGradient(s.ballX - 5, s.ballY - 5, 3, s.ballX, s.ballY, 16);
        g.addColorStop(0, '#fb923c');
        g.addColorStop(1, '#c2410c');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.ballX, s.ballY, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#431407';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        if (s.swishTimer > 0) {
          ctx.fillStyle = '#FFCC00';
          ctx.font = '900 20px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(s.rimHitThisShot ? '+2 SCORE!' : '+3 SWISH!', hx, hy - 80);
        }
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [endRound]);

  const toCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CW,
      y: ((e.clientY - rect.top) / rect.height) * CH,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s.active || s.flying) return;
    const pt = toCanvasPoint(e);
    s.dragStart = pt;
    s.dragCur = pt;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s.dragStart) return;
    s.dragCur = toCanvasPoint(e);
  };

  const handlePointerUp = () => {
    const s = stateRef.current;
    if (!s.active || s.flying || !s.dragStart || !s.dragCur) {
      s.dragStart = null;
      s.dragCur = null;
      return;
    }
    const dx = s.dragStart.x - s.dragCur.x;
    const dy = s.dragStart.y - s.dragCur.y;
    s.dragStart = null;
    s.dragCur = null;
    if (Math.hypot(dx, dy) < 12) return;
    s.vx = Math.max(-900, Math.min(900, dx * 5.2));
    s.vy = Math.max(-1050, Math.min(-220, dy * 5.6));
    s.flying = true;
    gameSound.playSlice();
  };

  const startRound = async () => {
    if (stake < meta.minBet || stake > availableBalance) {
      toast.error('ব্যালেন্স পর্যাপ্ত নয়');
      return;
    }
    const ok = await onPlaceWager(stake);
    if (!ok) return;
    gameSound.playChip();
    const s = stateRef.current;
    s.active = true;
    s.score = 0;
    s.streak = 0;
    s.timeLeft = 45;
    s.hoopX = 390;
    s.ballX = 115;
    s.ballY = 320;
    s.flying = false;
    s.swishTimer = 0;
    setHud({ score: 0, timeLeft: 45, streak: 0 });
    setResultModal(null);
    setPhase('playing');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div className="lg:col-span-8 bg-[#0b1322] border border-white/10 rounded-2xl p-3 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs px-1">
          <span className="font-black text-amber-300">স্কোর: {hud.score} pts</span>
          <span className="font-bold text-slate-300">
            বল ড্র্যাগ করে ঝুড়ির দিকে ছাড়ুন (Swish = +3)
          </span>
          <span className="font-mono font-black text-emerald-400">সময়: {hud.timeLeft}s</span>
        </div>

        <canvas
          ref={canvasRef}
          width={CW}
          height={CH}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-auto rounded-xl border border-white/10 touch-none cursor-crosshair select-none"
        />
      </div>

      <div className="lg:col-span-4 bg-[#0b1322] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Flame size={16} className="text-orange-400" />
          <h3 className="text-sm font-black text-white">Basketball Hoop</h3>
        </div>
        <p className="text-xs text-slate-400">
          ৪৫ সেকেন্ডে অন্তত ১২ পয়েন্ট স্কোর করলে জয় (সর্বোচ্চ ২.৮x পর্যন্ত পুরস্কার)।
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
          onClick={() => void startRound()}
          disabled={phase === 'playing'}
          className="w-full py-3 rounded-xl bg-[#FFCC00] hover:bg-[#ffd633] text-black font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
        >
          <Play size={16} className="fill-current" />
          {phase === 'playing' ? 'খেলা চলছে...' : 'গেম শুরু করুন'}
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
            void startRound();
          }}
        />
      )}
    </div>
  );
}
