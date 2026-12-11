import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Repeat, Sparkles, Trash2 } from 'lucide-react';
import { AnimatedWinCounter, ChipStackBadge, GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

const SEGMENTS = [
  { key: '1', label: '1x', color: '#38bdf8', desc: 'Pays 1:1 + Stake' },
  { key: '2', label: '2x', color: '#facc15', desc: 'Pays 2:1 + Stake' },
  { key: '5', label: '5x', color: '#f472b6', desc: 'Pays 5:1 + Stake' },
  { key: '10', label: '10x', color: '#a855f7', desc: 'Pays 10:1 + Stake' },
  { key: 'coin_flip', label: 'Coin Flip', color: '#3b82f6', desc: 'Up to 20x Bonus' },
  { key: 'cash_hunt', label: 'Cash Hunt', color: '#10b981', desc: 'Up to 40x Bonus' },
  { key: 'crazy_bonus', label: 'Crazy Bonus', color: '#ef4444', desc: 'Up to 100x Bonus' },
] as const;

const STUDIO_SLICES = Array.from({ length: 28 }, (_, idx) => SEGMENTS[idx % SEGMENTS.length]);

export default function WheelShowGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [chip, setChip] = useState<number>(50);
  const [betMap, setBetMap] = useState<Record<string, number>>({});
  const [lastBetMap, setLastBetMap] = useState<Record<string, number>>({});
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [flapperTilt, setFlapperTilt] = useState(0);
  const [result, setResult] = useState<{
    segmentKey: string;
    segmentLabel: string;
    topSlotSegment: string;
    topSlotMult: number;
    topSlotApplied: number;
    finalSegmentMult: number;
    payout: number;
  } | null>(null);

  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const totalStake = Object.values(betMap).reduce<number>((s, v) => s + Number(v || 0), 0);

  const addBet = (segKey: string) => {
    if (spinning) return;
    gameSound.playChip();
    setBetMap((prev) => ({
      ...prev,
      [segKey]: (prev[segKey] || 0) + chip,
    }));
  };

  const handleSpin = async () => {
    const entries = Object.entries(betMap)
      .map(([segment, amt]) => [segment, Number(amt)] as const)
      .filter(([, amt]) => amt > 0);
    if (entries.length === 0 || spinning) {
      toast.error('কমপক্ষে একটি সেগমেন্টে বেট দিন');
      return;
    }
    if (totalStake < meta.minBet || totalStake > meta.maxBet) {
      toast.error(`মোট বেট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < totalStake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }

    setLastBetMap(betMap);
    setSpinning(true);
    setResult(null);
    gameSound.playSpin();

    const ok = await onPlaceWager(totalStake);
    if (!ok) {
      setSpinning(false);
      toast.error('বেট প্রক্রিয়া করা যায়নি');
      return;
    }

    try {
      const res = await fetch('/api/games/wheel/spin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bets: entries.map(([segment, amount]) => ({ segment, amount })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Wheel error');

      const targetKey = data.segmentKey || SEGMENTS[Number(data.segmentIndex) || 0]?.key || '1';
      const matchingIndices = STUDIO_SLICES.map((s, idx) => (s.key === targetKey ? idx : -1)).filter(
        (idx) => idx >= 0
      );
      const visualIdx =
        matchingIndices[Math.floor(Math.random() * matchingIndices.length)] ?? 0;

      const sliceAngle = 360 / STUDIO_SLICES.length;
      const startRot = rotation;
      const currentMod = ((startRot % 360) + 360) % 360;
      const targetSub = (360 - (visualIdx * sliceAngle + sliceAngle / 2)) % 360;
      const delta = (targetSub - currentMod + 360) % 360;
      const targetAngle = startRot + 1800 + delta;

      const duration = 2600;
      const startTime = performance.now();
      let lastPegCrossed = Math.floor(startRot / sliceAngle);

      const animate = (now: number) => {
        const t = Math.min(1, (now - startTime) / duration);
        const ease = 1 - Math.pow(1 - t, 3.2);
        const curRot = startRot + (targetAngle - startRot) * ease;
        setRotation(curRot);

        const curPeg = Math.floor(curRot / sliceAngle);
        if (curPeg !== lastPegCrossed) {
          lastPegCrossed = curPeg;
          gameSound.playRouletteTick(1.1 - t * 0.35);
          setFlapperTilt(-26);
          window.setTimeout(() => setFlapperTilt(0), 55);
        }

        if (t < 1) {
          rafRef.current = requestAnimationFrame(animate);
        } else {
          setSpinning(false);
          setFlapperTilt(0);
          setResult(data);
          const payout = Number(data.payout) || 0;
          if (payout > 0) {
            if (payout >= totalStake * 5) gameSound.playBigWin();
            else gameSound.playWin();
            toast.success(`${data.segmentLabel} হিট! জয় ৳${payout.toFixed(2)}`);
          } else {
            gameSound.playLoss();
          }

          void onSettleRound({
            betAmount: totalStake,
            payout,
            multiplier: Number(data.multiplier) || 0,
            outcome: payout > 0 ? 'win' : 'loss',
            summary: `Landed ${data.segmentLabel} (${data.finalSegmentMult}x)`,
          });
        }
      };

      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(animate);
    } catch {
      setSpinning(false);
      toast.error('হুইল স্পিন করতে সমস্যা হয়েছে');
    }
  };

  const isBonusHit =
    result && ['coin_flip', 'cash_hunt', 'crazy_bonus'].includes(result.segmentKey);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center bg-[radial-gradient(circle_at_top,#4c1d95_0%,#1e1b4b_55%,#09090b_100%)] border-2 border-amber-400/35 rounded-2xl p-4 sm:p-6 shadow-2xl">
        {/* Studio Wheel + Top Slot Marquee */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center space-y-3">
          {/* 2-Reel Top Slot Digital Marquee */}
          <div className="w-full max-w-[270px] bg-black/80 border-2 border-[#FFCC00]/65 rounded-xl px-3.5 py-2 flex items-center justify-between shadow-[0_0_24px_rgba(255,204,0,0.22)]">
            <div className="text-left">
              <div className="text-[9px] uppercase tracking-widest text-amber-300 font-black">
                Top Slot Target
              </div>
              <div className="text-xs font-black text-white uppercase">
                {spinning
                  ? 'ROLLING...'
                  : result
                  ? result.topSlotSegment.replace('_', ' ')
                  : 'ANY BONUS'}
              </div>
            </div>
            <div className="h-7 w-px bg-white/15" />
            <div className="text-right">
              <div className="text-[9px] uppercase tracking-widest text-amber-300 font-black">
                Boost
              </div>
              <div className="text-sm font-black font-mono tabular-nums text-[#FFCC00]">
                {spinning ? '••x' : result ? `${result.topSlotMult}x` : '50x'}
              </div>
            </div>
          </div>

          <div className="relative flex flex-col items-center">
            {/* Pivoting Leather Flapper Pointer */}
            <div
              className="relative z-20 -mb-3 origin-top transition-transform duration-75"
              style={{ transform: `rotate(${flapperTilt}deg)` }}
            >
              <svg viewBox="0 0 28 34" className="w-7 h-8 drop-shadow-[0_4px_6px_rgba(0,0,0,0.85)]">
                <path d="M4 2h20l-10 30z" fill="#dc2626" stroke="#FFCC00" strokeWidth="2.2" />
                <circle cx="14" cy="8" r="3" fill="#FFCC00" />
              </svg>
            </div>

            <div
              className="w-56 h-56 sm:w-64 sm:h-64 rounded-full border-4 border-[#FFCC00] shadow-[0_0_48px_rgba(168,85,247,0.55)]"
              style={{ transform: `rotate(${rotation}deg)` }}
            >
              <svg viewBox="0 0 220 220" className="w-full h-full">
                <circle cx="110" cy="110" r="108" fill="#18181b" stroke="#facc15" strokeWidth="2" />
                {STUDIO_SLICES.map((seg, i) => {
                  const slice = 360 / STUDIO_SLICES.length;
                  const start = i * slice - 90;
                  const end = (i + 1) * slice - 90;
                  const x1 = 110 + 100 * Math.cos((start * Math.PI) / 180);
                  const y1 = 110 + 100 * Math.sin((start * Math.PI) / 180);
                  const x2 = 110 + 100 * Math.cos((end * Math.PI) / 180);
                  const y2 = 110 + 100 * Math.sin((end * Math.PI) / 180);
                  const mid = ((start + end) / 2) * (Math.PI / 180);
                  const tx = 110 + 74 * Math.cos(mid);
                  const ty = 110 + 74 * Math.sin(mid);
                  const pegX = 110 + 102 * Math.cos((start * Math.PI) / 180);
                  const pegY = 110 + 102 * Math.sin((start * Math.PI) / 180);
                  const shortLbl =
                    seg.key === 'coin_flip'
                      ? 'COIN'
                      : seg.key === 'cash_hunt'
                      ? 'CASH'
                      : seg.key === 'crazy_bonus'
                      ? 'BONUS'
                      : seg.label;
                  return (
                    <g key={i}>
                      <path
                        d={`M 110 110 L ${x1} ${y1} A 100 100 0 0 1 ${x2} ${y2} Z`}
                        fill={seg.color}
                        stroke="#09090b"
                        strokeWidth="1.2"
                      />
                      <circle cx={pegX} cy={pegY} r="2.2" fill="#fef08a" stroke="#78350f" strokeWidth="0.6" />
                      <text
                        x={tx}
                        y={ty}
                        fill="#09090b"
                        fontSize="6.5"
                        fontWeight="900"
                        textAnchor="middle"
                        dominantBaseline="central"
                        transform={`rotate(${(start + end) / 2 + 90} ${tx} ${ty})`}
                      >
                        {shortLbl}
                      </text>
                    </g>
                  );
                })}
                <circle cx="110" cy="110" r="28" fill="#09090b" stroke="#FFCC00" strokeWidth="3" />
                <text
                  x="110"
                  y="110"
                  fill="#FFCC00"
                  fontSize="10"
                  fontWeight="900"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  STUDIO
                </text>
              </svg>
            </div>
          </div>

          {result && (
            <div
              className={`rounded-xl px-4 py-2 text-center border ${
                isBonusHit
                  ? 'bg-gradient-to-r from-amber-500/25 via-rose-500/25 to-purple-500/25 border-[#FFCC00]'
                  : 'bg-black/65 border-[#FFCC00]/45'
              }`}
            >
              <div className="text-sm font-black text-[#FFCC00] font-mono tabular-nums">
                {result.segmentLabel} · {result.finalSegmentMult}x
                {result.payout > 0 && (
                  <span className="ml-2 text-emerald-300">
                    +<AnimatedWinCounter value={result.payout} />
                  </span>
                )}
              </div>
              <div className="text-[11px] text-gray-200">
                Top Slot: {result.topSlotSegment.toUpperCase()} {result.topSlotMult}x
                {result.topSlotApplied > 1 ? ' · BOOST ACTIVE!' : ''}
              </div>
            </div>
          )}
        </div>

        {/* Studio Betting Board with Chip Stacks */}
        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {SEGMENTS.map((seg) => {
            const amt = betMap[seg.key] || 0;
            const isWinSeg = result && result.segmentKey === seg.key && !spinning;
            return (
              <button
                key={seg.key}
                type="button"
                disabled={spinning}
                onClick={() => addBet(seg.key)}
                className={`p-3.5 rounded-xl border text-left transition cursor-pointer relative overflow-hidden ${
                  isWinSeg
                    ? 'bg-amber-500/20 border-[#FFCC00] ring-2 ring-[#FFCC00]'
                    : 'bg-black/60 border-white/15 hover:border-[#FFCC00]'
                }`}
              >
                <div
                  className="w-2.5 h-full absolute left-0 top-0 bottom-0"
                  style={{ backgroundColor: seg.color }}
                />
                <div className="pl-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-black text-white text-sm">{seg.label}</div>
                    <div className="text-[11px] text-gray-400">{seg.desc}</div>
                  </div>
                  {amt > 0 && <ChipStackBadge amount={amt} size="sm" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-7">
          <QuickStakeBar stake={chip} onChange={setChip} min={10} max={5000} disabled={spinning} />
        </div>
        <div className="md:col-span-5 flex items-center gap-2">
          <button
            type="button"
            disabled={spinning || Object.keys(lastBetMap).length === 0}
            onClick={() => {
              gameSound.playChip();
              setBetMap(lastBetMap);
            }}
            className="px-3 py-3.5 rounded-xl bg-white/10 text-gray-200 text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <Repeat size={14} /> Rebet
          </button>
          <button
            type="button"
            disabled={spinning || totalStake === 0}
            onClick={() => {
              gameSound.playClick();
              setBetMap({});
            }}
            className="px-3 py-3.5 rounded-xl bg-white/10 text-gray-200 text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <Trash2 size={14} /> Clear
          </button>
          <button
            type="button"
            disabled={spinning || totalStake === 0}
            onClick={handleSpin}
            className="flex-1 py-3.5 px-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-sm sm:text-base shadow-lg hover:brightness-105 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles size={17} />
            <span>{spinning ? 'SPINNING...' : `SPIN WHEEL (৳${totalStake})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
