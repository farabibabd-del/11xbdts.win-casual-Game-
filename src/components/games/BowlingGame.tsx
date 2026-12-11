import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { CircleDot, Play } from 'lucide-react';
import { GameComponentProps, QuickStakeBar, RoundResultData, RoundResultModal } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

const W = 420;
const H = 480;

interface Pin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  down: boolean;
}

function buildPins(): Pin[] {
  const pins: Pin[] = [];
  const rows = 4;
  const startY = 122;
  for (let r = 0; r < rows; r++) {
    const count = r + 1;
    for (let c = 0; c < count; c++) {
      const x = W / 2 + (c - (count - 1) / 2) * 34;
      const y = startY - r * 26;
      pins.push({ x, y, vx: 0, vy: 0, down: false });
    }
  }
  return pins;
}

export default function BowlingGame({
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
  const [laneOffset, setLaneOffset] = useState(0);
  const [aimAngle, setAimAngle] = useState(0);
  const [hud, setHud] = useState({ frame: 1, ballInFrame: 1, totalScore: 0 });
  const [resultModal, setResultModal] = useState<RoundResultData | null>(null);

  const stRef = useRef({
    active: false,
    rolling: false,
    frame: 1,
    ballInFrame: 1,
    totalScore: 0,
    ballX: W / 2,
    ballY: H - 55,
    vx: 0,
    vy: 0,
    curve: 0,
    pins: buildPins(),
  });

  const endGame = useCallback(
    async (totalScore: number) => {
      stRef.current.active = false;
      setPhase('ended');
      const won = totalScore >= 45;
      const reqMult = won ? Math.min(2.8, Math.round((0.9 + totalScore / 55) * 100) / 100) : 0;

      let payout = 0;
      let mult = 0;
      try {
        const res = await fetch('/api/games/casual/settle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            engine: 'bowling',
            stake,
            won,
            score: totalScore,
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
          ? `৫ ফ্রেমে ${totalScore} পিন ফেলেছেন!`
          : `স্কোর ${totalScore}। জিততে অন্তত ৪৫ স্কোর প্রয়োজন।`,
        scoreLabel: `মোট পয়েন্ট: ${totalScore}`,
      });

      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: won ? 'win' : 'loss',
        summary: `10-Pin Bowling: ${totalScore} pts (${mult}x)`,
        skipArenaModal: true,
      });
    },
    [onSettleRound, stake]
  );

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const finishRoll = () => {
      const s = stRef.current;
      s.rolling = false;
      const knockedNow = s.pins.filter((p) => p.down).length;

      let gained = knockedNow;
      if (s.ballInFrame === 1 && knockedNow === 10) {
        gained = 15; // Strike bonus
        toast.success('STRIKE!! (+15)');
        gameSound.playGemFind(6);
      } else if (s.ballInFrame === 2 && knockedNow === 10) {
        gained = 12; // Spare bonus
        toast.success('SPARE! (+12)');
        gameSound.playGemFind(4);
      }

      if (s.ballInFrame === 1 && knockedNow < 10) {
        s.ballInFrame = 2;
      } else {
        s.totalScore += gained;
        if (s.frame >= 5) {
          setHud({ frame: 5, ballInFrame: 2, totalScore: s.totalScore });
          void endGame(s.totalScore);
          return;
        }
        s.frame += 1;
        s.ballInFrame = 1;
        s.pins = buildPins();
      }
      if (s.ballInFrame === 2) {
        // Keep standing pins, remove knocked pins off-screen
        s.pins = s.pins.filter((p) => !p.down);
        if (s.ballInFrame === 2) s.totalScore += knockedNow;
      }

      s.ballX = W / 2 + laneOffset;
      s.ballY = H - 55;
      s.vx = 0;
      s.vy = 0;
      setHud({ frame: s.frame, ballInFrame: s.ballInFrame, totalScore: s.totalScore });
    };

    const loop = (now: number) => {
      const dt = Math.min(0.03, (now - last) / 1000);
      last = now;
      const s = stRef.current;

      if (s.active && s.rolling) {
        s.vx += s.curve * dt;
        s.ballX += s.vx * dt;
        s.ballY += s.vy * dt;

        // Gutters
        if (s.ballX < 88) {
          s.ballX = 88;
          s.vx = 0;
        } else if (s.ballX > W - 88) {
          s.ballX = W - 88;
          s.vx = 0;
        }

        // Pin collisions
        for (const pin of s.pins) {
          const dx = pin.x - s.ballX;
          const dy = pin.y - s.ballY;
          const dist = Math.hypot(dx, dy);
          if (dist < 24 && dist > 0.1) {
            if (!pin.down) {
              pin.down = true;
              gameSound.playBilliardsHit(0.9);
            }
            pin.vx = (dx / dist) * 240;
            pin.vy = (dy / dist) * 240;
          }
          if (pin.down) {
            pin.x += pin.vx * dt;
            pin.y += pin.vy * dt;
            pin.vx *= 0.94;
            pin.vy *= 0.94;
            // Chain pin-pin collision
            for (const other of s.pins) {
              if (other === pin || other.down) continue;
              const odx = other.x - pin.x;
              const ody = other.y - pin.y;
              const od = Math.hypot(odx, ody);
              if (od < 22 && od > 0.1) {
                other.down = true;
                other.vx = (odx / od) * 180;
                other.vy = (ody / od) * 180;
                gameSound.playBilliardsHit(0.6);
              }
            }
          }
        }

        if (s.ballY < 26) {
          finishRoll();
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, W, H);

        // Gutters
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(72, 16, 20, H - 32);
        ctx.fillRect(W - 92, 16, 20, H - 32);

        // Maple hardwood lane
        const wood = ctx.createLinearGradient(0, 0, 0, H);
        wood.addColorStop(0, '#b45309');
        wood.addColorStop(1, '#f59e0b');
        ctx.fillStyle = wood;
        ctx.fillRect(92, 16, W - 184, H - 32);

        // Lane planks
        ctx.strokeStyle = 'rgba(120,53,15,0.22)';
        ctx.lineWidth = 1;
        for (let x = 112; x < W - 92; x += 22) {
          ctx.beginPath();
          ctx.moveTo(x, 16);
          ctx.lineTo(x, H - 16);
          ctx.stroke();
        }

        // Aim arrow
        if (s.active && !s.rolling) {
          const rad = (aimAngle * Math.PI) / 180;
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 3;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.moveTo(s.ballX, s.ballY);
          ctx.lineTo(s.ballX + Math.sin(rad) * 140, s.ballY - Math.cos(rad) * 140);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Pins
        for (const pin of s.pins) {
          ctx.fillStyle = pin.down ? 'rgba(248,250,252,0.55)' : '#ffffff';
          ctx.beginPath();
          ctx.arc(pin.x, pin.y, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Bowling Ball
        const bg = ctx.createRadialGradient(s.ballX - 5, s.ballY - 5, 3, s.ballX, s.ballY, 17);
        bg.addColorStop(0, '#334155');
        bg.addColorStop(1, '#020617');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(s.ballX, s.ballY, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [aimAngle, endGame, laneOffset]);

  useEffect(() => {
    if (!stRef.current.rolling) {
      stRef.current.ballX = W / 2 + laneOffset;
    }
  }, [laneOffset]);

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
    s.rolling = false;
    s.frame = 1;
    s.ballInFrame = 1;
    s.totalScore = 0;
    s.pins = buildPins();
    s.ballX = W / 2 + laneOffset;
    s.ballY = H - 55;
    setHud({ frame: 1, ballInFrame: 1, totalScore: 0 });
    setResultModal(null);
    setPhase('playing');
  };

  const bowlNow = () => {
    const s = stRef.current;
    if (!s.active || s.rolling) return;
    const rad = (aimAngle * Math.PI) / 180;
    s.vx = Math.sin(rad) * 440;
    s.vy = -Math.cos(rad) * 440;
    s.curve = -aimAngle * 2.2;
    s.rolling = true;
    gameSound.playSlice();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div className="lg:col-span-8 bg-[#0b1322] border border-white/10 rounded-2xl p-3 sm:p-4 flex flex-col items-center space-y-2.5">
        <div className="w-full flex items-center justify-between text-xs px-1">
          <span className="font-black text-amber-300">ফ্রেম {hud.frame}/5 (বল {hud.ballInFrame})</span>
          <span className="font-black text-emerald-400">মোট স্কোর: {hud.totalScore}</span>
        </div>
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className="w-full max-w-[400px] h-auto rounded-xl border border-white/15 select-none"
        />
      </div>

      <div className="lg:col-span-4 bg-[#0b1322] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex items-center gap-2">
          <CircleDot size={16} className="text-[#FFCC00]" />
          <h3 className="text-sm font-black text-white">10-Pin Bowling</h3>
        </div>
        <p className="text-xs text-slate-400">
          ৫ ফ্রেমে ৪৫+ পয়েন্ট করলে জয় (সর্বোচ্চ ২.৮x পর্যন্ত রিওয়ার্ড)।
        </p>

        {phase === 'playing' && (
          <div className="space-y-3 bg-black/40 border border-white/10 rounded-xl p-3">
            <div>
              <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                <span>বল পজিশন</span>
                <span>{laneOffset}px</span>
              </div>
              <input
                type="range"
                min={-70}
                max={70}
                value={laneOffset}
                onChange={(e) => setLaneOffset(Number(e.target.value))}
                className="w-full accent-[#FFCC00]"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                <span>অ্যাঙ্গেল</span>
                <span>{aimAngle}°</span>
              </div>
              <input
                type="range"
                min={-24}
                max={24}
                value={aimAngle}
                onChange={(e) => setAimAngle(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </div>
            <button
              type="button"
              onClick={bowlNow}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-sm cursor-pointer transition"
            >
              বল নিক্ষেপ করুন
            </button>
          </div>
        )}

        <QuickStakeBar
          stake={stake}
          onChange={setStake}
          min={meta.minBet}
          max={meta.maxBet}
          disabled={phase === 'playing'}
        />

        {phase !== 'playing' && (
          <button
            type="button"
            onClick={() => void startGame()}
            className="w-full py-3 rounded-xl bg-[#FFCC00] hover:bg-[#ffd633] text-black font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <Play size={16} className="fill-current" />
            খেলা শুরু করুন
          </button>
        )}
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
