import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Coins, Flame, RotateCcw, Sparkles } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

type ObstacleType = 'low_spikes' | 'high_beam' | 'pillar';

interface RunnerObstacle {
  id: number;
  lane: -1 | 0 | 1;
  z: number; // 1.0 (far horizon) -> 0.0 (player)
  type: ObstacleType;
}

interface RunnerCoin {
  id: number;
  lane: -1 | 0 | 1;
  z: number;
  collected: boolean;
}

const W = 640;
const H = 390;
const HORIZON_Y = 128;
const FLOOR_Y = H - 24;

function projectZ(lane: number, z: number) {
  // z = 0 at player, z = 1 at horizon
  const depth = Math.max(0.06, 1 - z * 0.86);
  const y = HORIZON_Y + (FLOOR_Y - HORIZON_Y) * Math.pow(depth, 1.35);
  const laneSpacing = 126 * depth;
  const x = W / 2 + lane * laneSpacing;
  return { x, y, scale: depth };
}

export default function TempleRunGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stake, setStake] = useState<number>(50);
  const [running, setRunning] = useState(false);
  const [crashed, setCrashed] = useState(false);

  const [hudScore, setHudScore] = useState(0);
  const [hudCoins, setHudCoins] = useState(0);
  const [hudDist, setHudDist] = useState(0);

  const stateRef = useRef({
    active: false,
    lane: 0 as -1 | 0 | 1,
    visualLane: 0,
    jumpTimer: 0, // > 0 airborne
    slideTimer: 0, // > 0 crouching
    speed: 0.48,
    distance: 0,
    coins: 0,
    score: 0,
    tickCount: 0,
    spawnTimer: 0.6,
    obstacles: [] as RunnerObstacle[],
    coinItems: [] as RunnerCoin[],
    nextId: 1,
    touchStartX: 0,
    touchStartY: 0,
  });

  const endRun = useCallback(
    async (finalScore: number, finalCoins: number, finalDist: number) => {
      stateRef.current.active = false;
      setRunning(false);
      setCrashed(true);
      gameSound.playExplosion();

      let payout = 0;
      let mult = 0;
      try {
        const res = await fetch('/api/games/casual/settle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            engine: 'temple_run',
            stake,
            won: finalScore >= 600,
            score: finalScore,
          }),
        });
        const data = await res.json();
        payout = Number(data.payout) || 0;
        mult = Number(data.multiplier) || 0;
      } catch {
        mult = Math.min(3.5, Math.round((finalScore / 600) * 100) / 100);
        payout = Math.round(stake * mult * 100) / 100;
      }

      if (payout >= stake) {
        gameSound.playBigWin();
        toast.success(`টেম্পল রান সম্পন্ন! ${finalDist}m · জিতেছেন ৳${payout.toFixed(2)}`);
      } else if (payout > 0) {
        toast(`দৌড় শেষ: ${finalDist}m · রিটার্ন ৳${payout.toFixed(2)}`);
      } else {
        toast.error(`বাধায় ধাক্কা! দূরত্ব ${finalDist}m`);
      }

      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: payout > stake ? 'win' : payout === stake ? 'push' : 'loss',
        summary: `Temple Run ${finalDist}m · ${finalCoins} Coins (${mult}x)`,
      });
    },
    [onSettleRound, stake]
  );

  const steerLane = useCallback((delta: -1 | 1) => {
    const st = stateRef.current;
    if (!st.active) return;
    const next = Math.max(-1, Math.min(1, st.lane + delta)) as -1 | 0 | 1;
    if (next !== st.lane) {
      st.lane = next;
      gameSound.playChessMove();
    }
  }, []);

  const triggerJump = useCallback(() => {
    const st = stateRef.current;
    if (!st.active || st.jumpTimer > 0) return;
    st.slideTimer = 0;
    st.jumpTimer = 0.62;
    gameSound.playSlice();
  }, []);

  const triggerSlide = useCallback(() => {
    const st = stateRef.current;
    if (!st.active) return;
    st.jumpTimer = 0;
    st.slideTimer = 0.62;
    gameSound.playSlice();
  }, []);

  // Keyboard Controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!stateRef.current.active) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        steerLane(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        steerLane(1);
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
        e.preventDefault();
        triggerJump();
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        triggerSlide();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [steerLane, triggerJump, triggerSlide]);

  // 60FPS Pseudo-3D Temple Corridor Game Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const st = stateRef.current;

      if (st.active) {
        st.tickCount += dt * 12;
        st.speed = Math.min(1.22, st.speed + dt * 0.018);
        const stepDist = st.speed * dt * 26;
        st.distance += stepDist;
        st.score += stepDist * 2.2;

        st.visualLane += (st.lane - st.visualLane) * Math.min(1, dt * 14);
        if (st.jumpTimer > 0) st.jumpTimer = Math.max(0, st.jumpTimer - dt);
        if (st.slideTimer > 0) st.slideTimer = Math.max(0, st.slideTimer - dt);

        // Spawn Obstacles + Golden Idol Coins
        st.spawnTimer -= dt * (st.speed / 0.52);
        if (st.spawnTimer <= 0) {
          st.spawnTimer = 0.72 + Math.random() * 0.45;
          const lanes: Array<-1 | 0 | 1> = [-1, 0, 1];
          const obsLane = lanes[Math.floor(Math.random() * lanes.length)];
          const types: ObstacleType[] = ['low_spikes', 'high_beam', 'pillar'];
          const obsType = types[Math.floor(Math.random() * types.length)];
          st.obstacles.push({
            id: st.nextId++,
            lane: obsLane,
            z: 1.05,
            type: obsType,
          });

          const coinLane =
            obsType === 'pillar'
              ? lanes.filter((l) => l !== obsLane)[Math.floor(Math.random() * 2)]
              : obsLane;
          for (let c = 0; c < 3; c++) {
            st.coinItems.push({
              id: st.nextId++,
              lane: coinLane,
              z: 1.02 + c * 0.09,
              collected: false,
            });
          }
        }

        // Advance Obstacles & Check Collisions
        for (const obs of st.obstacles) {
          obs.z -= st.speed * dt;
          if (obs.z <= 0.11 && obs.z >= 0.01 && Math.abs(st.visualLane - obs.lane) < 0.48) {
            const jumped = st.jumpTimer > 0.08;
            const slid = st.slideTimer > 0.08;
            const hit =
              (obs.type === 'pillar') ||
              (obs.type === 'low_spikes' && !jumped) ||
              (obs.type === 'high_beam' && !slid);

            if (hit) {
              const s = Math.floor(st.score);
              const c = st.coins;
              const d = Math.floor(st.distance);
              setHudScore(s);
              setHudCoins(c);
              setHudDist(d);
              void endRun(s, c, d);
              break;
            }
          }
        }
        st.obstacles = st.obstacles.filter((o) => o.z > -0.1);

        // Advance Coins
        for (const coin of st.coinItems) {
          coin.z -= st.speed * dt;
          if (!coin.collected && coin.z <= 0.14 && coin.z >= -0.02 && Math.abs(st.visualLane - coin.lane) < 0.55) {
            coin.collected = true;
            st.coins += 1;
            st.score += 35;
            gameSound.playGemFind(st.coins % 8);
          }
        }
        st.coinItems = st.coinItems.filter((c) => !c.collected && c.z > -0.1);

        setHudScore(Math.floor(st.score));
        setHudCoins(st.coins);
        setHudDist(Math.floor(st.distance));
      }

      // Draw Jungle Temple Scene
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, W, H);

          const sky = ctx.createLinearGradient(0, 0, 0, HORIZON_Y + 40);
          sky.addColorStop(0, '#0f291e');
          sky.addColorStop(0.55, '#1e4620');
          sky.addColorStop(1, '#d97706');
          ctx.fillStyle = sky;
          ctx.fillRect(0, 0, W, H);

          const sun = ctx.createRadialGradient(W / 2, HORIZON_Y, 8, W / 2, HORIZON_Y, 150);
          sun.addColorStop(0, 'rgba(253, 224, 71, 0.75)');
          sun.addColorStop(1, 'rgba(253, 224, 71, 0)');
          ctx.fillStyle = sun;
          ctx.fillRect(0, 0, W, H);

          ctx.fillStyle = '#07140d';
          ctx.fillRect(0, HORIZON_Y, W, H - HORIZON_Y);

          const topLeft = projectZ(-1.65, 1);
          const topRight = projectZ(1.65, 1);
          const botLeft = projectZ(-1.65, 0);
          const botRight = projectZ(1.65, 0);

          const roadGrad = ctx.createLinearGradient(0, HORIZON_Y, 0, FLOOR_Y);
          roadGrad.addColorStop(0, '#57534e');
          roadGrad.addColorStop(1, '#a8a29e');
          ctx.fillStyle = roadGrad;
          ctx.beginPath();
          ctx.moveTo(topLeft.x, topLeft.y);
          ctx.lineTo(topRight.x, topRight.y);
          ctx.lineTo(botRight.x, botRight.y + 40);
          ctx.lineTo(botLeft.x, botLeft.y + 40);
          ctx.closePath();
          ctx.fill();

          [-1.55, -0.5, 0.5, 1.55].forEach((laneEdge, i) => {
            const pFar = projectZ(laneEdge, 1);
            const pNear = projectZ(laneEdge, 0);
            ctx.strokeStyle = i === 0 || i === 3 ? '#15803d' : 'rgba(28,25,23,0.45)';
            ctx.lineWidth = i === 0 || i === 3 ? 6 : 2;
            ctx.beginPath();
            ctx.moveTo(pFar.x, pFar.y);
            ctx.lineTo(pNear.x, pNear.y + 30);
            ctx.stroke();
          });

          const phase = (st.distance * 0.08) % 1;
          for (let s = 0; s < 6; s++) {
            const z = ((s / 6) - phase * (1 / 6) + 1) % 1;
            const pL = projectZ(-1.55, z);
            const pR = projectZ(1.55, z);
            ctx.strokeStyle = 'rgba(28, 25, 23, 0.35)';
            ctx.lineWidth = 2 * pL.scale;
            ctx.beginPath();
            ctx.moveTo(pL.x, pL.y);
            ctx.lineTo(pR.x, pR.y);
            ctx.stroke();

            [-1.88, 1.88].forEach((side) => {
              const pp = projectZ(side, z);
              const pw = 22 * pp.scale;
              const ph = 115 * pp.scale;
              ctx.fillStyle = '#44403c';
              ctx.fillRect(pp.x - pw / 2, pp.y - ph, pw, ph);
              ctx.fillStyle = '#f97316';
              ctx.beginPath();
              ctx.arc(pp.x, pp.y - ph - 5 * pp.scale, 6 * pp.scale, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#fde047';
              ctx.beginPath();
              ctx.arc(pp.x, pp.y - ph - 5 * pp.scale, 3 * pp.scale, 0, Math.PI * 2);
              ctx.fill();
            });
          }

          const drawItems = [
            ...st.coinItems.map((c) => ({ kind: 'coin' as const, z: c.z, lane: c.lane, type: 'pillar' as ObstacleType })),
            ...st.obstacles.map((o) => ({ kind: 'obs' as const, z: o.z, lane: o.lane, type: o.type })),
          ].sort((a, b) => b.z - a.z);

          for (const item of drawItems) {
            const p = projectZ(item.lane, item.z);
            if (item.kind === 'coin') {
              const r = 13 * p.scale;
              const spinW = Math.max(0.28, Math.abs(Math.cos(now * 0.008 + item.z * 6))) * r;
              ctx.fillStyle = '#facc15';
              ctx.strokeStyle = '#92400e';
              ctx.lineWidth = 2 * p.scale;
              ctx.beginPath();
              ctx.ellipse(p.x, p.y - 22 * p.scale, spinW, r, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            } else if (item.type === 'low_spikes') {
              const w = 78 * p.scale;
              const h = 26 * p.scale;
              ctx.fillStyle = '#7c2d12';
              ctx.fillRect(p.x - w / 2, p.y - h, w, h);
              ctx.fillStyle = '#f97316';
              for (let k = -2; k <= 2; k++) {
                ctx.beginPath();
                ctx.moveTo(p.x + k * 14 * p.scale - 5 * p.scale, p.y - h);
                ctx.lineTo(p.x + k * 14 * p.scale, p.y - h - 14 * p.scale);
                ctx.lineTo(p.x + k * 14 * p.scale + 5 * p.scale, p.y - h);
                ctx.fill();
              }
            } else if (item.type === 'high_beam') {
              const w = 86 * p.scale;
              const topY = p.y - 82 * p.scale;
              ctx.fillStyle = '#292524';
              ctx.fillRect(p.x - w / 2, p.y - 82 * p.scale, 8 * p.scale, 82 * p.scale);
              ctx.fillRect(p.x + w / 2 - 8 * p.scale, p.y - 82 * p.scale, 8 * p.scale, 82 * p.scale);
              ctx.fillStyle = '#b45309';
              ctx.strokeStyle = '#fde047';
              ctx.lineWidth = 1.5 * p.scale;
              ctx.fillRect(p.x - w / 2 - 4 * p.scale, topY, w + 8 * p.scale, 34 * p.scale);
              ctx.strokeRect(p.x - w / 2 - 4 * p.scale, topY, w + 8 * p.scale, 34 * p.scale);
            } else {
              const w = 68 * p.scale;
              const h = 112 * p.scale;
              ctx.fillStyle = '#57534e';
              ctx.strokeStyle = '#15803d';
              ctx.lineWidth = 2 * p.scale;
              ctx.fillRect(p.x - w / 2, p.y - h, w, h);
              ctx.strokeRect(p.x - w / 2, p.y - h, w, h);
            }
          }

          const playerProj = projectZ(st.visualLane, 0.04);
          const jumpArc = st.jumpTimer > 0 ? Math.sin((st.jumpTimer / 0.62) * Math.PI) * 76 : 0;
          const isSliding = st.slideTimer > 0;
          const px = playerProj.x;
          const py = playerProj.y - jumpArc;

          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.beginPath();
          ctx.ellipse(px, playerProj.y + 4, isSliding ? 26 : 18, 7, 0, 0, Math.PI * 2);
          ctx.fill();

          const swing = st.active ? Math.sin(st.tickCount * 1.4) * 10 : 0;
          if (isSliding) {
            ctx.fillStyle = '#eab308';
            ctx.fillRect(px - 22, py - 24, 44, 18);
            ctx.fillStyle = '#fde68a';
            ctx.beginPath();
            ctx.arc(px + 12, py - 30, 10, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 7;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(px - 6, py - 26);
            ctx.lineTo(px - 8 + swing, py - 4);
            ctx.moveTo(px + 6, py - 26);
            ctx.lineTo(px + 8 - swing, py - 4);
            ctx.stroke();

            ctx.fillStyle = '#b45309';
            ctx.fillRect(px - 13, py - 56, 26, 32);
            ctx.fillStyle = '#facc15';
            ctx.fillRect(px - 9, py - 52, 18, 16);
            ctx.fillStyle = '#fde68a';
            ctx.beginPath();
            ctx.arc(px, py - 68, 12, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStyle = 'rgba(0,0,0,0.62)';
          ctx.fillRect(14, 12, 220, 34);
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 14px ui-monospace, monospace';
          ctx.textAlign = 'left';
          ctx.fillText(
            `${Math.floor(st.distance)}m   SCORE ${Math.floor(st.score)}`,
            24,
            34
          );

          ctx.fillStyle = 'rgba(0,0,0,0.62)';
          ctx.fillRect(W - 140, 12, 126, 34);
          ctx.fillStyle = '#fbbf24';
          ctx.textAlign = 'right';
          ctx.fillText(`${st.coins} IDOLS`, W - 24, 34);
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [endRun]);

  const handleStartRun = async () => {
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`স্টেক ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }
    gameSound.playChip();
    const ok = await onPlaceWager(stake);
    if (!ok) {
      toast.error('রান শুরু করা যায়নি');
      return;
    }

    const st = stateRef.current;
    st.lane = 0;
    st.visualLane = 0;
    st.jumpTimer = 0;
    st.slideTimer = 0;
    st.speed = 0.5;
    st.distance = 0;
    st.coins = 0;
    st.score = 0;
    st.obstacles = [];
    st.coinItems = [];
    st.spawnTimer = 0.7;
    st.active = true;

    setCrashed(false);
    setHudScore(0);
    setHudCoins(0);
    setHudDist(0);
    setRunning(true);
  };

  return (
    <div className="space-y-4">
      <div className="bg-[radial-gradient(ellipse_at_top,#422006_0%,#0c1912_70%,#020617_100%)] border-2 border-amber-500/40 rounded-2xl p-3 sm:p-5 shadow-2xl space-y-4">
        {/* Live Score Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-black/55 border border-white/10 rounded-xl px-3.5 py-2.5">
          <div className="flex items-center gap-4 text-xs font-black font-mono tabular-nums">
            <span className="text-[#FFCC00] flex items-center gap-1">
              <Flame size={14} /> {hudDist}m
            </span>
            <span className="text-emerald-300 flex items-center gap-1">
              <Coins size={14} /> {hudCoins} Coins
            </span>
            <span className="text-white">Score: {hudScore}</span>
          </div>
          <div className="text-xs font-semibold text-amber-200">
            Score 600+ হলে 1.0x–3.5x বোনাস রিটার্ন!
          </div>
        </div>

        {/* 3D Corridor Canvas + Touch Swipe */}
        <div className="relative rounded-xl overflow-hidden border-2 border-amber-500/40 shadow-[0_18px_40px_rgba(0,0,0,0.85)] touch-none select-none">
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            onTouchStart={(e) => {
              const t = e.touches[0];
              stateRef.current.touchStartX = t.clientX;
              stateRef.current.touchStartY = t.clientY;
            }}
            onTouchEnd={(e) => {
              if (!stateRef.current.active) return;
              const t = e.changedTouches[0];
              const dx = t.clientX - stateRef.current.touchStartX;
              const dy = t.clientY - stateRef.current.touchStartY;
              if (Math.abs(dx) > Math.abs(dy)) {
                if (dx > 22) steerLane(1);
                else if (dx < -22) steerLane(-1);
              } else {
                if (dy < -22) triggerJump();
                else if (dy > 22) triggerSlide();
              }
            }}
            className="w-full h-auto block"
          />

          {!running && (
            <div className="absolute inset-0 bg-black/65 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center space-y-3">
              <div className="text-xl sm:text-2xl font-black text-[#FFCC00]">
                {crashed ? `RUN FINISHED · ${hudDist}m` : 'TEMPLE RUN: JUNGLE DASH'}
              </div>
              <p className="text-xs sm:text-sm text-gray-200 max-w-md">
                আগুন/কাঁটার ওপর দিয়ে <span className="text-[#FFCC00] font-bold">JUMP</span> করুন,
                পাথরের গেটের নিচ দিয়ে <span className="text-[#FFCC00] font-bold">SLIDE</span> করুন এবং সোনার মূর্তি সংগ্রহ করুন!
              </p>
              <button
                type="button"
                onClick={handleStartRun}
                className="px-7 py-3 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-sm shadow-lg hover:brightness-105 flex items-center gap-2 cursor-pointer"
              >
                {crashed ? <RotateCcw size={17} /> : <Sparkles size={17} />}
                <span>{crashed ? `RUN AGAIN (৳${stake})` : `START RUN (৳${stake})`}</span>
              </button>
            </div>
          )}
        </div>

        {/* Mobile/Desktop Action Pad + Stake */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-black/45 border border-white/10 rounded-2xl p-3.5">
          <div className="md:col-span-6 grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => steerLane(-1)}
              disabled={!running}
              className="py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black flex flex-col items-center justify-center gap-0.5 text-[11px] disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft size={18} />
              <span>LEFT</span>
            </button>
            <button
              type="button"
              onClick={triggerJump}
              disabled={!running}
              className="py-3 rounded-xl bg-emerald-600/80 hover:bg-emerald-500 text-white font-black flex flex-col items-center justify-center gap-0.5 text-[11px] disabled:opacity-40 cursor-pointer"
            >
              <ArrowUp size={18} />
              <span>JUMP</span>
            </button>
            <button
              type="button"
              onClick={triggerSlide}
              disabled={!running}
              className="py-3 rounded-xl bg-amber-600/80 hover:bg-amber-500 text-white font-black flex flex-col items-center justify-center gap-0.5 text-[11px] disabled:opacity-40 cursor-pointer"
            >
              <ArrowDown size={18} />
              <span>SLIDE</span>
            </button>
            <button
              type="button"
              onClick={() => steerLane(1)}
              disabled={!running}
              className="py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black flex flex-col items-center justify-center gap-0.5 text-[11px] disabled:opacity-40 cursor-pointer"
            >
              <ArrowRight size={18} />
              <span>RIGHT</span>
            </button>
          </div>

          <div className="md:col-span-6">
            <QuickStakeBar
              stake={stake}
              onChange={setStake}
              min={meta.minBet}
              max={meta.maxBet}
              disabled={running}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
