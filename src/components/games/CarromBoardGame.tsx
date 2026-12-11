import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Crosshair, RotateCcw, Sparkles } from 'lucide-react';
import { GameComponentProps, QuickStakeBar } from './GameSharedUI';
import { gameSound } from '../../utils/gameSound';
import {
  MultiplayerTableStrip,
  humanDelayMs,
  pickDisplayFallbackName,
  useMultiplayerRoom,
} from '../../hooks/useMultiplayerRoom';

type DiscKind = 'white' | 'black' | 'queen' | 'striker';

interface Disc {
  id: string;
  kind: DiscKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  active: boolean;
}

const BOARD_SIZE = 560;
const RIM = 38;
const PLAY_MIN = RIM;
const PLAY_MAX = BOARD_SIZE - RIM;
const CENTER = BOARD_SIZE / 2;
const PUCK_R = 13.5;
const STRIKER_R = 17;
const POCKET_R = 23;
const PLAYER_BASELINE_Y = PLAY_MAX - 62;
const BOT_BASELINE_Y = PLAY_MIN + 62;

const POCKETS = [
  { x: PLAY_MIN + 19, y: PLAY_MIN + 19 },
  { x: PLAY_MAX - 19, y: PLAY_MIN + 19 },
  { x: PLAY_MIN + 19, y: PLAY_MAX - 19 },
  { x: PLAY_MAX - 19, y: PLAY_MAX - 19 },
];

function createInitialPucks(): Disc[] {
  const discs: Disc[] = [];
  // Queen at exact center
  discs.push({
    id: 'queen',
    kind: 'queen',
    x: CENTER,
    y: CENTER,
    vx: 0,
    vy: 0,
    r: PUCK_R,
    active: true,
  });

  const step = PUCK_R * 2.08;
  // Inner ring (6 alternating white/black)
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    discs.push({
      id: `r1-${i}`,
      kind: i % 2 === 0 ? 'white' : 'black',
      x: CENTER + Math.cos(ang) * step,
      y: CENTER + Math.sin(ang) * step,
      vx: 0,
      vy: 0,
      r: PUCK_R,
      active: true,
    });
  }
  // Outer ring (12 alternating for 19 total discs)
  for (let i = 0; i < 12; i++) {
    const ang = (i * Math.PI) / 6;
    const dist = i % 2 === 0 ? step * 2 : step * 1.732;
    discs.push({
      id: `r2-${i}`,
      kind: i % 2 === 0 ? 'white' : 'black',
      x: CENTER + Math.cos(ang) * dist,
      y: CENTER + Math.sin(ang) * dist,
      vx: 0,
      vy: 0,
      r: PUCK_R,
      active: true,
    });
  }
  return discs;
}

export default function CarromBoardGame({
  game,
  meta,
  mode,
  availableBalance,
  onPlaceWager,
  onSettleRound,
}: GameComponentProps) {
  const isFreestyle = game.id.includes('freestyle');
  const TARGET_SCORE = isFreestyle ? 80 : 60;

  const [seatCount, setSeatCount] = useState<2 | 4>(2);
  const { room, mySeatIndex, connected, opponentSeat } = useMultiplayerRoom({
    gameId: game.id,
    mode,
    seatCount,
  });
  const oppLabel = opponentSeat?.name || pickDisplayFallbackName(1);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stake, setStake] = useState<number>(50);
  const [matchActive, setMatchActive] = useState(false);
  const [winner, setWinner] = useState<'player' | 'bot' | null>(null);

  const [turn, setTurn] = useState<'player' | 'bot'>('player');
  const [isSimulating, setIsSimulating] = useState(false);
  const [strikerX, setStrikerX] = useState<number>(CENTER);
  const [playerScore, setPlayerScore] = useState<number>(0);
  const [botScore, setBotScore] = useState<number>(0);
  const [queenOwner, setQueenOwner] = useState<'none' | 'player' | 'bot'>('none');
  const [statusMsg, setStatusMsg] = useState<string>(
    'খেলা শুরু করতে START MATCH চাপুন — স্লাইডার দিয়ে স্ট্রাইকার বসিয়ে টেনে শট মারুন!'
  );

  // Mutable physics state in ref for smooth 60fps rAF loop
  const stateRef = useRef<{
    discs: Disc[];
    striker: Disc;
    aiming: boolean;
    aimStartX: number;
    aimStartY: number;
    aimCurrX: number;
    aimCurrY: number;
    turn: 'player' | 'bot';
    simulating: boolean;
    playerScore: number;
    botScore: number;
    queenPending: 'none' | 'player' | 'bot';
    queenOwner: 'none' | 'player' | 'bot';
    pottedThisShot: DiscKind[];
    matchActive: boolean;
  }>({
    discs: createInitialPucks(),
    striker: {
      id: 'striker',
      kind: 'striker',
      x: CENTER,
      y: PLAYER_BASELINE_Y,
      vx: 0,
      vy: 0,
      r: STRIKER_R,
      active: true,
    },
    aiming: false,
    aimStartX: CENTER,
    aimStartY: PLAYER_BASELINE_Y,
    aimCurrX: CENTER,
    aimCurrY: PLAYER_BASELINE_Y,
    turn: 'player',
    simulating: false,
    playerScore: 0,
    botScore: 0,
    queenPending: 'none',
    queenOwner: 'none',
    pottedThisShot: [],
    matchActive: false,
  });

  const findClearBaselineX = useCallback((desiredX: number, y: number) => {
    const minX = PLAY_MIN + 92;
    const maxX = PLAY_MAX - 92;
    const clamped = Math.max(minX, Math.min(maxX, desiredX));
    const overlaps = (testX: number) =>
      stateRef.current.discs.some(
        (d) => d.active && Math.hypot(d.x - testX, d.y - y) < d.r + STRIKER_R + 2
      );
    if (!overlaps(clamped)) return clamped;
    for (let offset = 6; offset < 220; offset += 6) {
      if (clamped + offset <= maxX && !overlaps(clamped + offset)) return clamped + offset;
      if (clamped - offset >= minX && !overlaps(clamped - offset)) return clamped - offset;
    }
    return clamped;
  }, []);

  const settleMatch = useCallback(
    async (winSide: 'player' | 'bot', pPts: number, bPts: number) => {
      stateRef.current.matchActive = false;
      setMatchActive(false);
      setWinner(winSide);

      const won = winSide === 'player';
      let payout = 0;
      let mult = 0;
      try {
        const res = await fetch('/api/games/casual/settle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            engine: 'carrom',
            stake,
            won,
            multiplier: won ? 2.0 : 0,
          }),
        });
        const data = await res.json();
        payout = Number(data.payout) || 0;
        mult = Number(data.multiplier) || 0;
      } catch {
        payout = won ? Math.round(stake * 2.0 * 100) / 100 : 0;
        mult = won ? 2.0 : 0;
      }

      if (won) {
        gameSound.playBigWin();
        toast.success(`ক্যারাম চ্যাম্পিয়ন! জিতেছেন ৳${payout.toFixed(2)}`);
        setStatusMsg(`দারুণ শট! আপনি ${pPts}-${bPts} পয়েন্টে জিতেছেন (+৳${payout.toFixed(2)})`);
      } else {
        gameSound.playLoss();
        toast.error(`প্রতিপক্ষ ${bPts}-${pPts} পয়েন্টে জিতেছে!`);
        setStatusMsg(`Opponent জিতেছে (${bPts} vs ${pPts}) — আবার খেলুন!`);
      }

      await onSettleRound({
        betAmount: stake,
        payout,
        multiplier: mult,
        outcome: won ? 'win' : 'loss',
        summary: `Carrom ${pPts}-${bPts} (${won ? 'WIN' : 'OPPONENT'})`,
      });
    },
    [onSettleRound, stake]
  );

  const launchBotShot = useCallback(() => {
    const st = stateRef.current;
    if (!st.matchActive || st.simulating) return;

    const bx = findClearBaselineX(CENTER + (Math.random() - 0.5) * 140, BOT_BASELINE_Y);
    st.striker.x = bx;
    st.striker.y = BOT_BASELINE_Y;
    st.striker.active = true;

    const preferredKinds: DiscKind[] = isFreestyle
      ? ['queen', 'black', 'white']
      : ['black', 'queen'];
    let target: Disc | undefined;
    for (const k of preferredKinds) {
      target = st.discs.find((d) => d.active && d.kind === k);
      if (target) break;
    }
    if (!target) {
      target = st.discs.find((d) => d.active);
    }

    let vx = (Math.random() - 0.5) * 6;
    let vy = 15;
    if (target) {
      let bestPocket = POCKETS[2];
      let bestDist = Infinity;
      for (const p of POCKETS) {
        const dist = Math.hypot(p.x - target.x, p.y - target.y);
        if (dist < bestDist) {
          bestDist = dist;
          bestPocket = p;
        }
      }
      const pDx = target.x - bestPocket.x;
      const pDy = target.y - bestPocket.y;
      const pLen = Math.hypot(pDx, pDy) || 1;
      const aimX = target.x + (pDx / pLen) * (PUCK_R + STRIKER_R * 0.72);
      const aimY = target.y + (pDy / pLen) * (PUCK_R + STRIKER_R * 0.72);

      const sDx = aimX - bx;
      const sDy = aimY - BOT_BASELINE_Y;
      const jitter = (Math.random() - 0.5) * 0.08;
      const ang = Math.atan2(sDy, sDx) + jitter;
      const speed = 15 + Math.random() * 5.5;
      vx = Math.cos(ang) * speed;
      vy = Math.sin(ang) * speed;
    }

    st.striker.vx = vx;
    st.striker.vy = vy;
    st.pottedThisShot = [];
    st.simulating = true;
    setIsSimulating(true);
    gameSound.playCarromStrike(0.85);
  }, [findClearBaselineX, isFreestyle]);

  // Main Physics + Canvas Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastSoundMs = 0;

    const respawnDiscAtCenter = (kind: DiscKind) => {
      const st = stateRef.current;
      const existing = st.discs.find((d) => !d.active && d.kind === kind);
      if (existing) {
        existing.active = true;
        existing.x = CENTER + (Math.random() - 0.5) * 14;
        existing.y = CENTER + (Math.random() - 0.5) * 14;
        existing.vx = 0;
        existing.vy = 0;
      }
    };

    const resolveTurnAfterStop = () => {
      const st = stateRef.current;
      st.simulating = false;
      setIsSimulating(false);

      const potted = st.pottedThisShot;
      const actor = st.turn;
      const strikerFouled = potted.includes('striker');
      const ownKind: DiscKind = isFreestyle ? 'white' : actor === 'player' ? 'white' : 'black';

      let pGain = 0;
      let bGain = 0;
      let keepTurn = false;

      if (!strikerFouled) {
        for (const kind of potted) {
          if (isFreestyle) {
            const pts = kind === 'queen' ? 0 : kind === 'black' ? 20 : 10;
            if (actor === 'player') pGain += pts;
            else bGain += pts;
            if (kind === 'white' || kind === 'black') keepTurn = true;
          } else {
            if (kind === 'white') {
              pGain += 10;
              if (actor === 'player') keepTurn = true;
            } else if (kind === 'black') {
              bGain += 10;
              if (actor === 'bot') keepTurn = true;
            }
          }
        }
      } else {
        if (actor === 'player') {
          st.playerScore = Math.max(0, st.playerScore - 10);
        } else {
          st.botScore = Math.max(0, st.botScore - 10);
        }
        keepTurn = false;
      }

      const pottedQueen = potted.includes('queen');
      const pottedCoverDisc = isFreestyle
        ? potted.some((k) => k === 'white' || k === 'black')
        : potted.includes(ownKind);

      if (st.queenPending === actor) {
        if (!strikerFouled && pottedCoverDisc) {
          st.queenOwner = actor;
          st.queenPending = 'none';
          if (actor === 'player') pGain += 30;
          else bGain += 30;
          toast.success(actor === 'player' ? 'কুইন কভার হয়েছে! +৩০ পয়েন্ট!' : 'প্রতিপক্ষ কুইন কভার করেছে!');
        } else {
          st.queenPending = 'none';
          respawnDiscAtCenter('queen');
          setStatusMsg('কুইন কভার না হওয়ায় বোর্ডের মাঝে ফিরে এসেছে!');
        }
      } else if (pottedQueen) {
        if (!strikerFouled && pottedCoverDisc) {
          st.queenOwner = actor;
          st.queenPending = 'none';
          if (actor === 'player') pGain += 30;
          else bGain += 30;
          keepTurn = true;
          toast.success(actor === 'player' ? 'একই শটে কুইন কভার (+৩০)!' : 'প্রতিপক্ষ কুইন কভার করেছে!');
        } else if (!strikerFouled) {
          st.queenPending = actor;
          keepTurn = true;
          setStatusMsg(
            actor === 'player'
              ? 'দারুণ! কুইন পট হয়েছে — পরের শটে আরেকটি গুটি ফেলে কভার করুন!'
              : 'প্রতিপক্ষ কুইন পট করেছে — কভার শট দিচ্ছে!'
          );
        } else {
          respawnDiscAtCenter('queen');
        }
      }

      st.playerScore += pGain;
      st.botScore += bGain;
      setPlayerScore(st.playerScore);
      setBotScore(st.botScore);
      setQueenOwner(st.queenOwner);

      const whiteLeft = st.discs.filter((d) => d.active && d.kind === 'white').length;
      const blackLeft = st.discs.filter((d) => d.active && d.kind === 'black').length;

      if (
        st.playerScore >= TARGET_SCORE ||
        st.botScore >= TARGET_SCORE ||
        (!isFreestyle && (whiteLeft === 0 || blackLeft === 0)) ||
        (isFreestyle && whiteLeft === 0 && blackLeft === 0)
      ) {
        let winSide: 'player' | 'bot';
        if (!isFreestyle && whiteLeft === 0) winSide = 'player';
        else if (!isFreestyle && blackLeft === 0) winSide = 'bot';
        else winSide = st.playerScore >= st.botScore ? 'player' : 'bot';

        void settleMatch(winSide, st.playerScore, st.botScore);
        return;
      }

      const nextTurn: 'player' | 'bot' = keepTurn ? actor : actor === 'player' ? 'bot' : 'player';
      st.turn = nextTurn;
      setTurn(nextTurn);

      const nextY = nextTurn === 'player' ? PLAYER_BASELINE_Y : BOT_BASELINE_Y;
      const clearX = findClearBaselineX(CENTER, nextY);
      st.striker.active = true;
      st.striker.x = clearX;
      st.striker.y = nextY;
      st.striker.vx = 0;
      st.striker.vy = 0;
      if (nextTurn === 'player') {
        setStrikerX(clearX);
        if (strikerFouled) setStatusMsg('ফাউল! স্ট্রাইকার পকেটে পড়েছে। আবার শট দিন।');
        else if (keepTurn && !pottedQueen) setStatusMsg('চমৎকার পট! আপনার বোনাস শট।');
        else if (!pottedQueen) setStatusMsg('আপনার পালা — স্লাইডার বসিয়ে স্ট্রাইকার টেনে শট মারুন!');
      } else {
        setStatusMsg(keepTurn ? `${oppLabel} বোনাস শট নিচ্ছে...` : `এবার ${oppLabel}-এর পালা...`);
        window.setTimeout(() => launchBotShot(), humanDelayMs(850, 1850));
      }
    };

    const stepPhysics = () => {
      const st = stateRef.current;
      if (!st.simulating) return;

      const allDiscs: Disc[] = [...st.discs.filter((d) => d.active), ...(st.striker.active ? [st.striker] : [])];
      const SUBSTEPS = 3;
      const nowMs = performance.now();

      for (let sub = 0; sub < SUBSTEPS; sub++) {
        for (const d of allDiscs) {
          if (!d.active) continue;
          d.x += d.vx / SUBSTEPS;
          d.y += d.vy / SUBSTEPS;

          // Wall bounce
          let hitWall = false;
          if (d.x - d.r < PLAY_MIN) {
            d.x = PLAY_MIN + d.r;
            d.vx = Math.abs(d.vx) * 0.84;
            hitWall = true;
          } else if (d.x + d.r > PLAY_MAX) {
            d.x = PLAY_MAX - d.r;
            d.vx = -Math.abs(d.vx) * 0.84;
            hitWall = true;
          }
          if (d.y - d.r < PLAY_MIN) {
            d.y = PLAY_MIN + d.r;
            d.vy = Math.abs(d.vy) * 0.84;
            hitWall = true;
          } else if (d.y + d.r > PLAY_MAX) {
            d.y = PLAY_MAX - d.r;
            d.vy = -Math.abs(d.vy) * 0.84;
            hitWall = true;
          }
          if (hitWall && nowMs - lastSoundMs > 45 && Math.hypot(d.vx, d.vy) > 1.6) {
            lastSoundMs = nowMs;
            gameSound.playCarromStrike(Math.min(0.65, Math.hypot(d.vx, d.vy) / 20));
          }

          // Pocket detection
          for (const p of POCKETS) {
            if (Math.hypot(d.x - p.x, d.y - p.y) < POCKET_R - 2) {
              d.active = false;
              d.vx = 0;
              d.vy = 0;
              st.pottedThisShot.push(d.kind);
              if (d.kind === 'striker') gameSound.playLoss();
              else gameSound.playGemFind(2);
              break;
            }
          }
        }

        // Elastic Circle-Circle Collisions
        for (let i = 0; i < allDiscs.length; i++) {
          const a = allDiscs[i];
          if (!a.active) continue;
          for (let j = i + 1; j < allDiscs.length; j++) {
            const b = allDiscs[j];
            if (!b.active) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy);
            const minDist = a.r + b.r;
            if (dist > 0 && dist < minDist) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = minDist - dist;
              const ma = a.kind === 'striker' ? 1.8 : 1;
              const mb = b.kind === 'striker' ? 1.8 : 1;
              const invSum = 1 / (ma + mb);

              a.x -= nx * overlap * (mb * invSum);
              a.y -= ny * overlap * (mb * invSum);
              b.x += nx * overlap * (ma * invSum);
              b.y += ny * overlap * (ma * invSum);

              const rvx = b.vx - a.vx;
              const rvy = b.vy - a.vy;
              const velAlongNormal = rvx * nx + rvy * ny;
              if (velAlongNormal < 0) {
                const restitution = 0.9;
                const jImpulse = (-(1 + restitution) * velAlongNormal) / (1 / ma + 1 / mb);
                a.vx -= (jImpulse / ma) * nx;
                a.vy -= (jImpulse / ma) * ny;
                b.vx += (jImpulse / mb) * nx;
                b.vy += (jImpulse / mb) * ny;

                if (nowMs - lastSoundMs > 30 && Math.abs(velAlongNormal) > 0.9) {
                  lastSoundMs = nowMs;
                  gameSound.playCarromStrike(Math.min(1, Math.abs(velAlongNormal) / 14));
                }
              }
            }
          }
        }
      }

      // Friction
      let moving = false;
      for (const d of allDiscs) {
        if (!d.active) continue;
        d.vx *= 0.982;
        d.vy *= 0.982;
        if (Math.hypot(d.vx, d.vy) < 0.08) {
          d.vx = 0;
          d.vy = 0;
        } else {
          moving = true;
        }
      }

      if (!moving) {
        resolveTurnAfterStop();
      }
    };

    const drawBoard = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const st = stateRef.current;
      ctx.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);

      // Rosewood Outer Frame
      const frameGrad = ctx.createLinearGradient(0, 0, BOARD_SIZE, BOARD_SIZE);
      frameGrad.addColorStop(0, '#5a2810');
      frameGrad.addColorStop(0.5, '#3b1808');
      frameGrad.addColorStop(1, '#260e04');
      ctx.fillStyle = frameGrad;
      ctx.fillRect(0, 0, BOARD_SIZE, BOARD_SIZE);

      // Brass Corner Accents
      ctx.fillStyle = '#d97706';
      [
        [4, 4],
        [BOARD_SIZE - 26, 4],
        [4, BOARD_SIZE - 26],
        [BOARD_SIZE - 26, BOARD_SIZE - 26],
      ].forEach(([cx, cy]) => {
        ctx.fillRect(cx, cy, 22, 22);
      });

      // Polished Maple Playing Surface
      const surfGrad = ctx.createRadialGradient(CENTER, CENTER, 30, CENTER, CENTER, 320);
      surfGrad.addColorStop(0, '#f7e4bc');
      surfGrad.addColorStop(0.65, '#ebd09a');
      surfGrad.addColorStop(1, '#d7b476');
      ctx.fillStyle = surfGrad;
      ctx.fillRect(PLAY_MIN, PLAY_MIN, PLAY_MAX - PLAY_MIN, PLAY_MAX - PLAY_MIN);

      // Center Decorative Lotus Circles
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(CENTER, CENTER, 62, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.arc(CENTER, CENTER, 15, 0, Math.PI * 2);
      ctx.fill();

      // Star petals around center
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(CENTER + Math.cos(ang) * 16, CENTER + Math.sin(ang) * 16);
        ctx.lineTo(CENTER + Math.cos(ang) * 58, CENTER + Math.sin(ang) * 58);
        ctx.stroke();
      }

      // Baselines (Top & Bottom + Left & Right visual baselines)
      const drawBaseline = (x1: number, y1: number, x2: number, y2: number, active: boolean) => {
        ctx.strokeStyle = active ? '#1e293b' : 'rgba(30,41,59,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Red end circles
        [
          [x1, y1],
          [x2, y2],
        ].forEach(([ex, ey]) => {
          ctx.fillStyle = '#dc2626';
          ctx.beginPath();
          ctx.arc(ex, ey, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#7f1d1d';
          ctx.stroke();
        });
      };

      drawBaseline(PLAY_MIN + 88, PLAYER_BASELINE_Y, PLAY_MAX - 88, PLAYER_BASELINE_Y, st.turn === 'player');
      drawBaseline(PLAY_MIN + 88, BOT_BASELINE_Y, PLAY_MAX - 88, BOT_BASELINE_Y, st.turn === 'bot');

      // Diagonal corner arrows
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
      ctx.lineWidth = 1.6;
      POCKETS.forEach((p) => {
        const dx = p.x < CENTER ? 1 : -1;
        const dy = p.y < CENTER ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(CENTER + dx * 72, CENTER + dy * 72);
        ctx.lineTo(p.x + dx * 34, p.y + dy * 34);
        ctx.stroke();
      });

      // 4 Corner Suede Pockets
      POCKETS.forEach((p) => {
        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(p.x, p.y, POCKET_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 3;
        ctx.stroke();
      });

      // Draw Pucks & Striker
      const drawDisc = (d: Disc) => {
        if (!d.active) return;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.42)';
        ctx.shadowBlur = 5;
        ctx.shadowOffsetY = 2.5;

        const g = ctx.createRadialGradient(d.x - d.r * 0.3, d.y - d.r * 0.3, 2, d.x, d.y, d.r);
        if (d.kind === 'white') {
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.7, '#f5e7c6');
          g.addColorStop(1, '#c8a972');
          ctx.strokeStyle = '#78350f';
        } else if (d.kind === 'black') {
          g.addColorStop(0, '#57534e');
          g.addColorStop(0.6, '#1c1917');
          g.addColorStop(1, '#09090b');
          ctx.strokeStyle = '#a8a29e';
        } else if (d.kind === 'queen') {
          g.addColorStop(0, '#fda4af');
          g.addColorStop(0.55, '#dc2626');
          g.addColorStop(1, '#7f1d1d');
          ctx.strokeStyle = '#fef08a';
        } else {
          // Striker (Mother of Pearl + Gold)
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.55, '#fde047');
          g.addColorStop(1, '#d97706');
          ctx.strokeStyle = '#7c2d12';
        }

        ctx.fillStyle = g;
        ctx.lineWidth = d.kind === 'striker' ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Concentric lathe rings on pucks
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = d.kind === 'black' ? 'rgba(255,255,255,0.22)' : 'rgba(120,53,15,0.32)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      };

      st.discs.forEach(drawDisc);
      drawDisc(st.striker);

      // Aim Slingshot & Dotted Guideline
      if (st.aiming && !st.simulating && st.turn === 'player' && st.matchActive) {
        const pullDx = st.striker.x - st.aimCurrX;
        const pullDy = st.striker.y - st.aimCurrY;
        const pullDist = Math.min(130, Math.hypot(pullDx, pullDy));
        if (pullDist > 8) {
          const ang = Math.atan2(pullDy, pullDx);
          const pct = Math.round((pullDist / 130) * 100);

          // Power Ring around striker
          ctx.strokeStyle = pct > 75 ? '#ef4444' : '#facc15';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(st.striker.x, st.striker.y, STRIKER_R + 10 + pullDist * 0.25, 0, Math.PI * 2);
          ctx.stroke();

          // Dotted forward aim trajectory
          ctx.save();
          ctx.setLineDash([6, 6]);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(st.striker.x, st.striker.y);
          ctx.lineTo(
            st.striker.x + Math.cos(ang) * (90 + pullDist * 1.4),
            st.striker.y + Math.sin(ang) * (90 + pullDist * 1.4)
          );
          ctx.stroke();
          ctx.restore();

          // Power Badge
          ctx.fillStyle = 'rgba(0,0,0,0.8)';
          ctx.fillRect(st.striker.x - 24, st.striker.y + 24, 48, 20);
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 11px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${pct}%`, st.striker.x, st.striker.y + 38);
        }
      }
    };

    const tick = () => {
      stepPhysics();
      drawBoard();
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [findClearBaselineX, isFreestyle, launchBotShot, settleMatch, TARGET_SCORE]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: CENTER, y: CENTER };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * BOARD_SIZE,
      y: ((clientY - rect.top) / rect.height) * BOARD_SIZE,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = stateRef.current;
    if (!st.matchActive || st.simulating || st.turn !== 'player') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toCanvasCoords(e.clientX, e.clientY);
    st.aiming = true;
    st.aimStartX = pt.x;
    st.aimStartY = pt.y;
    st.aimCurrX = pt.x;
    st.aimCurrY = pt.y;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = stateRef.current;
    if (!st.aiming) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    st.aimCurrX = pt.x;
    st.aimCurrY = pt.y;
  };

  const handlePointerUp = () => {
    const st = stateRef.current;
    if (!st.aiming) return;
    st.aiming = false;
    if (!st.matchActive || st.simulating || st.turn !== 'player') return;

    const pullDx = st.striker.x - st.aimCurrX;
    const pullDy = st.striker.y - st.aimCurrY;
    const dist = Math.hypot(pullDx, pullDy);
    if (dist < 10) return;

    const power = Math.min(22, Math.max(4, (Math.min(130, dist) / 130) * 22));
    const ang = Math.atan2(pullDy, pullDx);
    st.striker.vx = Math.cos(ang) * power;
    st.striker.vy = Math.sin(ang) * power;
    st.pottedThisShot = [];
    st.simulating = true;
    setIsSimulating(true);
    gameSound.playClick();
  };

  const handleSliderMove = (val: number) => {
    const st = stateRef.current;
    if (!st.matchActive || st.simulating || st.turn !== 'player') return;
    const x = findClearBaselineX(val, PLAYER_BASELINE_Y);
    st.striker.x = x;
    st.striker.y = PLAYER_BASELINE_Y;
    setStrikerX(x);
  };

  const handleStartMatch = async () => {
    if (stake < meta.minBet || stake > meta.maxBet) {
      toast.error(`স্টেক ৳${meta.minBet} থেকে ৳${meta.maxBet} এর মধ্যে হতে হবে`);
      return;
    }
    if (availableBalance < stake) {
      toast.error('পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }
    const ok = await onPlaceWager(stake);
    if (!ok) {
      toast.error('ম্যাচ শুরু করা যায়নি');
      return;
    }

    const st = stateRef.current;
    st.discs = createInitialPucks();
    st.striker = {
      id: 'striker',
      kind: 'striker',
      x: CENTER,
      y: PLAYER_BASELINE_Y,
      vx: 0,
      vy: 0,
      r: STRIKER_R,
      active: true,
    };
    st.turn = 'player';
    st.simulating = false;
    st.playerScore = 0;
    st.botScore = 0;
    st.queenPending = 'none';
    st.queenOwner = 'none';
    st.pottedThisShot = [];
    st.matchActive = true;

    setWinner(null);
    setTurn('player');
    setIsSimulating(false);
    setStrikerX(CENTER);
    setPlayerScore(0);
    setBotScore(0);
    setQueenOwner('none');
    setMatchActive(true);
    setStatusMsg('বোর্ডের নিচের স্লাইডার দিয়ে স্ট্রাইকার বসিয়ে পেছনে টেনে শট মারুন!');
    gameSound.playClick();
  };

  return (
    <div className="space-y-4">
      <MultiplayerTableStrip
        room={room}
        mySeatIndex={mySeatIndex}
        connected={connected}
        seatCount={seatCount}
        onSeatCountChange={setSeatCount}
        lockSeatCount={matchActive}
      />
      <div className="bg-[radial-gradient(ellipse_at_top,#451a03_0%,#1c1917_70%,#09090b_100%)] border-2 border-amber-500/40 rounded-2xl p-3 sm:p-5 shadow-2xl space-y-4">
        {/* Live Match HUD */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-black/55 border border-white/10 rounded-xl px-3.5 py-2.5">
          <div className="flex items-center gap-3">
            <div className={`px-2.5 py-1 rounded-lg border text-xs font-black font-mono tabular-nums ${turn === 'player' && matchActive ? 'bg-amber-500/25 border-[#FFCC00] text-white' : 'bg-white/5 border-white/10 text-gray-300'}`}>
              YOU: {playerScore} pts
            </div>
            <div className={`px-2.5 py-1 rounded-lg border text-xs font-black font-mono tabular-nums ${turn === 'bot' && matchActive ? 'bg-rose-500/25 border-rose-400 text-white' : 'bg-white/5 border-white/10 text-gray-300'}`}>
              {oppLabel}: {botScore} pts
            </div>
            {queenOwner !== 'none' && (
              <span className="text-[11px] font-bold text-rose-400">
                Queen: {queenOwner === 'player' ? 'YOU' : oppLabel}
              </span>
            )}
          </div>
          <div className="text-xs font-semibold text-[#FFCC00] truncate">{statusMsg}</div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* Interactive 60FPS Carrom Canvas + Baseline Striker Slider */}
          <div className="lg:col-span-8 flex flex-col items-center gap-3">
            <div className="w-full max-w-[460px] aspect-square rounded-xl overflow-hidden shadow-[0_18px_45px_rgba(0,0,0,0.85)] border-2 border-amber-600/50 touch-none select-none">
              <canvas
                ref={canvasRef}
                width={BOARD_SIZE}
                height={BOARD_SIZE}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="w-full h-full block cursor-crosshair"
              />
            </div>

            {/* Striker Position Slider */}
            <div className="w-full max-w-[460px] bg-black/60 border border-amber-500/35 rounded-xl px-4 py-2.5 flex items-center gap-3">
              <Crosshair size={16} className="text-[#FFCC00] shrink-0" />
              <input
                type="range"
                min={PLAY_MIN + 92}
                max={PLAY_MAX - 92}
                value={strikerX}
                disabled={!matchActive || isSimulating || turn !== 'player'}
                onChange={(e) => handleSliderMove(Number(e.target.value))}
                className="w-full accent-[#FFCC00] cursor-pointer disabled:opacity-40"
                aria-label="Position Carrom Striker"
              />
              <span className="text-[11px] font-bold text-amber-200 whitespace-nowrap">
                STRIKER
              </span>
            </div>
          </div>

          {/* Match Controls & Rules */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-black/55 border border-white/10 rounded-2xl p-4 space-y-3 text-center">
              <div className="text-xs font-black uppercase tracking-widest text-[#FFCC00]">
                {isFreestyle ? 'CARROM FREESTYLE' : 'CARROM BOARD PRO'}
              </div>
              <p className="text-xs text-gray-300 leading-relaxed">
                {isFreestyle
                  ? `যেকোনো গুটি পট করে ${TARGET_SCORE} পয়েন্ট করলে জয় (2.0x)! সাদা = +১০, কালো = +২০, কুইন কভার = +৩০।`
                  : `সাদা গুটি পট করুন + কুইন কভার করে ${TARGET_SCORE} পয়েন্ট বা সব গুটি আগে শেষ করলে 2.0x জয়!`}
              </p>

              {!matchActive ? (
                <button
                  type="button"
                  onClick={handleStartMatch}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 text-black font-black text-sm shadow-lg hover:brightness-105 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {winner ? <RotateCcw size={17} /> : <Sparkles size={17} />}
                  <span>
                    {winner ? `PLAY AGAIN (৳${stake})` : `START MATCH (৳${stake})`}
                  </span>
                </button>
              ) : (
                <div className="py-3 px-3 rounded-xl bg-amber-500/15 border border-amber-400/35 text-xs font-bold text-amber-200">
                  {isSimulating
                    ? 'গুটি চলছে...'
                    : turn === 'player'
                    ? 'বোর্ডের উপর টাচ/মাউস ধরে টেনে শট মারুন!'
                    : `${oppLabel} লক্ষ্য স্থির করছে...`}
                </div>
              )}
            </div>

            <div className="bg-black/45 border border-white/10 rounded-2xl p-3.5">
              <div className="text-[11px] font-bold text-gray-400 uppercase mb-2">
                Match Entry Stake
              </div>
              <QuickStakeBar
                stake={stake}
                onChange={setStake}
                min={meta.minBet}
                max={meta.maxBet}
                disabled={matchActive}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
