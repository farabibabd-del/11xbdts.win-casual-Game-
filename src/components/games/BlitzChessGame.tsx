import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Clock, Crown, Flag, Play } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';
import {
  MultiplayerTableStrip,
  humanDelayMs,
  pickDisplayFallbackName,
  useMultiplayerRoom,
} from '../../hooks/useMultiplayerRoom';

type Color = 'w' | 'b';
type PieceType = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K';
interface Piece {
  color: Color;
  type: PieceType;
}
type Board = (Piece | null)[][];
interface Move {
  fr: number;
  fc: number;
  tr: number;
  tc: number;
}

const PIECE_GLYPH: Record<Color, Record<PieceType, string>> = {
  w: { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' },
  b: { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' },
};

const PIECE_VAL: Record<PieceType, number> = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

function createInitialBoard(): Board {
  const back: PieceType[] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
  const b: Board = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let c = 0; c < 8; c++) {
    b[0][c] = { color: 'b', type: back[c] };
    b[1][c] = { color: 'b', type: 'P' };
    b[6][c] = { color: 'w', type: 'P' };
    b[7][c] = { color: 'w', type: back[c] };
  }
  return b;
}

function cloneBoard(b: Board): Board {
  return b.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function applyMove(b: Board, m: Move): Board {
  const nb = cloneBoard(b);
  const p = nb[m.fr][m.fc];
  if (!p) return nb;
  nb[m.tr][m.tc] =
    p.type === 'P' && (m.tr === 0 || m.tr === 7) ? { color: p.color, type: 'Q' } : p;
  nb[m.fr][m.fc] = null;
  return nb;
}

function inBounds(r: number, c: number) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function pseudoMovesFor(b: Board, r: number, c: number): Move[] {
  const p = b[r][c];
  if (!p) return [];
  const moves: Move[] = [];
  const opp: Color = p.color === 'w' ? 'b' : 'w';

  if (p.type === 'P') {
    const dir = p.color === 'w' ? -1 : 1;
    const startRow = p.color === 'w' ? 6 : 1;
    if (inBounds(r + dir, c) && !b[r + dir][c]) {
      moves.push({ fr: r, fc: c, tr: r + dir, tc: c });
      if (r === startRow && !b[r + 2 * dir][c]) {
        moves.push({ fr: r, fc: c, tr: r + 2 * dir, tc: c });
      }
    }
    for (const dc of [-1, 1]) {
      if (inBounds(r + dir, c + dc) && b[r + dir][c + dc]?.color === opp) {
        moves.push({ fr: r, fc: c, tr: r + dir, tc: c + dc });
      }
    }
  } else if (p.type === 'N') {
    for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(nr, nc) && b[nr][nc]?.color !== p.color) {
        moves.push({ fr: r, fc: c, tr: nr, tc: nc });
      }
    }
  } else if (p.type === 'K') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc) && b[nr][nc]?.color !== p.color) {
          moves.push({ fr: r, fc: c, tr: nr, tc: nc });
        }
      }
    }
  } else {
    const dirs =
      p.type === 'B'
        ? [[-1, -1], [-1, 1], [1, -1], [1, 1]]
        : p.type === 'R'
        ? [[-1, 0], [1, 0], [0, -1], [0, 1]]
        : [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const target = b[nr][nc];
        if (!target) {
          moves.push({ fr: r, fc: c, tr: nr, tc: nc });
        } else {
          if (target.color === opp) moves.push({ fr: r, fc: c, tr: nr, tc: nc });
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  }
  return moves;
}

function isKingInCheck(b: Board, color: Color): boolean {
  let kr = -1;
  let kc = -1;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (b[r][c]?.color === color && b[r][c]?.type === 'K') {
        kr = r;
        kc = c;
      }
    }
  }
  if (kr === -1) return true;
  const opp: Color = color === 'w' ? 'b' : 'w';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (b[r][c]?.color === opp) {
        if (pseudoMovesFor(b, r, c).some((m) => m.tr === kr && m.tc === kc)) return true;
      }
    }
  }
  return false;
}

function legalMovesForColor(b: Board, color: Color): Move[] {
  const res: Move[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (b[r][c]?.color === color) {
        for (const m of pseudoMovesFor(b, r, c)) {
          const nb = applyMove(b, m);
          if (!isKingInCheck(nb, color)) res.push(m);
        }
      }
    }
  }
  return res;
}

function evaluateBoard(b: Board): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p) continue;
      const centerBonus = r >= 2 && r <= 5 && c >= 2 && c <= 5 ? 14 : 0;
      const v = PIECE_VAL[p.type] + centerBonus;
      score += p.color === 'b' ? v : -v;
    }
  }
  return score;
}

function pickBestMoveFor(b: Board, aiColor: Color): Move | null {
  const aiMoves = legalMovesForColor(b, aiColor);
  if (aiMoves.length === 0) return null;
  const oppColor: Color = aiColor === 'b' ? 'w' : 'b';
  let bestMove = aiMoves[0];
  let bestVal = -Infinity;

  for (const m of aiMoves) {
    const nb = applyMove(b, m);
    const oppReplies = legalMovesForColor(nb, oppColor);
    let worstForAi = aiColor === 'b' ? evaluateBoard(nb) : -evaluateBoard(nb);
    if (oppReplies.length === 0) {
      worstForAi = isKingInCheck(nb, oppColor) ? 99999 : 0;
    } else {
      worstForAi = Infinity;
      for (const rm of oppReplies.slice(0, 26)) {
        const sc = aiColor === 'b' ? evaluateBoard(applyMove(nb, rm)) : -evaluateBoard(applyMove(nb, rm));
        if (sc < worstForAi) worstForAi = sc;
      }
    }
    const jitter = Math.random() * 6;
    if (worstForAi + jitter > bestVal) {
      bestVal = worstForAi + jitter;
      bestMove = m;
    }
  }
  return bestMove;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function toAlg(m: Move, captured: boolean): string {
  const from = `${FILES[m.fc]}${8 - m.fr}`;
  const to = `${FILES[m.tc]}${8 - m.tr}`;
  return captured ? `${from}×${to}` : `${from}→${to}`;
}

export default function BlitzChessGame({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState<number>(50);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [board, setBoard] = useState<Board>(createInitialBoard);
  const [turn, setTurn] = useState<Color>('w');
  const [selected, setSelected] = useState<{ r: number; c: number } | null>(null);
  const [whiteClock, setWhiteClock] = useState<number>(180);
  const [blackClock, setBlackClock] = useState<number>(180);
  const [capturedByWhite, setCapturedByWhite] = useState<PieceType[]>([]);
  const [capturedByBlack, setCapturedByBlack] = useState<PieceType[]>([]);
  const [moveHistory, setMoveHistory] = useState<string[]>([]);
  const [statusMsg, setStatusMsg] = useState<string>('White Moves First · 3:00 Blitz');

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const settledRef = useRef(false);

  const settleChess = async (outcome: 'win' | 'loss' | 'push', summary: string, notifyRemote = false) => {
    if (settledRef.current) return;
    settledRef.current = true;
    setPhase('ended');
    setStatusMsg(summary);
    if (notifyRemote) {
      sendMove({ finished: true, outcomeForSender: outcome, summary });
    }
    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'blitz_chess',
          stake,
          won: outcome === 'win',
          multiplier: outcome === 'win' ? 2.2 : outcome === 'push' ? 1.0 : 0,
        }),
      });
      const data = await res.json();
      const payout = outcome === 'push' ? stake : Number(data.payout) || 0;
      const mult = outcome === 'push' ? 1 : Number(data.multiplier) || 0;
      if (outcome === 'win') {
        gameSound.playBigWin();
        toast.success(`চেকমেট! জয় ৳${payout.toFixed(2)}`);
      } else if (outcome === 'loss') {
        gameSound.playLoss();
      }
      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome,
        summary: `Blitz Chess • ${summary}`,
      });
    } catch {
      toast.error('চেস রেজাল্ট সেভ করা যায়নি');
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
      if (move.finished) {
        const oppRes = move.outcomeForSender as 'win' | 'loss' | 'push';
        const myRes: 'win' | 'loss' | 'push' =
          oppRes === 'win' ? 'loss' : oppRes === 'loss' ? 'win' : 'push';
        void settleChess(myRes, move.summary || 'Match Finished', false);
        return;
      }
      if (move.board) {
        setBoard(move.board);
        setSelected(null);
        if (move.turn) setTurn(move.turn);
        if (move.capturedType && move.capturedBy === 'w') {
          setCapturedByWhite((prev) => [...prev, move.capturedType]);
        } else if (move.capturedType && move.capturedBy === 'b') {
          setCapturedByBlack((prev) => [...prev, move.capturedType]);
        }
        if (move.alg) {
          setMoveHistory((prev) => [...prev, move.alg]);
        }
        if (move.capturedType) gameSound.playChessCapture();
        else gameSound.playChessMove();
        if (move.statusMsg) setStatusMsg(move.statusMsg);
      }
    },
    onStateSync: (st) => {
      if (!st || typeof st !== 'object') return;
      if (st.action === 'sync_board' && Array.isArray(st.board) && phaseRef.current === 'playing') {
        setBoard(st.board);
        setTurn(st.turn || 'w');
      }
    },
  });

  const myColor: Color = mySeatIndex === 1 ? 'b' : 'w';
  const oppColor: Color = myColor === 'w' ? 'b' : 'w';
  const oppName = opponentSeat?.name || pickDisplayFallbackName(1);

  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setInterval(() => {
      if (turn === 'w') {
        setWhiteClock((t) => {
          if (t <= 1) {
            void settleChess(myColor === 'w' ? 'loss' : 'win', 'White Flagged on Time');
            return 0;
          }
          return t - 1;
        });
      } else {
        setBlackClock((t) => {
          if (t <= 1) {
            void settleChess(myColor === 'b' ? 'loss' : 'win', 'Black Flagged on Time');
            return 0;
          }
          return t - 1;
        });
      }
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, turn, myColor]);

  // AI auto-move fires only when opponent seat is a Bot
  useEffect(() => {
    if (phase !== 'playing' || turn !== oppColor) return;
    const isOppBot = !isLivePvP || Boolean(opponentSeat?.isBot);
    if (!isOppBot) return;

    const timer = window.setTimeout(() => {
      const aiMove = pickBestMoveFor(board, oppColor);
      if (!aiMove) {
        void settleChess('win', `${oppName} has no legal moves`);
        return;
      }
      const aiCaptured = board[aiMove.tr][aiMove.tc];
      if (aiCaptured) {
        gameSound.playChessCapture();
        if (oppColor === 'b') setCapturedByBlack((prev) => [...prev, aiCaptured.type]);
        else setCapturedByWhite((prev) => [...prev, aiCaptured.type]);
      } else {
        gameSound.playChessMove();
      }
      setMoveHistory((prev) => [...prev, toAlg(aiMove, Boolean(aiCaptured))]);

      const afterAi = applyMove(board, aiMove);
      setBoard(afterAi);

      const myLegal = legalMovesForColor(afterAi, myColor);
      if (myLegal.length === 0) {
        if (isKingInCheck(afterAi, myColor)) {
          void settleChess('loss', `Checkmate! ${oppName} Wins`);
        } else {
          void settleChess('push', 'Stalemate Draw');
        }
        return;
      }
      setTurn(myColor);
      setStatusMsg(
        isKingInCheck(afterAi, myColor)
          ? 'Your King is in CHECK!'
          : `Your Turn (${myColor === 'w' ? 'White' : 'Black'})`
      );
    }, humanDelayMs(750, 1950));

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, turn, board, oppColor, isLivePvP, opponentSeat?.isBot]);

  const legalMoves = phase === 'playing' && turn === myColor ? legalMovesForColor(board, myColor) : [];
  const selectedTargets = selected
    ? legalMoves.filter((m) => m.fr === selected.r && m.fc === selected.c)
    : [];

  const whiteInCheck = phase === 'playing' && isKingInCheck(board, 'w');
  const blackInCheck = phase === 'playing' && isKingInCheck(board, 'b');

  const handleSquareClick = (r: number, c: number) => {
    if (phase !== 'playing' || turn !== myColor) return;

    const chosenMove = selectedTargets.find((m) => m.tr === r && m.tc === c);
    if (chosenMove) {
      const capturedPiece = board[chosenMove.tr][chosenMove.tc];
      if (capturedPiece) {
        gameSound.playChessCapture();
        if (myColor === 'w') setCapturedByWhite((prev) => [...prev, capturedPiece.type]);
        else setCapturedByBlack((prev) => [...prev, capturedPiece.type]);
      } else {
        gameSound.playChessMove();
      }
      const alg = toAlg(chosenMove, Boolean(capturedPiece));
      setMoveHistory((prev) => [...prev, alg]);

      const nextBoard = applyMove(board, chosenMove);
      setBoard(nextBoard);
      setSelected(null);

      const oppLegal = legalMovesForColor(nextBoard, oppColor);
      if (oppLegal.length === 0) {
        sendMove({
          board: nextBoard,
          turn: oppColor,
          capturedType: capturedPiece?.type,
          capturedBy: myColor,
          alg,
        });
        if (isKingInCheck(nextBoard, oppColor)) {
          void settleChess('win', `Checkmate! ${myColor === 'w' ? 'White' : 'Black'} Wins`, true);
        } else {
          void settleChess('push', 'Stalemate Draw', true);
        }
        return;
      }

      const oppChecked = isKingInCheck(nextBoard, oppColor);
      setTurn(oppColor);
      setStatusMsg(oppChecked ? `Check! ${oppName} thinking...` : `${oppName} thinking...`);
      sendMove({
        board: nextBoard,
        turn: oppColor,
        capturedType: capturedPiece?.type,
        capturedBy: myColor,
        alg,
        statusMsg: oppChecked
          ? 'Your King is in CHECK!'
          : `Your Turn (${oppColor === 'w' ? 'White' : 'Black'})`,
      });
      return;
    }

    const piece = board[r][c];
    if (piece?.color === myColor) {
      gameSound.playClick();
      setSelected({ r, c });
    } else {
      setSelected(null);
    }
  };

  const handleStart = async () => {
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`বেট ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }
    gameSound.playChip();
    const ok = await onPlaceWager(stake);
    if (!ok) {
      toast.error('ম্যাচ শুরু করা যায়নি');
      return;
    }
    settledRef.current = false;
    const freshBoard = createInitialBoard();
    setBoard(freshBoard);
    setTurn('w');
    setSelected(null);
    setWhiteClock(180);
    setBlackClock(180);
    setCapturedByWhite([]);
    setCapturedByBlack([]);
    setMoveHistory([]);
    setStatusMsg(
      myColor === 'w' ? 'Your Turn (White) · 3:00 Blitz' : `${oppName} (White) Moves First`
    );
    setPhase('playing');
    syncState({ action: 'sync_board', board: freshBoard, turn: 'w' });
  };

  const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="space-y-4">
      <MultiplayerTableStrip room={room} mySeatIndex={mySeatIndex} connected={connected} />

      <div className="bg-stone-950 border-2 border-amber-500/35 rounded-2xl p-4 sm:p-6 shadow-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-black text-amber-300">
            <Crown size={16} />
            <span>{statusMsg}</span>
          </div>
          <div className="flex items-center gap-3 font-mono tabular-nums font-black">
            <span className="px-2.5 py-1 rounded-lg bg-zinc-800 border border-white/15 text-gray-200 flex items-center gap-1">
              <Clock size={12} /> {myColor === 'b' ? 'You (B)' : `${oppName} (B)`} {fmt(blackClock)}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-stone-950 flex items-center gap-1">
              <Clock size={12} /> {myColor === 'w' ? 'You (W)' : `${oppName} (W)`} {fmt(whiteClock)}
            </span>
          </div>
        </div>

        <div className="max-w-[420px] mx-auto flex items-center justify-between text-sm min-h-[20px] px-1">
          <span className="text-gray-300 tracking-wide">
            {capturedByBlack.map((t, i) => (
              <span key={i}>{PIECE_GLYPH.w[t]}</span>
            ))}
          </span>
          <span className="text-[11px] font-mono text-gray-400">
            {moveHistory.length > 0 ? `Last: ${moveHistory[moveHistory.length - 1]}` : '3+0 Blitz'}
          </span>
        </div>

        {/* 8x8 Chess Board (flipped naturally if player is Black) */}
        <div className="max-w-[420px] mx-auto grid grid-cols-8 border-4 border-amber-800 rounded-lg overflow-hidden shadow-2xl select-none">
          {Array.from({ length: 8 }, (_, vr) =>
            Array.from({ length: 8 }, (_, vc) => {
              const r = myColor === 'b' ? 7 - vr : vr;
              const c = myColor === 'b' ? 7 - vc : vc;
              const piece = board[r][c];
              const isDark = (r + c) % 2 === 1;
              const isSel = selected?.r === r && selected?.c === c;
              const isTarget = selectedTargets.some((m) => m.tr === r && m.tc === c);
              const isCheckedKing =
                piece?.type === 'K' &&
                ((piece.color === 'w' && whiteInCheck) || (piece.color === 'b' && blackInCheck));
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => handleSquareClick(r, c)}
                  className={`aspect-square flex items-center justify-center relative text-2xl sm:text-3xl leading-none transition ${
                    isCheckedKing
                      ? 'bg-red-600/85 ring-2 ring-red-300 inset-0'
                      : isSel
                      ? 'bg-amber-400'
                      : isDark
                      ? 'bg-[#7c4d2b]'
                      : 'bg-[#ead2ac]'
                  } ${phase === 'playing' ? 'cursor-pointer' : ''}`}
                >
                  {isTarget && (
                    <span
                      className={`absolute rounded-full pointer-events-none ${
                        piece
                          ? 'inset-1 border-2 border-emerald-500'
                          : 'w-3 h-3 bg-emerald-600/75'
                      }`}
                    />
                  )}
                  {piece && (
                    <span
                      className={
                        piece.color === 'w'
                          ? 'text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.85)]'
                          : 'text-slate-950 drop-shadow-[0_1px_1px_rgba(255,255,255,0.45)]'
                      }
                    >
                      {PIECE_GLYPH[piece.color][piece.type]}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="max-w-[420px] mx-auto flex flex-wrap items-center justify-between gap-2 text-sm min-h-[20px] px-1">
          <span className="text-amber-300 tracking-wide">
            {capturedByWhite.map((t, i) => (
              <span key={i}>{PIECE_GLYPH.b[t]}</span>
            ))}
          </span>
          {moveHistory.length > 0 && (
            <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-gray-400 overflow-x-auto">
              {moveHistory.slice(-5).map((mv, idx) => (
                <span key={idx} className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10">
                  {mv}
                </span>
              ))}
            </div>
          )}
        </div>

        {phase === 'playing' && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => void settleChess('loss', 'Player Resigned', isLivePvP)}
              className="px-4 py-1.5 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Flag size={13} /> Resign Match
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-black/45 border border-white/10 rounded-2xl p-4 items-center">
        <div className="md:col-span-8">
          <QuickStakeBar
            stake={stake}
            onChange={setStake}
            min={meta.minBet}
            max={meta.maxBet}
            disabled={phase === 'playing'}
          />
        </div>
        <div className="md:col-span-4">
          <button
            type="button"
            disabled={phase === 'playing'}
            onClick={handleStart}
            className="w-full py-4 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-base flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
          >
            <Play size={17} />
            <span>{phase === 'playing' ? 'BLITZ IN PROGRESS' : `START CHESS (৳${stake})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
