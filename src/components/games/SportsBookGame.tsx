import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Activity, Clock, Trophy, Zap } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

interface SportsMatch {
  id: string;
  sport: 'Cricket' | 'Football' | 'Tennis';
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: string;
  awayScore: string;
  clock: string;
  isLive: boolean;
  odds: { home: number; draw?: number; away: number };
}

function LivePitchRadar({ match }: { match: SportsMatch | null }) {
  if (!match) return null;
  const isCricket = match.sport === 'Cricket';

  return (
    <div className="bg-[linear-gradient(135deg,#072f1e_0%,#051910_65%,#0a1019_100%)] border border-emerald-500/30 rounded-2xl p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
      <div className="sm:col-span-7 space-y-2">
        <div className="flex items-center gap-2 text-[11px] font-bold text-emerald-300 uppercase tracking-wider">
          <span className="inline-block w-2 h-2 rounded-full bg-red-500" />
          <span>{match.sport} Live Pitch Tracker · {match.league}</span>
        </div>
        <div className="grid grid-cols-3 gap-2 items-center bg-black/50 border border-white/10 rounded-xl p-2.5">
          <div>
            <div className="text-xs font-black text-white truncate">{match.homeTeam}</div>
            <div className="text-sm font-black font-mono tabular-nums text-[#FFCC00]">
              {match.homeScore}
            </div>
          </div>
          <div className="text-center">
            <div className="text-[10px] font-bold text-emerald-400 uppercase">{match.clock}</div>
            <div className="text-[10px] text-gray-400">VS</div>
          </div>
          <div className="text-right">
            <div className="text-xs font-black text-white truncate">{match.awayTeam}</div>
            <div className="text-sm font-black font-mono tabular-nums text-gray-200">
              {match.awayScore}
            </div>
          </div>
        </div>
      </div>

      <div className="sm:col-span-5 flex justify-center">
        {isCricket ? (
          <svg viewBox="0 0 180 96" className="w-full max-w-[200px] h-24 rounded-xl border border-emerald-400/25 bg-[#0a4b2a]">
            <ellipse cx="90" cy="48" rx="80" ry="40" fill="#0e6638" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
            <ellipse cx="90" cy="48" rx="44" ry="22" fill="none" stroke="rgba(255,255,255,0.3)" strokeDasharray="3 3" />
            <rect x="66" y="42" width="48" height="12" rx="2" fill="#d2b48c" stroke="#854d0e" strokeWidth="0.8" />
            <circle cx="90" cy="48" r="3" fill="#dc2626" />
            <path d="M90 48 L142 25" stroke="#FFCC00" strokeWidth="1.5" strokeDasharray="3 2" />
            <circle cx="142" cy="25" r="7" fill="#FFCC00" fillOpacity="0.22" className="animate-ping" />
            <circle cx="142" cy="25" r="3.5" fill="#FFCC00" />
          </svg>
        ) : (
          <svg viewBox="0 0 180 96" className="w-full max-w-[200px] h-24 rounded-xl border border-emerald-400/25 bg-[#0e6638]">
            <rect x="8" y="8" width="164" height="80" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.4" />
            <line x1="90" y1="8" x2="90" y2="88" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
            <circle cx="90" cy="48" r="14" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
            <rect x="8" y="28" width="20" height="40" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
            <rect x="152" y="28" width="20" height="40" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
            <circle cx="118" cy="42" r="8" fill="#FFCC00" fillOpacity="0.25" className="animate-ping" />
            <circle cx="118" cy="42" r="4" fill="#FFCC00" />
          </svg>
        )}
      </div>
    </div>
  );
}

export default function SportsBookGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const isVirtual = meta.engineType === 'virtual_sports';
  const [matches, setMatches] = useState<SportsMatch[]>([]);
  const [sportFilter, setSportFilter] = useState<'All' | 'Cricket' | 'Football' | 'Tennis'>('All');
  const [selectedBet, setSelectedBet] = useState<{
    match: SportsMatch;
    pick: 'home' | 'draw' | 'away';
    label: string;
    odd: number;
  } | null>(null);
  const [stake, setStake] = useState<number>(100);
  const [isSettling, setIsSettling] = useState(false);
  const [lastSettlement, setLastSettlement] = useState<{
    matchTitle: string;
    pickLabel: string;
    odds: number;
    won: boolean;
    payout: number;
    simResult: string;
  } | null>(null);
  const [virtualTimer, setVirtualTimer] = useState<number>(30);

  const loadMatches = async () => {
    try {
      const res = await fetch('/api/games/sports/matches', { cache: 'no-store' });
      const data = await res.json();
      if (Array.isArray(data?.matches)) {
        setMatches(data.matches);
      }
    } catch {
      // Transient retry
    }
  };

  useEffect(() => {
    void loadMatches();
    const id = window.setInterval(loadMatches, 8000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!isVirtual) return;
    const t = window.setInterval(() => {
      setVirtualTimer((prev) => (prev <= 1 ? 30 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [isVirtual]);

  const filtered = useMemo(() => {
    if (sportFilter === 'All') return matches;
    return matches.filter((m) => m.sport === sportFilter);
  }, [matches, sportFilter]);

  const featuredMatch = selectedBet?.match || filtered[0] || matches[0] || null;

  const handlePlaceBet = async () => {
    if (!selectedBet || isSettling) return;
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`বেট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }

    setIsSettling(true);
    gameSound.playChip();
    const ok = await onPlaceWager(stake);
    if (!ok) {
      setIsSettling(false);
      toast.error('বেট সম্পন্ন করা যায়নি');
      return;
    }

    try {
      const res = await fetch('/api/games/sports/bet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          matchId: selectedBet.match.id,
          pick: selectedBet.pick,
          betAmount: stake,
          isVirtual,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');

      const payout = Number(data.payout) || 0;
      const won = Boolean(data.won);
      setLastSettlement({
        matchTitle: data.matchTitle,
        pickLabel: selectedBet.label,
        odds: Number(data.odds),
        won,
        payout,
        simResult: data.simResult,
      });

      if (won) {
        gameSound.playCashout();
        toast.success(`বেট জিতেছেন! ৳${payout.toFixed(2)}`);
      } else {
        gameSound.playLoss();
        toast.error('এই রাউন্ডে হেরে গেছেন');
      }

      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: won ? Number(data.odds) : 0,
        outcome: won ? 'win' : 'loss',
        summary: `${data.matchTitle} (${selectedBet.label} @ ${data.odds}) — ${data.simResult}`,
      });
    } catch {
      toast.error('বেট সেটেল করতে সমস্যা হয়েছে');
    } finally {
      setIsSettling(false);
    }
  };

  return (
    <div className="space-y-4">
      <LivePitchRadar match={featuredMatch} />

      {/* Top Filter & Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-black/45 border border-white/10 rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', 'Cricket', 'Football', 'Tennis'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSportFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                sportFilter === tab
                  ? 'bg-[#FFCC00] text-black'
                  : 'bg-white/5 text-gray-300 hover:bg-white/10'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs font-bold">
          {isVirtual ? (
            <span className="inline-flex items-center gap-1.5 text-sky-300 bg-sky-500/15 border border-sky-400/30 px-2.5 py-1 rounded-lg font-mono tabular-nums">
              <Clock size={13} />
              Next Kickoff: {virtualTimer}s
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-red-400 bg-red-500/15 border border-red-500/30 px-2.5 py-1 rounded-lg">
              <Activity size={13} />
              LIVE EXCHANGE ODDS
            </span>
          )}
        </div>
      </div>

      {/* Matches List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {filtered.map((m) => (
          <div
            key={m.id}
            className="bg-black/50 border border-white/10 rounded-2xl p-4 space-y-3 hover:border-[#FFCC00]/40 transition"
          >
            <div className="flex items-center justify-between text-[11px] text-gray-400">
              <span className="font-semibold text-amber-300">
                {m.sport} · {m.league}
              </span>
              <span className="text-emerald-400 font-bold">{m.clock}</span>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-sm font-bold text-white">
                <span>{m.homeTeam}</span>
                <span className="font-mono tabular-nums text-[#FFCC00]">{m.homeScore}</span>
              </div>
              <div className="flex items-center justify-between text-sm font-bold text-white">
                <span>{m.awayTeam}</span>
                <span className="font-mono tabular-nums text-gray-300">{m.awayScore}</span>
              </div>
            </div>

            <div className={`grid ${m.odds.draw ? 'grid-cols-3' : 'grid-cols-2'} gap-2 pt-1`}>
              <button
                type="button"
                onClick={() =>
                  setSelectedBet({
                    match: m,
                    pick: 'home',
                    label: m.homeTeam,
                    odd: m.odds.home,
                  })
                }
                className={`py-2 px-2 rounded-xl border text-center transition cursor-pointer ${
                  selectedBet?.match.id === m.id && selectedBet.pick === 'home'
                    ? 'bg-[#FFCC00] text-black border-[#FFCC00]'
                    : 'bg-sky-950/50 hover:bg-sky-900/60 text-white border-sky-400/25'
                }`}
              >
                <div className="text-[10px] opacity-80 truncate">{m.homeTeam}</div>
                <div className="text-sm font-black font-mono tabular-nums">
                  {m.odds.home.toFixed(2)}
                </div>
              </button>

              {m.odds.draw && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedBet({
                      match: m,
                      pick: 'draw',
                      label: 'Draw',
                      odd: m.odds.draw!,
                    })
                  }
                  className={`py-2 px-2 rounded-xl border text-center transition cursor-pointer ${
                    selectedBet?.match.id === m.id && selectedBet.pick === 'draw'
                      ? 'bg-[#FFCC00] text-black border-[#FFCC00]'
                      : 'bg-white/5 hover:bg-white/10 text-white border-white/15'
                  }`}
                >
                  <div className="text-[10px] opacity-80">Draw</div>
                  <div className="text-sm font-black font-mono tabular-nums">
                    {m.odds.draw.toFixed(2)}
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setSelectedBet({
                    match: m,
                    pick: 'away',
                    label: m.awayTeam,
                    odd: m.odds.away,
                  })
                }
                className={`py-2 px-2 rounded-xl border text-center transition cursor-pointer ${
                  selectedBet?.match.id === m.id && selectedBet.pick === 'away'
                    ? 'bg-[#FFCC00] text-black border-[#FFCC00]'
                    : 'bg-rose-950/50 hover:bg-rose-900/60 text-white border-rose-400/25'
                }`}
              >
                <div className="text-[10px] opacity-80 truncate">{m.awayTeam}</div>
                <div className="text-sm font-black font-mono tabular-nums">
                  {m.odds.away.toFixed(2)}
                </div>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Bet Slip & Result */}
      <div className="bg-black/50 border border-[#FFCC00]/30 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <Trophy size={16} className="text-[#FFCC00]" />
            <span>
              {selectedBet
                ? `${selectedBet.match.homeTeam} vs ${selectedBet.match.awayTeam} — Pick: ${selectedBet.label} (${selectedBet.odd.toFixed(2)}x)`
                : 'বেট স্লিপের জন্য উপরের যেকোনো ম্যাচের Odds সিলেক্ট করুন'}
            </span>
          </div>
          {selectedBet && (
            <span className="text-xs font-mono tabular-nums font-bold text-emerald-400">
              Potential Win: ৳{(stake * selectedBet.odd).toFixed(2)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-8">
            <QuickStakeBar
              stake={stake}
              onChange={setStake}
              min={meta.minBet}
              max={meta.maxBet}
              disabled={isSettling}
            />
          </div>
          <div className="md:col-span-4">
            <button
              type="button"
              disabled={!selectedBet || isSettling}
              onClick={handlePlaceBet}
              className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-sm sm:text-base shadow-lg hover:brightness-105 disabled:opacity-40 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Zap size={16} />
              <span>{isSettling ? 'Settling...' : 'PLACE BET & SETTLE'}</span>
            </button>
          </div>
        </div>

        {lastSettlement && (
          <div
            className={`p-3 rounded-xl border text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2 ${
              lastSettlement.won
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
            }`}
          >
            <div>
              <strong>{lastSettlement.matchTitle}</strong> · {lastSettlement.pickLabel} @{' '}
              {lastSettlement.odds.toFixed(2)}x ({lastSettlement.simResult})
            </div>
            <div className="font-black font-mono tabular-nums">
              {lastSettlement.won ? `+৳${lastSettlement.payout.toFixed(2)}` : 'LOST'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
