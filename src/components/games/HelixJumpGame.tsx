import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Disc, Play } from 'lucide-react';
import { GameComponentProps, QuickStakeBar, RoundResultData, RoundResultModal } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

const W = 420;
const H = 440;
const TOTAL_FLOORS = 14;

interface HelixRing {
  gapStart: number; // angle 0..360
  gapSize: number;
  dangerStart: number;
  dangerSize: number;
  broken: boolean;
}

function createHelixTower(): HelixRing[] {
  const rings: HelixRing[] = [];
  for (let i = 0; i < TOTAL_FLOORS; i++) {
    const gapStart = Math.floor(Math.random() * 360);
    const gapSize = Math.max(58, 86 - i * 1.5);
    const dangerStart = (gapStart + 145) % 360;
    rings.push({
      gapStart,
      gapSize,
      dangerStart,
      dangerSize: Math.min(82, 42 + i * 3),
      broken: false,
    });
  }
  return rings;
}

function angleInArc(deg: number, start: number, span: number): boolean {
  const norm = ((deg % 360) + 360) % 360;
  const end = (start + span) % 360;
  if (start < end) return norm >= start && norm <= end;
  return norm >= start || norm <= end;
}

export default function HelixJumpGame({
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
  const [hud, setHud] = useState({ floor: 0, score: 0 });
  const [resultModal, setResultModal] = useState<RoundResultData | null>(null);

  const stRef = useRef({
    active: false,
    rotAngle: 0,
    ballFloorY: 0.4, // continuous floor coordinate
    vy: 0,
    streakDrop: 0,
    score: 0,
    rings: createHelixTower(),
    dragLastX: null as number | null,
  });

  const endGame = useCallback(
    async (won: boolean, floorReached: number, finalScore: number) => {
      stRef.current.active = false;
      setPhase('ended');
      const reqMult = won
        ? 2.8
        : floorReached >= 7
        ? Math.min(1.6, Math.round((finalScore / 420) * 100) / 100)
        : 0;

      let payout = 0;
      let mult = 0;
      try {
        const res = await fetch('/api/games/casual/settle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            engine: 'helix_jump',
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
      else gameSound.playExplosion();

      setResultModal({
        outcome: payout >= stake ? 'win' : 'loss',
        betAmount: stake,
        payout,
        multiplier: mult,
        summary: won
          ? `সব ${TOTAL_FLOORS} তলা অতিক্রম করে গোল লাইনে পৌঁছেছেন!`
          : `তলা ${floorReached}/${TOTAL_FLOORS}-এ লাল জোনে লেগেছে।`,
        scoreLabel: `স্কোর: ${finalScore} · তলা: ${floorReached}/${TOTAL_FLOORS}`,
      });

      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: payout > stake ? 'win' : payout === stake ? 'push' : 'loss',
        summary: `Helix Jump: Floor ${floorReached}/${TOTAL_FLOORS} (${mult}x)`,
        skipArenaModal: true,
      });
    },
    [onSettleRound, stake]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!stRef.current.active) return;
      if (e.key === 'ArrowLeft' || e.key === 'a') stRef.current.rotAngle -= 18;
      if (e.key === 'ArrowRight' || e.key === 'd') stRef.current.rotAngle += 18;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.03, (now - last) / 1000);
      last = now;
      const s = stRef.current;

      if (s.active) {
        s.vy += 9.5 * dt; // downward positive floor velocity
        const prevY = s.ballFloorY;
        s.ballFloorY += s.vy * dt;

        // Check floor crossings
        const prevIdx = Math.floor(prevY);
        const curIdx = Math.floor(s.ballFloorY);

        if (s.vy > 0 && curIdx > prevIdx && curIdx >= 1) {
          if (curIdx > TOTAL_FLOORS) {
            s.score += 150;
            void endGame(true, TOTAL_FLOORS, s.score);
          } else {
            const ring = s.rings[curIdx - 1];
            const ballLocalDeg = ((90 - s.rotAngle) % 360 + 360) % 360;
            const inGap = angleInArc(ballLocalDeg, ring.gapStart, ring.gapSize);
            const inDanger = angleInArc(ballLocalDeg, ring.dangerStart, ring.dangerSize);

            if (inGap) {
              ring.broken = true;
              s.streakDrop += 1;
              s.score += 35 * s.streakDrop;
              gameSound.playGemFind(Math.min(7, s.streakDrop));
              setHud({ floor: curIdx, score: s.score });
            } else if (s.streakDrop >= 2) {
              // Fireball smash!
              ring.broken = true;
              s.streakDrop = 0;
              s.vy = -4.2;
              s.ballFloorY = curIdx - 0.02;
              s.score += 60;
              gameSound.playCarromStrike(0.9);
              setHud({ floor: curIdx, score: s.score });
            } else if (inDanger) {
              void endGame(false, curIdx, s.score);
            } else {
              // Normal safe bounce
              s.streakDrop = 0;
              s.vy = -4.3;
              s.ballFloorY = curIdx - 0.02;
              gameSound.playPlinkoPeg(3);
            }
          }
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0b1020';
        ctx.fillRect(0, 0, W, H);

        // Central pillar
        ctx.fillStyle = '#334155';
        ctx.fillRect(W / 2 - 28, 0, 56, H);

        const camY = s.ballFloorY - 1.4;
        const floorSpacing = 96;

        // Draw rings from bottom up
        for (let idx = TOTAL_FLOORS; idx >= 0; idx--) {
          const screenY = 120 + (idx + 1 - camY) * floorSpacing;
          if (screenY < -40 || screenY > H + 50) continue;

          if (idx === TOTAL_FLOORS) {
            ctx.fillStyle = '#10b981';
            ctx.beginPath();
            ctx.ellipse(W / 2, screenY, 130, 34, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#022c22';
            ctx.font = '900 13px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('FINISH!', W / 2, screenY + 4);
            continue;
          }

          const ring = s.rings[idx];
          if (ring.broken) continue;

          const startRad = ((ring.gapStart + s.rotAngle + ring.gapSize) * Math.PI) / 180;
          const endRad = ((ring.gapStart + s.rotAngle + 360) * Math.PI) / 180;
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 22;
          ctx.beginPath();
          ctx.ellipse(W / 2, screenY, 118, 30, 0, startRad, endRad);
          ctx.stroke();

          // Danger arc
          const dStart = ((ring.dangerStart + s.rotAngle) * Math.PI) / 180;
          const dEnd = ((ring.dangerStart + s.rotAngle + ring.dangerSize) * Math.PI) / 180;
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 22;
          ctx.beginPath();
          ctx.ellipse(W / 2, screenY, 118, 30, 0, dStart, dEnd);
          ctx.stroke();
        }

        // Bouncing ball at front (90 deg angle -> bottom of ellipse)
        const ballScreenY = 120 + (s.ballFloorY - camY) * floorSpacing + 28;
        ctx.fillStyle = s.streakDrop >= 2 ? '#f97316' : '#FFCC00';
        ctx.beginPath();
        ctx.arc(W / 2, ballScreenY, 13, 0, Math.PI * 2);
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

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    stRef.current.dragLastX = e.clientX;
  };
  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stRef.current;
    if (!s.active || s.dragLastX === null) return;
    const dx = e.clientX - s.dragLastX;
    s.dragLastX = e.clientX;
    s.rotAngle += dx * 0.75;
  };
  const handleUp = () => {
    stRef.current.dragLastX = null;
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
    s.rotAngle = 0;
    s.ballFloorY = 0.2;
    s.vy = 0;
    s.streakDrop = 0;
    s.score = 0;
    s.rings = createHelixTower();
    setHud({ floor: 0, score: 0 });
    setResultModal(null);
    setPhase('playing');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div className="lg:col-span-8 bg-[#0b1322] border border-white/10 rounded-2xl p-3 sm:p-4 flex flex-col items-center space-y-2.5">
        <div className="w-full flex items-center justify-between text-xs px-1">
          <span className="font-black text-[#FFCC00]">তলা: {hud.floor}/{TOTAL_FLOORS}</span>
          <span className="text-slate-300">ডানে/বামে টেনে টাওয়ার ঘোরান (লাল এড়িয়ে নামুন)</span>
          <span className="font-black text-emerald-400">স্কোর: {hud.score}</span>
        </div>

        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerLeave={handleUp}
          className="w-full max-w-[400px] h-auto rounded-xl border border-white/15 touch-none cursor-grab select-none"
        />
      </div>

      <div className="lg:col-span-4 bg-[#0b1322] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Disc size={16} className="text-sky-400" />
          <h3 className="text-sm font-black text-white">Helix Jump</h3>
        </div>
        <p className="text-xs text-slate-400">
          লাল অংশ এড়িয়ে নিচে নামুন। ফিনিশ লাইনে পৌঁছালে ২.৮x পুরস্কার!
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
