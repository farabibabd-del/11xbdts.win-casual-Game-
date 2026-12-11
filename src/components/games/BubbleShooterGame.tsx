import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Circle, Play, RefreshCw } from 'lucide-react';
import { GameComponentProps, QuickStakeBar, RoundResultData, RoundResultModal } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

const W = 440;
const H = 440;
const R = 17;
const COLORS = ['#ef4444', '#3b82f6', '#10b981', '#facc15', '#a855f7'];

interface Bubble {
  r: number;
  c: number;
  color: string;
}

function bubblePos(r: number, c: number) {
  const offset = r % 2 === 1 ? R : 0;
  return {
    x: 34 + offset + c * (R * 2 + 2),
    y: 28 + r * (R * 1.78),
  };
}

function createBubbleGrid(): Bubble[] {
  const list: Bubble[] = [];
  for (let r = 0; r < 5; r++) {
    const cols = r % 2 === 1 ? 10 : 11;
    for (let c = 0; c < cols; c++) {
      list.push({ r, c, color: COLORS[Math.floor(Math.random() * COLORS.length)] });
    }
  }
  return list;
}

export default function BubbleShooterGame({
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
  const [hud, setHud] = useState({ score: 0, shotsLeft: 18, curColor: COLORS[0], nextColor: COLORS[1] });
  const [resultModal, setResultModal] = useState<RoundResultData | null>(null);

  const stRef = useRef({
    active: false,
    grid: createBubbleGrid(),
    aimAngle: -Math.PI / 2,
    flying: null as { x: number; y: number; vx: number; vy: number; color: string } | null,
    curColor: COLORS[0],
    nextColor: COLORS[1],
    shotsLeft: 18,
    score: 0,
  });

  const endGame = useCallback(
    async (won: boolean, finalScore: number) => {
      stRef.current.active = false;
      setPhase('ended');
      const reqMult = won
        ? 2.6
        : finalScore >= 320
        ? Math.min(1.6, Math.round((finalScore / 420) * 100) / 100)
        : 0;

      let payout = 0;
      let mult = 0;
      try {
        const res = await fetch('/api/games/casual/settle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            engine: 'bubble_shooter',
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
          ? `সব বাবল পরিষ্কার করেছেন! স্কোর ${finalScore}!`
          : `শট শেষ — স্কোর ${finalScore} পয়েন্ট।`,
        scoreLabel: `মোট স্কোর: ${finalScore}`,
      });

      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: payout > stake ? 'win' : payout === stake ? 'push' : 'loss',
        summary: `Bubble Shooter: ${finalScore} pts (${mult}x)`,
        skipArenaModal: true,
      });
    },
    [onSettleRound, stake]
  );

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const snapBubble = (x: number, y: number, color: string) => {
      const s = stRef.current;
      let bestDist = Infinity;
      let bestPos = { r: 0, c: 0 };
      const occupied = new Set(s.grid.map((b) => `${b.r},${b.c}`));

      for (let r = 0; r < 11; r++) {
        const cols = r % 2 === 1 ? 10 : 11;
        for (let c = 0; c < cols; c++) {
          if (occupied.has(`${r},${c}`)) continue;
          const p = bubblePos(r, c);
          const d = Math.hypot(p.x - x, p.y - y);
          if (d < bestDist) {
            bestDist = d;
            bestPos = { r, c };
          }
        }
      }

      const placed: Bubble = { r: bestPos.r, c: bestPos.c, color };
      s.grid.push(placed);

      // BFS cluster match
      const visited = new Set<string>([`${placed.r},${placed.c}`]);
      const queue: Bubble[] = [placed];
      const cluster: Bubble[] = [placed];

      while (queue.length > 0) {
        const cur = queue.shift()!;
        const cp = bubblePos(cur.r, cur.c);
        for (const cand of s.grid) {
          const key = `${cand.r},${cand.c}`;
          if (visited.has(key) || cand.color !== color) continue;
          const candP = bubblePos(cand.r, cand.c);
          if (Math.hypot(cp.x - candP.x, cp.y - candP.y) < R * 2.35) {
            visited.add(key);
            queue.push(cand);
            cluster.push(cand);
          }
        }
      }

      if (cluster.length >= 3) {
        const popSet = new Set(cluster.map((b) => `${b.r},${b.c}`));
        s.grid = s.grid.filter((b) => !popSet.has(`${b.r},${b.c}`));
        s.score += cluster.length * 25;
        gameSound.playGemFind(Math.min(7, cluster.length));
      } else {
        gameSound.playCarromStrike(0.45);
      }

      s.flying = null;
      s.shotsLeft -= 1;
      s.curColor = s.nextColor;
      s.nextColor = COLORS[Math.floor(Math.random() * COLORS.length)];
      setHud({
        score: s.score,
        shotsLeft: s.shotsLeft,
        curColor: s.curColor,
        nextColor: s.nextColor,
      });

      if (s.grid.length === 0) {
        void endGame(true, s.score + s.shotsLeft * 30);
      } else if (s.shotsLeft <= 0) {
        void endGame(false, s.score);
      }
    };

    const loop = (now: number) => {
      const dt = Math.min(0.03, (now - last) / 1000);
      last = now;
      const s = stRef.current;

      if (s.active && s.flying) {
        const f = s.flying;
        f.x += f.vx * dt;
        f.y += f.vy * dt;

        if (f.x < R + 6) {
          f.x = R + 6;
          f.vx = Math.abs(f.vx);
          gameSound.playCarromStrike(0.35);
        } else if (f.x > W - R - 6) {
          f.x = W - R - 6;
          f.vx = -Math.abs(f.vx);
          gameSound.playCarromStrike(0.35);
        }

        let hit = f.y <= 28;
        if (!hit) {
          for (const b of s.grid) {
            const bp = bubblePos(b.r, b.c);
            if (Math.hypot(bp.x - f.x, bp.y - f.y) <= R * 1.92) {
              hit = true;
              break;
            }
          }
        }
        if (hit) snapBubble(f.x, f.y, f.color);
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#09111f';
        ctx.fillRect(0, 0, W, H);

        for (const b of s.grid) {
          const p = bubblePos(b.r, b.c);
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, R - 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.beginPath();
          ctx.arc(p.x - 5, p.y - 5, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Aim guide
        if (s.active && !s.flying) {
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 6]);
          ctx.beginPath();
          ctx.moveTo(W / 2, H - 34);
          ctx.lineTo(W / 2 + Math.cos(s.aimAngle) * 150, H - 34 + Math.sin(s.aimAngle) * 150);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        if (s.flying) {
          ctx.fillStyle = s.flying.color;
          ctx.beginPath();
          ctx.arc(s.flying.x, s.flying.y, R - 1, 0, Math.PI * 2);
          ctx.fill();
        }

        // Cannon bubble
        ctx.fillStyle = s.curColor;
        ctx.beginPath();
        ctx.arc(W / 2, H - 34, R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [endGame]);

  const updateAim = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    const ang = Math.atan2(y - (H - 34), x - W / 2);
    stRef.current.aimAngle = Math.max(-Math.PI + 0.18, Math.min(-0.18, ang));
  };

  const shoot = (e: React.PointerEvent<HTMLCanvasElement>) => {
    updateAim(e);
    const s = stRef.current;
    if (!s.active || s.flying || s.shotsLeft <= 0) return;
    s.flying = {
      x: W / 2,
      y: H - 34,
      vx: Math.cos(s.aimAngle) * 520,
      vy: Math.sin(s.aimAngle) * 520,
      color: s.curColor,
    };
    gameSound.playSlice();
  };

  const swapColor = () => {
    const s = stRef.current;
    if (!s.active || s.flying) return;
    [s.curColor, s.nextColor] = [s.nextColor, s.curColor];
    gameSound.playChip();
    setHud((h) => ({ ...h, curColor: s.curColor, nextColor: s.nextColor }));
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
    s.grid = createBubbleGrid();
    s.flying = null;
    s.shotsLeft = 18;
    s.score = 0;
    s.curColor = COLORS[0];
    s.nextColor = COLORS[1];
    setHud({ score: 0, shotsLeft: 18, curColor: s.curColor, nextColor: s.nextColor });
    setResultModal(null);
    setPhase('playing');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div className="lg:col-span-8 bg-[#0b1322] border border-white/10 rounded-2xl p-3 sm:p-4 flex flex-col items-center space-y-2.5">
        <div className="w-full flex items-center justify-between text-xs px-1">
          <span className="font-black text-[#FFCC00]">স্কোর: {hud.score}</span>
          <div className="flex items-center gap-2">
            <span className="text-slate-300">পরবর্তী:</span>
            <span
              className="w-4 h-4 rounded-full border border-white/70"
              style={{ backgroundColor: hud.nextColor }}
            />
            <button
              type="button"
              onClick={swapColor}
              disabled={phase !== 'playing'}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <RefreshCw size={10} /> Swap
            </button>
          </div>
          <span className="font-black text-emerald-400">বাকি শট: {hud.shotsLeft}</span>
        </div>

        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerMove={updateAim}
          onPointerDown={shoot}
          className="w-full max-w-[420px] h-auto rounded-xl border border-white/15 touch-none cursor-crosshair select-none"
        />
      </div>

      <div className="lg:col-span-4 bg-[#0b1322] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Circle size={16} className="text-emerald-400" />
          <h3 className="text-sm font-black text-white">Bubble Shooter</h3>
        </div>
        <p className="text-xs text-slate-400">
          একই রঙের ৩+ বাবল মিলিয়ে ফাটান! সব বাবল সরালে ২.৬x বা ৩২০+ পয়েন্টে পুরস্কার।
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
