import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { HelpCircle, Repeat, Sparkles, Zap } from 'lucide-react';
import { AnimatedWinCounter, GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

const SYMBOL_THEME: Record<string, { label: string; bg: string }> = {
  WILD: { label: 'WILD', bg: 'from-amber-400 via-yellow-500 to-amber-700 text-black' },
  SCATTER: { label: 'BONUS', bg: 'from-rose-600 via-red-700 to-rose-950 text-white' },
  ACE: { label: 'ACE', bg: 'from-amber-900/80 via-stone-900 to-amber-950 text-amber-200' },
  KING: { label: 'KING', bg: 'from-purple-900/80 via-slate-900 to-indigo-950 text-purple-200' },
  QUEEN: { label: 'QUEEN', bg: 'from-pink-900/80 via-slate-900 to-rose-950 text-pink-200' },
  JACK: { label: 'JACK', bg: 'from-sky-900/80 via-slate-900 to-blue-950 text-sky-200' },
  GEM: { label: 'GEM', bg: 'from-cyan-900/80 via-slate-900 to-teal-950 text-cyan-200' },
  BELL: { label: 'BELL', bg: 'from-emerald-900/80 via-slate-900 to-green-950 text-emerald-200' },
  '777': { label: '777', bg: 'from-red-700 via-rose-800 to-amber-900 text-white' },
  BAR: { label: 'BAR', bg: 'from-amber-500 via-yellow-600 to-amber-800 text-black' },
  DIAMOND: { label: 'DIAMOND', bg: 'from-cyan-600 via-blue-800 to-indigo-950 text-white' },
  COIN: { label: 'COIN', bg: 'from-yellow-500 via-amber-600 to-amber-800 text-black' },
  CHERRY: { label: 'CHERRY', bg: 'from-rose-700 via-red-800 to-rose-950 text-white' },
  EMPTY: { label: '---', bg: 'from-zinc-800 to-zinc-950 text-zinc-500' },
};

const REEL_STRIP_5X3 = ['WILD', 'ACE', 'GEM', 'KING', 'BELL', 'SCATTER', 'QUEEN', 'JACK'];
const REEL_STRIP_3X1 = ['777', 'BAR', 'COIN', 'DIAMOND', 'CHERRY', '777', 'BAR', 'COIN'];

const PAYLINES_5X3: number[][] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
];

function SlotSymbolSvg({ sym }: { sym: string }) {
  switch (sym) {
    case 'WILD':
      return (
        <svg viewBox="0 0 48 48" className="w-8 h-8 sm:w-10 sm:h-10 drop-shadow">
          <polygon points="24,3 30,16 44,18 34,27 36,41 24,34 12,41 14,27 4,18 18,16" fill="#fef08a" stroke="#78350f" strokeWidth="2" />
          <text x="24" y="28" textAnchor="middle" fontSize="11" fontWeight="900" fill="#78350f">
            W
          </text>
        </svg>
      );
    case 'SCATTER':
      return (
        <svg viewBox="0 0 48 48" className="w-8 h-8 sm:w-10 sm:h-10 drop-shadow">
          <path d="M6 34L10 14L19 24L24 10L29 24L38 14L42 34H6Z" fill="#facc15" stroke="#fef08a" strokeWidth="1.8" />
          <rect x="8" y="34" width="32" height="6" rx="2" fill="#b45309" />
          <circle cx="24" cy="10" r="3" fill="#38bdf8" />
        </svg>
      );
    case 'ACE':
      return (
        <svg viewBox="0 0 48 48" className="w-8 h-8 sm:w-10 sm:h-10 drop-shadow">
          <circle cx="24" cy="24" r="19" fill="none" stroke="#facc15" strokeWidth="2" />
          <text x="24" y="31" textAnchor="middle" fontSize="24" fontWeight="900" fontFamily="Georgia, serif" fill="#fef08a">
            A
          </text>
        </svg>
      );
    case 'KING':
      return (
        <svg viewBox="0 0 48 48" className="w-8 h-8 sm:w-10 sm:h-10 drop-shadow">
          <path d="M12 15l5-7 7 5 7-5 5 7H12z" fill="#facc15" />
          <text x="24" y="38" textAnchor="middle" fontSize="22" fontWeight="900" fontFamily="Georgia, serif" fill="#e9d5ff">
            K
          </text>
        </svg>
      );
    case 'QUEEN':
      return (
        <svg viewBox="0 0 48 48" className="w-8 h-8 sm:w-10 sm:h-10 drop-shadow">
          <path d="M14 15c3-5 7-7 10-7s7 2 10 7H14z" fill="#f472b6" />
          <text x="24" y="38" textAnchor="middle" fontSize="22" fontWeight="900" fontFamily="Georgia, serif" fill="#fbcfe8">
            Q
          </text>
        </svg>
      );
    case 'JACK':
      return (
        <svg viewBox="0 0 48 48" className="w-8 h-8 sm:w-10 sm:h-10 drop-shadow">
          <path d="M12 10h24v16c0 9-12 14-12 14s-12-5-12-14V10z" fill="#0284c7" fillOpacity="0.45" stroke="#7dd3fc" strokeWidth="1.8" />
          <text x="24" y="31" textAnchor="middle" fontSize="20" fontWeight="900" fontFamily="Georgia, serif" fill="#e0f2fe">
            J
          </text>
        </svg>
      );
    case 'GEM':
    case 'DIAMOND':
      return (
        <svg viewBox="0 0 48 48" className="w-8 h-8 sm:w-10 sm:h-10 drop-shadow">
          <polygon points="14,10 34,10 43,20 24,41 5,20" fill="#22d3ee" stroke="#ecfeff" strokeWidth="1.8" />
          <polygon points="14,10 34,10 29,20 19,20" fill="#a5f3fc" />
          <polygon points="19,20 29,20 24,41" fill="#0891b2" />
        </svg>
      );
    case 'BELL':
      return (
        <svg viewBox="0 0 48 48" className="w-8 h-8 sm:w-10 sm:h-10 drop-shadow">
          <path d="M24 7c-7 0-12 6-12 14v8l-4 5h32l-4-5v-8c0-8-5-14-12-14z" fill="#fbbf24" stroke="#fef08a" strokeWidth="1.5" />
          <circle cx="24" cy="39" r="3.5" fill="#b45309" />
        </svg>
      );
    case '777':
      return (
        <svg viewBox="0 0 48 48" className="w-9 h-9 sm:w-11 sm:h-11 drop-shadow">
          <text x="24" y="33" textAnchor="middle" fontSize="20" fontWeight="900" fontStyle="italic" fill="#fef08a" stroke="#7f1d1d" strokeWidth="1.2">
            777
          </text>
        </svg>
      );
    case 'BAR':
      return (
        <svg viewBox="0 0 48 48" className="w-9 h-9 sm:w-11 sm:h-11 drop-shadow">
          <rect x="6" y="13" width="36" height="22" rx="4" fill="#18181b" stroke="#fef08a" strokeWidth="2" />
          <text x="24" y="29" textAnchor="middle" fontSize="13" fontWeight="900" fill="#fef08a">
            BAR
          </text>
        </svg>
      );
    case 'COIN':
      return (
        <svg viewBox="0 0 48 48" className="w-8 h-8 sm:w-10 sm:h-10 drop-shadow">
          <circle cx="24" cy="24" r="17" fill="#facc15" stroke="#78350f" strokeWidth="2.5" />
          <circle cx="24" cy="24" r="12" fill="none" stroke="#b45309" strokeWidth="1.5" strokeDasharray="3 2" />
          <text x="24" y="29" textAnchor="middle" fontSize="15" fontWeight="900" fill="#78350f">
            ৳
          </text>
        </svg>
      );
    case 'CHERRY':
      return (
        <svg viewBox="0 0 48 48" className="w-8 h-8 sm:w-10 sm:h-10 drop-shadow">
          <path d="M16 28 Q22 14 29 10 Q28 19 32 28" stroke="#84cc16" strokeWidth="2.5" fill="none" />
          <ellipse cx="32" cy="11" rx="6" ry="3" fill="#4d7c0f" transform="rotate(-18 32 11)" />
          <circle cx="15" cy="33" r="8" fill="#ef4444" stroke="#fecaca" strokeWidth="1.4" />
          <circle cx="33" cy="33" r="8" fill="#dc2626" stroke="#fecaca" strokeWidth="1.4" />
        </svg>
      );
    default:
      return <div className="w-8 h-1.5 rounded-full bg-zinc-600" />;
  }
}

const INITIAL_5X3: string[][] = [
  ['ACE', 'GEM', 'KING'],
  ['WILD', 'ACE', 'BELL'],
  ['SCATTER', 'QUEEN', 'ACE'],
  ['KING', 'WILD', 'GEM'],
  ['BELL', 'JACK', 'ACE'],
];

export default function SlotsGame({
  game,
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const isClassic3 = game.id === 'money-coming' || game.id === 'crazy777';
  const isSuperAce = game.id === 'super-ace';

  const [stake, setStake] = useState<number>(20);
  const [spinning, setSpinning] = useState(false);
  const [turboMode, setTurboMode] = useState(false);
  const [autoSpinsLeft, setAutoSpinsLeft] = useState(0);
  const [showPaytable, setShowPaytable] = useState(false);

  const [classicReels, setClassicReels] = useState<string[]>(['777', '777', '777']);
  const [classicColSpinning, setClassicColSpinning] = useState<boolean[]>([false, false, false, false]);
  const [bonusMult, setBonusMult] = useState<number>(2);

  const [grid, setGrid] = useState<string[][]>(INITIAL_5X3);
  const [colSpinning, setColSpinning] = useState<boolean[]>([false, false, false, false, false]);
  const [winningCells, setWinningCells] = useState<Set<string>>(new Set());
  const [winningLineIndices, setWinningLineIndices] = useState<number[]>([]);
  const [activeCombo, setActiveCombo] = useState<number>(1);
  const [lastWin, setLastWin] = useState<{ payout: number; mult: number } | null>(null);

  const autoRef = useRef(0);
  autoRef.current = autoSpinsLeft;
  const tickTimerRef = useRef<number | null>(null);

  const stopTicks = () => {
    if (tickTimerRef.current !== null) {
      window.clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopTicks();
  }, []);

  const executeSpin = async () => {
    if (spinning) return;
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`বেট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      setAutoSpinsLeft(0);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      setAutoSpinsLeft(0);
      return;
    }

    setSpinning(true);
    setWinningCells(new Set());
    setWinningLineIndices([]);
    setLastWin(null);
    setActiveCombo(1);
    gameSound.playSpin();

    if (isClassic3) {
      setClassicColSpinning([true, true, true, true]);
    } else {
      setColSpinning([true, true, true, true, true]);
    }

    stopTicks();
    tickTimerRef.current = window.setInterval(() => {
      gameSound.playReelTick();
    }, 95);

    const ok = await onPlaceWager(stake);
    if (!ok) {
      stopTicks();
      setSpinning(false);
      setColSpinning([false, false, false, false, false]);
      setClassicColSpinning([false, false, false, false]);
      setAutoSpinsLeft(0);
      toast.error('বেট শুরু করা যায়নি');
      return;
    }

    try {
      const res = await fetch('/api/games/slots/spin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameId: game.id, betAmount: stake }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Spin failed');

      const stepMs = turboMode ? 110 : 230;

      if (data.variant === 'classic3') {
        const finalReels: string[] = data.reels;
        for (let c = 0; c < 4; c++) {
          await new Promise((r) => window.setTimeout(r, c === 0 ? (turboMode ? 220 : 420) : stepMs));
          if (c < 3) {
            setClassicReels((prev) => {
              const copy = [...prev];
              copy[c] = finalReels[c];
              return copy;
            });
          } else {
            setBonusMult(data.bonusMult);
          }
          setClassicColSpinning((prev) => {
            const copy = [...prev];
            copy[c] = false;
            return copy;
          });
          gameSound.playReelStop(c);
        }
        stopTicks();
        setSpinning(false);

        const payout = Number(data.payout) || 0;
        const mult = Number(data.multiplier) || 0;
        setLastWin({ payout, mult });

        if (payout > 0) {
          if (mult >= 5) gameSound.playBigWin();
          else gameSound.playWin();
          toast.success(`WIN ৳${payout.toFixed(2)} (${mult}x)`);
        }

        await onSettleRound({
          betAmount: stake,
          payout,
          multiplier: mult,
          outcome: payout > 0 ? 'win' : 'loss',
          summary: `[${finalReels.join(' | ')}] x${data.bonusMult} Bonus`,
        });
      } else {
        const cascades = Array.isArray(data.cascades) ? data.cascades : [];
        if (cascades.length > 0) {
          const firstStep = cascades[0];
          // Staggered left-to-right column lock on initial spin
          for (let c = 0; c < 5; c++) {
            await new Promise((r) => window.setTimeout(r, c === 0 ? (turboMode ? 220 : 400) : stepMs));
            setGrid((prev) => {
              const copy = prev.map((col) => [...col]);
              copy[c] = firstStep.grid[c];
              return copy;
            });
            setColSpinning((prev) => {
              const copy = [...prev];
              copy[c] = false;
              return copy;
            });
            gameSound.playReelStop(c);
          }
          stopTicks();

          setWinningCells(new Set(firstStep.winningCells || []));
          setWinningLineIndices(
            (firstStep.winningLines || []).map((l: { lineIndex: number }) => l.lineIndex)
          );
          setActiveCombo(firstStep.comboMultiplier || 1);
          if ((firstStep.winningCells || []).length > 0) {
            gameSound.playGemFind(0);
          }

          // Subsequent Super Ace cascades
          for (let i = 1; i < cascades.length; i++) {
            await new Promise((r) => window.setTimeout(r, turboMode ? 320 : 620));
            const step = cascades[i];
            setGrid(step.grid);
            setWinningCells(new Set(step.winningCells || []));
            setWinningLineIndices(
              (step.winningLines || []).map((l: { lineIndex: number }) => l.lineIndex)
            );
            setActiveCombo(step.comboMultiplier || 1);
            gameSound.playReelStop(i);
            if ((step.winningCells || []).length > 0) {
              gameSound.playGemFind(i);
            }
          }
        } else {
          stopTicks();
          setColSpinning([false, false, false, false, false]);
        }

        setSpinning(false);
        const payout = Number(data.payout) || 0;
        const mult = Number(data.multiplier) || 0;
        setLastWin({ payout, mult });
        if (payout > 0) {
          if (mult >= 5) gameSound.playBigWin();
          else gameSound.playWin();
          toast.success(`WIN ৳${payout.toFixed(2)} (${mult}x)`);
        }

        await onSettleRound({
          betAmount: stake,
          payout,
          multiplier: mult,
          outcome: payout > 0 ? 'win' : 'loss',
          summary: `${cascades.length} Spin Step(s) · ${mult}x Total`,
        });
      }

      if (autoRef.current > 1) {
        setAutoSpinsLeft((n) => n - 1);
      } else {
        setAutoSpinsLeft(0);
      }
    } catch {
      stopTicks();
      setSpinning(false);
      setColSpinning([false, false, false, false, false]);
      setClassicColSpinning([false, false, false, false]);
      setAutoSpinsLeft(0);
      toast.error('স্লট স্পিন ব্যর্থ হয়েছে');
    }
  };

  useEffect(() => {
    if (autoSpinsLeft > 0 && !spinning) {
      const t = window.setTimeout(() => {
        void executeSpin();
      }, 450);
      return () => window.clearTimeout(t);
    }
  }, [autoSpinsLeft, spinning]);

  return (
    <div className="space-y-4">
      {/* Physical Casino Slot Cabinet */}
      <div className="bg-[radial-gradient(circle_at_top,#5c2704_0%,#1c1917_55%,#09090b_100%)] border-4 border-[#c8963e] rounded-2xl p-4 sm:p-6 space-y-4 shadow-[0_18px_45px_rgba(0,0,0,0.85),inset_0_0_32px_rgba(255,204,0,0.14)]">
        {/* Cabinet Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/20 pb-2.5">
          <div className="text-xs font-black text-[#FFCC00] flex items-center gap-1.5 tracking-wide uppercase">
            <Zap size={14} />
            <span>
              {isClassic3
                ? 'Classic 3-Reel + Bonus Multiplier Drum'
                : isSuperAce
                ? 'Super Ace · Cascading Multiplier Reels'
                : `${game.nameEn} · 9-Payline Casino Slot`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isSuperAce && (
              <div className="flex items-center gap-1">
                {[1, 2, 3, 5].map((c) => (
                  <span
                    key={c}
                    className={`px-2 py-0.5 rounded text-xs font-black font-mono tabular-nums border transition ${
                      activeCombo === c
                        ? 'bg-[#FFCC00] text-black border-[#FFCC00] scale-105 shadow-[0_0_12px_rgba(255,204,0,0.6)]'
                        : 'bg-black/60 text-gray-400 border-white/10'
                    }`}
                  >
                    {c}x
                  </span>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                gameSound.playClick();
                setShowPaytable((v) => !v);
              }}
              className="px-2.5 py-1 rounded-lg bg-black/50 hover:bg-black/80 border border-amber-400/30 text-[11px] font-bold text-amber-200 flex items-center gap-1 cursor-pointer"
            >
              <HelpCircle size={12} />
              <span>Paytable</span>
            </button>
          </div>
        </div>

        {/* Collapsible Paytable Drawer */}
        {showPaytable && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-black/75 border border-amber-500/30 text-[11px]">
            {[
              { sym: 'WILD', p: '5x: 50x | 4x: 15x | 3x: 5x' },
              { sym: 'SCATTER', p: '5x: 30x | 4x: 12x | 3x: 4x' },
              { sym: 'ACE', p: '5x: 20x | 4x: 8x | 3x: 3x' },
              { sym: 'KING', p: '5x: 14x | 4x: 6x | 3x: 2.2x' },
            ].map((item) => (
              <div key={item.sym} className="flex items-center gap-2 bg-white/5 rounded-lg p-1.5">
                <div className="scale-75 shrink-0">
                  <SlotSymbolSvg sym={item.sym} />
                </div>
                <div className="min-w-0">
                  <div className="font-black text-amber-300">{item.sym}</div>
                  <div className="text-[10px] text-gray-300 font-mono truncate">{item.p}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Reel Drum Viewport */}
        {isClassic3 ? (
          <div className="grid grid-cols-4 gap-2 sm:gap-3 bg-black/80 p-3 rounded-2xl border-2 border-amber-500/40 shadow-inner">
            {classicReels.map((sym, idx) => {
              const info = SYMBOL_THEME[sym] || SYMBOL_THEME.EMPTY;
              const isColSpin = classicColSpinning[idx];
              return (
                <div
                  key={idx}
                  className={`h-24 sm:h-32 rounded-xl bg-gradient-to-b ${info.bg} border-2 border-amber-300/60 shadow-[inset_0_10px_20px_rgba(0,0,0,0.6),inset_0_-10px_20px_rgba(0,0,0,0.6)] relative overflow-hidden`}
                >
                  {isColSpin ? (
                    <div className="animate-slot-strip flex flex-col items-center">
                      {REEL_STRIP_3X1.concat(REEL_STRIP_3X1).map((s, sIdx) => (
                        <div key={sIdx} className="h-24 sm:h-32 flex flex-col items-center justify-center opacity-80 blur-[0.6px]">
                          <SlotSymbolSvg sym={s} />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="animate-slot-stop h-full flex flex-col items-center justify-center">
                      <SlotSymbolSvg sym={sym} />
                      <span className="text-[10px] font-black mt-1 tracking-wider">{info.label}</span>
                    </div>
                  )}
                </div>
              );
            })}
            <div className="h-24 sm:h-32 rounded-xl bg-gradient-to-b from-amber-300 via-amber-500 to-amber-700 text-black border-2 border-white shadow-[inset_0_6px_14px_rgba(255,255,255,0.45)] flex flex-col items-center justify-center overflow-hidden">
              {classicColSpinning[3] ? (
                <div className="animate-slot-strip flex flex-col items-center font-black font-mono text-2xl">
                  {[2, 5, 10, 1, 3, 5, 2, 10, 2, 5, 10, 1].map((m, i) => (
                    <span key={i} className="h-24 sm:h-32 flex items-center">
                      x{m}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="animate-slot-stop flex flex-col items-center">
                  <span className="text-[10px] uppercase font-black tracking-wider">Bonus</span>
                  <span className="text-2xl sm:text-3xl font-black font-mono tabular-nums">
                    x{bonusMult}
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="relative grid grid-cols-5 gap-1.5 sm:gap-2.5 bg-black/85 p-2.5 sm:p-4 rounded-2xl border-2 border-amber-500/40 shadow-[inset_0_0_32px_rgba(0,0,0,0.95)]">
            {[0, 1, 2, 3, 4].map((colIdx) => {
              const isColSpin = colSpinning[colIdx];
              return (
                <div
                  key={colIdx}
                  className="h-[208px] sm:h-[260px] bg-black/45 p-1 rounded-xl border border-white/10 overflow-hidden relative"
                >
                  {isColSpin ? (
                    <div className="animate-slot-strip space-y-1.5 sm:space-y-2.5">
                      {REEL_STRIP_5X3.concat(REEL_STRIP_5X3).map((stripSym, sIdx) => {
                        const info = SYMBOL_THEME[stripSym] || SYMBOL_THEME.ACE;
                        return (
                          <div
                            key={sIdx}
                            className={`h-16 sm:h-20 rounded-xl bg-gradient-to-b ${info.bg} border border-white/10 flex flex-col items-center justify-center opacity-85 blur-[0.5px]`}
                          >
                            <SlotSymbolSvg sym={stripSym} />
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="animate-slot-stop space-y-1.5 sm:space-y-2.5">
                      {[0, 1, 2].map((rowIdx) => {
                        const sym = grid[colIdx]?.[rowIdx] || 'ACE';
                        const info = SYMBOL_THEME[sym] || SYMBOL_THEME.ACE;
                        const isWinCell = winningCells.has(`${colIdx}-${rowIdx}`);
                        return (
                          <div
                            key={`${colIdx}-${rowIdx}`}
                            className={`h-16 sm:h-20 rounded-xl bg-gradient-to-b ${info.bg} border flex flex-col items-center justify-center transition-all shadow-[inset_0_3px_10px_rgba(0,0,0,0.5)] ${
                              isWinCell
                                ? 'border-[#FFCC00] ring-2 ring-[#FFCC00] scale-[1.03] shadow-[0_0_20px_rgba(255,204,0,0.75)]'
                                : 'border-white/10'
                            }`}
                          >
                            <SlotSymbolSvg sym={sym} />
                            <span className="text-[9px] font-black mt-0.5 tracking-wider">
                              {info.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Glowing Payline SVG Connectors on Win */}
            {!spinning && winningLineIndices.length > 0 && (
              <svg
                viewBox="0 0 500 300"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-3 w-[calc(100%-1.5rem)] h-[calc(100%-1.5rem)] z-20"
              >
                {winningLineIndices.slice(0, 4).map((lineIdx, idx) => {
                  const pattern = PAYLINES_5X3[lineIdx];
                  if (!pattern) return null;
                  const pts = pattern
                    .map((rowIdx, cIdx) => `${cIdx * 100 + 50},${rowIdx * 100 + 50}`)
                    .join(' ');
                  return (
                    <polyline
                      key={idx}
                      points={pts}
                      fill="none"
                      stroke={idx % 2 === 0 ? '#FFCC00' : '#38bdf8'}
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity="0.78"
                    />
                  );
                })}
              </svg>
            )}
          </div>
        )}

        {/* Win Tally Bar */}
        <div className="h-9 flex items-center justify-center">
          {lastWin ? (
            lastWin.payout > 0 ? (
              <div className="px-4 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-sm sm:text-base font-black text-emerald-300 flex items-center gap-2">
                <span>{lastWin.mult >= 5 ? 'MEGA WIN' : 'PAYLINE WIN'}</span>
                <AnimatedWinCounter value={lastWin.payout} className="text-[#FFCC00]" />
                <span className="text-xs font-mono">({lastWin.mult}x)</span>
              </div>
            ) : (
              <div className="text-xs font-semibold text-gray-400">
                Spin Again — Good Luck!
              </div>
            )
          ) : (
            <div className="text-xs text-amber-200/75 font-semibold">
              {spinning ? 'Reels in motion...' : 'Match 3+ symbols across paylines to win'}
            </div>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-7">
          <QuickStakeBar stake={stake} onChange={setStake} min={meta.minBet} max={meta.maxBet} disabled={spinning || autoSpinsLeft > 0} />
        </div>
        <div className="md:col-span-5 flex flex-col sm:flex-row items-stretch gap-2">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => {
                gameSound.playClick();
                setTurboMode((v) => !v);
              }}
              className={`px-3 py-3 rounded-xl border text-xs font-black flex items-center gap-1 cursor-pointer transition ${
                turboMode
                  ? 'bg-amber-500/20 border-[#FFCC00] text-[#FFCC00]'
                  : 'bg-white/5 border-white/15 text-gray-300 hover:bg-white/10'
              }`}
            >
              <Zap size={14} />
              TURBO
            </button>
            <button
              type="button"
              onClick={() => {
                gameSound.playClick();
                if (autoSpinsLeft > 0) setAutoSpinsLeft(0);
                else setAutoSpinsLeft(10);
              }}
              className={`px-3 py-3 rounded-xl border text-xs font-black flex items-center gap-1 cursor-pointer transition ${
                autoSpinsLeft > 0
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  : 'bg-white/5 border-white/15 text-gray-300 hover:bg-white/10'
              }`}
            >
              <Repeat size={14} />
              {autoSpinsLeft > 0 ? `AUTO (${autoSpinsLeft})` : 'AUTO 10'}
            </button>
          </div>
          <button
            type="button"
            disabled={spinning}
            onClick={executeSpin}
            className="flex-1 py-3.5 px-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-base shadow-[0_0_25px_rgba(255,204,0,0.35)] hover:brightness-105 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles size={18} />
            <span>{spinning ? 'SPINNING...' : `SPIN (৳${stake})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
