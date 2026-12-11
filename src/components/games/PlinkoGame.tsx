import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { CircleDot, Repeat } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

type RiskLevel = 'low' | 'medium' | 'high';

const MULTIPLIERS: Record<8 | 12 | 16, Record<RiskLevel, number[]>> = {
  8: {
    low: [5.6, 2.1, 1.1, 1.0, 0.5, 1.0, 1.1, 2.1, 5.6],
    medium: [11, 3.0, 1.3, 0.7, 0.4, 0.7, 1.3, 3.0, 11],
    high: [18, 4.0, 1.5, 0.5, 0.2, 0.5, 1.5, 4.0, 18],
  },
  12: {
    low: [8.4, 3.0, 1.6, 1.1, 1.0, 0.7, 0.5, 0.7, 1.0, 1.1, 1.6, 3.0, 8.4],
    medium: [16, 4.5, 2.0, 1.2, 0.8, 0.6, 0.3, 0.6, 0.8, 1.2, 2.0, 4.5, 16],
    high: [24, 6.5, 2.5, 1.3, 0.6, 0.3, 0.2, 0.3, 0.6, 1.3, 2.5, 6.5, 24],
  },
  16: {
    low: [12, 5.0, 2.5, 1.5, 1.2, 1.1, 1.0, 0.7, 0.5, 0.7, 1.0, 1.1, 1.2, 1.5, 2.5, 5.0, 12],
    medium: [20, 7.0, 3.5, 1.8, 1.3, 0.9, 0.7, 0.5, 0.3, 0.5, 0.7, 0.9, 1.3, 1.8, 3.5, 7.0, 20],
    high: [26, 9.0, 4.5, 2.2, 1.3, 0.8, 0.5, 0.3, 0.2, 0.3, 0.5, 0.8, 1.3, 2.2, 4.5, 9.0, 26],
  },
};

interface ActiveBall {
  id: number;
  path: number[];
  rows: number;
  progress: number;
  lastSoundRow: number;
  trail: Array<{ x: number; y: number }>;
  bucketIndex: number;
  multiplier: number;
}

export default function PlinkoGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [rows, setRows] = useState<8 | 12 | 16>(12);
  const [risk, setRisk] = useState<RiskLevel>('medium');
  const [droppingCount, setDroppingCount] = useState(0);
  const [autoDropLeft, setAutoDropLeft] = useState(0);
  const [hitBucket, setHitBucket] = useState<{ idx: number; mult: number; ts: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballsRef = useRef<ActiveBall[]>([]);
  const pegGlowRef = useRef<Map<string, number>>(new Map());

  const mults = MULTIPLIERS[rows][risk];

  useEffect(() => {
    let rafId = 0;
    const W = 540;
    const H = 380;

    const getPegPos = (r: number, c: number, totalRows: number) => {
      const topY = 38;
      const bottomY = H - 56;
      const spacingY = (bottomY - topY) / totalRows;
      const spacingX = Math.min(34, (W - 70) / (totalRows + 1));
      const rowCount = r + 3;
      const rowWidth = (rowCount - 1) * spacingX;
      const startX = W / 2 - rowWidth / 2;
      return {
        x: startX + c * spacingX,
        y: topY + r * spacingY,
        spacingX,
        spacingY,
      };
    };

    const draw = () => {
      const now = performance.now();
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, W, H);
          const bg = ctx.createRadialGradient(W / 2, 30, 10, W / 2, H / 2, 340);
          bg.addColorStop(0, '#1e1b4b');
          bg.addColorStop(1, '#09090b');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, W, H);

          // Draw pegs with glow when struck
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < r + 3; c++) {
              const p = getPegPos(r, c, rows);
              const hitAt = pegGlowRef.current.get(`${r}-${c}`);
              const glowAge = hitAt ? now - hitAt : 999;
              const isLit = glowAge < 280;

              if (isLit) {
                const alpha = 1 - glowAge / 280;
                ctx.beginPath();
                ctx.arc(p.x, p.y, rows === 16 ? 7 : 9, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(255, 204, 0, ${alpha * 0.45})`;
                ctx.fill();
              }

              ctx.beginPath();
              ctx.arc(p.x, p.y, rows === 16 ? 3.2 : 4.2, 0, Math.PI * 2);
              ctx.fillStyle = isLit ? '#fef08a' : '#e2e8f0';
              ctx.fill();
            }
          }

          // Advance and draw active balls + trails
          const speed = 0.135;
          ballsRef.current.forEach((b) => {
            b.progress = Math.min(b.rows + 0.5, b.progress + speed);
            const curRow = Math.min(b.rows, Math.floor(b.progress));
            const frac = b.progress - Math.floor(b.progress);

            const topPos = getPegPos(0, 1, b.rows);
            const spacingX = topPos.spacingX;
            let rightCountBefore = 0;
            for (let k = 0; k < Math.min(curRow, b.path.length); k++) {
              rightCountBefore += b.path[k] === 1 ? 1 : -1;
            }
            const dir = curRow < b.path.length ? (b.path[curRow] === 1 ? 1 : -1) : 0;
            const prevX = W / 2 + rightCountBefore * (spacingX * 0.5);
            const nextX = prevX + dir * (spacingX * 0.5);
            const bx = prevX + (nextX - prevX) * frac;
            const by =
              32 +
              Math.min(b.rows + 0.25, b.progress) * topPos.spacingY -
              Math.sin(frac * Math.PI) * 9.5;

            if (curRow > b.lastSoundRow && curRow < b.rows) {
              b.lastSoundRow = curRow;
              gameSound.playPlinkoPeg(curRow);
              // Highlight nearest peg in this row
              const colGuess = Math.round((bx - (W / 2 - ((curRow + 2) * spacingX) / 2)) / spacingX);
              if (colGuess >= 0 && colGuess < curRow + 3) {
                pegGlowRef.current.set(`${curRow}-${colGuess}`, now);
              }
            }

            b.trail.push({ x: bx, y: by });
            if (b.trail.length > 8) b.trail.shift();

            // Trail
            b.trail.forEach((pt, idx) => {
              const a = (idx + 1) / b.trail.length;
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, (rows === 16 ? 4 : 5) * a, 0, Math.PI * 2);
              ctx.fillStyle = `rgba(250, 204, 21, ${a * 0.28})`;
              ctx.fill();
            });

            ctx.save();
            ctx.shadowColor = '#FFCC00';
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.arc(bx, by, rows === 16 ? 6 : 7.5, 0, Math.PI * 2);
            ctx.fillStyle = '#facc15';
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.4;
            ctx.stroke();
            ctx.restore();
          });

          ballsRef.current = ballsRef.current.filter((b) => b.progress < b.rows + 0.5);
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [rows]);

  const handleDrop = async () => {
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`বেট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      setAutoDropLeft(0);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      setAutoDropLeft(0);
      return;
    }

    gameSound.playChip();
    const ok = await onPlaceWager(stake);
    if (!ok) {
      setAutoDropLeft(0);
      toast.error('বেট প্রক্রিয়া করা যায়নি');
      return;
    }

    setDroppingCount((c) => c + 1);
    try {
      const res = await fetch('/api/games/plinko/drop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betAmount: stake, rows, risk }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Plinko failed');

      const ball: ActiveBall = {
        id: Date.now() + Math.random(),
        path: data.path || [],
        rows,
        progress: 0,
        lastSoundRow: -1,
        trail: [],
        bucketIndex: Number(data.bucketIndex) || 0,
        multiplier: Number(data.multiplier) || 1,
      };
      ballsRef.current.push(ball);

      const waitMs = Math.round(((rows + 0.5) / 0.135) * 16.5);
      window.setTimeout(async () => {
        setDroppingCount((c) => Math.max(0, c - 1));
        const payout = Number(data.payout) || 0;
        const mult = Number(data.multiplier) || 0;
        setHitBucket({ idx: ball.bucketIndex, mult, ts: Date.now() });

        if (mult >= 3) gameSound.playBigWin();
        else if (mult >= 1) gameSound.playWin();
        else gameSound.playLoss();

        await onSettleRound({
          betAmount: stake,
          payout,
          multiplier: mult,
          outcome: mult >= 1 ? (mult === 1 ? 'push' : 'win') : 'loss',
          summary: `Plinko ${rows}R ${risk.toUpperCase()} • ${mult}x`,
        });
      }, waitMs);
    } catch {
      setDroppingCount((c) => Math.max(0, c - 1));
      setAutoDropLeft(0);
      toast.error('বল ড্রপ করতে সমস্যা হয়েছে');
    }
  };

  useEffect(() => {
    if (autoDropLeft <= 0) return;
    const t = window.setTimeout(() => {
      void handleDrop();
      setAutoDropLeft((n) => Math.max(0, n - 1));
    }, 440);
    return () => window.clearTimeout(t);
  }, [autoDropLeft]);

  return (
    <div className="space-y-4">
      <div className="bg-slate-950 border-2 border-amber-500/35 rounded-2xl p-3 sm:p-5 shadow-2xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-black text-amber-300 flex items-center gap-1.5">
            <CircleDot size={15} /> Plinko Peg Pyramid ({rows} Rows · {risk.toUpperCase()})
          </span>
          {hitBucket && (
            <span
              className={`font-black font-mono tabular-nums ${
                hitBucket.mult >= 2 ? 'text-emerald-400' : hitBucket.mult >= 1 ? 'text-amber-300' : 'text-rose-400'
              }`}
            >
              Last Hit: {hitBucket.mult}x
            </span>
          )}
        </div>

        <canvas
          ref={canvasRef}
          width={540}
          height={380}
          className="w-full max-w-[540px] mx-auto block rounded-xl border border-white/10"
        />

        {/* Multiplier Buckets */}
        <div className="max-w-[540px] mx-auto grid gap-1" style={{ gridTemplateColumns: `repeat(${mults.length}, minmax(0, 1fr))` }}>
          {mults.map((m, i) => {
            const isActive = hitBucket && hitBucket.idx === i && Date.now() - hitBucket.ts < 2000;
            const bg =
              m >= 8
                ? 'bg-rose-600 text-white'
                : m >= 2
                ? 'bg-amber-500 text-black'
                : m >= 1
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800 text-gray-300';
            return (
              <div
                key={i}
                className={`py-1.5 rounded-md text-center font-mono tabular-nums font-black text-[9px] sm:text-[10px] transition ${bg} ${
                  isActive ? 'ring-2 ring-white scale-110 -translate-y-1 z-10' : ''
                }`}
              >
                {m}x
              </div>
            );
          })}
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-4 space-y-2.5">
          <div>
            <div className="text-[11px] font-bold text-gray-400 mb-1">Rows</div>
            <div className="grid grid-cols-3 gap-1.5">
              {([8, 12, 16] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={droppingCount > 0}
                  onClick={() => {
                    gameSound.playClick();
                    setRows(r);
                  }}
                  className={`py-2 rounded-xl text-xs font-black font-mono cursor-pointer disabled:opacity-40 ${
                    rows === r ? 'bg-[#FFCC00] text-black' : 'bg-white/10 text-gray-200'
                  }`}
                >
                  {r} Rows
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-bold text-gray-400 mb-1">Risk Level</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['low', 'medium', 'high'] as const).map((rk) => (
                <button
                  key={rk}
                  type="button"
                  disabled={droppingCount > 0}
                  onClick={() => {
                    gameSound.playClick();
                    setRisk(rk);
                  }}
                  className={`py-2 rounded-xl text-xs font-black capitalize cursor-pointer disabled:opacity-40 ${
                    risk === rk ? 'bg-indigo-500 text-white' : 'bg-white/10 text-gray-200'
                  }`}
                >
                  {rk}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="md:col-span-5">
          <QuickStakeBar stake={stake} onChange={setStake} min={meta.minBet} max={meta.maxBet} />
        </div>

        <div className="md:col-span-3 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleDrop}
            className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-base shadow-lg hover:brightness-105 cursor-pointer"
          >
            DROP BALL (৳{stake})
          </button>
          <button
            type="button"
            onClick={() => {
              gameSound.playClick();
              setAutoDropLeft((n) => (n > 0 ? 0 : 10));
            }}
            className={`w-full py-2 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
              autoDropLeft > 0
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                : 'bg-white/5 border-white/15 text-gray-300 hover:bg-white/10'
            }`}
          >
            <Repeat size={13} />
            {autoDropLeft > 0 ? `STOP AUTO (${autoDropLeft})` : 'AUTO DROP 10x'}
          </button>
        </div>
      </div>
    </div>
  );
}
