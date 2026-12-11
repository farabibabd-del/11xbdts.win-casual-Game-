import React, { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Crown, Flag, Play } from 'lucide-react';
import { GameComponentProps, QuickStakeBar, RoundResultData, RoundResultModal } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';
import {
  MultiplayerTableStrip,
  humanDelayMs,
  pickDisplayFallbackName,
  useMultiplayerRoom,
} from '../../hooks/useMultiplayerRoom';

type Side = 'r' | 'b';
interface CheckerPiece {
  side: Side;
  king: boolean;
}
type CBoard = (CheckerPiece | null)[][];
interface CMove {
  fr: number;
  fc: number;
  tr: number;
  tc: number;
  captured?: [number, number];
}

function initCheckersBoard(): CBoard {
  const b: CBoard = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) {
        if (r < 3) b[r][c] = { side: 'b', king: false };
        else if (r > 4) b[r][c] = { side: 'r', king: false };
      }
    }
  }
  return b;
}

function cloneCBoard(b: CBoard): CBoard {
  return b.map((row) => row.map((p) => (p ? { ...p } : null)));
}

function inBounds(r: number, c: number) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function pieceDirections(p: CheckerPiece): number[] {
  if (p.king) return [-1, 1];
  return p.side === 'r' ? [-1] : [1];
}

function getCapturesFrom(b: CBoard, r: number, c: number): CMove[] {
  const p = b[r][c];
  if (!p) return [];
  const opp: Side = p.side === 'r' ? 'b' : 'r';
  const moves: CMove[] = [];
  for (const dr of pieceDirections(p)) {
    for (const dc of [-1, 1]) {
      const mr = r + dr;
      const mc = c + dc;
      const jr = r + 2 * dr;
      const jc = c + 2 * dc;
      if (inBounds(jr, jc) && b[mr]?.[mc]?.side === opp && !b[jr][jc]) {
        moves.push({ fr: r, fc: c, tr: jr, tc: jc, captured: [mr, mc] });
      }
    }
  }
  return moves;
}

function getLegalMoves(b: CBoard, side: Side, forcedPiece?: [number, number] | null): CMove[] {
  if (forcedPiece) {
    return getCapturesFrom(b, forcedPiece[0], forcedPiece[1]);
  }
  const captures: CMove[] = [];
  const steps: CMove[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p || p.side !== side) continue;
      captures.push(...getCapturesFrom(b, r, c));
      for (const dr of pieceDirections(p)) {
        for (const dc of [-1, 1]) {
          const nr = r + dr;
          const nc = c + dc;
          if (inBounds(nr, nc) && !b[nr][nc]) {
            steps.push({ fr: r, fc: c, tr: nr, tc: nc });
          }
        }
      }
    }
  }
  return captures.length > 0 ? captures : steps;
}

function applyCMove(b: CBoard, m: CMove): { board: CBoard; promoted: boolean } {
  const nb = cloneCBoard(b);
  const p = nb[m.fr][m.fc]!;
  nb[m.fr][m.fc] = null;
  if (m.captured) nb[m.captured[0]][m.captured[1]] = null;
  let promoted = false;
  let becameKing = p.king;
  if (!p.king && ((p.side === 'r' && m.tr === 0) || (p.side === 'b' && m.tr === 7))) {
    becameKing = true;
    promoted = true;
  }
  nb[m.tr][m.tc] = { side: p.side, king: becameKing };
  return { board: nb, promoted };
}

function evalBoard(b: CBoard): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p) continue;
      const val = p.king ? 180 : 100 + (p.side === 'b' ? r * 4 : (7 - r) * 4);
      score += p.side === 'b' ? val : -val;
    }
  }
  return score;
}

function pickAiMove(b: CBoard, aiSide: Side, forced?: [number, number] | null): CMove | null {
  const legal = getLegalMoves(b, aiSide, forced);
  if (legal.length === 0) return null;
  const oppSide: Side = aiSide === 'b' ? 'r' : 'b';
  let best = legal[0];
  let bestScore = -Infinity;
  for (const m of legal) {
    const { board: nb } = applyCMove(b, m);
    const replies = getLegalMoves(nb, oppSide);
    let worstReply = aiSide === 'b' ? evalBoard(nb) : -evalBoard(nb);
    for (const r of replies) {
      const { board: nb2 } = applyCMove(nb, r);
      const s = aiSide === 'b' ? evalBoard(nb2) : -evalBoard(nb2);
      if (s < worstReply) worstReply = s;
    }
    const jitter = Math.random() * 6;
    if (worstReply + jitter > bestScore) {
      bestScore = worstReply + jitter;
      best = m;
    }
  }
  return best;
}

export default function CheckersGame({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const [stake, setStake] = useState(50);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [board, setBoard] = useState<CBoard>(initCheckersBoard);
  const [turn, setTurn] = useState<Side>('r');
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [forcedChain, setForcedChain] = useState<[number, number] | null>(null);
  const [statusText, setStatusText] = useState('শুরু করতে এন্ট্রি নির্ধারণ করে Start Match চাপুন');
  const [resultModal, setResultModal] = useState<RoundResultData | null>(null);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const settledRef = useRef(false);

  const counts = useMemo(() => {
    let r = 0;
    let b = 0;
    for (const row of board) {
      for (const cell of row) {
        if (cell?.side === 'r') r++;
        if (cell?.side === 'b') b++;
      }
    }
    return { r, b };
  }, [board]);

  const finishMatch = async (won: boolean, reason: string, notifyRemote = false) => {
    if (settledRef.current) return;
    settledRef.current = true;
    setPhase('ended');
    if (notifyRemote) {
      sendMove({ finished: true, winnerWonByMe: won, reason });
    }
    let payout = 0;
    let mult = 0;
    try {
      const res = await fetch('/api/games/casual/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ engine: 'checkers', stake, won, multiplier: won ? 2.0 : 0 }),
      });
      const data = await res.json();
      payout = Number(data.payout) || 0;
      mult = Number(data.multiplier) || 0;
    } catch {
      mult = won ? 2.0 : 0;
      payout = won ? stake * 2 : 0;
    }

    if (won) gameSound.playBigWin();
    else gameSound.playLoss();

    setResultModal({
      outcome: won ? 'win' : 'loss',
      betAmount: stake,
      payout,
      multiplier: mult,
      summary: reason,
      scoreLabel: `লাল: ${counts.r} · কালো: ${counts.b}`,
    });

    await onSettleRound({
      betAmount: stake,
      payout,
      multiplier: mult,
      outcome: won ? 'win' : 'loss',
      summary: `Checkers: ${reason}`,
      skipArenaModal: true,
    });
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
        void finishMatch(!move.winnerWonByMe, move.reason || 'ম্যাচ সমাপ্ত হয়েছে', false);
        return;
      }
      if (move.board) {
        setBoard(move.board);
        setSelected(null);
        setForcedChain(move.forcedChain || null);
        if (move.turn) setTurn(move.turn);
        if (move.captured) gameSound.playChessCapture();
        else gameSound.playChessMove();
        if (move.statusText) setStatusText(move.statusText);
      }
    },
    onStateSync: (st) => {
      if (!st || typeof st !== 'object') return;
      if (st.action === 'sync_board' && Array.isArray(st.board) && phaseRef.current === 'playing') {
        setBoard(st.board);
        setTurn(st.turn || 'r');
      }
    },
  });

  const mySide: Side = mySeatIndex === 1 ? 'b' : 'r';
  const oppSide: Side = mySide === 'r' ? 'b' : 'r';
  const oppName = opponentSeat?.name || pickDisplayFallbackName(1);

  const legalMoves = useMemo(
    () => (phase === 'playing' && turn === mySide ? getLegalMoves(board, mySide, forcedChain) : []),
    [board, phase, turn, mySide, forcedChain]
  );

  const selectedTargets = useMemo(() => {
    if (!selected) return new Map<string, CMove>();
    const map = new Map<string, CMove>();
    for (const m of legalMoves) {
      if (m.fr === selected[0] && m.fc === selected[1]) {
        map.set(`${m.tr},${m.tc}`, m);
      }
    }
    return map;
  }, [legalMoves, selected]);

  useEffect(() => {
    if (phase !== 'playing' || turn !== oppSide) return;
    const isOppBot = !isLivePvP || Boolean(opponentSeat?.isBot);
    if (!isOppBot) return;

    const t = window.setTimeout(() => {
      const move = pickAiMove(board, oppSide, forcedChain);
      if (!move) {
        void finishMatch(true, `${oppName}-এর কোনো বৈধ চাল নেই — আপনি জয়ী!`);
        return;
      }
      const { board: nextBoard, promoted } = applyCMove(board, move);
      if (move.captured) gameSound.playChessCapture();
      else gameSound.playChessMove();

      if (move.captured && !promoted) {
        const more = getCapturesFrom(nextBoard, move.tr, move.tc);
        if (more.length > 0) {
          setBoard(nextBoard);
          setForcedChain([move.tr, move.tc]);
          setStatusText(`${oppName} ডাবল জাম্প করছে...`);
          return;
        }
      }

      setBoard(nextBoard);
      setForcedChain(null);

      const playerReplies = getLegalMoves(nextBoard, mySide, null);
      if (playerReplies.length === 0) {
        void finishMatch(false, `আপনার কোনো চাল বাকি নেই — ${oppName} জয়ী।`);
      } else {
        setTurn(mySide);
        setStatusText(
          playerReplies.some((m) => m.captured)
            ? 'আপনার চাল! ক্যাপচার করা বাধ্যতামূলক।'
            : `আপনার চাল (${mySide === 'r' ? 'লাল' : 'সাদা'}) ঘুঁটি সিলেক্ট করুন।`
        );
      }
    }, humanDelayMs(760, 1720));
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, turn, board, forcedChain, oppSide, isLivePvP, opponentSeat?.isBot]);

  const startMatch = async () => {
    if (stake < meta.minBet || stake > availableBalance) {
      toast.error('ব্যালেন্স পর্যাপ্ত নয় অথবা এন্ট্রি সীমা ঠিক করুন');
      return;
    }
    const ok = await onPlaceWager(stake);
    if (!ok) return;
    gameSound.playChip();
    settledRef.current = false;
    const freshBoard = initCheckersBoard();
    setBoard(freshBoard);
    setTurn('r');
    setSelected(null);
    setForcedChain(null);
    setResultModal(null);
    setPhase('playing');
    setStatusText(
      mySide === 'r'
        ? 'আপনার চাল — যেকোনো লাল ঘুঁটি চাপুন।'
        : `${oppName} (লাল) প্রথম চাল দিচ্ছে...`
    );
    syncState({ action: 'sync_board', board: freshBoard, turn: 'r' });
  };

  const handleCellClick = (r: number, c: number) => {
    if (phase !== 'playing' || turn !== mySide) return;

    const targetMove = selectedTargets.get(`${r},${c}`);
    if (targetMove) {
      const { board: nextBoard, promoted } = applyCMove(board, targetMove);
      if (targetMove.captured) gameSound.playChessCapture();
      else gameSound.playChessMove();

      if (targetMove.captured && !promoted) {
        const extraCaptures = getCapturesFrom(nextBoard, targetMove.tr, targetMove.tc);
        if (extraCaptures.length > 0) {
          setBoard(nextBoard);
          setSelected([targetMove.tr, targetMove.tc]);
          setForcedChain([targetMove.tr, targetMove.tc]);
          setStatusText('আরও একটি জাম্প আছে! ক্যাপচার চালিয়ে যান।');
          sendMove({
            board: nextBoard,
            turn: mySide,
            forcedChain: [targetMove.tr, targetMove.tc],
            captured: Boolean(targetMove.captured),
            statusText: `${opponentSeat?.name || 'প্রতিপক্ষ'} ডাবল জাম্প করছে...`,
          });
          return;
        }
      }

      setBoard(nextBoard);
      setSelected(null);
      setForcedChain(null);

      const oppMoves = getLegalMoves(nextBoard, oppSide, null);
      if (oppMoves.length === 0) {
        sendMove({ board: nextBoard, turn: oppSide, captured: Boolean(targetMove.captured) });
        void finishMatch(true, 'সব ঘুঁটি হারিয়ে প্রতিপক্ষ পরাজিত হয়েছে — আপনি জয়ী!', true);
      } else {
        setTurn(oppSide);
        setStatusText(`${oppName} ভাবছে...`);
        sendMove({
          board: nextBoard,
          turn: oppSide,
          forcedChain: null,
          captured: Boolean(targetMove.captured),
          statusText: oppMoves.some((m) => m.captured)
            ? 'আপনার চাল! ক্যাপচার বাধ্যতামূলক।'
            : 'আপনার চাল — ঘুঁটি সিলেক্ট করুন।',
        });
      }
      return;
    }

    const piece = board[r][c];
    if (piece?.side === mySide) {
      if (forcedChain && (forcedChain[0] !== r || forcedChain[1] !== c)) return;
      const canMoveThis = legalMoves.some((m) => m.fr === r && m.fc === c);
      if (canMoveThis) {
        setSelected([r, c]);
        gameSound.playChip();
      } else if (legalMoves.some((m) => m.captured)) {
        toast('ক্যাপচার (জাম্প) থাকা ঘুঁটি আগে চালতে হবে');
      }
    }
  };

  return (
    <div className="space-y-3">
      <MultiplayerTableStrip room={room} mySeatIndex={mySeatIndex} connected={connected} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 bg-[#0b1322] border border-white/10 rounded-2xl p-3 sm:p-5 flex flex-col items-center">
          <div className="w-full flex items-center justify-between gap-2 mb-3 text-xs">
            <div className="flex items-center gap-2 font-bold">
              <span
                className={`inline-block w-3 h-3 rounded-full ring-2 ${
                  mySide === 'r' ? 'bg-rose-500 ring-rose-300' : 'bg-stone-200 ring-stone-400'
                }`}
              />
              <span>আপনি ({mySide === 'r' ? counts.r : counts.b})</span>
            </div>
            <span className="text-amber-300 font-semibold text-center truncate px-2">{statusText}</span>
            <div className="flex items-center gap-2 font-bold">
              <span className="truncate max-w-[110px]">
                {oppName} ({mySide === 'r' ? counts.b : counts.r})
              </span>
              <span
                className={`inline-block w-3 h-3 rounded-full ring-2 ${
                  mySide === 'r' ? 'bg-stone-200 ring-stone-400' : 'bg-rose-500 ring-rose-300'
                }`}
              />
            </div>
          </div>

          <div className="w-full max-w-[440px] aspect-square rounded-xl overflow-hidden border-4 border-[#452715] shadow-2xl grid grid-cols-8 grid-rows-8">
            {board.map((row, r) =>
              row.map((piece, c) => {
                const dark = (r + c) % 2 === 1;
                const isSelected = selected?.[0] === r && selected?.[1] === c;
                const targetMove = selectedTargets.get(`${r},${c}`);
                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    onClick={() => handleCellClick(r, c)}
                    className={`relative flex items-center justify-center transition ${
                      dark ? 'bg-[#6b3e21]' : 'bg-[#edd8b7]'
                    } ${isSelected ? 'ring-2 ring-inset ring-amber-400 bg-amber-900/60' : ''} ${
                      targetMove ? 'cursor-pointer' : dark ? 'cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    {targetMove && (
                      <span
                        className={`absolute w-4 h-4 sm:w-5 sm:h-5 rounded-full ${
                          targetMove.captured
                            ? 'bg-rose-400/80 ring-4 ring-rose-300/40 animate-pulse'
                            : 'bg-emerald-400/75 ring-4 ring-emerald-300/35'
                        }`}
                      />
                    )}
                    {piece && (
                      <div
                        className={`w-[76%] h-[76%] rounded-full flex items-center justify-center shadow-[0_4px_8px_rgba(0,0,0,0.55),inset_0_2px_4px_rgba(255,255,255,0.4)] border-2 transition-transform ${
                          piece.side === 'r'
                            ? 'bg-gradient-to-br from-rose-500 to-red-800 border-rose-300 text-amber-200'
                            : 'bg-gradient-to-br from-stone-100 to-stone-400 border-white text-amber-700'
                        } ${isSelected ? 'scale-110' : ''}`}
                      >
                        {piece.king && <Crown size={14} className="drop-shadow" />}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#0b1322] border border-white/10 rounded-2xl p-4 space-y-4">
          <div>
            <h3 className="text-sm font-black text-white">Checkers (8x8 বোর্ড)</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              প্রতিপক্ষের সব ঘুঁটি ক্যাপচার করুন বা চাল বন্ধ করে জিতে নিন ২.০x পুরস্কার।
            </p>
          </div>

          <QuickStakeBar
            stake={stake}
            onChange={setStake}
            min={meta.minBet}
            max={meta.maxBet}
            disabled={phase === 'playing'}
          />

          {phase !== 'playing' ? (
            <button
              type="button"
              onClick={() => void startMatch()}
              className="w-full py-3 rounded-xl bg-[#FFCC00] hover:bg-[#ffd633] text-black font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition shadow-lg"
            >
              <Play size={16} className="fill-current" />
              ম্যাচ শুরু করুন (Win 2.0x)
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void finishMatch(false, 'আপনি ম্যাচ ছেড়ে দিয়েছেন।', isLivePvP)}
              className="w-full py-2.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              <Flag size={14} />
              ম্যাচ সমাপ্ত করুন
            </button>
          )}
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
