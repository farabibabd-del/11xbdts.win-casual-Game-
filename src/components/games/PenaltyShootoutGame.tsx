import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Play, Trophy } from 'lucide-react';
import { GameComponentProps, QuickStakeBar, RoundResultData, RoundResultModal } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

type GoalZone = 'tl' | 'tc' | 'tr' | 'bl' | 'br';

const ZONES: Array<{ id: GoalZone; label: string; x: number; y: number }> = [
  { id: 'tl', label: 'টপ বাম', x: 20, y: 26 },
  { id: 'tc', label: 'টপ মাঝ', x: 50, y: 22 },
  { id: 'tr', label: 'টপ ডান', x: 80, y: 26 },
  { id: 'bl', label: 'লো বাম', x: 22, y: 74 },
  { id: 'br', label: 'লো ডান', x: 78, y: 74 },
];

export default function PenaltyShootoutGame({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState(50);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [kicks, setKicks] = useState<Array<'goal' | 'saved' | null>>([null, null, null, null, null]);
  const [kickIndex, setKickIndex] = useState(0);
  const [shooting, setShooting] = useState(false);
  const [ballPos, setBallPos] = useState<{ x: number; y: number; scale: number }>({ x: 50, y: 90, scale: 1 });
  const [keeperZone, setKeeperZone] = useState<GoalZone>('tc');
  const [bannerMsg, setBannerMsg] = useState('৫ শটের পেনাল্টি শুটআউট — গোল টার্গেট চাপুন!');
  const [resultModal, setResultModal] = useState<RoundResultData | null>(null);

  const settleShootout = async (finalKicks: Array<'goal' | 'saved' | null>) => {
    setPhase('ended');
    const goals = finalKicks.filter((k) => k === 'goal').length;
    const reqMult = goals >= 5 ? 2.8 : goals === 4 ? 2.0 : goals === 3 ? 1.4 : goals === 2 ? 0.5 : 0;
    const won = reqMult >= 1.0;

    let payout = 0;
    let mult = 0;
    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'penalty_shootout',
          stake,
          won,
          score: goals,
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
      summary: `${goals}/5 গোল দিয়েছেন। ${goals >= 3 ? 'চমৎকার স্ট্রাইক!' : 'অন্তত ৩ গোল করলে জয়!'}`,
      scoreLabel: `মোট গোল: ${goals} / 5`,
    });

    await onSettleRound({
      betAmount: stake,
      payout,
      multiplier: mult,
      outcome: won ? 'win' : 'loss',
      summary: `Penalty Shootout: ${goals}/5 Goals (${mult}x)`,
      skipArenaModal: true,
    });
  };

  const startRound = async () => {
    if (stake < meta.minBet || stake > availableBalance) {
      toast.error('ব্যালেন্স পর্যাপ্ত নয়');
      return;
    }
    const ok = await onPlaceWager(stake);
    if (!ok) return;
    gameSound.playChip();
    setKicks([null, null, null, null, null]);
    setKickIndex(0);
    setBallPos({ x: 50, y: 90, scale: 1 });
    setKeeperZone('tc');
    setResultModal(null);
    setPhase('playing');
    setBannerMsg('শট ১/৫ — গোলপোস্টের যেকোনো কর্নার বেছে নিন!');
  };

  const shootAt = (zone: GoalZone) => {
    if (phase !== 'playing' || shooting) return;
    setShooting(true);
    gameSound.playCarromStrike(0.95);

    const target = ZONES.find((z) => z.id === zone)!;
    const keeperChoices: GoalZone[] = ['tl', 'tc', 'tr', 'bl', 'br'];
    const aiDive = keeperChoices[Math.floor(Math.random() * keeperChoices.length)];
    const isSaved = aiDive === zone;

    setKeeperZone(aiDive);
    setBallPos({ x: target.x, y: target.y, scale: 0.52 });

    window.setTimeout(() => {
      const nextKicks = [...kicks];
      nextKicks[kickIndex] = isSaved ? 'saved' : 'goal';
      setKicks(nextKicks);

      if (isSaved) {
        gameSound.playExplosion();
        setBannerMsg('গোলরক্ষক সেভ করেছে!');
      } else {
        gameSound.playGemFind(kickIndex + 2);
        setBannerMsg('গোওওওল!! দুর্দান্ত শট!');
      }

      window.setTimeout(() => {
        setBallPos({ x: 50, y: 90, scale: 1 });
        setKeeperZone('tc');
        setShooting(false);
        if (kickIndex >= 4) {
          void settleShootout(nextKicks);
        } else {
          setKickIndex((k) => k + 1);
          setBannerMsg(`শট ${kickIndex + 2}/5 — টার্গেট চাপুন`);
        }
      }, 650);
    }, 450);
  };

  const keeperLeft =
    keeperZone === 'tl' || keeperZone === 'bl'
      ? '22%'
      : keeperZone === 'tr' || keeperZone === 'br'
      ? '78%'
      : '50%';
  const keeperTop = keeperZone === 'bl' || keeperZone === 'br' ? '66%' : '45%';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div className="lg:col-span-8 bg-[#0b1322] border border-white/10 rounded-2xl p-3 sm:p-5 space-y-3">
        {/* Shootout Pips */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {kicks.map((k, idx) => (
              <span
                key={idx}
                className={`w-7 h-7 rounded-full border flex items-center justify-center text-xs font-black ${
                  k === 'goal'
                    ? 'bg-emerald-500 border-emerald-300 text-black'
                    : k === 'saved'
                    ? 'bg-rose-500/80 border-rose-300 text-white'
                    : idx === kickIndex && phase === 'playing'
                    ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                    : 'bg-white/5 border-white/15 text-slate-500'
                }`}
              >
                {k === 'goal' ? '⚽' : k === 'saved' ? '✕' : idx + 1}
              </span>
            ))}
          </div>
          <span className="text-xs font-bold text-amber-300">{bannerMsg}</span>
        </div>

        {/* Stadium Goal Box */}
        <div className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden border border-white/15 bg-gradient-to-b from-slate-900 via-emerald-950 to-emerald-800 select-none">
          {/* Pitch lines */}
          <div className="absolute inset-x-0 bottom-0 h-[38%] bg-gradient-to-t from-emerald-700 to-emerald-800 border-t-2 border-white/40" />

          {/* Goal Frame & Net */}
          <div
            className="absolute left-[11%] right-[11%] top-[12%] bottom-[38%] border-t-[6px] border-x-[6px] border-white rounded-t-sm shadow-2xl"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, rgba(255,255,255,0.12) 0 1px, transparent 1px 16px), repeating-linear-gradient(90deg, rgba(255,255,255,0.12) 0 1px, transparent 1px 16px)',
            }}
          >
            {/* Clickable Goal Target Zones */}
            {ZONES.map((z) => (
              <button
                key={z.id}
                type="button"
                disabled={phase !== 'playing' || shooting}
                onClick={() => shootAt(z.id)}
                style={{ left: `${z.x}%`, top: `${z.y}%` }}
                className={`-translate-x-1/2 -translate-y-1/2 absolute w-11 h-11 sm:w-14 sm:h-14 rounded-full border-2 border-dashed flex items-center justify-center text-[10px] font-black transition ${
                  phase === 'playing' && !shooting
                    ? 'border-[#FFCC00] bg-[#FFCC00]/20 hover:bg-[#FFCC00]/45 hover:scale-110 text-white cursor-pointer'
                    : 'border-white/20 bg-white/5 text-white/40 cursor-default'
                }`}
              >
                🎯
              </button>
            ))}

            {/* Goalkeeper */}
            <div
              style={{ left: keeperLeft, top: keeperTop }}
              className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-300 pointer-events-none text-3xl sm:text-5xl drop-shadow-[0_6px_12px_rgba(0,0,0,0.8)]"
            >
              🧤
            </div>
          </div>

          {/* Football */}
          <div
            style={{
              left: `${ballPos.x}%`,
              top: `${ballPos.y}%`,
              transform: `translate(-50%, -50%) scale(${ballPos.scale})`,
            }}
            className="absolute transition-all duration-500 ease-out pointer-events-none text-3xl sm:text-4xl drop-shadow-[0_8px_12px_rgba(0,0,0,0.75)]"
          >
            ⚽
          </div>
        </div>
      </div>

      <div className="lg:col-span-4 bg-[#0b1322] border border-white/10 rounded-2xl p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Trophy size={16} className="text-[#FFCC00]" />
          <h3 className="text-sm font-black text-white">Penalty Shootout</h3>
        </div>
        <p className="text-xs text-slate-400">
          ৫ শটে ৩+ গোল করলে জয়: ৩ গোল = ১.৪x, ৪ গোল = ২.০x, ৫/৫ গোল = ২.৮x!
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
          {phase === 'playing' ? 'শুটআউট চলছে...' : 'শুটআউট শুরু করুন'}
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
