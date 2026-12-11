import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Dices, Grid3X3, Sparkles, Trash2 } from 'lucide-react';
import { ChipStackBadge, DiceFace, GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';

const COLOR_OPTIONS = [
  { key: 'red', label: 'Red', bg: 'bg-red-600 text-white' },
  { key: 'blue', label: 'Blue', bg: 'bg-blue-600 text-white' },
  { key: 'yellow', label: 'Yellow', bg: 'bg-yellow-400 text-black' },
  { key: 'green', label: 'Green', bg: 'bg-emerald-600 text-white' },
  { key: 'white', label: 'White', bg: 'bg-slate-100 text-black' },
  { key: 'pink', label: 'Pink', bg: 'bg-pink-500 text-white' },
] as const;

export default function DiceColorBoardGame({
  meta,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const engine = meta.engineType; // 'dice_7up' | 'sicbo' | 'color_game' | 'ludo' | 'bingo'
  const [chip, setChip] = useState<number>(50);
  const [betMap, setBetMap] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);

  const [diceRes, setDiceRes] = useState<{ dice: number[]; sum: number; payout: number } | null>(null);
  const [colorRes, setColorRes] = useState<{ rolled: string[]; payout: number } | null>(null);
  const [ludoRes, setLudoRes] = useState<{
    target: number;
    turns: Array<{ actor: 'player' | 'bot'; roll: number; playerPos: number; botPos: number; note?: string }>;
    winner: 'player' | 'bot';
    payout: number;
  } | null>(null);
  const [ludoStepIdx, setLudoStepIdx] = useState<number>(0);

  const [bingoRes, setBingoRes] = useState<{
    card: number[][];
    drawnBalls: number[];
    completedLines: number;
    payout: number;
  } | null>(null);
  const [bingoRevealedCount, setBingoRevealedCount] = useState<number>(0);

  const timersRef = useRef<number[]>([]);
  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const isMultiBet = engine === 'dice_7up' || engine === 'sicbo' || engine === 'color_game';
  const totalBet = isMultiBet
    ? Object.values(betMap).reduce<number>((s, v) => s + Number(v || 0), 0)
    : chip;

  const toggleOrAddBet = (key: string) => {
    if (busy) return;
    gameSound.playChip();
    setBetMap((prev) => ({
      ...prev,
      [key]: (prev[key] || 0) + chip,
    }));
  };

  const handlePlay = async () => {
    if (busy) return;
    if (isMultiBet && totalBet <= 0) {
      toast.error('কমপক্ষে একটি অপশনে বেট সিলেক্ট করুন');
      return;
    }
    if (totalBet < meta.minBet || totalBet > meta.maxBet) {
      toast.error(`বেট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < totalBet) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }

    clearTimers();
    setBusy(true);
    if (engine === 'dice_7up' || engine === 'sicbo' || engine === 'color_game') {
      gameSound.playDiceRoll();
    } else {
      gameSound.playChip();
    }

    const ok = await onPlaceWager(totalBet);
    if (!ok) {
      setBusy(false);
      toast.error('বেট প্রক্রিয়া করা যায়নি');
      return;
    }

    try {
      let endpoint = '/api/games/dice/play';
      let payload: Record<string, unknown> = {};

      if (engine === 'dice_7up') {
        endpoint = '/api/games/dice/play';
        payload = {
          variant: '7up',
          bets: Object.entries(betMap)
            .filter(([, amt]) => Number(amt) > 0)
            .map(([target, amount]) => ({ target, amount: Number(amount) })),
        };
      } else if (engine === 'sicbo') {
        endpoint = '/api/games/dice/play';
        payload = {
          variant: 'sicbo',
          bets: Object.entries(betMap)
            .filter(([, amt]) => Number(amt) > 0)
            .map(([target, amount]) => ({ target, amount: Number(amount) })),
        };
      } else if (engine === 'color_game') {
        endpoint = '/api/games/color-game/play';
        payload = {
          bets: Object.entries(betMap)
            .filter(([, amt]) => Number(amt) > 0)
            .map(([color, amount]) => ({ color, amount: Number(amount) })),
        };
      } else if (engine === 'ludo') {
        endpoint = '/api/games/ludo/play';
        payload = { betAmount: chip };
      } else if (engine === 'bingo') {
        endpoint = '/api/games/bingo/play';
        payload = { betAmount: chip };
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error');

      const payout = Number(data.payout) || 0;
      const mult = Number(data.multiplier) || 0;

      const finalizeRound = async () => {
        if (payout > 0) {
          if (payout >= totalBet * 4) gameSound.playBigWin();
          else gameSound.playCashout();
          toast.success(`জিতেছেন ৳${payout.toFixed(2)}!`);
        } else {
          gameSound.playLoss();
        }

        let summary = `Payout ৳${payout.toFixed(2)}`;
        if (engine === 'dice_7up' || engine === 'sicbo') summary = `Dice [${data.dice.join(', ')}] = ${data.sum}`;
        else if (engine === 'color_game') summary = `Colors: ${data.rolled.join(', ').toUpperCase()}`;
        else if (engine === 'ludo') summary = `Ludo Winner: ${data.winner === 'player' ? 'YOU' : 'OPPONENT'}`;
        else if (engine === 'bingo') summary = `Bingo Lines: ${data.completedLines} (${mult}x)`;

        setBusy(false);
        await onSettleRound({
          betAmount: totalBet,
          payout,
          multiplier: mult,
          outcome: payout > 0 ? 'win' : 'loss',
          summary,
        });
      };

      if (engine === 'dice_7up' || engine === 'sicbo') {
        setDiceRes(data);
        const t = window.setTimeout(() => void finalizeRound(), 420);
        timersRef.current.push(t);
      } else if (engine === 'color_game') {
        setColorRes(data);
        const t = window.setTimeout(() => void finalizeRound(), 420);
        timersRef.current.push(t);
      } else if (engine === 'ludo') {
        setLudoRes(data);
        const totalTurns = Array.isArray(data.turns) ? data.turns.length : 0;
        if (totalTurns <= 0) {
          setLudoStepIdx(0);
          void finalizeRound();
        } else {
          setLudoStepIdx(0);
          for (let i = 1; i <= totalTurns; i++) {
            const t = window.setTimeout(() => {
              setLudoStepIdx(i);
              gameSound.playChessMove();
              if (i === totalTurns) {
                void finalizeRound();
              }
            }, i * 145);
            timersRef.current.push(t);
          }
        }
      } else if (engine === 'bingo') {
        setBingoRes(data);
        const balls: number[] = Array.isArray(data.drawnBalls) ? data.drawnBalls : [];
        const cardNums = new Set<number>((data.card || []).flat());
        setBingoRevealedCount(0);
        if (balls.length === 0) {
          void finalizeRound();
        } else {
          balls.forEach((b, idx) => {
            const t = window.setTimeout(() => {
              setBingoRevealedCount(idx + 1);
              if (cardNums.has(b)) gameSound.playGemFind(2);
              else gameSound.playRouletteTick(1.05);
              if (idx === balls.length - 1) {
                void finalizeRound();
              }
            }, (idx + 1) * 75);
            timersRef.current.push(t);
          });
        }
      }
    } catch {
      setBusy(false);
      toast.error('রাউন্ড চালাতে সমস্যা হয়েছে');
    }
  };

  const visibleLudoTurns = ludoRes ? ludoRes.turns.slice(0, ludoStepIdx || ludoRes.turns.length) : [];
  const activeLudoTurn = visibleLudoTurns[visibleLudoTurns.length - 1];
  const visibleBingoBalls = bingoRes ? bingoRes.drawnBalls.slice(0, bingoRevealedCount) : [];

  return (
    <div className="space-y-4">
      <div className="casino-felt border-4 border-[#3d2314] rounded-2xl p-4 sm:p-6 space-y-5 shadow-[inset_0_0_50px_rgba(0,0,0,0.65),0_18px_40px_rgba(0,0,0,0.75)]">
        {/* 7 UP 7 DOWN */}
        {engine === 'dice_7up' && (
          <>
            <div className="flex flex-col items-center justify-center gap-3 py-2">
              <div className="px-8 py-6 rounded-full bg-[radial-gradient(circle_at_35%_25%,rgba(255,255,255,0.22),rgba(15,23,42,0.85))] border-2 border-amber-300/45 shadow-[0_12px_32px_rgba(0,0,0,0.75),inset_0_0_24px_rgba(255,255,255,0.12)] flex items-center gap-4">
                <DiceFace value={diceRes?.dice?.[0] || 3} size="lg" rolling={busy} />
                <DiceFace value={diceRes?.dice?.[1] || 4} size="lg" rolling={busy} />
              </div>
              <div className="text-sm font-black text-[#FFCC00] font-mono tabular-nums">
                {diceRes ? `TOTAL SUM: ${diceRes.sum}` : 'GLASS SHAKER · PREDICT 2-DICE TOTAL'}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { key: 'down', title: '2 - 6 (DOWN)', sub: 'Pays 2x' },
                { key: 'lucky7', title: 'LUCKY 7', sub: 'Pays 5x' },
                { key: 'up', title: '8 - 12 (UP)', sub: 'Pays 2x' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => toggleOrAddBet(opt.key)}
                  className={`relative p-3 rounded-xl border-2 text-center cursor-pointer transition ${
                    betMap[opt.key]
                      ? 'bg-[#FFCC00]/20 border-[#FFCC00]'
                      : 'bg-black/45 border-white/15 hover:bg-white/10'
                  }`}
                >
                  <div className="text-xs sm:text-sm font-black text-white">{opt.title}</div>
                  <div className="text-[11px] text-[#FFCC00] font-bold">{opt.sub}</div>
                  {betMap[opt.key] > 0 && (
                    <div className="mt-1.5 flex justify-center">
                      <ChipStackBadge amount={betMap[opt.key]} size="sm" />
                    </div>
                  )}
                </button>
              ))}
            </div>
          </>
        )}

        {/* SICBO GLASS DOME */}
        {engine === 'sicbo' && (
          <>
            <div className="flex flex-col items-center justify-center gap-3 py-2">
              <div className="px-7 py-5 rounded-full bg-[radial-gradient(circle_at_35%_25%,rgba(255,255,255,0.22),rgba(15,23,42,0.85))] border-2 border-amber-300/45 shadow-[0_12px_32px_rgba(0,0,0,0.75),inset_0_0_24px_rgba(255,255,255,0.12)] flex items-center gap-3">
                <DiceFace value={diceRes?.dice?.[0] || 2} size="md" rolling={busy} />
                <DiceFace value={diceRes?.dice?.[1] || 4} size="md" rolling={busy} />
                <DiceFace value={diceRes?.dice?.[2] || 5} size="md" rolling={busy} />
              </div>
              <div className="text-sm font-black text-[#FFCC00] font-mono tabular-nums">
                {diceRes ? `TRIPLE DICE SUM: ${diceRes.sum}` : 'SICBO GLASS DOME · 3 DICE'}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {[
                { key: 'small', title: 'SMALL (4-10)', sub: '2x' },
                { key: 'odd', title: 'ODD', sub: '2x' },
                { key: 'any_triple', title: 'ANY TRIPLE', sub: '31x' },
                { key: 'even', title: 'EVEN', sub: '2x' },
                { key: 'big', title: 'BIG (11-17)', sub: '2x' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => toggleOrAddBet(opt.key)}
                  className={`p-3 rounded-xl border-2 text-center cursor-pointer transition ${
                    betMap[opt.key]
                      ? 'bg-[#FFCC00]/20 border-[#FFCC00]'
                      : 'bg-black/45 border-white/15 hover:bg-white/10'
                  }`}
                >
                  <div className="text-xs font-black text-white">{opt.title}</div>
                  <div className="text-[11px] text-[#FFCC00]">{opt.sub}</div>
                  {betMap[opt.key] > 0 && (
                    <div className="mt-1.5 flex justify-center">
                      <ChipStackBadge amount={betMap[opt.key]} size="sm" />
                    </div>
                  )}
                </button>
              ))}
            </div>
          </>
        )}

        {/* COLOR GAME CARNIVAL CHUTE */}
        {engine === 'color_game' && (
          <>
            <div className="flex flex-col items-center gap-3 py-2">
              <div className="px-6 py-4 rounded-2xl bg-[#3d2314] border-2 border-amber-400/45 shadow-inner flex items-center gap-3">
                {(colorRes?.rolled || ['red', 'yellow', 'blue']).map((c, idx) => {
                  const style = COLOR_OPTIONS.find((o) => o.key === c)?.bg || 'bg-slate-600 text-white';
                  return (
                    <div
                      key={idx}
                      className={`w-16 h-16 rounded-2xl border-2 border-white/50 shadow-[0_8px_16px_rgba(0,0,0,0.6),inset_0_2px_4px_rgba(255,255,255,0.45)] flex items-center justify-center font-black uppercase text-xs ${style} ${
                        busy ? 'animate-dice-tumble' : ''
                      }`}
                    >
                      {c}
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-gray-200 font-semibold">
                1 Match = 2x · 2 Matches = 3x · 3 Matches = 4x
              </p>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => toggleOrAddBet(c.key)}
                  className={`p-3 rounded-xl border-2 text-center font-black text-xs uppercase cursor-pointer transition shadow-md ${c.bg} ${
                    betMap[c.key] ? 'ring-2 ring-[#FFCC00] border-white' : 'border-white/25 opacity-95 hover:opacity-100'
                  }`}
                >
                  <div>{c.label}</div>
                  {betMap[c.key] > 0 && (
                    <div className="mt-1.5 flex justify-center">
                      <ChipStackBadge amount={betMap[c.key]} size="sm" />
                    </div>
                  )}
                </button>
              ))}
            </div>
          </>
        )}

        {/* LUDO QUICK CLASSIC BOARD */}
        {engine === 'ludo' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-black text-[#FFCC00]">
                  Ludo Quick Sprint — First Pawn to Square 18 Wins 1.94x
                </div>
                <p className="text-xs text-gray-200">
                  Stars (4, 9, 14) are safe zones · Capture sends opponent back to 0
                </p>
              </div>
              <div className="grid grid-cols-2 w-10 h-10 rounded-lg overflow-hidden border border-white/25 shrink-0">
                <div className="bg-red-600" />
                <div className="bg-emerald-600" />
                <div className="bg-blue-600" />
                <div className="bg-yellow-400" />
              </div>
            </div>

            <div className="bg-[#f8fafc]/95 p-3 rounded-xl border-4 border-[#3d2314] shadow-inner">
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                {Array.from({ length: 19 }, (_, sq) => {
                  const pHere = activeLudoTurn ? activeLudoTurn.playerPos === sq : sq === 0;
                  const bHere = activeLudoTurn ? activeLudoTurn.botPos === sq : sq === 0;
                  const isSafe = sq === 4 || sq === 9 || sq === 14;
                  return (
                    <div
                      key={sq}
                      className={`h-12 rounded-lg border flex flex-col items-center justify-center text-[10px] font-black transition-all ${
                        sq === 18
                          ? 'col-span-2 sm:col-span-2 bg-gradient-to-br from-amber-400 to-yellow-500 border-amber-700 text-black'
                          : isSafe
                          ? 'bg-sky-100 border-sky-400 text-sky-900'
                          : sq === 0
                          ? 'bg-emerald-100 border-emerald-500 text-emerald-900'
                          : 'bg-white border-slate-300 text-slate-700'
                      }`}
                    >
                      <span>{sq === 18 ? 'HOME GOAL' : isSafe ? `${sq} ★` : sq === 0 ? 'START' : sq}</span>
                      <div className="flex gap-1.5 mt-0.5">
                        {pHere && (
                          <span
                            className="w-3.5 h-3.5 rounded-full bg-emerald-600 border-2 border-white shadow"
                            title="You"
                          />
                        )}
                        {bHere && (
                          <span
                            className="w-3.5 h-3.5 rounded-full bg-red-600 border-2 border-white shadow"
                            title="Opponent"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {visibleLudoTurns.length > 0 && (
              <div className="bg-black/55 border border-white/10 rounded-xl p-3 max-h-36 overflow-y-auto text-xs space-y-1">
                {visibleLudoTurns.slice(-8).map((t, idx) => (
                  <div key={idx} className="flex justify-between text-gray-300">
                    <span className={t.actor === 'player' ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                      {t.actor === 'player' ? 'YOU' : 'OPPONENT'} rolled {t.roll}
                      {t.note ? ` (${t.note})` : ''}
                    </span>
                    <span className="font-mono tabular-nums">
                      Pos {t.playerPos} vs {t.botPos}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SUPER BINGO PRINTED TICKET + DABBER INK */}
        {engine === 'bingo' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-6 bg-[#fefce8] rounded-xl p-3 border-2 border-amber-500/70 shadow-lg">
              <div className="grid grid-cols-5 gap-1.5 mb-2 text-center text-xs font-black">
                {[
                  { l: 'B', cls: 'bg-blue-600 text-white' },
                  { l: 'I', cls: 'bg-red-600 text-white' },
                  { l: 'N', cls: 'bg-purple-600 text-white' },
                  { l: 'G', cls: 'bg-emerald-600 text-white' },
                  { l: 'O', cls: 'bg-amber-500 text-black' },
                ].map((col) => (
                  <div key={col.l} className={`${col.cls} py-1 rounded`}>
                    {col.l}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {(
                  bingoRes?.card ||
                  Array.from({ length: 5 }, (_, r) =>
                    Array.from({ length: 5 }, (_, c) => (r === 2 && c === 2 ? 0 : c * 15 + r + 1))
                  )
                ).flatMap((row, rIdx) =>
                  row.map((num, cIdx) => {
                    const hit = num === 0 || visibleBingoBalls.includes(num);
                    return (
                      <div
                        key={`${rIdx}-${cIdx}`}
                        className="relative h-11 rounded bg-white border border-amber-300 flex items-center justify-center text-xs font-black font-mono tabular-nums text-slate-900"
                      >
                        {hit && (
                          <span className="absolute inset-1 rounded-full bg-red-600/85 border-2 border-red-800/70 transition-transform" />
                        )}
                        <span className={`relative z-10 ${hit ? 'text-white' : 'text-slate-900'}`}>
                          {num === 0 ? 'FREE' : num}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="lg:col-span-6 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-gray-200">
                <span className="flex items-center gap-1.5">
                  <Grid3X3 size={14} className="text-[#FFCC00]" />
                  30 Drawn Studio Balls
                </span>
                <span className="text-[#FFCC00] font-mono tabular-nums">
                  {bingoRes && !busy
                    ? `Lines Completed: ${bingoRes.completedLines}`
                    : '1L=1.8x · 2L=5x · 3L=15x · 4L+=50x'}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 bg-black/45 p-3 rounded-xl border border-white/10 min-h-[120px]">
                {visibleBingoBalls.map((b) => (
                  <span
                    key={b}
                    className="w-8 h-8 rounded-full bg-[radial-gradient(circle_at_30%_25%,#ffffff,#cbd5e1)] text-slate-900 border border-slate-400 text-xs font-black font-mono tabular-nums flex items-center justify-center shadow animate-chip-drop"
                  >
                    {b}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-7">
          <QuickStakeBar stake={chip} onChange={setChip} min={10} max={10000} disabled={busy} />
        </div>
        <div className="md:col-span-5 flex items-center gap-2">
          {isMultiBet && (
            <button
              type="button"
              disabled={busy || totalBet === 0}
              onClick={() => {
                gameSound.playClick();
                setBetMap({});
              }}
              className="px-4 py-3.5 rounded-xl bg-white/10 text-gray-200 text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 size={14} /> Clear
            </button>
          )}
          <button
            type="button"
            disabled={busy || (isMultiBet && totalBet === 0)}
            onClick={handlePlay}
            className="flex-1 py-3.5 px-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-sm sm:text-base shadow-lg hover:brightness-105 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
          >
            {engine === 'dice_7up' || engine === 'sicbo' ? <Dices size={17} /> : <Sparkles size={17} />}
            <span>{busy ? 'PLAYING...' : `PLAY NOW (৳${totalBet})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
