import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Blocks, Play } from 'lucide-react';
import { GameComponentProps, QuickStakeBar, RoundResultData, RoundResultModal } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

const W = 540;
const H = 400;

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  color: string;
}

function buildBricks(): Brick[] {
  const colors = ['#f43f5e', '#f59e0b', '#10b981', '#06b6d4', '#8b5cf6'];
  const list: Brick[] = [];
  const cols = 8;
  const rows = 5;
  const bw = 58;
  const bh = 20;
  const gap = 6;
  const offsetX = (W - (cols * bw + (cols - 1) * gap)) / 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      list.push({
        x: offsetX + c * (bw + gap),
        y: 38 + r * (bh + gap),
        w: bw,
        h: bh,
        hp: r === 0 ? 2 : 1,
        color: colors[r % colors.length],
      });
    }
  }
  return list;
}

export default function BrickBreakerGame({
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
  const [hud, setHud] = useState({ score: 0, lives: 3, remaining: 40 });
  const [resultModal, setResultModal] = useState<RoundResultData | null>(null);

  const stRef = useRef({
    active: false,
    paddleX: W / 2,
    ballX: W / 2,
    ballY: H - 55,
    vx: 205,
    vy: -255,
    lives: 3,
    score: 0,
    bricks: buildBricks(),
  });

  const endGame = useCallback(
    async (won: boolean, finalScore: number) => {
      stRef.current.active = false;
      setPhase('ended');
      const reqMult = won
        ? 2.8
        : finalScore >= 300
        ? Math.min(1.6, Math.round((finalScore / 420) * 100) / 100)
        : 0;

      let payout = 0;
      let mult = 0;
      try {
        const res = await fetch('/api/games/casual/settle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            engine: 'brick_breaker',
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

      if (payout >= stake) gameSound.playBigWin();
      else gameSound.playLoss();

      setResultModal({
        outcome: payout >= stake ? 'win' : 'loss',
        betAmount: stake,
        payout,
        multiplier: mult,
        summary: won
          ? `সব ইট ভেঙে চ্যাম্পিয়ন! মোট ${finalScore} পয়েন্ট!`
          : `স্কোর ${finalScore} পয়েন্ট (সব ইট ভাঙলে ২.৮x, ৩০০+ এ রিটার্ন)।`,
        scoreLabel: `মোট স্কোর: ${finalScore} pts`,
      });

      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: payout > stake ? 'win' : payout === stake ? 'push' : 'loss',
        summary: `Brick Breaker: ${finalScore} pts (${mult}x)`,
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

      if (s.active) {
        s.ballX += s.vx * dt;
        s.ballY += s.vy * dt;

        if (s.ballX < 10) {
          s.ballX = 10;
          s.vx = Math.abs(s.vx);
          gameSound.playCarromStrike(0.4);
        } else if (s.ballX > W - 10) {
          s.ballX = W - 10;
          s.vx = -Math.abs(s.vx);
          gameSound.playCarromStrike(0.4);
        }
        if (s.ballY < 10) {
          s.ballY = 10;
          s.vy = Math.abs(s.vy);
          gameSound.playCarromStrike(0.4);
        }

        // Paddle bounce
        if (
          s.vy > 0 &&
          s.ballY >= H - 34 &&
          s.ballY <= H - 18 &&
          Math.abs(s.ballX - s.paddleX) < 56
        ) {
          const hit = (s.ballX - s.paddleX) / 56;
          s.vx = hit * 340;
          s.vy = -Math.min(430, Math.abs(s.vy) * 1.015);
          s.ballY = H - 35;
          gameSound.playPlinkoPeg(4);
        }

        // Bricks collision
        for (const b of s.bricks) {
          if (b.hp <= 0) continue;
          if (
            s.ballX + 8 > b.x &&
            s.ballX - 8 < b.x + b.w &&
            s.ballY + 8 > b.y &&
            s.ballY - 8 < b.y + b.h
          ) {
            b.hp -= 1;
            s.vy = -s.vy;
            s.score += b.hp === 0 ? 15 : 5;
            gameSound.playGemFind(b.hp === 0 ? 3 : 1);
            const rem = s.bricks.filter((x) => x.hp > 0).length;
            setHud({ score: s.score, lives: s.lives, remaining: rem });
            if (rem === 0) {
              void endGame(true, s.score);
            }
            break;
          }
        }

        // Missed paddle
        if (s.active && s.ballY > H + 12) {
          s.lives -= 1;
          gameSound.playExplosion();
          const rem = s.bricks.filter((x) => x.hp > 0).length;
          setHud({ score: s.score, lives: s.lives, remaining: rem });
          if (s.lives <= 0) {
            void endGame(false, s.score);
          } else {
            s.ballX = s.paddleX;
            s.ballY = H - 55;
            s.vx = (Math.random() > 0.5 ? 1 : -1) * 195;
            s.vy = -255;
          }
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(0, 0, W, H);

        for (const b of s.bricks) {
          if (b.hp <= 0) continue;
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.roundRect(b.x, b.y, b.w, b.h, 4);
          ctx.fill();
          if (b.hp > 1) {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }

        // Paddle
        ctx.fillStyle = '#FFCC00';
        ctx.beginPath();
        ctx.roundRect(s.paddleX - 50, H - 26, 100, 12, 6);
        ctx.fill();

        // Ball
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(s.ballX, s.ballY, 8.5, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [endGame]);

  const movePaddle = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    stRef.current.paddleX = Math.max(54, Math.min(W - 54, x));
  };

  const startGame = async () => {
    if (stake < meta.minBet || stake > availableBalance) {
      toast.error('ব্যালেন্স পর্যাপ্ত নয়');
      return;
    }
    const ok = await onPlaceWager(stake);
    if (!ok) return;
    gameSound.playChip();
    const s = stRef.current;
    s.active = true;
    s.paddleX = W / 2;
    s.ballX = W / 2;
    s.ballY = H - 55;
    s.vx = 200;
    s.vy = -255;
    s.lives = 3;
    s.score = 0;
    s.bricks = buildBricks();
    setHud({ score: 0, lives: 3, remaining: s.bricks.length });
    setResultModal(null);
    setPhase('playing');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div className="lg:col-span-8 bg-[#0b1322] border border-white/10 rounded-2xl p-3 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs px-1">
          <span className="font-black text-[#FFCC00]">স্কোর: {hud.score}</span>
          <span className="text-slate-300">বাকি ইট: {hud.remaining}</span>
          <span className="font-black text-rose-400">লাইফ: {'❤️'.repeat(Math.max(0, hud.lives))}</span>
        </div>

        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerMove={movePaddle}
          onPointerDown={movePaddle}
          className="w-full h-auto rounded-xl border border-white/15 touch-none cursor-ew-resize select-none"
        />
      </div>

      <div className="lg:col-span-4 bg-[#0b1322] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Blocks size={16} className="text-[#FFCC00]" />
          <h3 className="text-sm font-black text-white">Brick Breaker</h3>
        </div>
        <p className="text-xs text-slate-400">
          মাউস বা আঙুল স্লাইড করে বল ধরে রাখুন। সব ইট ভাঙলে ২.৮x পুরস্কার!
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
          onClick={() => void startGame()}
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
            void startGame();
          }}
        />
      )}
    </div>
  );
}
