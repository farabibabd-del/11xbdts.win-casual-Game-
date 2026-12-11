import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Play, Zap } from 'lucide-react';
import { GameComponentProps, QuickStakeBar, RoundResultData, RoundResultModal } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';
import {
  MultiplayerTableStrip,
  pickDisplayFallbackName,
  useMultiplayerRoom,
} from '../../hooks/useMultiplayerRoom';

const W = 560;
const H = 380;

export default function TableTennisGame({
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
  const [score, setScore] = useState({ player: 0, ai: 0 });
  const [resultModal, setResultModal] = useState<RoundResultData | null>(null);
  const { room, mySeatIndex, connected, opponentSeat } = useMultiplayerRoom({
    gameId: game.id,
    mode,
  });
  const oppLabel = opponentSeat?.name || pickDisplayFallbackName(1);

  const stRef = useRef({
    active: false,
    playerX: W / 2,
    aiX: W / 2,
    ballX: W / 2,
    ballY: H / 2,
    vx: 190,
    vy: 260,
    pScore: 0,
    aScore: 0,
    rally: 0,
  });

  const endMatch = useCallback(
    async (won: boolean, pScore: number, aScore: number) => {
      stRef.current.active = false;
      setPhase('ended');
      const reqMult = won ? 2.1 : 0;
      let payout = 0;
      let mult = 0;
      try {
        const res = await fetch('/api/games/casual/settle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            engine: 'table_tennis',
            stake,
            won,
            multiplier: reqMult,
          }),
        });
        const data = await res.json();
        payout = Number(data.payout) || 0;
        mult = Number(data.multiplier) || 0;
      } catch {
        mult = reqMult;
        payout = won ? Math.round(stake * reqMult * 100) / 100 : 0;
      }

      if (won) gameSound.playBigWin();
      else gameSound.playLoss();

      setResultModal({
        outcome: won ? 'win' : 'loss',
        betAmount: stake,
        payout,
        multiplier: mult,
        summary: won
          ? `দুর্দান্ত র‍্যালি! ${pScore}–${aScore} পয়েন্টে জিতেছেন।`
          : `প্রতিপক্ষ ${aScore}–${pScore} পয়েন্টে জিতেছে।`,
        scoreLabel: `স্কোর: আপনি ${pScore} — ${aScore} প্রতিপক্ষ`,
      });

      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: won ? 'win' : 'loss',
        summary: `Table Tennis: ${pScore}-${aScore}`,
        skipArenaModal: true,
      });
    },
    [onSettleRound, stake]
  );

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const serveBall = (towardsPlayer: boolean) => {
      const s = stRef.current;
      s.ballX = W / 2;
      s.ballY = H / 2;
      s.vx = (Math.random() - 0.5) * 260;
      s.vy = towardsPlayer ? 250 : -250;
      s.rally = 0;
    };

    const loop = (now: number) => {
      const dt = Math.min(0.03, (now - last) / 1000);
      last = now;
      const s = stRef.current;

      if (s.active) {
        s.ballX += s.vx * dt;
        s.ballY += s.vy * dt;

        // Side walls
        if (s.ballX < 14) {
          s.ballX = 14;
          s.vx = Math.abs(s.vx);
          gameSound.playCarromStrike(0.45);
        } else if (s.ballX > W - 14) {
          s.ballX = W - 14;
          s.vx = -Math.abs(s.vx);
          gameSound.playCarromStrike(0.45);
        }

        // AI paddle follows ball smoothly with slight reaction cap
        const aiSpeed = 245;
        const diff = s.ballX - s.aiX;
        s.aiX += Math.sign(diff) * Math.min(Math.abs(diff), aiSpeed * dt);
        s.aiX = Math.max(54, Math.min(W - 54, s.aiX));

        // Player paddle (bottom y = H - 24)
        if (s.vy > 0 && s.ballY >= H - 30 && s.ballY <= H - 14 && Math.abs(s.ballX - s.playerX) < 52) {
          const offset = (s.ballX - s.playerX) / 52;
          s.rally += 1;
          const speedBoost = Math.min(480, 290 + s.rally * 16);
          s.vy = -speedBoost;
          s.vx = offset * 340;
          s.ballY = H - 31;
          gameSound.playPlinkoPeg(5);
        }

        // AI paddle (top y = 24)
        if (s.vy < 0 && s.ballY <= 30 && s.ballY >= 14 && Math.abs(s.ballX - s.aiX) < 50) {
          const offset = (s.ballX - s.aiX) / 50;
          s.rally += 1;
          const speedBoost = Math.min(470, 285 + s.rally * 15);
          s.vy = speedBoost;
          s.vx = offset * 310;
          s.ballY = 31;
          gameSound.playPlinkoPeg(2);
        }

        // Score check
        if (s.ballY > H + 12) {
          s.aScore += 1;
          setScore({ player: s.pScore, ai: s.aScore });
          gameSound.playLoss();
          if (s.aScore >= 7) {
            void endMatch(false, s.pScore, s.aScore);
          } else {
            serveBall(true);
          }
        } else if (s.ballY < -12) {
          s.pScore += 1;
          setScore({ player: s.pScore, ai: s.aScore });
          gameSound.playGemFind(4);
          if (s.pScore >= 7) {
            void endMatch(true, s.pScore, s.aScore);
          } else {
            serveBall(false);
          }
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        // ITTF Royal Blue Table
        ctx.fillStyle = '#0f3d7a';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.strokeRect(8, 8, W - 16, H - 16);

        // Center divider & Net
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(W / 2, 8);
        ctx.lineTo(W / 2, H - 8);
        ctx.stroke();

        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 4;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(8, H / 2);
        ctx.lineTo(W - 8, H / 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // AI Paddle (Top)
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.roundRect(s.aiX - 44, 16, 88, 12, 6);
        ctx.fill();

        // Player Paddle (Bottom)
        ctx.fillStyle = '#FFCC00';
        ctx.beginPath();
        ctx.roundRect(s.playerX - 46, H - 28, 92, 12, 6);
        ctx.fill();

        // Ping-pong ball
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(s.ballX, s.ballY, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [endMatch]);

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    stRef.current.playerX = Math.max(54, Math.min(W - 54, x));
  };

  const startMatch = async () => {
    if (stake < meta.minBet || stake > availableBalance) {
      toast.error('ব্যালেন্স পর্যাপ্ত নয়');
      return;
    }
    const ok = await onPlaceWager(stake);
    if (!ok) return;
    gameSound.playChip();
    const s = stRef.current;
    s.active = true;
    s.pScore = 0;
    s.aScore = 0;
    s.ballX = W / 2;
    s.ballY = H / 2;
    s.vx = 175;
    s.vy = 240;
    s.rally = 0;
    setScore({ player: 0, ai: 0 });
    setResultModal(null);
    setPhase('playing');
  };

  return (
    <div className="space-y-3">
      <MultiplayerTableStrip room={room} mySeatIndex={mySeatIndex} connected={connected} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 bg-[#0b1322] border border-white/10 rounded-2xl p-3 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs px-1">
            <span className="font-black text-[#FFCC00]">আপনি: {score.player}</span>
            <span className="text-slate-300 font-semibold">প্যাডেল সরাতে আঙুল/মাউস ঘোরান (৭ পয়েন্টে জয়)</span>
            <span className="font-black text-rose-400 truncate max-w-[120px]">{oppLabel}: {score.ai}</span>
          </div>

        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerMove={handleMove}
          onPointerDown={handleMove}
          className="w-full h-auto rounded-xl border border-white/15 touch-none cursor-ew-resize select-none"
        />
      </div>

      <div className="lg:col-span-4 bg-[#0b1322] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Zap size={16} className="text-[#FFCC00]" />
          <h3 className="text-sm font-black text-white">Table Tennis Pro</h3>
        </div>
        <p className="text-xs text-slate-400">
          দ্রুত ৭ পয়েন্ট করে প্রতিপক্ষকে হারালে পাবেন ২.১x পুরস্কার।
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
          onClick={() => void startMatch()}
          disabled={phase === 'playing'}
          className="w-full py-3 rounded-xl bg-[#FFCC00] hover:bg-[#ffd633] text-black font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
        >
          <Play size={16} className="fill-current" />
          {phase === 'playing' ? 'ম্যাচ চলছে...' : 'ম্যাচ শুরু করুন'}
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
            void startMatch();
          }}
        />
      )}
      </div>
    </div>
  );
}
