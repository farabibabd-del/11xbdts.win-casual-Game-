import React from 'react';
import { ManagedGame } from '../../types';
import { GameCatalogMeta } from '../../data/gameCatalog';

export interface RoundResultData {
  outcome: 'win' | 'loss' | 'push';
  betAmount: number;
  payout: number;
  multiplier: number;
  summary: string;
  scoreLabel?: string;
}

export interface GameComponentProps {
  game: ManagedGame;
  meta: GameCatalogMeta;
  mode: 'real' | 'demo';
  availableBalance: number;
  onPlaceWager: (betAmount: number) => Promise<boolean>;
  onSettleRound: (params: {
    betAmount: number;
    payout: number;
    multiplier: number;
    outcome: 'win' | 'loss' | 'push';
    summary: string;
    skipArenaModal?: boolean;
  }) => Promise<void>;
}

export interface PlayingCardData {
  rank: string;
  suit: 'spades' | 'hearts' | 'diamonds' | 'clubs';
  label: string;
}

const CHIP_STYLES: Record<
  number,
  { rim: string; center: string; text: string; label: string }
> = {
  10: { rim: '#dc2626', center: '#991b1b', text: '#ffffff', label: '10' },
  50: { rim: '#2563eb', center: '#1e3a8a', text: '#ffffff', label: '50' },
  100: { rim: '#059669', center: '#065f46', text: '#ffffff', label: '100' },
  500: { rim: '#334155', center: '#0f172a', text: '#facc15', label: '500' },
  1000: { rim: '#9333ea', center: '#581c87', text: '#ffffff', label: '1K' },
  5000: { rim: '#f59e0b', center: '#78350f', text: '#fef08a', label: '5K' },
};

export const QuickStakeBar: React.FC<{
  stake: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
}> = ({ stake, onChange, min = 10, max = 50000, disabled }) => {
  const presets = [10, 50, 100, 500, 1000, 5000];
  const clamp = (n: number) => Math.max(min, Math.min(max, Math.round(n)));

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#FFCC00] font-black text-sm">
            ৳
          </span>
          <input
            type="number"
            min={min}
            max={max}
            disabled={disabled}
            value={stake}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) onChange(Math.max(0, v));
            }}
            onBlur={() => onChange(clamp(stake || min))}
            className="w-full pl-7 pr-3 py-2.5 rounded-xl bg-black/70 border border-white/15 text-white font-black font-mono tabular-nums text-sm sm:text-base focus:outline-none focus:border-[#FFCC00] disabled:opacity-50"
          />
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange(clamp(stake / 2))}
          className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black text-gray-100 border border-white/15 disabled:opacity-40 cursor-pointer transition"
        >
          ½
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange(clamp(stake * 2))}
          className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black text-gray-100 border border-white/15 disabled:opacity-40 cursor-pointer transition"
        >
          2x
        </button>
      </div>

      {/* Realistic Clay Casino Chip Rack */}
      <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
        {presets.map((amt) => {
          const st = CHIP_STYLES[amt] || CHIP_STYLES[100];
          const active = stake === amt;
          return (
            <button
              key={amt}
              type="button"
              disabled={disabled}
              onClick={() => onChange(amt)}
              className={`group relative flex flex-col items-center justify-center py-1 rounded-xl transition cursor-pointer disabled:opacity-40 ${
                active
                  ? 'bg-[#FFCC00]/15 ring-1 ring-[#FFCC00] -translate-y-0.5'
                  : 'hover:bg-white/5'
              }`}
            >
              <svg viewBox="0 0 48 48" className="w-9 h-9 sm:w-10 sm:h-10 drop-shadow-[0_3px_6px_rgba(0,0,0,0.65)]">
                <circle cx="24" cy="24" r="22" fill={st.rim} stroke="#0f172a" strokeWidth="1.5" />
                <circle
                  cx="24"
                  cy="24"
                  r="19"
                  fill="none"
                  stroke="#f8fafc"
                  strokeWidth="3.2"
                  strokeDasharray="4.8 5.2"
                  strokeOpacity="0.9"
                />
                <circle cx="24" cy="24" r="14.5" fill={st.center} stroke="#facc15" strokeWidth="0.9" strokeOpacity="0.7" />
                <text
                  x="24"
                  y="24.5"
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="9.5"
                  fontWeight="900"
                  fontFamily="ui-monospace, monospace"
                  fill={st.text}
                >
                  {st.label}
                </text>
              </svg>
            </button>
          );
        })}
      </div>
    </div>
  );
};

function SuitSvg({
  suit,
  className = 'w-4 h-4',
}: {
  suit: PlayingCardData['suit'];
  className?: string;
}) {
  if (suit === 'hearts') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="#dc2626">
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>
    );
  }
  if (suit === 'diamonds') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="#dc2626">
        <path d="M12 2L20.5 12L12 22L3.5 12L12 2Z" />
      </svg>
    );
  }
  if (suit === 'clubs') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="#0f172a">
        <circle cx="12" cy="7.2" r="4.2" />
        <circle cx="7.4" cy="13.2" r="4.2" />
        <circle cx="16.6" cy="13.2" r="4.2" />
        <path d="M10.5 14.5L9 21h6l-1.5-6.5z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="#0f172a">
      <path d="M12 2C9 6.5 3.5 10.2 3.5 14.5c0 2.6 2 4.4 4.3 4.4 1.3 0 2.4-.6 3.1-1.5-.2 1.6-.8 3-1.9 4.6h6c-1.1-1.6-1.7-3-1.9-4.6.7.9 1.8 1.5 3.1 1.5 2.3 0 4.3-1.8 4.3-4.4C20.5 10.2 15 6.5 12 2z" />
    </svg>
  );
}

function CourtCardCrest({
  rank,
  suit,
}: {
  rank: string;
  suit: PlayingCardData['suit'];
}) {
  const isRed = suit === 'hearts' || suit === 'diamonds';
  const accent = isRed ? '#b91c1c' : '#1e293b';
  const gold = '#d97706';

  return (
    <svg viewBox="0 0 48 56" className="w-9 h-11 sm:w-11 sm:h-14 drop-shadow-sm">
      <rect x="2" y="2" width="44" height="52" rx="4" fill="#fefcf7" stroke={gold} strokeWidth="1.2" strokeOpacity="0.65" />
      {rank === 'K' && (
        <>
          <path d="M10 22l4-10 10 6 10-6 4 10H10z" fill={gold} stroke="#78350f" strokeWidth="1" />
          <circle cx="24" cy="10" r="2" fill={accent} />
          <circle cx="14" cy="11" r="1.6" fill={accent} />
          <circle cx="34" cy="11" r="1.6" fill={accent} />
          <rect x="13" y="25" width="22" height="19" rx="6" fill={accent} fillOpacity="0.14" stroke={accent} strokeWidth="1.3" />
          <text x="24" y="38.5" textAnchor="middle" fontSize="14" fontWeight="900" fill={accent} fontFamily="Georgia, serif">
            K
          </text>
        </>
      )}
      {rank === 'Q' && (
        <>
          <path d="M12 22c2-7 6-10 12-10s10 3 12 10H12z" fill="#f59e0b" stroke="#92400e" strokeWidth="1" />
          <circle cx="24" cy="11" r="2.2" fill={accent} />
          <rect x="13" y="25" width="22" height="19" rx="10" fill={accent} fillOpacity="0.14" stroke={accent} strokeWidth="1.3" />
          <text x="24" y="38.5" textAnchor="middle" fontSize="14" fontWeight="900" fill={accent} fontFamily="Georgia, serif">
            Q
          </text>
        </>
      )}
      {rank === 'J' && (
        <>
          <path d="M14 14h20l-2 8H16l-2-8z" fill={accent} fillOpacity="0.85" stroke={gold} strokeWidth="1.1" />
          <path d="M13 26h22v10c0 6-11 10-11 10s-11-4-11-10V26z" fill={gold} fillOpacity="0.18" stroke={accent} strokeWidth="1.3" />
          <text x="24" y="38" textAnchor="middle" fontSize="14" fontWeight="900" fill={accent} fontFamily="Georgia, serif">
            J
          </text>
        </>
      )}
    </svg>
  );
}

export const PlayingCardView: React.FC<{
  card?: PlayingCardData | null;
  hidden?: boolean;
  small?: boolean;
  highlight?: boolean;
  dealDelayMs?: number;
}> = ({ card, hidden, small, highlight, dealDelayMs = 0 }) => {
  const sizeCls = small
    ? 'w-12 h-[68px] text-[11px]'
    : 'w-[68px] h-[98px] sm:w-[82px] sm:h-[118px] text-xs sm:text-sm';

  const delayStyle = dealDelayMs > 0 ? { animationDelay: `${dealDelayMs}ms` } : undefined;

  if (hidden || !card) {
    return (
      <div
        style={delayStyle}
        className={`${sizeCls} animate-card-deal rounded-xl border-2 border-[#f8fafc]/85 bg-[#0b192e] p-1 shadow-[0_8px_18px_rgba(0,0,0,0.6)] flex items-center justify-center shrink-0 relative overflow-hidden`}
      >
        <div
          className="w-full h-full rounded-lg border border-amber-400/70 flex items-center justify-center relative"
          style={{
            backgroundImage:
              'repeating-linear-gradient(45deg, rgba(212,160,44,0.16) 0px, rgba(212,160,44,0.16) 2px, transparent 2px, transparent 7px), repeating-linear-gradient(-45deg, rgba(212,160,44,0.16) 0px, rgba(212,160,44,0.16) 2px, transparent 2px, transparent 7px)',
          }}
        >
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-amber-400/80 bg-[#091220] flex items-center justify-center text-[9px] font-black tracking-tighter text-amber-300 shadow-inner">
            11X
          </div>
        </div>
      </div>
    );
  }

  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const isCourt = card.rank === 'K' || card.rank === 'Q' || card.rank === 'J';
  const isAce = card.rank === 'A';

  return (
    <div
      style={delayStyle}
      className={`${sizeCls} animate-card-deal rounded-xl bg-gradient-to-br from-[#ffffff] via-[#fcfaf5] to-[#eee7da] border-2 ${
        highlight
          ? 'border-[#FFCC00] ring-2 ring-[#FFCC00]/75 shadow-[0_0_24px_rgba(255,204,0,0.45)]'
          : 'border-[#d6d3cb] shadow-[0_10px_22px_rgba(0,0,0,0.55)]'
      } relative flex flex-col justify-between p-1.5 sm:p-2 select-none shrink-0`}
    >
      {/* Subtle inner hairline frame */}
      <div className="pointer-events-none absolute inset-1 rounded-lg border border-slate-300/50" />

      {/* Top-Left Index */}
      <div
        className={`relative z-10 font-black leading-none flex flex-col items-center self-start ${
          isRed ? 'text-red-600' : 'text-slate-900'
        }`}
      >
        <span className="tracking-tighter">{card.rank}</span>
        <SuitSvg suit={card.suit} className={small ? 'w-2.5 h-2.5 mt-0.5' : 'w-3 h-3 mt-0.5'} />
      </div>

      {/* Center Artwork */}
      <div className="relative z-10 self-center flex items-center justify-center">
        {isCourt && !small ? (
          <CourtCardCrest rank={card.rank} suit={card.suit} />
        ) : isAce && !small ? (
          <div className="relative flex items-center justify-center">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border border-amber-500/40 flex items-center justify-center bg-amber-50/40">
              <SuitSvg suit={card.suit} className="w-7 h-7 sm:w-8 sm:h-8 drop-shadow-sm" />
            </div>
          </div>
        ) : (
          <SuitSvg
            suit={card.suit}
            className={small ? 'w-5 h-5' : 'w-7 h-7 sm:w-8 sm:h-8'}
          />
        )}
      </div>

      {/* Bottom-Right Mirrored Index */}
      <div
        className={`relative z-10 font-black leading-none flex flex-col items-center self-end rotate-180 ${
          isRed ? 'text-red-600' : 'text-slate-900'
        }`}
      >
        <span className="tracking-tighter">{card.rank}</span>
        <SuitSvg suit={card.suit} className={small ? 'w-2.5 h-2.5 mt-0.5' : 'w-3 h-3 mt-0.5'} />
      </div>
    </div>
  );
};

export const DiceFace: React.FC<{
  value: number;
  size?: 'sm' | 'md' | 'lg';
  rolling?: boolean;
}> = ({ value, size = 'md', rolling = false }) => {
  const pipsMap: Record<number, number[]> = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  const active = new Set(pipsMap[value] || [4]);
  const boxCls =
    size === 'lg'
      ? 'w-16 h-16 p-2.5 rounded-2xl'
      : size === 'sm'
      ? 'w-10 h-10 p-1.5 rounded-lg'
      : 'w-14 h-14 p-2 rounded-xl';

  return (
    <div
      className={`${boxCls} ${
        rolling ? 'animate-dice-tumble' : ''
      } relative bg-[radial-gradient(circle_at_30%_25%,#ffffff_0%,#f1f5f9_55%,#cbd5e1_100%)] border-2 border-slate-300 shadow-[0_8px_18px_rgba(0,0,0,0.6),inset_0_2px_3px_rgba(255,255,255,0.9),inset_0_-3px_5px_rgba(15,23,42,0.18)] grid grid-cols-3 grid-rows-3 gap-0.5`}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className="flex items-center justify-center">
          {active.has(i) && (
            <span
              className={`rounded-full shadow-[inset_0_1px_2px_rgba(0,0,0,0.65)] ${
                value === 1 || value === 4 ? 'bg-red-600' : 'bg-slate-900'
              } ${size === 'sm' ? 'w-1.5 h-1.5' : value === 1 && size === 'lg' ? 'w-3.5 h-3.5' : 'w-2.5 h-2.5'}`}
            />
          )}
        </div>
      ))}
    </div>
  );
};

export const ChipStackBadge: React.FC<{
  amount: number;
  size?: 'sm' | 'md';
}> = ({ amount, size = 'md' }) => {
  if (!amount || amount <= 0) return null;
  const st =
    amount >= 5000
      ? CHIP_STYLES[5000]
      : amount >= 1000
      ? CHIP_STYLES[1000]
      : amount >= 500
      ? CHIP_STYLES[500]
      : amount >= 100
      ? CHIP_STYLES[100]
      : amount >= 50
      ? CHIP_STYLES[50]
      : CHIP_STYLES[10];

  const compact =
    amount >= 1000
      ? `${(amount / 1000).toFixed(amount % 1000 === 0 ? 0 : 1)}K`
      : String(Math.round(amount));

  const dim = size === 'sm' ? 'w-6 h-6 text-[7.5px]' : 'w-8 h-8 text-[9px]';

  return (
    <div className="animate-chip-drop relative inline-flex items-center justify-center pointer-events-none select-none">
      <div
        className={`${dim} rounded-full border-2 border-dashed border-white/90 shadow-[0_4px_10px_rgba(0,0,0,0.75)] flex items-center justify-center font-black font-mono tabular-nums`}
        style={{ backgroundColor: st.center, boxShadow: `inset 0 0 0 2px ${st.rim}, 0 3px 8px rgba(0,0,0,0.75)` }}
      >
        <span style={{ color: st.text }}>{compact}</span>
      </div>
    </div>
  );
};

export const AnimatedWinCounter: React.FC<{
  value: number;
  prefix?: string;
  className?: string;
}> = ({ value, prefix = '৳', className = '' }) => {
  const [display, setDisplay] = React.useState(0);

  React.useEffect(() => {
    if (value <= 0) {
      setDisplay(0);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const duration = Math.min(900, Math.max(320, value * 0.4));
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(value * eased));
      if (p < 1) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <span className={`font-mono tabular-nums ${className}`}>
      {prefix}
      {display.toLocaleString()}
    </span>
  );
};

export const RoundResultModal: React.FC<{
  open: boolean;
  gameName: string;
  outcome: 'win' | 'loss' | 'push';
  betAmount: number;
  payout: number;
  multiplier: number;
  summary: string;
  scoreLabel?: string;
  mode?: 'real' | 'demo';
  onClose: () => void;
  onPlayAgain?: () => void;
}> = ({
  open,
  gameName,
  outcome,
  betAmount,
  payout,
  multiplier,
  summary,
  scoreLabel,
  mode = 'demo',
  onClose,
  onPlayAgain,
}) => {
  if (!open) return null;
  const isWin = outcome === 'win';
  const isPush = outcome === 'push';
  const coinUnit = mode === 'real' ? '৳' : '🪙 ';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#0f172a] border border-white/15 shadow-2xl overflow-hidden text-white">
        <div
          className={`px-5 py-4 text-center border-b border-white/10 ${
            isWin
              ? 'bg-gradient-to-b from-emerald-600/35 to-emerald-950/20'
              : isPush
              ? 'bg-gradient-to-b from-amber-500/30 to-amber-950/20'
              : 'bg-gradient-to-b from-rose-600/30 to-rose-950/20'
          }`}
        >
          <div className="text-3xl mb-1" aria-hidden="true">
            {isWin ? '🏆' : isPush ? '🤝' : '🎮'}
          </div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
            {gameName}
          </p>
          <h3
            className={`text-xl font-black mt-0.5 ${
              isWin ? 'text-emerald-300' : isPush ? 'text-amber-300' : 'text-rose-300'
            }`}
          >
            {isWin ? 'রাউন্ড জিতেছেন!' : isPush ? 'ম্যাচ ড্র হয়েছে' : 'রাউন্ড শেষ হয়েছে'}
          </h3>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-black/45 border border-white/10 p-3.5 text-center">
            <div className="text-[11px] text-slate-400 font-semibold">
              {isWin ? 'অর্জিত পুরস্কার' : isPush ? 'ফেরত কয়েন' : 'রাউন্ড ফলাফল'}
            </div>
            <div
              className={`text-2xl font-black font-mono tabular-nums mt-0.5 ${
                isWin ? 'text-[#FFCC00]' : isPush ? 'text-amber-300' : 'text-slate-300'
              }`}
            >
              {payout > 0 ? (
                <AnimatedWinCounter value={payout} prefix={coinUnit} />
              ) : (
                `${coinUnit}0`
              )}
            </div>
            {scoreLabel && (
              <div className="text-xs font-bold text-emerald-300 mt-1">{scoreLabel}</div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 flex items-center justify-between">
              <span className="text-slate-400">এন্ট্রি</span>
              <span className="font-mono font-bold tabular-nums">
                {coinUnit}
                {betAmount.toLocaleString()}
              </span>
            </div>
            <div className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 flex items-center justify-between">
              <span className="text-slate-400">গুণিতক</span>
              <span className="font-mono font-bold tabular-nums text-[#FFCC00]">
                {multiplier.toFixed(2)}x
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-300 text-center leading-relaxed">{summary}</p>

          <div className="flex items-center gap-2 pt-1">
            {onPlayAgain ? (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200 transition cursor-pointer"
                >
                  বোর্ড দেখুন
                </button>
                <button
                  type="button"
                  onClick={onPlayAgain}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-[#FFCC00] hover:bg-[#ffd633] text-black text-xs font-black transition cursor-pointer"
                >
                  আবার খেলুন
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-[#FFCC00] hover:bg-[#ffd633] text-black text-xs font-black transition cursor-pointer"
              >
                চালিয়ে যান
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};


