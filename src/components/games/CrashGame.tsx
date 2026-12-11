import React, { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Plane, ShieldCheck, Sparkles, TrendingUp, Users } from 'lucide-react';
import { AnimatedWinCounter, GameComponentProps } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

type FlightPhase = 'idle' | 'flying' | 'cashed_out' | 'crashed';

interface CrowdBet {
  player: string;
  stake: number;
  targetMult: number;
}

interface ExhaustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

interface FloatingCashout {
  label: string;
  x: number;
  y: number;
  life: number;
}

const CROWD_HANDLES = [
  'rahim_bd',
  'tanvir77',
  'shanto_vip',
  'niloy99',
  'sajib_pro',
  'farhan_x',
  'mehedi07',
  'arif_dhk',
];

function drawPlaneOnCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angleRad: number,
  propPhase: number,
  accentColor: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);

  // Thruster afterburner glow
  const glow = ctx.createRadialGradient(-24, 2, 2, -24, 2, 28);
  glow.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
  glow.addColorStop(0.45, 'rgba(249, 115, 22, 0.55)');
  glow.addColorStop(1, 'rgba(244, 63, 94, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(-24, 2, 28, 0, Math.PI * 2);
  ctx.fill();

  // Rear stabilizer fin
  ctx.fillStyle = '#be123c';
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.lineTo(-31, -14);
  ctx.lineTo(-16, -2);
  ctx.closePath();
  ctx.fill();

  // Lower wing shadow
  ctx.fillStyle = '#9f1239';
  ctx.beginPath();
  ctx.moveTo(-4, 4);
  ctx.lineTo(-14, 15);
  ctx.lineTo(6, 5);
  ctx.closePath();
  ctx.fill();

  // Streamlined fuselage
  const bodyGrad = ctx.createLinearGradient(-24, -9, 24, 9);
  bodyGrad.addColorStop(0, '#e11d48');
  bodyGrad.addColorStop(0.65, '#f43f5e');
  bodyGrad.addColorStop(1, '#fbbf24');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-24, 2);
  ctx.quadraticCurveTo(-8, -9, 19, -3);
  ctx.quadraticCurveTo(26, 0, 19, 5);
  ctx.quadraticCurveTo(-8, 9, -24, 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Cockpit glass
  ctx.fillStyle = '#bae6fd';
  ctx.beginPath();
  ctx.ellipse(5, -3, 7, 3.2, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // Upper wing sweep
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(-2, -1);
  ctx.lineTo(-11, -16);
  ctx.lineTo(7, -2);
  ctx.closePath();
  ctx.fill();

  // Spinning front propeller
  const bladeH = 13 * Math.sin(propPhase);
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(23, -bladeH);
  ctx.lineTo(23, bladeH);
  ctx.stroke();

  ctx.restore();
}

export default function CrashGame({
  game,
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  // Bet Panel 1
  const [stake1, setStake1] = useState<number>(100);
  const [autoCash1Enabled, setAutoCash1Enabled] = useState(false);
  const [autoCash1Value, setAutoCash1Value] = useState<number>(2.0);
  const [slot1State, setSlot1State] = useState<'idle' | 'flying' | 'cashed_out' | 'crashed'>('idle');
  const [slot1Payout, setSlot1Payout] = useState<number>(0);
  const [slot1CashMult, setSlot1CashMult] = useState<number>(0);

  // Bet Panel 2 (Independent 2nd ticket)
  const [bet2Enabled, setBet2Enabled] = useState<boolean>(true);
  const [stake2, setStake2] = useState<number>(50);
  const [autoCash2Enabled, setAutoCash2Enabled] = useState(true);
  const [autoCash2Value, setAutoCash2Value] = useState<number>(1.5);
  const [slot2State, setSlot2State] = useState<'idle' | 'flying' | 'cashed_out' | 'crashed'>('idle');
  const [slot2Payout, setSlot2Payout] = useState<number>(0);
  const [slot2CashMult, setSlot2CashMult] = useState<number>(0);

  const [phase, setPhase] = useState<FlightPhase>('idle');
  const [multiplier, setMultiplier] = useState<number>(1.0);
  const [activeRoundId, setActiveRoundId] = useState<string | null>(null);
  const [roundHash, setRoundHash] = useState<string>('');
  const [crashPoint, setCrashPoint] = useState<number | null>(null);
  const [history, setHistory] = useState<number[]>([2.41, 1.38, 6.82, 1.05, 3.19, 12.4, 1.84, 4.12, 2.09, 9.75]);
  const [isBusy, setIsBusy] = useState(false);
  const [crowdRoundSeed, setCrowdRoundSeed] = useState(1);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pollRef = useRef<number | null>(null);
  const phaseRef = useRef<FlightPhase>('idle');
  const multRef = useRef<number>(1.0);
  const stake1Ref = useRef<number>(stake1);
  const stake2Ref = useRef<number>(stake2);
  const bet2ActiveInRoundRef = useRef<boolean>(false);
  const slot1SettledRef = useRef<boolean>(false);
  const slot2SettledRef = useRef<boolean>(false);
  const particlesRef = useRef<ExhaustParticle[]>([]);
  const popupsRef = useRef<FloatingCashout[]>([]);
  const crowdPoppedRef = useRef<Set<string>>(new Set());

  phaseRef.current = phase;
  multRef.current = multiplier;
  stake1Ref.current = stake1;
  stake2Ref.current = stake2;

  const crowdBets = useMemo<CrowdBet[]>(() => {
    return CROWD_HANDLES.map((player, idx) => {
      const n = ((crowdRoundSeed * 37 + idx * 19) % 25) + 1;
      return {
        player,
        stake: n * 50,
        targetMult: Number((1.18 + ((idx * 43 + crowdRoundSeed * 11) % 45) / 10).toFixed(2)),
      };
    });
  }, [crowdRoundSeed]);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopPolling();
  }, []);

  // Spawn floating cashout tag on canvas when crowd bots cash out
  useEffect(() => {
    if (phase !== 'flying') return;
    crowdBets.forEach((b) => {
      if (multiplier >= b.targetMult && !crowdPoppedRef.current.has(b.player)) {
        crowdPoppedRef.current.add(b.player);
        const canvas = canvasRef.current;
        if (canvas) {
          const progress = Math.min(1, Math.log(Math.max(1, multiplier)) / Math.log(10));
          const px = 34 + progress * (canvas.clientWidth - 72);
          const py = canvas.clientHeight - 26 - Math.pow(progress, 0.85) * (canvas.clientHeight - 58);
          popupsRef.current.push({
            label: `${b.player} +৳${Math.round(b.stake * b.targetMult)}`,
            x: Math.min(canvas.clientWidth - 110, px),
            y: Math.max(24, py - 18),
            life: 1.0,
          });
        }
      }
    });
  }, [multiplier, phase, crowdBets]);

  // 60fps Canvas: Sunburst radar, scrolling clouds, jet sparks, parabolic trail & vector plane
  useEffect(() => {
    let rafId = 0;
    const startTs = performance.now();
    let lastTs = startTs;

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const canvas = canvasRef.current;

      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = window.devicePixelRatio || 1;
          const width = canvas.clientWidth;
          const height = canvas.clientHeight;
          if (width > 0 && height > 0) {
            if (
              canvas.width !== Math.round(width * dpr) ||
              canvas.height !== Math.round(height * dpr)
            ) {
              canvas.width = Math.round(width * dpr);
              canvas.height = Math.round(height * dpr);
            }
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, width, height);

            const elapsed = (now - startTs) / 1000;
            const curPhase = phaseRef.current;
            const curMult = multRef.current;

            // Rotating Aviator sunburst rays
            ctx.save();
            ctx.translate(28, height - 26);
            const rotSpeed = curPhase === 'flying' ? 0.16 : 0.04;
            ctx.rotate(elapsed * rotSpeed);
            for (let i = 0; i < 16; i++) {
              ctx.rotate((Math.PI * 2) / 16);
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.lineTo(width * 1.4, -48);
              ctx.lineTo(width * 1.4, 48);
              ctx.closePath();
              ctx.fillStyle =
                i % 2 === 0 ? 'rgba(255,255,255,0.024)' : 'rgba(244,63,94,0.018)';
              ctx.fill();
            }
            ctx.restore();

            // Scrolling faint altitude clouds when in flight
            if (curPhase === 'flying') {
              for (let c = 0; c < 4; c++) {
                const cx = ((width + 120 - ((elapsed * (40 + c * 15) + c * 180) % (width + 200))));
                const cy = 34 + c * 42;
                ctx.fillStyle = 'rgba(255,255,255,0.03)';
                ctx.beginPath();
                ctx.ellipse(cx, cy, 42 + c * 8, 12, 0, 0, Math.PI * 2);
                ctx.fill();
              }
            }

            // Grid axes & multiplier markers
            const padX = 36;
            const padY = 26;
            ctx.strokeStyle = 'rgba(255,255,255,0.08)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(padX, 12);
            ctx.lineTo(padX, height - padY);
            ctx.lineTo(width - 12, height - padY);
            ctx.stroke();

            ctx.font = '700 10px ui-monospace, monospace';
            ctx.fillStyle = 'rgba(148,163,184,0.75)';
            const yLabels = ['10x', '5x', '2x', '1x'];
            yLabels.forEach((lbl, idx) => {
              const yPos = 18 + (idx * (height - padY - 22)) / 3;
              ctx.fillText(lbl, 6, yPos + 3);
              ctx.beginPath();
              ctx.moveTo(padX, yPos);
              ctx.lineTo(width - 12, yPos);
              ctx.strokeStyle = 'rgba(255,255,255,0.04)';
              ctx.stroke();
            });

            const progress = Math.min(1, Math.log(Math.max(1, curMult)) / Math.log(10));
            const hoverY = curPhase === 'flying' ? Math.sin(elapsed * 5.2) * 3.5 : 0;
            const endX = padX + progress * (width - padX * 2.1);
            const endY =
              height - padY - Math.pow(progress, 0.85) * (height - padY * 2.2) + hoverY;

            // Spawn thruster spark particles during flight
            if (curPhase === 'flying' && Math.random() < 0.75) {
              particlesRef.current.push({
                x: endX - 18,
                y: endY + 4,
                vx: -45 - Math.random() * 65,
                vy: 15 + (Math.random() - 0.5) * 32,
                life: 0.45,
                maxLife: 0.45,
                size: 1.5 + Math.random() * 2.5,
              });
            }

            if (curPhase === 'idle') {
              drawPlaneOnCanvas(ctx, padX + 24, height - padY - 12, -0.18, elapsed * 18, '#fbbf24');
            } else {
              const lineColor =
                curPhase === 'crashed'
                  ? '#ef4444'
                  : curPhase === 'cashed_out'
                  ? '#10b981'
                  : '#f43f5e';

              const ctrlX = padX + (endX - padX) * 0.56;
              const ctrlY = height - padY;

              const grad = ctx.createLinearGradient(0, endY, 0, height - padY);
              grad.addColorStop(
                0,
                curPhase === 'crashed'
                  ? 'rgba(239,68,68,0.28)'
                  : curPhase === 'cashed_out'
                  ? 'rgba(16,185,129,0.28)'
                  : 'rgba(244,63,94,0.42)'
              );
              grad.addColorStop(1, 'rgba(0,0,0,0)');

              ctx.beginPath();
              ctx.moveTo(padX, height - padY);
              ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
              ctx.lineTo(endX, height - padY);
              ctx.closePath();
              ctx.fillStyle = grad;
              ctx.fill();

              // Luminous trajectory line
              ctx.beginPath();
              ctx.moveTo(padX, height - padY);
              ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
              ctx.strokeStyle = lineColor;
              ctx.lineWidth = 4;
              ctx.shadowColor = lineColor;
              ctx.shadowBlur = 12;
              ctx.stroke();
              ctx.shadowBlur = 0;

              // Update & render spark particles
              particlesRef.current = particlesRef.current.filter((p) => {
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.life -= dt;
                if (p.life <= 0) return false;
                const a = Math.max(0, p.life / p.maxLife);
                ctx.fillStyle = `rgba(251, 191, 36, ${a * 0.75})`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
                ctx.fill();
                return true;
              });

              if (curPhase !== 'crashed') {
                const tangentAngle = Math.atan2(endY - ctrlY, Math.max(12, endX - ctrlX));
                drawPlaneOnCanvas(
                  ctx,
                  endX,
                  endY,
                  Math.max(-0.58, Math.min(-0.12, tangentAngle)),
                  elapsed * 34,
                  curPhase === 'cashed_out' ? '#34d399' : '#fbbf24'
                );
              }
            }

            // Render floating cashout popups
            popupsRef.current = popupsRef.current.filter((pop) => {
              pop.y -= 18 * dt;
              pop.life -= dt * 0.65;
              if (pop.life <= 0) return false;
              ctx.save();
              ctx.globalAlpha = Math.min(1, pop.life * 1.4);
              ctx.fillStyle = 'rgba(6, 78, 59, 0.88)';
              ctx.strokeStyle = 'rgba(52, 211, 153, 0.7)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.roundRect(pop.x, pop.y, 108, 18, 6);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = '#a7f3d0';
              ctx.font = '700 9.5px ui-monospace, monospace';
              ctx.fillText(pop.label, pop.x + 6, pop.y + 12.5);
              ctx.restore();
              return true;
            });
          }
        }
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const settleSingleSlot = async (
    slotNum: 1 | 2,
    outcome: 'win' | 'loss',
    mult: number,
    payout: number,
    cp?: number
  ) => {
    const betAmt = slotNum === 1 ? stake1Ref.current : stake2Ref.current;
    if (slotNum === 1) {
      if (slot1SettledRef.current) return;
      slot1SettledRef.current = true;
      setSlot1State(outcome === 'win' ? 'cashed_out' : 'crashed');
      setSlot1Payout(payout);
      setSlot1CashMult(mult);
    } else {
      if (!bet2ActiveInRoundRef.current || slot2SettledRef.current) return;
      slot2SettledRef.current = true;
      setSlot2State(outcome === 'win' ? 'cashed_out' : 'crashed');
      setSlot2Payout(payout);
      setSlot2CashMult(mult);
    }

    if (outcome === 'win') {
      gameSound.playCashout();
      if (mult >= 4) gameSound.playBigWin();
      toast.success(`Bet ${slotNum} ক্যাশ আউট: +৳${payout.toFixed(2)} (${mult.toFixed(2)}x)`);

      const canvas = canvasRef.current;
      if (canvas) {
        popupsRef.current.push({
          label: `YOU +৳${payout.toFixed(0)}`,
          x: Math.max(40, canvas.clientWidth * 0.45),
          y: Math.max(36, canvas.clientHeight * 0.45),
          life: 1.4,
        });
      }
    }

    await onSettleRound({
      betAmount: betAmt,
      payout,
      multiplier: outcome === 'win' ? mult : 0,
      outcome,
      summary:
        outcome === 'win'
          ? `Bet ${slotNum} cashed out at ${mult.toFixed(2)}x${cp ? ` (Flight @ ${cp.toFixed(2)}x)` : ''}`
          : `Bet ${slotNum} flew away at ${(cp || mult).toFixed(2)}x`,
    });
  };

  const handleFlightCrash = async (cp: number) => {
    stopPolling();
    setPhase('crashed');
    setMultiplier(cp);
    setCrashPoint(cp);
    setHistory((prev) => [cp, ...prev].slice(0, 14));
    setActiveRoundId(null);
    gameSound.playExplosion();

    if (!slot1SettledRef.current) {
      await settleSingleSlot(1, 'loss', cp, 0, cp);
    }
    if (bet2ActiveInRoundRef.current && !slot2SettledRef.current) {
      await settleSingleSlot(2, 'loss', cp, 0, cp);
    }
  };

  const handleLaunch = async () => {
    if (isBusy || phase === 'flying') return;
    const totalBet = stake1 + (bet2Enabled ? stake2 : 0);

    if (stake1 < meta.minBet || stake1 > meta.maxBet) {
      toast.error(`Bet 1 সীমা ৳${meta.minBet} থেকে ৳${meta.maxBet}`);
      return;
    }
    if (bet2Enabled && (stake2 < meta.minBet || stake2 > meta.maxBet)) {
      toast.error(`Bet 2 সীমা ৳${meta.minBet} থেকে ৳${meta.maxBet}`);
      return;
    }
    if (availableBalance < totalBet) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই! ডিপোজিট করুন অথবা Practice Mode ব্যবহার করুন');
      return;
    }

    setIsBusy(true);
    gameSound.playChip();
    const ok = await onPlaceWager(totalBet);
    if (!ok) {
      setIsBusy(false);
      toast.error('বেট প্রক্রিয়া করা যায়নি');
      return;
    }

    try {
      const res = await fetch('/api/games/crash/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          betAmount: stake1,
          bet2Amount: bet2Enabled ? stake2 : 0,
          gameId: game.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.roundId) {
        throw new Error(data.error || 'Round error');
      }

      slot1SettledRef.current = false;
      slot2SettledRef.current = !bet2Enabled;
      bet2ActiveInRoundRef.current = bet2Enabled;
      crowdPoppedRef.current.clear();
      particlesRef.current = [];
      popupsRef.current = [];

      setCrowdRoundSeed((s) => s + 1);
      setActiveRoundId(data.roundId);
      setRoundHash(data.hash || '');
      setCrashPoint(null);
      setSlot1State('flying');
      setSlot1Payout(0);
      setSlot1CashMult(0);
      setSlot2State(bet2Enabled ? 'flying' : 'idle');
      setSlot2Payout(0);
      setSlot2CashMult(0);
      setMultiplier(1.0);
      setPhase('flying');
      gameSound.playTakeoff();

      const autoTarget1 = autoCash1Enabled ? Math.max(1.01, autoCash1Value) : 0;
      const autoTarget2 = bet2Enabled && autoCash2Enabled ? Math.max(1.01, autoCash2Value) : 0;

      pollRef.current = window.setInterval(async () => {
        if (slot1SettledRef.current && slot2SettledRef.current) return;
        try {
          const sRes = await fetch('/api/games/crash/status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              roundId: data.roundId,
              autoCashout: autoTarget1,
              autoCashout2: autoTarget2,
            }),
          });
          const sData = await sRes.json();
          if (!sRes.ok) {
            stopPolling();
            return;
          }

          if (sData.slot1CashedOut && !slot1SettledRef.current) {
            await settleSingleSlot(
              1,
              'win',
              Number(sData.slot1CashedOut.multiplier),
              Number(sData.slot1CashedOut.payout)
            );
          }
          if (sData.slot2CashedOut && !slot2SettledRef.current) {
            await settleSingleSlot(
              2,
              'win',
              Number(sData.slot2CashedOut.multiplier),
              Number(sData.slot2CashedOut.payout)
            );
          }

          if (sData.status === 'flying') {
            setMultiplier(Number(sData.multiplier) || 1);
          } else if (sData.status === 'cashed_out') {
            stopPolling();
            setPhase('cashed_out');
            setCrashPoint(Number(sData.crashPoint));
            setHistory((prev) => [Number(sData.crashPoint), ...prev].slice(0, 14));
            setActiveRoundId(null);
            if (!slot1SettledRef.current) {
              await settleSingleSlot(
                1,
                'win',
                Number(sData.multiplier),
                Number(sData.payout),
                Number(sData.crashPoint)
              );
            }
          } else if (sData.status === 'crashed') {
            await handleFlightCrash(Number(sData.crashPoint));
          }
        } catch {
          // Transient retry
        }
      }, 90);
    } catch (err) {
      console.error(err);
      toast.error('রাউন্ড শুরু করা যায়নি');
      setPhase('idle');
      setSlot1State('idle');
      setSlot2State('idle');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCashoutSlot = async (slotNum: 1 | 2) => {
    if (!activeRoundId || phaseRef.current !== 'flying') return;
    if (slotNum === 1 && slot1SettledRef.current) return;
    if (slotNum === 2 && slot2SettledRef.current) return;
    setIsBusy(true);
    try {
      const res = await fetch('/api/games/crash/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId: activeRoundId, slot: slotNum }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.status === 'cashed_out') {
          await settleSingleSlot(
            slotNum,
            'win',
            Number(data.multiplier),
            Number(data.payout),
            Number(data.crashPoint)
          );
          if (data.allSettled) {
            stopPolling();
            setPhase('cashed_out');
            setCrashPoint(Number(data.crashPoint));
            setHistory((prev) => [Number(data.crashPoint), ...prev].slice(0, 14));
            setActiveRoundId(null);
          }
        } else if (data.status === 'crashed') {
          await handleFlightCrash(Number(data.crashPoint));
        }
      }
    } catch {
      toast.error('ক্যাশ আউট করতে সমস্যা হয়েছে');
    } finally {
      setIsBusy(false);
    }
  };

  const totalCombinedPayout = slot1Payout + slot2Payout;

  return (
    <div className="space-y-3.5">
      {/* Aviator Top Multiplier History Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        <span className="text-[11px] font-bold text-gray-400 shrink-0 mr-1 flex items-center gap-1">
          <TrendingUp size={13} className="text-[#FFCC00]" />
          Recent:
        </span>
        {history.map((h, i) => (
          <span
            key={i}
            className={`px-2.5 py-0.5 rounded text-xs font-black font-mono tabular-nums shrink-0 border ${
              h >= 10
                ? 'bg-pink-500/20 text-pink-300 border-pink-500/45'
                : h >= 2
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                : 'bg-sky-500/15 text-sky-300 border-sky-500/35'
            }`}
          >
            {h.toFixed(2)}x
          </span>
        ))}
      </div>

      {/* Main Flight Radar + Live Crowd Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className="lg:col-span-8 relative h-64 sm:h-80 rounded-2xl overflow-hidden border border-white/15 bg-[radial-gradient(circle_at_75%_25%,#3b0b1b_0%,#0c101b_62%,#05070c_100%)] shadow-[inset_0_0_50px_rgba(0,0,0,0.85)]">
          <canvas ref={canvasRef} className="w-full h-full block" />

          {/* Center Multiplier Telemetry */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
            {phase === 'idle' && (
              <div className="text-xs font-black uppercase tracking-[0.22em] text-amber-300 mb-1 flex items-center gap-1.5">
                <Plane size={14} />
                READY FOR TAKEOFF
              </div>
            )}
            {phase === 'crashed' && (
              <div className="text-sm sm:text-base font-black uppercase tracking-[0.22em] text-red-400 mb-1 animate-pulse">
                FLEW AWAY!
              </div>
            )}
            {phase === 'cashed_out' && totalCombinedPayout > 0 && (
              <div className="px-3.5 py-1 rounded-full bg-emerald-500/25 border border-emerald-400/50 text-emerald-300 text-xs sm:text-sm font-black mb-1.5">
                WIN <AnimatedWinCounter value={totalCombinedPayout} />
              </div>
            )}

            <div
              className={`text-5xl sm:text-7xl font-black font-mono tabular-nums tracking-tight drop-shadow-[0_6px_26px_rgba(0,0,0,0.92)] ${
                phase === 'crashed'
                  ? 'text-red-500'
                  : phase === 'cashed_out'
                  ? 'text-emerald-400'
                  : 'text-white'
              }`}
            >
              {multiplier.toFixed(2)}x
            </div>

            {crashPoint !== null && phase === 'cashed_out' && (
              <p className="text-xs text-gray-300 mt-1.5 font-semibold">
                Plane flew away at{' '}
                <span className="text-[#FFCC00] font-mono tabular-nums">
                  {crashPoint.toFixed(2)}x
                </span>
              </p>
            )}
          </div>

          {roundHash && (
            <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between text-[10px] text-gray-400 font-mono truncate">
              <span className="flex items-center gap-1 truncate">
                <ShieldCheck size={12} className="text-emerald-400 shrink-0" />
                Provably Fair · {roundHash.slice(0, 18)}...
              </span>
            </div>
          )}
        </div>

        {/* Live Players Table */}
        <div className="lg:col-span-4 bg-black/55 border border-white/10 rounded-2xl p-3 flex flex-col">
          <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2 text-xs">
            <span className="font-black text-white flex items-center gap-1.5">
              <Users size={13} className="text-[#FFCC00]" />
              Live Bets
            </span>
            <span className="text-[11px] text-gray-400 font-mono tabular-nums">
              {crowdBets.length + (bet2Enabled ? 2 : 1)} Bets
            </span>
          </div>

          <div className="space-y-1.5 flex-1 overflow-y-auto max-h-60 text-[11px]">
            <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-[#FFCC00]/15 border border-[#FFCC00]/40 font-bold">
              <span className="text-[#FFCC00]">YOU · Bet 1</span>
              <span className="font-mono tabular-nums text-white">৳{stake1}</span>
              <span className="font-mono tabular-nums text-emerald-300">
                {slot1State === 'cashed_out'
                  ? `+৳${slot1Payout.toFixed(0)} (${slot1CashMult.toFixed(2)}x)`
                  : slot1State === 'flying'
                  ? `${multiplier.toFixed(2)}x`
                  : slot1State === 'crashed'
                  ? 'LOST'
                  : 'READY'}
              </span>
            </div>

            {bet2Enabled && (
              <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 font-bold">
                <span className="text-amber-300">YOU · Bet 2</span>
                <span className="font-mono tabular-nums text-white">৳{stake2}</span>
                <span className="font-mono tabular-nums text-emerald-300">
                  {slot2State === 'cashed_out'
                    ? `+৳${slot2Payout.toFixed(0)} (${slot2CashMult.toFixed(2)}x)`
                    : slot2State === 'flying'
                    ? `${multiplier.toFixed(2)}x`
                    : slot2State === 'crashed'
                    ? 'LOST'
                    : 'READY'}
                </span>
              </div>
            )}

            {crowdBets.map((b) => {
              const cashed =
                phase !== 'idle' &&
                multiplier >= b.targetMult &&
                (phase === 'flying' || (crashPoint !== null && crashPoint >= b.targetMult));
              return (
                <div
                  key={b.player}
                  className={`flex items-center justify-between px-2 py-1 rounded-lg border ${
                    cashed
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                      : 'bg-white/[0.03] border-white/5 text-gray-300'
                  }`}
                >
                  <span className="truncate max-w-[85px]">{b.player}</span>
                  <span className="font-mono tabular-nums">৳{b.stake}</span>
                  <span className="font-mono tabular-nums font-bold">
                    {cashed
                      ? `৳${(b.stake * b.targetMult).toFixed(0)}`
                      : phase === 'crashed'
                      ? '--'
                      : `${b.targetMult.toFixed(2)}x`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Dual Aviator Bet Control Deck */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* BET PANEL 1 */}
        <div className="bg-[#12161f] border border-white/15 rounded-2xl p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-white">
              Bet Panel 1
            </span>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-gray-300 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={autoCash1Enabled}
                disabled={phase === 'flying'}
                onChange={(e) => setAutoCash1Enabled(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#FFCC00] rounded"
              />
              <span>Auto Cash Out</span>
              <input
                type="number"
                step="0.1"
                min="1.1"
                max="50"
                disabled={!autoCash1Enabled || phase === 'flying'}
                value={autoCash1Value}
                onChange={(e) => setAutoCash1Value(Math.max(1.1, Number(e.target.value) || 1.1))}
                className="w-14 bg-black/60 border border-white/15 rounded px-1.5 py-0.5 text-center text-[#FFCC00] font-black font-mono tabular-nums focus:outline-none disabled:opacity-40"
              />
              <span className="text-[#FFCC00] font-bold">x</span>
            </label>
          </div>

          <div className="grid grid-cols-12 gap-2.5 items-stretch">
            <div className="col-span-6 space-y-1.5">
              <div className="flex items-center bg-black/70 border border-white/15 rounded-xl overflow-hidden">
                <button
                  type="button"
                  disabled={phase === 'flying'}
                  onClick={() => {
                    gameSound.playClick();
                    setStake1((v) => Math.max(meta.minBet, v - 50));
                  }}
                  className="px-2.5 py-2 text-gray-300 hover:bg-white/10 font-black cursor-pointer disabled:opacity-40"
                >
                  -
                </button>
                <input
                  type="number"
                  min={meta.minBet}
                  max={meta.maxBet}
                  disabled={phase === 'flying'}
                  value={stake1}
                  onChange={(e) => setStake1(Math.max(meta.minBet, Number(e.target.value) || meta.minBet))}
                  className="w-full text-center bg-transparent text-white font-black font-mono tabular-nums text-sm focus:outline-none"
                />
                <button
                  type="button"
                  disabled={phase === 'flying'}
                  onClick={() => {
                    gameSound.playClick();
                    setStake1((v) => Math.min(meta.maxBet, v + 50));
                  }}
                  className="px-2.5 py-2 text-gray-300 hover:bg-white/10 font-black cursor-pointer disabled:opacity-40"
                >
                  +
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {[50, 100, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={phase === 'flying'}
                    onClick={() => {
                      gameSound.playChip();
                      setStake1(amt);
                    }}
                    className={`py-1 rounded-lg text-[10px] font-black font-mono border cursor-pointer disabled:opacity-40 ${
                      stake1 === amt
                        ? 'bg-[#FFCC00] text-black border-[#FFCC00]'
                        : 'bg-black/60 text-gray-300 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    {amt >= 1000 ? '1K' : amt}
                  </button>
                ))}
              </div>
            </div>

            <div className="col-span-6 flex">
              {phase === 'flying' && slot1State === 'flying' ? (
                <button
                  type="button"
                  onClick={() => handleCashoutSlot(1)}
                  disabled={isBusy}
                  className="w-full rounded-xl bg-gradient-to-b from-amber-300 via-[#FFCC00] to-amber-500 text-black font-black shadow-[0_0_22px_rgba(255,204,0,0.45)] active:scale-[0.98] flex flex-col items-center justify-center cursor-pointer"
                >
                  <span className="text-xs uppercase tracking-wider">CASH OUT</span>
                  <span className="text-base font-mono tabular-nums">
                    ৳{(stake1 * multiplier).toFixed(0)}
                  </span>
                </button>
              ) : slot1State === 'cashed_out' && phase === 'flying' ? (
                <div className="w-full rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 font-black text-xs flex flex-col items-center justify-center text-center px-2">
                  <span>CASHED OUT</span>
                  <span className="text-sm font-mono text-white">+৳{slot1Payout.toFixed(0)}</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleLaunch}
                  disabled={isBusy || phase === 'flying'}
                  className="w-full rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-700 hover:from-emerald-400 hover:to-emerald-600 text-white font-black shadow-[0_0_20px_rgba(16,185,129,0.35)] active:scale-[0.98] flex flex-col items-center justify-center cursor-pointer disabled:opacity-40"
                >
                  <span className="flex items-center gap-1 text-sm">
                    <Sparkles size={15} />
                    {phase === 'idle' ? 'BET & FLY' : 'FLY AGAIN'}
                  </span>
                  <span className="text-[11px] font-mono text-emerald-100">
                    Total: ৳{stake1 + (bet2Enabled ? stake2 : 0)}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* BET PANEL 2 */}
        <div
          className={`bg-[#12161f] border rounded-2xl p-3.5 space-y-3 transition ${
            bet2Enabled ? 'border-amber-400/35' : 'border-white/10 opacity-75'
          }`}
        >
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white cursor-pointer">
              <input
                type="checkbox"
                checked={bet2Enabled}
                disabled={phase === 'flying'}
                onChange={(e) => {
                  gameSound.playClick();
                  setBet2Enabled(e.target.checked);
                }}
                className="w-4 h-4 accent-emerald-500 rounded"
              />
              <span>2nd Bet Ticket</span>
            </label>

            <label className="inline-flex items-center gap-1.5 text-[11px] text-gray-300 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={autoCash2Enabled}
                disabled={!bet2Enabled || phase === 'flying'}
                onChange={(e) => setAutoCash2Enabled(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#FFCC00] rounded"
              />
              <span>Auto</span>
              <input
                type="number"
                step="0.1"
                min="1.1"
                max="50"
                disabled={!bet2Enabled || !autoCash2Enabled || phase === 'flying'}
                value={autoCash2Value}
                onChange={(e) => setAutoCash2Value(Math.max(1.1, Number(e.target.value) || 1.1))}
                className="w-14 bg-black/60 border border-white/15 rounded px-1.5 py-0.5 text-center text-[#FFCC00] font-black font-mono tabular-nums focus:outline-none disabled:opacity-40"
              />
              <span className="text-[#FFCC00] font-bold">x</span>
            </label>
          </div>

          <div className="grid grid-cols-12 gap-2.5 items-stretch">
            <div className="col-span-6 space-y-1.5">
              <div className="flex items-center bg-black/70 border border-white/15 rounded-xl overflow-hidden">
                <button
                  type="button"
                  disabled={!bet2Enabled || phase === 'flying'}
                  onClick={() => {
                    gameSound.playClick();
                    setStake2((v) => Math.max(meta.minBet, v - 50));
                  }}
                  className="px-2.5 py-2 text-gray-300 hover:bg-white/10 font-black cursor-pointer disabled:opacity-40"
                >
                  -
                </button>
                <input
                  type="number"
                  min={meta.minBet}
                  max={meta.maxBet}
                  disabled={!bet2Enabled || phase === 'flying'}
                  value={stake2}
                  onChange={(e) => setStake2(Math.max(meta.minBet, Number(e.target.value) || meta.minBet))}
                  className="w-full text-center bg-transparent text-white font-black font-mono tabular-nums text-sm focus:outline-none disabled:opacity-40"
                />
                <button
                  type="button"
                  disabled={!bet2Enabled || phase === 'flying'}
                  onClick={() => {
                    gameSound.playClick();
                    setStake2((v) => Math.min(meta.maxBet, v + 50));
                  }}
                  className="px-2.5 py-2 text-gray-300 hover:bg-white/10 font-black cursor-pointer disabled:opacity-40"
                >
                  +
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {[50, 100, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={!bet2Enabled || phase === 'flying'}
                    onClick={() => {
                      gameSound.playChip();
                      setStake2(amt);
                    }}
                    className={`py-1 rounded-lg text-[10px] font-black font-mono border cursor-pointer disabled:opacity-40 ${
                      stake2 === amt
                        ? 'bg-[#FFCC00] text-black border-[#FFCC00]'
                        : 'bg-black/60 text-gray-300 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    {amt >= 1000 ? '1K' : amt}
                  </button>
                ))}
              </div>
            </div>

            <div className="col-span-6 flex">
              {phase === 'flying' && bet2Enabled && slot2State === 'flying' ? (
                <button
                  type="button"
                  onClick={() => handleCashoutSlot(2)}
                  disabled={isBusy}
                  className="w-full rounded-xl bg-gradient-to-b from-amber-300 via-[#FFCC00] to-amber-500 text-black font-black shadow-[0_0_22px_rgba(255,204,0,0.45)] active:scale-[0.98] flex flex-col items-center justify-center cursor-pointer"
                >
                  <span className="text-xs uppercase tracking-wider">CASH OUT 2</span>
                  <span className="text-base font-mono tabular-nums">
                    ৳{(stake2 * multiplier).toFixed(0)}
                  </span>
                </button>
              ) : slot2State === 'cashed_out' ? (
                <div className="w-full rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 font-black text-xs flex flex-col items-center justify-center text-center px-2">
                  <span>BET 2 WON</span>
                  <span className="text-sm font-mono text-white">
                    +৳{slot2Payout.toFixed(0)} ({slot2CashMult.toFixed(2)}x)
                  </span>
                </div>
              ) : (
                <div className="w-full rounded-xl bg-black/50 border border-white/10 text-gray-400 font-bold text-xs flex flex-col items-center justify-center text-center px-2">
                  <span>{bet2Enabled ? 'ARMED FOR FLIGHT' : 'TICKET DISABLED'}</span>
                  {bet2Enabled && (
                    <span className="text-[11px] font-mono text-amber-300">৳{stake2}</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
