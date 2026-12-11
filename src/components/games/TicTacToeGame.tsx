import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Play, Sparkles } from 'lucide-react';
import { GameComponentProps, QuickStakeBar, RoundResultData, RoundResultModal } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';
import {
  MultiplayerTableStrip,
  humanDelayMs,
  pickDisplayFallbackName,
  useMultiplayerRoom,
} from '../../hooks/useMultiplayerRoom';

type CellVal = 'X' | 'O' | null;

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board: CellVal[]): { winner: 'X' | 'O' | 'draw' | null; line: number[] | null } {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((c) => c !== null)) return { winner: 'draw', line: null };
  return { winner: null, line: null };
}

function chooseAiSpot(board: CellVal[]): number {
  const empty = board.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  if (empty.length === 0) return -1;
  for (const idx of empty) {
    const copy = [...board];
    copy[idx] = 'O';
    if (checkWinner(copy).winner === 'O') return idx;
  }
  if (Math.random() < 0.85) {
    for (const idx of empty) {
      const copy = [...board];
      copy[idx] = 'X';
      if (checkWinner(copy).winner === 'X') return idx;
    }
  }
  if (board[4] === null && Math.random() < 0.7) return 4;
  const corners = [0, 2, 6, 8].filter((i) => board[i] === null);
  if (corners.length > 0 && Math.random() < 0.75) {
    return corners[Math.floor(Math.random() * corners.length)];
  }
  return empty[Math.floor(Math.random() * empty.length)];
}

export default function TicTacToeGame({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState(50);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [board, setBoard] = useState<CellVal[]>(Array(9).fill(null));
  const [winLine, setWinLine] = useState<number[] | null>(null);
  const [activeSymbol, setActiveSymbol] = useState<'X' | 'O'>('X');
  const [scores, setScores] = useState({ x: 0, o: 0, round: 1 });
  const [status, setStatus] = useState('Best-of-3 ম্যাচ শুরু করুন');
  const [resultModal, setResultModal] = useState<RoundResultData | null>(null);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const settledMatchRef = useRef(false);

  const settleFullMatch = async (xWins: number, oWins: number, mySeatIdx: number) => {
    if (settledMatchRef.current) return;
    settledMatchRef.current = true;
    setPhase('ended');

    const myWins = mySeatIdx === 1 ? oWins : xWins;
    const oppWins = mySeatIdx === 1 ? xWins : oWins;

    const outcome: 'win' | 'loss' | 'push' =
      myWins > oppWins ? 'win' : myWins === oppWins ? 'push' : 'loss';
    const reqMult = outcome === 'win' ? 1.9 : outcome === 'push' ? 1.0 : 0;

    let payout = 0;
    let mult = 0;
    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'tic_tac_toe',
          stake,
          won: outcome === 'win',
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

    if (outcome === 'win') gameSound.playBigWin();
    else if (outcome === 'push') gameSound.playCashout();
    else gameSound.playLoss();

    const summary =
      outcome === 'win'
        ? `Best-of-3 জয় (${myWins}–${oppWins})`
        : outcome === 'push'
        ? `ম্যাচ সমান (${myWins}–${oppWins}) — কয়েন ফেরত`
        : `প্রতিপক্ষ জয়ী (${myWins}–${oppWins})`;

    setResultModal({
      outcome,
      betAmount: stake,
      payout,
      multiplier: mult,
      summary,
      scoreLabel: `আপনি ${myWins} — ${oppWins} প্রতিপক্ষ`,
    });

    await onSettleRound({
      betAmount: stake,
      payout,
      multiplier: mult,
      outcome,
      summary: `Tic-Tac-Toe: ${summary}`,
      skipArenaModal: true,
    });
  };

  const mySeatRef = useRef(0);

  const advanceRoundOrFinish = (nextX: number, nextO: number, curRound: number) => {
    if (nextX >= 2 || nextO >= 2 || curRound >= 3) {
      window.setTimeout(() => {
        void settleFullMatch(nextX, nextO, mySeatRef.current);
      }, 650);
    } else {
      window.setTimeout(() => {
        setBoard(Array(9).fill(null));
        setWinLine(null);
        setScores({ x: nextX, o: nextO, round: curRound + 1 });
        setActiveSymbol('X');
        setStatus(`রাউন্ড ${curRound + 1} — X-এর চাল`);
      }, 850);
    }
  };

  const {
    room,
    mySeatIndex,
    connected,
    isLivePvP,
    opponentSeat,
    sendMove,
    syncState,
  } = useMultiplayerRoom({
    gameId: game.id,
    mode,
    onRemoteMove: (move) => {
      if (!move || phaseRef.current !== 'playing') return;
      if (Array.isArray(move.board)) {
        setBoard(move.board);
      }
      gameSound.playChessMove();
      if (move.roundWinner === 'X' || move.roundWinner === 'O') {
        setWinLine(move.winLine || null);
        setScores({ x: move.xWins, o: move.oWins, round: move.round });
        setStatus(move.statusText || 'রাউন্ড শেষ!');
        advanceRoundOrFinish(move.xWins, move.oWins, move.round);
      } else if (move.roundWinner === 'draw') {
        setScores({ x: move.xWins, o: move.oWins, round: move.round });
        setStatus('রাউন্ড ড্র!');
        advanceRoundOrFinish(move.xWins, move.oWins, move.round);
      } else if (move.nextSymbol) {
        setActiveSymbol(move.nextSymbol);
        setStatus(move.statusText || 'আপনার চাল!');
      }
    },
    onStateSync: (st) => {
      if (!st || typeof st !== 'object') return;
      if (st.action === 'sync_board' && Array.isArray(st.board) && phaseRef.current === 'playing') {
        setBoard(st.board);
        if (st.activeSymbol) setActiveSymbol(st.activeSymbol);
        if (st.scores) setScores(st.scores);
      }
    },
  });

  mySeatRef.current = mySeatIndex;
  const mySymbol: 'X' | 'O' = mySeatIndex === 1 ? 'O' : 'X';
  const oppSymbol: 'X' | 'O' = mySymbol === 'X' ? 'O' : 'X';
  const isMyTurn = phase === 'playing' && activeSymbol === mySymbol && !winLine;
  const oppName = opponentSeat?.name || pickDisplayFallbackName(1);

  // AI turn fires ONLY when opponent seat is a Bot
  useEffect(() => {
    if (phase !== 'playing' || winLine) return;
    const isOppBot = !isLivePvP || Boolean(opponentSeat?.isBot);
    if (!isOppBot || activeSymbol !== oppSymbol) return;

    const t = window.setTimeout(() => {
      const idx = chooseAiSpot(board);
      if (idx < 0) return;
      const nb = [...board];
      nb[idx] = oppSymbol;
      setBoard(nb);
      gameSound.playChessMove();

      const res = checkWinner(nb);
      if (res.winner === oppSymbol) {
        setWinLine(res.line);
        gameSound.playExplosion();
        const nextX = oppSymbol === 'X' ? scores.x + 1 : scores.x;
        const nextO = oppSymbol === 'O' ? scores.o + 1 : scores.o;
        setScores((s) => ({ ...s, x: nextX, o: nextO }));
        setStatus(`${oppName} রাউন্ডটি জিতেছে`);
        advanceRoundOrFinish(nextX, nextO, scores.round);
      } else if (res.winner === 'draw') {
        gameSound.playChip();
        setStatus('রাউন্ড ড্র!');
        advanceRoundOrFinish(scores.x, scores.o, scores.round);
      } else {
        setActiveSymbol(mySymbol);
        setStatus(`রাউন্ড ${scores.round} — আপনার চাল (${mySymbol})`);
      }
    }, humanDelayMs(680, 1550));
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, activeSymbol, board, winLine, isLivePvP, opponentSeat?.isBot]);

  const startMatch = async () => {
    if (stake < meta.minBet || stake > availableBalance) {
      toast.error('ব্যালেন্স বা এন্ট্রি সীমা যাচাই করুন');
      return;
    }
    const ok = await onPlaceWager(stake);
    if (!ok) return;
    gameSound.playChip();
    settledMatchRef.current = false;
    const freshBoard = Array(9).fill(null);
    setBoard(freshBoard);
    setWinLine(null);
    setScores({ x: 0, o: 0, round: 1 });
    setActiveSymbol('X');
    setResultModal(null);
    setPhase('playing');
    setStatus(
      mySymbol === 'X'
        ? 'রাউন্ড ১ — আপনার চাল (X)'
        : `রাউন্ড ১ — ${oppName} (X) চাল দিচ্ছে...`
    );
    syncState({
      action: 'sync_board',
      board: freshBoard,
      activeSymbol: 'X',
      scores: { x: 0, o: 0, round: 1 },
    });
  };

  const handleTap = (idx: number) => {
    if (!isMyTurn || board[idx] !== null) return;
    const nb = [...board];
    nb[idx] = mySymbol;
    setBoard(nb);
    gameSound.playGemFind(2);

    const res = checkWinner(nb);
    if (res.winner === mySymbol) {
      setWinLine(res.line);
      gameSound.playCashout();
      const nextX = mySymbol === 'X' ? scores.x + 1 : scores.x;
      const nextO = mySymbol === 'O' ? scores.o + 1 : scores.o;
      setScores((s) => ({ ...s, x: nextX, o: nextO }));
      setStatus('আপনি রাউন্ড জিতেছেন!');
      sendMove({
        board: nb,
        roundWinner: mySymbol,
        winLine: res.line,
        xWins: nextX,
        oWins: nextO,
        round: scores.round,
        statusText: `${oppName} রাউন্ড জিতেছে`,
      });
      advanceRoundOrFinish(nextX, nextO, scores.round);
    } else if (res.winner === 'draw') {
      gameSound.playChip();
      setStatus('রাউন্ড ড্র!');
      sendMove({
        board: nb,
        roundWinner: 'draw',
        winLine: null,
        xWins: scores.x,
        oWins: scores.o,
        round: scores.round,
        statusText: 'রাউন্ড ড্র!',
      });
      advanceRoundOrFinish(scores.x, scores.o, scores.round);
    } else {
      setActiveSymbol(oppSymbol);
      setStatus(`${oppName} চাল দিচ্ছে (${oppSymbol})...`);
      sendMove({
        board: nb,
        nextSymbol: oppSymbol,
        statusText: `রাউন্ড ${scores.round} — আপনার চাল (${oppSymbol})`,
      });
    }
  };

  const myScoreDisplay = mySymbol === 'X' ? scores.x : scores.o;
  const oppScoreDisplay = mySymbol === 'X' ? scores.o : scores.x;

  return (
    <div className="space-y-3">
      <MultiplayerTableStrip room={room} mySeatIndex={mySeatIndex} connected={connected} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 bg-[#0b1322] border border-white/10 rounded-2xl p-4 sm:p-6 flex flex-col items-center">
          <div className="w-full max-w-sm flex items-center justify-between text-xs mb-4 bg-black/40 border border-white/10 rounded-xl px-4 py-2.5">
            <span className="font-black text-emerald-400">
              আপনি ({mySymbol}): {myScoreDisplay}
            </span>
            <span className="text-amber-300 font-bold">রাউন্ড {scores.round}/3</span>
            <span className="font-black text-rose-400 truncate max-w-[130px]">
              {oppName} ({oppSymbol}): {oppScoreDisplay}
            </span>
          </div>

          <p className="text-xs font-semibold text-slate-300 mb-4">{status}</p>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 w-full max-w-[300px] aspect-square">
            {board.map((cell, i) => {
              const isWinCell = winLine?.includes(i);
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleTap(i)}
                  disabled={!isMyTurn || cell !== null}
                  className={`rounded-2xl border-2 flex items-center justify-center text-4xl sm:text-5xl font-black transition cursor-pointer disabled:cursor-default ${
                    isWinCell
                      ? 'bg-emerald-500/25 border-emerald-400 scale-105 shadow-[0_0_24px_rgba(16,185,129,0.45)]'
                      : 'bg-slate-900/90 hover:bg-slate-800 border-white/15'
                  }`}
                >
                  {cell === 'X' && <span className="text-[#FFCC00] drop-shadow">X</span>}
                  {cell === 'O' && <span className="text-sky-400 drop-shadow">O</span>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#0b1322] border border-white/10 rounded-2xl p-4 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-[#FFCC00]" />
            <h3 className="text-sm font-black text-white">Tic-Tac-Toe (Best of 3)</h3>
          </div>
          <p className="text-xs text-slate-400">
            ৩ রাউন্ডের মধ্যে ২ রাউন্ড জিতলে পাবেন ১.৯x রিওয়ার্ড।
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
            {phase === 'playing' ? 'ম্যাচ চলছে...' : 'নতুন ম্যাচ শুরু করুন'}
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
