import crypto from 'crypto';
import express, { type Request, type Response } from 'express';

export interface CardItem {
  rank: string;
  suit: 'spades' | 'hearts' | 'diamonds' | 'clubs';
  value: number;
  label: string;
}

const SUITS: CardItem['suit'][] = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUIT_SYMBOL: Record<CardItem['suit'], string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

function createShuffledDeck(): CardItem[] {
  const deck: CardItem[] = [];
  for (const suit of SUITS) {
    RANKS.forEach((rank, idx) => {
      deck.push({
        rank,
        suit,
        value: idx + 2,
        label: `${rank}${SUIT_SYMBOL[suit]}`,
      });
    });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

// ============================================================================
// 1. CRASH ENGINE (Aviator, Aviatrix, Elite Aviator Club, Spribe, Smartsoft, etc.)
// ============================================================================
interface CrashRound {
  roundId: string;
  gameId: string;
  betAmount: number;
  bet2Amount: number;
  slot1Cashed: boolean;
  slot2Cashed: boolean;
  crashPoint: number;
  startedAt: number;
  settled: boolean;
  salt: string;
  hash: string;
}

const crashRounds = new Map<string, CrashRound>();

function cleanupOldRounds() {
  const now = Date.now();
  for (const [id, r] of crashRounds.entries()) {
    if (now - r.startedAt > 15 * 60 * 1000) {
      crashRounds.delete(id);
    }
  }
  for (const [id, r] of roadRounds.entries()) {
    if (now - r.createdAt > 15 * 60 * 1000) {
      roadRounds.delete(id);
    }
  }
}

function generateCrashPoint(): number {
  // ~4% instant 1.00x crash, otherwise heavy-tailed provably-fair distribution up to 50x
  const r = crypto.randomInt(1, 10001) / 10000;
  if (r < 0.04) return 1.0;
  const raw = 0.96 / (1 - r);
  return Math.min(50, Math.max(1.01, Math.floor(raw * 100) / 100));
}

function computeCrashMultiplier(elapsedMs: number): number {
  const sec = Math.max(0, elapsedMs) / 1000;
  const mult = Math.exp(0.085 * sec);
  return Math.floor(mult * 100) / 100;
}

// ============================================================================
// 2. ROAD STEP ENGINE (Chicken Road, Cricket Road)
// ============================================================================
type RoadDifficulty = 'easy' | 'medium' | 'hard' | 'hardcore';

interface RoadRound {
  roundId: string;
  gameId: string;
  betAmount: number;
  difficulty: RoadDifficulty;
  stepsCount: number;
  lanesPerStep: number;
  traps: number[][]; // traps[stepIndex] = list of trap lane indices
  multipliers: number[];
  currentStep: number;
  settled: boolean;
  createdAt: number;
}

const roadRounds = new Map<string, RoadRound>();

const ROAD_CONFIG: Record<
  RoadDifficulty,
  { lanes: number; trapsPerStep: number; stepFactor: number }
> = {
  easy: { lanes: 4, trapsPerStep: 1, stepFactor: 1.28 },
  medium: { lanes: 3, trapsPerStep: 1, stepFactor: 1.44 },
  hard: { lanes: 4, trapsPerStep: 2, stepFactor: 1.88 },
  hardcore: { lanes: 4, trapsPerStep: 3, stepFactor: 3.4 },
};

// ============================================================================
// 3. ROULETTE ENGINE
// ============================================================================
const RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

function getRouletteColor(num: number): 'green' | 'red' | 'black' {
  if (num === 0) return 'green';
  return RED_NUMBERS.has(num) ? 'red' : 'black';
}

// ============================================================================
// 4. WHEEL SHOW ENGINE (Crazy Time, Funky Time, BetGames)
// ============================================================================
type WheelSegmentKey = '1' | '2' | '5' | '10' | 'coin_flip' | 'cash_hunt' | 'crazy_bonus';

const WHEEL_SEGMENTS: Array<{ key: WheelSegmentKey; label: string; weight: number; baseMult: number }> = [
  { key: '1', label: '1x', weight: 21, baseMult: 1 },
  { key: '2', label: '2x', weight: 13, baseMult: 2 },
  { key: '5', label: '5x', weight: 7, baseMult: 5 },
  { key: '10', label: '10x', weight: 4, baseMult: 10 },
  { key: 'coin_flip', label: 'Coin Flip', weight: 4, baseMult: 4 },
  { key: 'cash_hunt', label: 'Cash Hunt', weight: 3, baseMult: 8 },
  { key: 'crazy_bonus', label: 'Crazy Bonus', weight: 2, baseMult: 15 },
];

function pickWeightedWheelSegment() {
  const total = WHEEL_SEGMENTS.reduce((s, seg) => s + seg.weight, 0);
  let roll = crypto.randomInt(0, total);
  for (let i = 0; i < WHEEL_SEGMENTS.length; i++) {
    if (roll < WHEEL_SEGMENTS[i].weight) {
      return { index: i, segment: WHEEL_SEGMENTS[i] };
    }
    roll -= WHEEL_SEGMENTS[i].weight;
  }
  return { index: 0, segment: WHEEL_SEGMENTS[0] };
}

// ============================================================================
// 5. BACCARAT ENGINE
// ============================================================================
function baccaratPoints(rank: string): number {
  if (rank === 'A') return 1;
  if (['10', 'J', 'Q', 'K'].includes(rank)) return 0;
  return Number(rank) || 0;
}

function handTotal(cards: CardItem[]): number {
  return cards.reduce((sum, c) => sum + baccaratPoints(c.rank), 0) % 10;
}

// ============================================================================
// 6. TEEN PATTI & AK47 EVALUATOR
// ============================================================================
function evalThreeCardHand(cards: CardItem[], wildRanks: string[] = []): { score: number; name: string } {
  const rankOrder: Record<string, number> = {
    '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7,
    '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14,
  };

  const evaluateRaw = (three: CardItem[]): { score: number; name: string } => {
    const vals = three.map((c) => rankOrder[c.rank]).sort((a, b) => b - a);
    const sameSuit = three[0].suit === three[1].suit && three[1].suit === three[2].suit;
    const isTrail = vals[0] === vals[1] && vals[1] === vals[2];
    const isSeq =
      (vals[0] - 1 === vals[1] && vals[1] - 1 === vals[2]) ||
      (vals[0] === 14 && vals[1] === 3 && vals[2] === 2);
    const seqHigh = vals[0] === 14 && vals[1] === 3 && vals[2] === 2 ? 14 : vals[0];
    const isPair = vals[0] === vals[1] || vals[1] === vals[2];

    if (isTrail) return { score: 6_000_000 + vals[0] * 10000, name: 'Trail (Three of a Kind)' };
    if (sameSuit && isSeq) return { score: 5_000_000 + seqHigh * 10000, name: 'Pure Sequence' };
    if (isSeq) return { score: 4_000_000 + seqHigh * 10000, name: 'Sequence' };
    if (sameSuit) return { score: 3_000_000 + vals[0] * 10000 + vals[1] * 100 + vals[2], name: 'Color (Flush)' };
    if (isPair) {
      const pairVal = vals[0] === vals[1] ? vals[0] : vals[1];
      const kicker = vals[0] === vals[1] ? vals[2] : vals[0];
      return { score: 2_000_000 + pairVal * 10000 + kicker, name: 'Pair' };
    }
    return { score: 1_000_000 + vals[0] * 10000 + vals[1] * 100 + vals[2], name: 'High Card' };
  };

  if (wildRanks.length === 0) return evaluateRaw(cards);

  const wildIndices = cards
    .map((c, idx) => (wildRanks.includes(c.rank) ? idx : -1))
    .filter((i) => i !== -1);

  if (wildIndices.length === 0) return evaluateRaw(cards);
  if (wildIndices.length >= 2) {
    // At least Trail of Aces possible or strong Trail
    const nonWild = cards.find((_, idx) => !wildIndices.includes(idx));
    const bestRank = nonWild ? nonWild.rank : 'A';
    const rVal = rankOrder[bestRank];
    return { score: 6_000_000 + rVal * 10000, name: `AK47 Trail (${bestRank})` };
  }

  // 1 wild card: test all 52 replacements and pick highest
  let best = evaluateRaw(cards);
  for (const s of SUITS) {
    for (const r of RANKS) {
      const candidate = [...cards];
      candidate[wildIndices[0]] = { rank: r, suit: s, value: rankOrder[r], label: `${r}${SUIT_SYMBOL[s]}` };
      const res = evaluateRaw(candidate);
      if (res.score > best.score) best = res;
    }
  }
  return best;
}

interface TeenPattiTableRound {
  roundId: string;
  gameId: string;
  playerHand: CardItem[];
  dealerHand: CardItem[];
  hukamCard: CardItem | null;
  wilds: string[];
  isMuflis: boolean;
  settled: boolean;
  createdAt: number;
}

const teenPattiRounds = new Map<string, TeenPattiTableRound>();

// ============================================================================
// 7. RUMMY HAND EVALUATOR (7-Card)
// ============================================================================
function evaluateRummyHand(cards: CardItem[]): { points: number; meldsCount: number } {
  const rankPoint = (r: string) => {
    if (r === 'A') return 10;
    if (['K', 'Q', 'J', '10'].includes(r)) return 10;
    return Number(r) || 0;
  };
  const byRank = new Map<string, CardItem[]>();
  const bySuit = new Map<CardItem['suit'], CardItem[]>();
  for (const c of cards) {
    byRank.set(c.rank, [...(byRank.get(c.rank) || []), c]);
    bySuit.set(c.suit, [...(bySuit.get(c.suit) || []), c]);
  }
  const used = new Set<string>();
  let meldsCount = 0;

  // Sequences per suit
  for (const [, list] of bySuit.entries()) {
    const sorted = [...list].sort((a, b) => a.value - b.value);
    let run: CardItem[] = [];
    for (const card of sorted) {
      if (run.length === 0 || card.value === run[run.length - 1].value + 1) {
        run.push(card);
      } else {
        if (run.length >= 3) {
          meldsCount++;
          run.forEach((rc) => used.add(rc.label));
        }
        run = [card];
      }
    }
    if (run.length >= 3) {
      meldsCount++;
      run.forEach((rc) => used.add(rc.label));
    }
  }

  // Sets by rank
  for (const [, list] of byRank.entries()) {
    const avail = list.filter((c) => !used.has(c.label));
    if (avail.length >= 3) {
      meldsCount++;
      avail.forEach((rc) => used.add(rc.label));
    }
  }

  const deadwood = cards
    .filter((c) => !used.has(c.label))
    .reduce((sum, c) => sum + rankPoint(c.rank), 0);

  return { points: deadwood, meldsCount };
}

// ============================================================================
// 8. SPORTSBOOK & VIRTUAL SPORTS LIVE SIMULATION
// ============================================================================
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

const SPORTS_MATCHES_SEED: SportsMatch[] = [
  {
    id: 'crk-1',
    sport: 'Cricket',
    league: 'BPL T20 Championship',
    homeTeam: 'Dhaka Tigers',
    awayTeam: 'Sylhet Royals',
    homeScore: '142/4 (15.3)',
    awayScore: 'Yet to bat',
    clock: '1st Inn • Live',
    isLive: true,
    odds: { home: 1.72, away: 2.15 },
  },
  {
    id: 'crk-2',
    sport: 'Cricket',
    league: 'International T20 Series',
    homeTeam: 'Bangladesh XI',
    awayTeam: 'Sri Lanka XI',
    homeScore: '168/6 (20.0)',
    awayScore: '112/3 (13.2)',
    clock: '2nd Inn • Live',
    isLive: true,
    odds: { home: 1.95, away: 1.88 },
  },
  {
    id: 'ftb-1',
    sport: 'Football',
    league: 'Premier League',
    homeTeam: 'Arsenal',
    awayTeam: 'Chelsea',
    homeScore: '2',
    awayScore: '1',
    clock: "64'",
    isLive: true,
    odds: { home: 1.48, draw: 4.1, away: 6.2 },
  },
  {
    id: 'ftb-2',
    sport: 'Football',
    league: 'Champions Cup',
    homeTeam: 'Real Madrid',
    awayTeam: 'Bayern Munich',
    homeScore: '1',
    awayScore: '1',
    clock: "51'",
    isLive: true,
    odds: { home: 2.15, draw: 3.3, away: 3.25 },
  },
  {
    id: 'ten-1',
    sport: 'Tennis',
    league: 'ATP Masters 1000',
    homeTeam: 'C. Alcaraz',
    awayTeam: 'J. Sinner',
    homeScore: '6-4, 4-5',
    awayScore: '4-6, 5-4',
    clock: 'Set 2 • Live',
    isLive: true,
    odds: { home: 1.92, away: 1.88 },
  },
  {
    id: 'crk-3',
    sport: 'Cricket',
    league: 'Super Over League',
    homeTeam: 'Chattogram Kings',
    awayTeam: 'Rajshahi Warriors',
    homeScore: '88/2 (9.1)',
    awayScore: 'Yet to bat',
    clock: '1st Inn • Live',
    isLive: true,
    odds: { home: 1.65, away: 2.25 },
  },
];

function getDynamicSportsMatches(): SportsMatch[] {
  const tick = Math.floor(Date.now() / 8000);
  return SPORTS_MATCHES_SEED.map((m, idx) => {
    const mod = (tick + idx) % 6;
    if (m.sport === 'Football') {
      const baseMin = parseInt(m.clock, 10) || 45;
      const min = Math.min(89, baseMin + mod * 2);
      return { ...m, clock: `${min}'` };
    }
    if (m.sport === 'Cricket' && idx === 0) {
      const runs = 142 + mod * 4;
      const balls = 3 + mod;
      const overs = `${15 + Math.floor(balls / 6)}.${balls % 6}`;
      return { ...m, homeScore: `${runs}/4 (${overs})` };
    }
    return m;
  });
}

// ============================================================================
// 9. SLOTS ENGINE (5x3 Video Slot + Super Ace Cascading + 3x1 Bonus Reel)
// ============================================================================
const VIDEO_SLOT_SYMBOLS = ['WILD', 'SCATTER', 'ACE', 'KING', 'QUEEN', 'JACK', 'GEM', 'BELL'];
const VIDEO_SLOT_PAYS: Record<string, { three: number; four: number; five: number }> = {
  WILD: { three: 5, four: 15, five: 50 },
  SCATTER: { three: 4, four: 12, five: 30 },
  ACE: { three: 3, four: 8, five: 20 },
  KING: { three: 2.2, four: 6, five: 14 },
  QUEEN: { three: 1.6, four: 4, five: 10 },
  JACK: { three: 1.2, four: 3, five: 7 },
  GEM: { three: 0.9, four: 2.4, five: 5 },
  BELL: { three: 0.7, four: 1.8, five: 4 },
};

const PAYLINES_5X3: number[][] = [
  [1, 1, 1, 1, 1], // middle
  [0, 0, 0, 0, 0], // top
  [2, 2, 2, 2, 2], // bottom
  [0, 1, 2, 1, 0], // V
  [2, 1, 0, 1, 2], // ^
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
];

function pickWeightedSlotSymbol(): string {
  const weights = [4, 5, 9, 11, 14, 16, 20, 21]; // sums to 100
  let roll = crypto.randomInt(0, 100);
  for (let i = 0; i < VIDEO_SLOT_SYMBOLS.length; i++) {
    if (roll < weights[i]) return VIDEO_SLOT_SYMBOLS[i];
    roll -= weights[i];
  }
  return 'BELL';
}

function generate5x3Grid(): string[][] {
  // 5 columns, 3 rows
  return Array.from({ length: 5 }, () =>
    Array.from({ length: 3 }, () => pickWeightedSlotSymbol())
  );
}

function evaluate5x3Grid(grid: string[][]): {
  winningLines: Array<{ lineIndex: number; symbol: string; count: number; mult: number }>;
  totalMult: number;
  winningCells: string[];
} {
  const winningLines: Array<{ lineIndex: number; symbol: string; count: number; mult: number }> = [];
  const winCellSet = new Set<string>();
  let totalMult = 0;

  PAYLINES_5X3.forEach((line, lineIndex) => {
    const syms = line.map((row, col) => grid[col][row]);
    const baseSym = syms.find((s) => s !== 'WILD' && s !== 'SCATTER') || syms[0];
    let count = 0;
    for (let col = 0; col < 5; col++) {
      if (syms[col] === baseSym || (baseSym !== 'SCATTER' && syms[col] === 'WILD')) {
        count++;
      } else {
        break;
      }
    }
    if (count >= 3) {
      const pay = VIDEO_SLOT_PAYS[baseSym] || VIDEO_SLOT_PAYS.BELL;
      const mult = count === 5 ? pay.five : count === 4 ? pay.four : pay.three;
      totalMult += mult;
      winningLines.push({ lineIndex, symbol: baseSym, count, mult });
      for (let col = 0; col < count; col++) {
        winCellSet.add(`${col}-${line[col]}`);
      }
    }
  });

  // Scatter anywhere >= 3
  let scatterCount = 0;
  const scatterCells: string[] = [];
  for (let c = 0; c < 5; c++) {
    for (let r = 0; r < 3; r++) {
      if (grid[c][r] === 'SCATTER') {
        scatterCount++;
        scatterCells.push(`${c}-${r}`);
      }
    }
  }
  if (scatterCount >= 3) {
    const sPay = scatterCount >= 5 ? 25 : scatterCount === 4 ? 10 : 3;
    totalMult += sPay;
    scatterCells.forEach((cell) => winCellSet.add(cell));
  }

  return {
    winningLines,
    totalMult: roundMoney(totalMult),
    winningCells: Array.from(winCellSet),
  };
}

// ============================================================================
// 10. MINES, HI-LO, TOWER CLIMB, BLACKJACK & TEXAS HOLD'EM ENGINES
// ============================================================================
interface MinesRound {
  roundId: string;
  betAmount: number;
  minesCount: number;
  mines: Set<number>;
  revealed: number[];
  settled: boolean;
  createdAt: number;
}
const minesRounds = new Map<string, MinesRound>();

function computeMinesMultiplier(picks: number, minesCount: number): number {
  if (picks <= 0) return 1.0;
  let prob = 1;
  for (let i = 0; i < picks; i++) {
    prob *= (25 - minesCount - i) / (25 - i);
  }
  if (prob <= 0) return 1.0;
  return Math.max(1.02, roundMoney(0.975 / prob));
}

const PLINKO_MULTIPLIERS: Record<8 | 12 | 16, Record<'low' | 'medium' | 'high', number[]>> = {
  8: {
    low: [5.6, 2.1, 1.1, 1.0, 0.5, 1.0, 1.1, 2.1, 5.6],
    medium: [11, 3.0, 1.3, 0.7, 0.4, 0.7, 1.3, 3.0, 11],
    high: [18, 4.0, 1.5, 0.5, 0.2, 0.5, 1.5, 4.0, 18],
  },
  12: {
    low: [8.4, 3.0, 1.6, 1.1, 1.0, 0.7, 0.5, 0.7, 1.0, 1.1, 1.6, 3.0, 8.4],
    medium: [16, 4.5, 2.0, 1.2, 0.8, 0.6, 0.3, 0.6, 0.8, 1.2, 2.0, 4.5, 16],
    high: [24, 6.5, 2.5, 1.3, 0.6, 0.3, 0.2, 0.3, 0.6, 1.3, 2.5, 6.5, 24],
  },
  16: {
    low: [12, 5.0, 2.5, 1.5, 1.2, 1.1, 1.0, 0.7, 0.5, 0.7, 1.0, 1.1, 1.2, 1.5, 2.5, 5.0, 12],
    medium: [20, 7.0, 3.5, 1.8, 1.3, 0.9, 0.7, 0.5, 0.3, 0.5, 0.7, 0.9, 1.3, 1.8, 3.5, 7.0, 20],
    high: [26, 9.0, 4.5, 2.2, 1.3, 0.8, 0.5, 0.3, 0.2, 0.3, 0.5, 0.8, 1.3, 2.2, 4.5, 9.0, 26],
  },
};

function drawRandomCard(): CardItem {
  const suit = SUITS[crypto.randomInt(0, SUITS.length)];
  const rIdx = crypto.randomInt(0, RANKS.length);
  const rank = RANKS[rIdx];
  return {
    rank,
    suit,
    value: rIdx + 2,
    label: `${rank}${SUIT_SYMBOL[suit]}`,
  };
}

interface HiLoRound {
  roundId: string;
  betAmount: number;
  currentCard: CardItem;
  history: CardItem[];
  multiplier: number;
  skipsLeft: number;
  streak: number;
  settled: boolean;
  createdAt: number;
}
const hiLoRounds = new Map<string, HiLoRound>();

function getHiLoOptions(val: number) {
  if (val <= 2) {
    return {
      highLabel: 'Higher (>2)',
      highMult: roundMoney((0.975 * 13) / 12),
      lowLabel: 'Same (=2)',
      lowMult: roundMoney(0.975 * 13),
    };
  }
  if (val >= 14) {
    return {
      highLabel: 'Same (=A)',
      highMult: roundMoney(0.975 * 13),
      lowLabel: 'Lower (<A)',
      lowMult: roundMoney((0.975 * 13) / 12),
    };
  }
  return {
    highLabel: 'Higher or Same',
    highMult: Math.max(1.04, roundMoney((0.975 * 13) / (15 - val))),
    lowLabel: 'Lower or Same',
    lowMult: Math.max(1.04, roundMoney((0.975 * 13) / (val - 1))),
  };
}

type TowerDifficulty = 'easy' | 'medium' | 'hard';
interface TowerRound {
  roundId: string;
  betAmount: number;
  difficulty: TowerDifficulty;
  cols: number;
  floors: number;
  traps: number[][];
  multipliers: number[];
  currentFloor: number;
  settled: boolean;
  createdAt: number;
}
const towerRounds = new Map<string, TowerRound>();

const TOWER_CFG: Record<TowerDifficulty, { cols: number; trapsPerFloor: number; stepRatio: number }> = {
  easy: { cols: 4, trapsPerFloor: 1, stepRatio: 4 / 3 },
  medium: { cols: 3, trapsPerFloor: 1, stepRatio: 3 / 2 },
  hard: { cols: 2, trapsPerFloor: 1, stepRatio: 2 },
};

interface BlackjackRound {
  roundId: string;
  totalBet: number;
  baseBet: number;
  deck: CardItem[];
  playerHand: CardItem[];
  dealerHand: CardItem[];
  settled: boolean;
  createdAt: number;
}
const blackjackRounds = new Map<string, BlackjackRound>();

function evaluateBlackjack(cards: CardItem[]): { total: number; isSoft: boolean } {
  let sum = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 'A') {
      sum += 11;
      aces += 1;
    } else if (['K', 'Q', 'J', '10'].includes(c.rank)) {
      sum += 10;
    } else {
      sum += Number(c.rank) || 0;
    }
  }
  while (sum > 21 && aces > 0) {
    sum -= 10;
    aces -= 1;
  }
  return { total: sum, isSoft: aces > 0 };
}

interface HoldemRound {
  roundId: string;
  ante: number;
  totalStake: number;
  playerCards: CardItem[];
  dealerCards: CardItem[];
  community: CardItem[];
  stage: 'preflop' | 'flop' | 'turn' | 'river';
  settled: boolean;
  createdAt: number;
}
const holdemRounds = new Map<string, HoldemRound>();

function evalFiveCardPoker(cards: CardItem[]): { score: number; name: string } {
  const vals = cards.map((c) => c.value).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);
  const isFlush = suits.every((s) => s === suits[0]);

  const counts = new Map<number, number>();
  for (const v of vals) counts.set(v, (counts.get(v) || 0) + 1);
  const groups = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || b[0] - a[0]);

  const uniqueVals = Array.from(new Set(vals));
  let isStraight = false;
  let straightHigh = 0;
  if (uniqueVals.length === 5) {
    if (uniqueVals[0] - uniqueVals[4] === 4) {
      isStraight = true;
      straightHigh = uniqueVals[0];
    } else if (
      uniqueVals[0] === 14 &&
      uniqueVals[1] === 5 &&
      uniqueVals[2] === 4 &&
      uniqueVals[3] === 3 &&
      uniqueVals[4] === 2
    ) {
      isStraight = true;
      straightHigh = 5;
    }
  }

  const encode = (cat: number, tie: number[]) =>
    cat * 1_000_000_000 +
    (tie[0] || 0) * 10_000_000 +
    (tie[1] || 0) * 100_000 +
    (tie[2] || 0) * 1_000 +
    (tie[3] || 0) * 20 +
    (tie[4] || 0);

  if (isFlush && isStraight) {
    return {
      score: encode(8, [straightHigh]),
      name: straightHigh === 14 ? 'Royal Flush' : 'Straight Flush',
    };
  }
  if (groups[0][1] === 4) {
    return { score: encode(7, [groups[0][0], groups[1][0]]), name: 'Four of a Kind' };
  }
  if (groups[0][1] === 3 && groups[1][1] === 2) {
    return { score: encode(6, [groups[0][0], groups[1][0]]), name: 'Full House' };
  }
  if (isFlush) {
    return { score: encode(5, vals), name: 'Flush' };
  }
  if (isStraight) {
    return { score: encode(4, [straightHigh]), name: 'Straight' };
  }
  if (groups[0][1] === 3) {
    const kickers = groups.slice(1).map((g) => g[0]);
    return { score: encode(3, [groups[0][0], ...kickers]), name: 'Three of a Kind' };
  }
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    return { score: encode(2, [groups[0][0], groups[1][0], groups[2][0]]), name: 'Two Pair' };
  }
  if (groups[0][1] === 2) {
    const kickers = groups.slice(1).map((g) => g[0]);
    return { score: encode(1, [groups[0][0], ...kickers]), name: 'One Pair' };
  }
  return { score: encode(0, vals), name: 'High Card' };
}

function evalSevenCardPokerHand(cards: CardItem[]): { score: number; name: string } {
  if (cards.length < 5) return { score: 0, name: 'High Card' };
  let best = { score: -1, name: 'High Card' };
  const n = cards.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const res = evalFiveCardPoker([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (res.score > best.score) best = res;
          }
        }
      }
    }
  }
  return best;
}

interface CasualRound {
  roundId: string;
  engine: string;
  stake: number;
  settled: boolean;
  createdAt: number;
}
const casualRounds = new Map<string, CasualRound>();

const CASUAL_MAX_ALLOWED_MULT: Record<string, number> = {
  ludo: 3.6,
  snake_ludo: 3.6,
  carrom: 3.6,
  card_29: 3.6,
  pool_8ball: 2.0,
  blitz_chess: 2.2,
  fruit_slice: 3.0,
  knife_hit: 3.0,
  archery: 2.8,
  candy_match: 2.5,
  puzzle_2048: 3.0,
  temple_run: 3.5,
  checkers: 2.0,
  tic_tac_toe: 1.9,
  dominoes: 3.6,
  penalty_shootout: 2.8,
  basketball_hoop: 2.8,
  table_tennis: 2.1,
  bowling: 2.8,
  mini_golf: 2.6,
  flappy_bird: 3.0,
  brick_breaker: 3.0,
  helix_jump: 2.8,
  bubble_shooter: 2.6,
  block_puzzle: 2.8,
  memory_match: 2.5,
  solitaire: 3.0,
};

function cleanupExtendedRounds() {
  const cutoff = Date.now() - 20 * 60 * 1000;
  for (const [id, r] of minesRounds.entries()) if (r.createdAt < cutoff) minesRounds.delete(id);
  for (const [id, r] of hiLoRounds.entries()) if (r.createdAt < cutoff) hiLoRounds.delete(id);
  for (const [id, r] of towerRounds.entries()) if (r.createdAt < cutoff) towerRounds.delete(id);
  for (const [id, r] of blackjackRounds.entries()) if (r.createdAt < cutoff) blackjackRounds.delete(id);
  for (const [id, r] of holdemRounds.entries()) if (r.createdAt < cutoff) holdemRounds.delete(id);
  for (const [id, r] of casualRounds.entries()) if (r.createdAt < cutoff) casualRounds.delete(id);
}

// ============================================================================
// EXPRESS ROUTER
// ============================================================================
export function createGameEngineRouter() {
  const router = express.Router();
  router.use(express.json({ limit: '64kb' }));

  router.get('/health', (_req: Request, res: Response) => {
    res.json({ ok: true, selfHosted: true, engineCount: 43 });
  });

  // ---- CRASH ----
  router.post('/crash/start', (req: Request, res: Response) => {
    cleanupOldRounds();
    const betAmount = Number(req.body?.betAmount);
    const bet2Raw = Number(req.body?.bet2Amount || 0);
    const bet2Amount = Number.isFinite(bet2Raw) && bet2Raw > 0 ? roundMoney(bet2Raw) : 0;
    const gameId = String(req.body?.gameId || 'aviator').slice(0, 64);
    if (!Number.isFinite(betAmount) || betAmount <= 0 || betAmount > 1_000_000 || bet2Amount > 1_000_000) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }
    const roundId = `CR-${crypto.randomBytes(6).toString('hex')}`;
    const crashPoint = generateCrashPoint();
    const salt = crypto.randomBytes(8).toString('hex');
    const hash = crypto
      .createHash('sha256')
      .update(`${crashPoint}:${salt}`)
      .digest('hex');

    const round: CrashRound = {
      roundId,
      gameId,
      betAmount: roundMoney(betAmount),
      bet2Amount,
      slot1Cashed: false,
      slot2Cashed: bet2Amount <= 0,
      crashPoint,
      startedAt: Date.now(),
      settled: false,
      salt,
      hash,
    };
    crashRounds.set(roundId, round);
    res.json({ roundId, startedAt: round.startedAt, serverTime: Date.now(), hash });
  });

  router.post('/crash/status', (req: Request, res: Response) => {
    const roundId = String(req.body?.roundId || '');
    const autoCashout = Number(req.body?.autoCashout || 0);
    const autoCashout2 = Number(req.body?.autoCashout2 || 0);
    const round = crashRounds.get(roundId);
    if (!round) {
      res.status(404).json({ error: 'Round not found' });
      return;
    }
    const elapsed = Date.now() - round.startedAt;
    const currentMult = computeCrashMultiplier(elapsed);

    if (currentMult >= round.crashPoint) {
      round.settled = true;
      res.json({
        status: 'crashed',
        multiplier: round.crashPoint,
        crashPoint: round.crashPoint,
        payout: 0,
        salt: round.salt,
      });
      return;
    }

    let slot1JustCashed: { multiplier: number; payout: number } | undefined;
    let slot2JustCashed: { multiplier: number; payout: number } | undefined;

    if (!round.slot1Cashed && autoCashout >= 1.01 && round.crashPoint >= autoCashout && currentMult >= autoCashout) {
      round.slot1Cashed = true;
      slot1JustCashed = {
        multiplier: autoCashout,
        payout: roundMoney(round.betAmount * autoCashout),
      };
    }

    if (!round.slot2Cashed && round.bet2Amount > 0 && autoCashout2 >= 1.01 && round.crashPoint >= autoCashout2 && currentMult >= autoCashout2) {
      round.slot2Cashed = true;
      slot2JustCashed = {
        multiplier: autoCashout2,
        payout: roundMoney(round.bet2Amount * autoCashout2),
      };
    }

    if (round.slot1Cashed && round.slot2Cashed) {
      round.settled = true;
      res.json({
        status: 'cashed_out',
        multiplier: slot1JustCashed?.multiplier || slot2JustCashed?.multiplier || currentMult,
        crashPoint: round.crashPoint,
        payout: slot1JustCashed?.payout || 0,
        salt: round.salt,
        slot1CashedOut: slot1JustCashed,
        slot2CashedOut: slot2JustCashed,
      });
      return;
    }

    res.json({
      status: 'flying',
      multiplier: currentMult,
      serverTime: Date.now(),
      slot1CashedOut: slot1JustCashed,
      slot2CashedOut: slot2JustCashed,
    });
  });

  router.post('/crash/cashout', (req: Request, res: Response) => {
    const roundId = String(req.body?.roundId || '');
    const slot = Number(req.body?.slot || 1);
    const round = crashRounds.get(roundId);
    if (!round) {
      res.status(404).json({ error: 'Round not found' });
      return;
    }
    if (round.settled) {
      res.status(409).json({ error: 'Round already settled' });
      return;
    }
    const elapsed = Date.now() - round.startedAt;
    const currentMult = computeCrashMultiplier(elapsed);

    if (currentMult >= round.crashPoint) {
      round.settled = true;
      res.json({
        status: 'crashed',
        multiplier: round.crashPoint,
        crashPoint: round.crashPoint,
        payout: 0,
        salt: round.salt,
      });
      return;
    }

    const mult = Math.max(1.01, currentMult);
    if (slot === 2 && round.bet2Amount > 0) {
      if (round.slot2Cashed) {
        res.status(409).json({ error: 'Slot 2 already cashed out' });
        return;
      }
      round.slot2Cashed = true;
      if (round.slot1Cashed) round.settled = true;
      const payout = roundMoney(round.bet2Amount * mult);
      res.json({
        status: 'cashed_out',
        slot: 2,
        multiplier: mult,
        crashPoint: round.crashPoint,
        payout,
        salt: round.salt,
        allSettled: round.settled,
      });
      return;
    }

    if (round.slot1Cashed) {
      res.status(409).json({ error: 'Slot 1 already cashed out' });
      return;
    }
    round.slot1Cashed = true;
    if (round.slot2Cashed) round.settled = true;
    const payout = roundMoney(round.betAmount * mult);
    res.json({
      status: 'cashed_out',
      slot: 1,
      multiplier: mult,
      crashPoint: round.crashPoint,
      payout,
      salt: round.salt,
      allSettled: round.settled,
    });
  });

  // ---- ROAD (CHICKEN ROAD / CRICKET ROAD) ----
  router.post('/road/start', (req: Request, res: Response) => {
    cleanupOldRounds();
    const betAmount = Number(req.body?.betAmount);
    const difficultyRaw = String(req.body?.difficulty || 'easy') as RoadDifficulty;
    const difficulty: RoadDifficulty = ROAD_CONFIG[difficultyRaw] ? difficultyRaw : 'easy';
    const gameId = String(req.body?.gameId || 'chicken-road').slice(0, 64);

    if (!Number.isFinite(betAmount) || betAmount <= 0 || betAmount > 1_000_000) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }

    const cfg = ROAD_CONFIG[difficulty];
    const stepsCount = 8;
    const traps: number[][] = [];
    const multipliers: number[] = [];

    for (let s = 0; s < stepsCount; s++) {
      const indices = Array.from({ length: cfg.lanes }, (_, i) => i);
      const stepTraps: number[] = [];
      for (let t = 0; t < cfg.trapsPerStep; t++) {
        const pickIdx = crypto.randomInt(0, indices.length);
        stepTraps.push(indices.splice(pickIdx, 1)[0]);
      }
      traps.push(stepTraps);
      multipliers.push(roundMoney(Math.pow(cfg.stepFactor, s + 1) * 0.96));
    }

    const roundId = `RD-${crypto.randomBytes(6).toString('hex')}`;
    roadRounds.set(roundId, {
      roundId,
      gameId,
      betAmount: roundMoney(betAmount),
      difficulty,
      stepsCount,
      lanesPerStep: cfg.lanes,
      traps,
      multipliers,
      currentStep: 0,
      settled: false,
      createdAt: Date.now(),
    });

    res.json({
      roundId,
      stepsCount,
      lanesPerStep: cfg.lanes,
      multipliers,
    });
  });

  router.post('/road/step', (req: Request, res: Response) => {
    const roundId = String(req.body?.roundId || '');
    const laneIndex = Number(req.body?.laneIndex);
    const round = roadRounds.get(roundId);
    if (!round || round.settled) {
      res.status(404).json({ error: 'Active round not found' });
      return;
    }
    if (!Number.isInteger(laneIndex) || laneIndex < 0 || laneIndex >= round.lanesPerStep) {
      res.status(400).json({ error: 'Invalid lane' });
      return;
    }

    const stepIdx = round.currentStep;
    const stepTraps = round.traps[stepIdx];
    if (stepTraps.includes(laneIndex)) {
      round.settled = true;
      res.json({
        status: 'busted',
        stepIndex: stepIdx,
        laneIndex,
        stepTraps,
        allTraps: round.traps,
        multiplier: 0,
        payout: 0,
      });
      return;
    }

    round.currentStep += 1;
    const mult = round.multipliers[stepIdx];
    const payout = roundMoney(round.betAmount * mult);

    if (round.currentStep >= round.stepsCount) {
      round.settled = true;
      res.json({
        status: 'completed',
        stepIndex: stepIdx,
        laneIndex,
        stepTraps,
        allTraps: round.traps,
        multiplier: mult,
        payout,
      });
      return;
    }

    res.json({
      status: 'safe',
      stepIndex: stepIdx,
      laneIndex,
      stepTraps,
      multiplier: mult,
      payoutIfCashout: payout,
      nextStep: round.currentStep,
    });
  });

  router.post('/road/cashout', (req: Request, res: Response) => {
    const roundId = String(req.body?.roundId || '');
    const round = roadRounds.get(roundId);
    if (!round || round.settled || round.currentStep === 0) {
      res.status(400).json({ error: 'Cannot cash out yet' });
      return;
    }
    round.settled = true;
    const mult = round.multipliers[round.currentStep - 1];
    const payout = roundMoney(round.betAmount * mult);
    res.json({
      status: 'cashed_out',
      multiplier: mult,
      payout,
      allTraps: round.traps,
    });
  });

  // ---- ROULETTE ----
  router.post('/roulette/spin', (req: Request, res: Response) => {
    const gameId = String(req.body?.gameId || 'roulette');
    const bets = Array.isArray(req.body?.bets) ? req.body.bets : [];
    if (bets.length === 0 || bets.length > 40) {
      res.status(400).json({ error: 'Invalid bets' });
      return;
    }

    let totalBet = 0;
    for (const b of bets) {
      const amt = Number(b?.amount);
      if (!Number.isFinite(amt) || amt <= 0) {
        res.status(400).json({ error: 'Invalid bet amount' });
        return;
      }
      totalBet += amt;
    }
    totalBet = roundMoney(totalBet);

    const winningNumber = crypto.randomInt(0, 37);
    const color = getRouletteColor(winningNumber);

    // Mega Fire Blaze lucky multipliers
    const fireNumbers: Record<number, number> = {};
    if (gameId === 'mega-fire-blaze-roulette') {
      const count = crypto.randomInt(3, 6);
      const multPool = [50, 100, 150, 200, 500];
      while (Object.keys(fireNumbers).length < count) {
        const num = crypto.randomInt(0, 37);
        if (!(num in fireNumbers)) {
          fireNumbers[num] = multPool[crypto.randomInt(0, multPool.length)];
        }
      }
    }

    let payout = 0;
    for (const b of bets) {
      const amt = Number(b.amount);
      const type = String(b.type || '');
      const val = Number(b.value);

      if (type === 'straight' && val === winningNumber) {
        const mult = fireNumbers[winningNumber] ? fireNumbers[winningNumber] : 36;
        payout += amt * mult;
      } else if (type === 'red' && color === 'red') {
        payout += amt * 2;
      } else if (type === 'black' && color === 'black') {
        payout += amt * 2;
      } else if (type === 'even' && winningNumber !== 0 && winningNumber % 2 === 0) {
        payout += amt * 2;
      } else if (type === 'odd' && winningNumber % 2 === 1) {
        payout += amt * 2;
      } else if (type === 'low' && winningNumber >= 1 && winningNumber <= 18) {
        payout += amt * 2;
      } else if (type === 'high' && winningNumber >= 19 && winningNumber <= 36) {
        payout += amt * 2;
      } else if (type === 'dozen1' && winningNumber >= 1 && winningNumber <= 12) {
        payout += amt * 3;
      } else if (type === 'dozen2' && winningNumber >= 13 && winningNumber <= 24) {
        payout += amt * 3;
      } else if (type === 'dozen3' && winningNumber >= 25 && winningNumber <= 36) {
        payout += amt * 3;
      }
    }

    payout = roundMoney(payout);
    res.json({
      winningNumber,
      color,
      fireNumbers,
      totalBet,
      payout,
      multiplier: totalBet > 0 ? roundMoney(payout / totalBet) : 0,
    });
  });

  // ---- WHEEL SHOW (CRAZY TIME / FUNKY TIME / BETGAMES) ----
  router.post('/wheel/spin', (req: Request, res: Response) => {
    const bets = Array.isArray(req.body?.bets) ? req.body.bets : [];
    if (bets.length === 0) {
      res.status(400).json({ error: 'Place at least one bet' });
      return;
    }

    let totalBet = 0;
    for (const b of bets) {
      const amt = Number(b?.amount);
      if (!Number.isFinite(amt) || amt <= 0) {
        res.status(400).json({ error: 'Invalid bet amount' });
        return;
      }
      totalBet += amt;
    }

    const picked = pickWeightedWheelSegment();
    const topSlotTarget = WHEEL_SEGMENTS[crypto.randomInt(0, WHEEL_SEGMENTS.length)].key;
    const topSlotPool = [2, 3, 5, 7, 10];
    const topSlotMult = topSlotPool[crypto.randomInt(0, topSlotPool.length)];
    const topSlotApplied = topSlotTarget === picked.segment.key ? topSlotMult : 1;

    let resolvedMult = picked.segment.baseMult;
    if (picked.segment.key === 'coin_flip') {
      resolvedMult = [2, 4, 8, 12, 20][crypto.randomInt(0, 5)];
    } else if (picked.segment.key === 'cash_hunt') {
      resolvedMult = [5, 10, 15, 25, 40][crypto.randomInt(0, 5)];
    } else if (picked.segment.key === 'crazy_bonus') {
      resolvedMult = [10, 20, 35, 50, 100][crypto.randomInt(0, 5)];
    }

    const finalSegmentMult = resolvedMult * topSlotApplied;

    let payout = 0;
    for (const b of bets) {
      if (b.segment === picked.segment.key) {
        payout += Number(b.amount) * (finalSegmentMult + 1);
      }
    }

    totalBet = roundMoney(totalBet);
    payout = roundMoney(payout);

    res.json({
      segmentIndex: picked.index,
      segmentKey: picked.segment.key,
      segmentLabel: picked.segment.label,
      topSlotSegment: topSlotTarget,
      topSlotMult,
      topSlotApplied,
      resolvedMult,
      finalSegmentMult,
      totalBet,
      payout,
      multiplier: totalBet > 0 ? roundMoney(payout / totalBet) : 0,
    });
  });

  // ---- BACCARAT ----
  router.post('/baccarat/deal', (req: Request, res: Response) => {
    const betSide = String(req.body?.betSide || 'player');
    const betAmount = Number(req.body?.betAmount);
    if (!['player', 'banker', 'tie'].includes(betSide) || !Number.isFinite(betAmount) || betAmount <= 0) {
      res.status(400).json({ error: 'Invalid baccarat bet' });
      return;
    }

    const deck = createShuffledDeck();
    const playerCards = [deck.pop()!, deck.pop()!];
    const bankerCards = [deck.pop()!, deck.pop()!];

    let pScore = handTotal(playerCards);
    let bScore = handTotal(bankerCards);

    // Natural 8 or 9 stands
    if (pScore < 8 && bScore < 8) {
      let playerThirdVal: number | null = null;
      if (pScore <= 5) {
        const third = deck.pop()!;
        playerCards.push(third);
        playerThirdVal = baccaratPoints(third.rank);
        pScore = handTotal(playerCards);
      }
      if (playerThirdVal === null) {
        if (bScore <= 5) {
          bankerCards.push(deck.pop()!);
          bScore = handTotal(bankerCards);
        }
      } else {
        const shouldDraw =
          bScore <= 2 ||
          (bScore === 3 && playerThirdVal !== 8) ||
          (bScore === 4 && playerThirdVal >= 2 && playerThirdVal <= 7) ||
          (bScore === 5 && playerThirdVal >= 4 && playerThirdVal <= 7) ||
          (bScore === 6 && (playerThirdVal === 6 || playerThirdVal === 7));
        if (shouldDraw) {
          bankerCards.push(deck.pop()!);
          bScore = handTotal(bankerCards);
        }
      }
    }

    const winner: 'player' | 'banker' | 'tie' =
      pScore > bScore ? 'player' : bScore > pScore ? 'banker' : 'tie';

    let payout = 0;
    if (winner === betSide) {
      if (betSide === 'player') payout = betAmount * 2;
      else if (betSide === 'banker') payout = betAmount * 1.95;
      else payout = betAmount * 9;
    } else if (winner === 'tie' && (betSide === 'player' || betSide === 'banker')) {
      payout = betAmount; // Push on tie
    }

    payout = roundMoney(payout);
    res.json({
      playerCards,
      bankerCards,
      playerScore: pScore,
      bankerScore: bScore,
      winner,
      betAmount: roundMoney(betAmount),
      payout,
      multiplier: roundMoney(payout / betAmount),
    });
  });

  // ---- ANDAR BAHAR ----
  router.post('/andar-bahar/deal', (req: Request, res: Response) => {
    const betSide = String(req.body?.betSide || 'andar');
    const betAmount = Number(req.body?.betAmount);
    if (!['andar', 'bahar'].includes(betSide) || !Number.isFinite(betAmount) || betAmount <= 0) {
      res.status(400).json({ error: 'Invalid Andar Bahar bet' });
      return;
    }

    const deck = createShuffledDeck();
    const jokerCard = deck.pop()!;
    const dealtCards: Array<{ side: 'andar' | 'bahar'; card: CardItem }> = [];
    let winner: 'andar' | 'bahar' = 'andar';

    let idx = 0;
    while (deck.length > 0) {
      const side: 'andar' | 'bahar' = idx % 2 === 0 ? 'andar' : 'bahar';
      const card = deck.pop()!;
      dealtCards.push({ side, card });
      if (card.rank === jokerCard.rank) {
        winner = side;
        break;
      }
      idx++;
    }

    const payout =
      winner === betSide
        ? roundMoney(betSide === 'andar' ? betAmount * 1.9 : betAmount * 2.0)
        : 0;

    res.json({
      jokerCard,
      dealtCards: dealtCards.slice(0, 26),
      totalDealt: dealtCards.length,
      winner,
      betAmount: roundMoney(betAmount),
      payout,
      multiplier: roundMoney(payout / betAmount),
    });
  });

  // ---- DRAGON TIGER ----
  router.post('/dragon-tiger/deal', (req: Request, res: Response) => {
    const betSide = String(req.body?.betSide || 'dragon');
    const betAmount = Number(req.body?.betAmount);
    if (!['dragon', 'tiger', 'tie'].includes(betSide) || !Number.isFinite(betAmount) || betAmount <= 0) {
      res.status(400).json({ error: 'Invalid Dragon Tiger bet' });
      return;
    }

    const deck = createShuffledDeck();
    const dragonCard = deck.pop()!;
    const tigerCard = deck.pop()!;

    const dtRankVal = (r: string) => {
      if (r === 'A') return 1;
      if (r === 'J') return 11;
      if (r === 'Q') return 12;
      if (r === 'K') return 13;
      return Number(r) || 0;
    };

    const dVal = dtRankVal(dragonCard.rank);
    const tVal = dtRankVal(tigerCard.rank);
    const winner: 'dragon' | 'tiger' | 'tie' = dVal > tVal ? 'dragon' : tVal > dVal ? 'tiger' : 'tie';

    let payout = 0;
    if (winner === betSide) {
      payout = betSide === 'tie' ? betAmount * 9 : betAmount * 2;
    } else if (winner === 'tie' && betSide !== 'tie') {
      payout = betAmount * 0.5;
    }
    payout = roundMoney(payout);

    res.json({
      dragonCard,
      tigerCard,
      winner,
      betAmount: roundMoney(betAmount),
      payout,
      multiplier: roundMoney(payout / betAmount),
    });
  });

  // ---- TEEN PATTI & VARIANTS (Classic, AK47, Muflis, Joker/Hukam) ----
  router.post('/teen-patti/deal', (req: Request, res: Response) => {
    cleanupOldRounds();
    const gameId = String(req.body?.gameId || 'teen-patti');
    const deck = createShuffledDeck();
    const playerHand = [deck.pop()!, deck.pop()!, deck.pop()!];
    const dealerHand = [deck.pop()!, deck.pop()!, deck.pop()!];

    const isJoker = gameId.includes('joker') || gameId.includes('hukam');
    const hukamCard = isJoker ? deck.pop()! : null;
    const wilds = gameId.includes('ak47')
      ? ['A', 'K', '4', '7']
      : hukamCard
      ? [hukamCard.rank]
      : [];
    const isMuflis = gameId.includes('muflis');

    const roundId = `TP-${crypto.randomBytes(6).toString('hex')}`;
    teenPattiRounds.set(roundId, {
      roundId,
      gameId,
      playerHand,
      dealerHand,
      hukamCard,
      wilds,
      isMuflis,
      settled: false,
      createdAt: Date.now(),
    });

    const pEval = evalThreeCardHand(playerHand, wilds);
    res.json({
      roundId,
      playerHand,
      hukamCard,
      wilds,
      isMuflis,
      playerRankName: pEval.name,
    });
  });

  router.post('/teen-patti/showdown', (req: Request, res: Response) => {
    const roundId = String(req.body?.roundId || '');
    const totalStake = Number(req.body?.totalStake || req.body?.betAmount || 0);
    const fold = Boolean(req.body?.fold);

    const round = teenPattiRounds.get(roundId);
    if (!round || round.settled) {
      res.status(404).json({ error: 'Round not found or already settled' });
      return;
    }
    if (!Number.isFinite(totalStake) || totalStake <= 0) {
      res.status(400).json({ error: 'Invalid stake' });
      return;
    }
    round.settled = true;

    const pEval = evalThreeCardHand(round.playerHand, round.wilds);
    const dEval = evalThreeCardHand(round.dealerHand, round.wilds);

    if (fold) {
      res.json({
        playerHand: round.playerHand,
        dealerHand: round.dealerHand,
        playerRankName: pEval.name,
        dealerRankName: dEval.name,
        winner: 'dealer',
        multiplier: 0,
        payout: 0,
        folded: true,
      });
      return;
    }

    let winner: 'player' | 'dealer' | 'tie';
    if (round.isMuflis) {
      winner =
        pEval.score < dEval.score
          ? 'player'
          : dEval.score < pEval.score
          ? 'dealer'
          : 'tie';
    } else {
      winner =
        pEval.score > dEval.score
          ? 'player'
          : dEval.score > pEval.score
          ? 'dealer'
          : 'tie';
    }

    let mult = 0;
    if (winner === 'player') {
      if (!round.isMuflis && pEval.score >= 6_000_000) mult = 2.4;
      else if (!round.isMuflis && pEval.score >= 5_000_000) mult = 2.2;
      else mult = 1.96;
    } else if (winner === 'tie') {
      mult = 1;
    }

    const payout = roundMoney(totalStake * mult);
    res.json({
      playerHand: round.playerHand,
      dealerHand: round.dealerHand,
      hukamCard: round.hukamCard,
      playerRankName: pEval.name,
      dealerRankName: dEval.name,
      winner,
      multiplier: mult,
      payout,
      folded: false,
    });
  });

  router.post('/teen-patti/play', (req: Request, res: Response) => {
    const gameId = String(req.body?.gameId || 'teen-patti');
    const betAmount = Number(req.body?.betAmount);
    if (!Number.isFinite(betAmount) || betAmount <= 0) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }

    const deck = createShuffledDeck();
    const playerHand = [deck.pop()!, deck.pop()!, deck.pop()!];
    const dealerHand = [deck.pop()!, deck.pop()!, deck.pop()!];
    const hukamCard = gameId.includes('joker') ? deck.pop()! : null;
    const wilds = gameId.includes('ak47')
      ? ['A', 'K', '4', '7']
      : hukamCard
      ? [hukamCard.rank]
      : [];
    const isMuflis = gameId.includes('muflis');

    const playerEval = evalThreeCardHand(playerHand, wilds);
    const dealerEval = evalThreeCardHand(dealerHand, wilds);

    const winner: 'player' | 'dealer' | 'tie' = isMuflis
      ? playerEval.score < dealerEval.score
        ? 'player'
        : dealerEval.score < playerEval.score
        ? 'dealer'
        : 'tie'
      : playerEval.score > dealerEval.score
      ? 'player'
      : dealerEval.score > playerEval.score
      ? 'dealer'
      : 'tie';

    let mult = 0;
    if (winner === 'player') {
      if (!isMuflis && playerEval.score >= 6_000_000) mult = 4;
      else if (!isMuflis && playerEval.score >= 5_000_000) mult = 3;
      else mult = 1.95;
    } else if (winner === 'tie') {
      mult = 1;
    }

    const payout = roundMoney(betAmount * mult);
    res.json({
      playerHand,
      dealerHand,
      hukamCard,
      playerRankName: playerEval.name,
      dealerRankName: dealerEval.name,
      winner,
      multiplier: mult,
      betAmount: roundMoney(betAmount),
      payout,
    });
  });

  // ---- RUMMY ----
  router.post('/rummy/play', (req: Request, res: Response) => {
    const betAmount = Number(req.body?.betAmount);
    if (!Number.isFinite(betAmount) || betAmount <= 0) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }
    const deck = createShuffledDeck();
    const playerHand = Array.from({ length: 7 }, () => deck.pop()!);
    const dealerHand = Array.from({ length: 7 }, () => deck.pop()!);

    const pRes = evaluateRummyHand(playerHand);
    const dRes = evaluateRummyHand(dealerHand);

    const winner: 'player' | 'dealer' | 'tie' =
      pRes.points < dRes.points ? 'player' : dRes.points < pRes.points ? 'dealer' : 'tie';

    const mult =
      winner === 'player' ? (pRes.points === 0 ? 3.5 : pRes.meldsCount >= 2 ? 2.4 : 1.95) : winner === 'tie' ? 1 : 0;
    const payout = roundMoney(betAmount * mult);

    res.json({
      playerHand,
      dealerHand,
      playerPoints: pRes.points,
      dealerPoints: dRes.points,
      playerMelds: pRes.meldsCount,
      dealerMelds: dRes.meldsCount,
      winner,
      multiplier: mult,
      betAmount: roundMoney(betAmount),
      payout,
    });
  });

  // ---- DICE (7 UP 7 DOWN / SICBO) ----
  router.post('/dice/play', (req: Request, res: Response) => {
    const variant = String(req.body?.variant || '7up');
    const bets = Array.isArray(req.body?.bets) ? req.body.bets : [];
    if (bets.length === 0) {
      res.status(400).json({ error: 'Place at least one bet' });
      return;
    }

    let totalBet = 0;
    for (const b of bets) {
      const amt = Number(b?.amount);
      if (!Number.isFinite(amt) || amt <= 0) {
        res.status(400).json({ error: 'Invalid bet amount' });
        return;
      }
      totalBet += amt;
    }

    if (variant === 'sicbo') {
      const dice = [crypto.randomInt(1, 7), crypto.randomInt(1, 7), crypto.randomInt(1, 7)];
      const sum = dice[0] + dice[1] + dice[2];
      const isTriple = dice[0] === dice[1] && dice[1] === dice[2];
      let payout = 0;

      for (const b of bets) {
        const amt = Number(b.amount);
        const t = String(b.target);
        if (t === 'small' && !isTriple && sum >= 4 && sum <= 10) payout += amt * 2;
        else if (t === 'big' && !isTriple && sum >= 11 && sum <= 17) payout += amt * 2;
        else if (t === 'odd' && !isTriple && sum % 2 === 1) payout += amt * 2;
        else if (t === 'even' && !isTriple && sum % 2 === 0) payout += amt * 2;
        else if (t === 'any_triple' && isTriple) payout += amt * 31;
        else if (t.startsWith('total_') && Number(t.replace('total_', '')) === sum) {
          const totalPay = sum === 4 || sum === 17 ? 60 : sum === 5 || sum === 16 ? 30 : sum === 6 || sum === 15 ? 18 : sum === 7 || sum === 14 ? 12 : sum === 8 || sum === 13 ? 8 : 6.5;
          payout += amt * totalPay;
        }
      }

      totalBet = roundMoney(totalBet);
      payout = roundMoney(payout);
      res.json({ dice, sum, isTriple, totalBet, payout, multiplier: roundMoney(payout / totalBet) });
      return;
    }

    // 7 Up 7 Down
    const dice = [crypto.randomInt(1, 7), crypto.randomInt(1, 7)];
    const sum = dice[0] + dice[1];
    let payout = 0;
    for (const b of bets) {
      const amt = Number(b.amount);
      const t = String(b.target);
      if (t === 'down' && sum >= 2 && sum <= 6) payout += amt * 2;
      else if (t === 'up' && sum >= 8 && sum <= 12) payout += amt * 2;
      else if (t === 'lucky7' && sum === 7) payout += amt * 5;
    }
    totalBet = roundMoney(totalBet);
    payout = roundMoney(payout);
    res.json({ dice, sum, totalBet, payout, multiplier: roundMoney(payout / totalBet) });
  });

  // ---- COLOR GAME ----
  router.post('/color-game/play', (req: Request, res: Response) => {
    const COLORS = ['red', 'blue', 'yellow', 'green', 'white', 'pink'] as const;
    const bets = Array.isArray(req.body?.bets) ? req.body.bets : [];
    if (bets.length === 0) {
      res.status(400).json({ error: 'Select at least one color' });
      return;
    }

    let totalBet = 0;
    for (const b of bets) {
      const amt = Number(b?.amount);
      if (!Number.isFinite(amt) || amt <= 0) {
        res.status(400).json({ error: 'Invalid bet amount' });
        return;
      }
      totalBet += amt;
    }

    const rolled = [
      COLORS[crypto.randomInt(0, COLORS.length)],
      COLORS[crypto.randomInt(0, COLORS.length)],
      COLORS[crypto.randomInt(0, COLORS.length)],
    ];

    let payout = 0;
    for (const b of bets) {
      const matches = rolled.filter((c) => c === b.color).length;
      if (matches > 0) {
        payout += Number(b.amount) * (matches + 1);
      }
    }

    totalBet = roundMoney(totalBet);
    payout = roundMoney(payout);
    res.json({ rolled, totalBet, payout, multiplier: roundMoney(payout / totalBet) });
  });

  // ---- LUDO QUICK ----
  router.post('/ludo/play', (req: Request, res: Response) => {
    const betAmount = Number(req.body?.betAmount);
    if (!Number.isFinite(betAmount) || betAmount <= 0) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }

    const TARGET = 18;
    let playerPos = 0;
    let botPos = 0;
    const turns: Array<{ actor: 'player' | 'bot'; roll: number; playerPos: number; botPos: number; note?: string }> = [];

    for (let i = 0; i < 40 && playerPos < TARGET && botPos < TARGET; i++) {
      const pRoll = crypto.randomInt(1, 7);
      if (playerPos + pRoll <= TARGET) playerPos += pRoll;
      let pNote: string | undefined;
      if (playerPos > 0 && playerPos < TARGET && playerPos === botPos) {
        botPos = 0;
        pNote = 'Captured Opponent!';
      }
      turns.push({ actor: 'player', roll: pRoll, playerPos, botPos, note: pNote });
      if (playerPos >= TARGET) break;

      const bRoll = crypto.randomInt(1, 7);
      if (botPos + bRoll <= TARGET) botPos += bRoll;
      let bNote: string | undefined;
      if (botPos > 0 && botPos < TARGET && botPos === playerPos) {
        playerPos = 0;
        bNote = 'Captured You!';
      }
      turns.push({ actor: 'bot', roll: bRoll, playerPos, botPos, note: bNote });
    }

    const winner: 'player' | 'bot' = playerPos >= TARGET ? 'player' : 'bot';
    const mult = winner === 'player' ? 1.94 : 0;
    const payout = roundMoney(betAmount * mult);

    res.json({
      target: TARGET,
      turns,
      winner,
      multiplier: mult,
      betAmount: roundMoney(betAmount),
      payout,
    });
  });

  // ---- SUPER BINGO ----
  router.post('/bingo/play', (req: Request, res: Response) => {
    const betAmount = Number(req.body?.betAmount);
    if (!Number.isFinite(betAmount) || betAmount <= 0) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }

    // Generate 5x5 card (1..75 grouped by B I N G O columns)
    const card: number[][] = Array.from({ length: 5 }, () => Array(5).fill(0));
    for (let col = 0; col < 5; col++) {
      const pool = Array.from({ length: 15 }, (_, i) => col * 15 + i + 1);
      for (let row = 0; row < 5; row++) {
        if (col === 2 && row === 2) {
          card[row][col] = 0; // FREE space
        } else {
          const pick = crypto.randomInt(0, pool.length);
          card[row][col] = pool.splice(pick, 1)[0];
        }
      }
    }

    // Draw 30 unique balls
    const allBalls = Array.from({ length: 75 }, (_, i) => i + 1);
    const drawnBalls: number[] = [];
    for (let i = 0; i < 30; i++) {
      const idx = crypto.randomInt(0, allBalls.length);
      drawnBalls.push(allBalls.splice(idx, 1)[0]);
    }
    const drawnSet = new Set(drawnBalls);
    const isHit = (r: number, c: number) => card[r][c] === 0 || drawnSet.has(card[r][c]);

    let completedLines = 0;
    for (let i = 0; i < 5; i++) {
      if ([0, 1, 2, 3, 4].every((c) => isHit(i, c))) completedLines++;
      if ([0, 1, 2, 3, 4].every((r) => isHit(r, i))) completedLines++;
    }
    if ([0, 1, 2, 3, 4].every((d) => isHit(d, d))) completedLines++;
    if ([0, 1, 2, 3, 4].every((d) => isHit(d, 4 - d))) completedLines++;

    const mult =
      completedLines === 0 ? 0 : completedLines === 1 ? 1.8 : completedLines === 2 ? 5 : completedLines === 3 ? 15 : 50;
    const payout = roundMoney(betAmount * mult);

    res.json({
      card,
      drawnBalls,
      completedLines,
      multiplier: mult,
      betAmount: roundMoney(betAmount),
      payout,
    });
  });

  // ---- SLOTS (5x3 Video + Super Ace Cascade + 3x1 Bonus) ----
  router.post('/slots/spin', (req: Request, res: Response) => {
    const gameId = String(req.body?.gameId || 'super-ace');
    const betAmount = Number(req.body?.betAmount);
    if (!Number.isFinite(betAmount) || betAmount <= 0) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }

    // Classic 3-reel + Bonus Multiplier reel (Money Coming / Crazy777)
    if (gameId === 'money-coming' || gameId === 'crazy777') {
      const classicSymbols = ['777', 'BAR', 'DIAMOND', 'COIN', 'CHERRY', 'EMPTY'];
      const pickClassic = () => {
        const w = [6, 10, 14, 22, 24, 24];
        let roll = crypto.randomInt(0, 100);
        for (let i = 0; i < w.length; i++) {
          if (roll < w[i]) return classicSymbols[i];
          roll -= w[i];
        }
        return 'EMPTY';
      };
      const reels = [pickClassic(), pickClassic(), pickClassic()];
      const bonusPool = [1, 1, 2, 2, 3, 5, 10];
      const bonusMult = bonusPool[crypto.randomInt(0, bonusPool.length)];

      let baseMult = 0;
      if (reels[0] !== 'EMPTY' && reels[0] === reels[1] && reels[1] === reels[2]) {
        const map: Record<string, number> = { '777': 25, BAR: 15, DIAMOND: 10, COIN: 6, CHERRY: 4 };
        baseMult = map[reels[0]] || 3;
      } else {
        const nonEmpty = reels.filter((r) => r !== 'EMPTY');
        if (nonEmpty.length === 3 && nonEmpty[0] === nonEmpty[1]) baseMult = 2;
        else if (reels.filter((r) => r === '777').length >= 2) baseMult = 3;
        else if (reels.filter((r) => r === 'COIN').length >= 2) baseMult = 1.5;
      }

      const finalMult = roundMoney(baseMult * bonusMult);
      const payout = roundMoney(betAmount * finalMult);
      res.json({
        variant: 'classic3',
        reels,
        bonusMult,
        multiplier: finalMult,
        betAmount: roundMoney(betAmount),
        payout,
      });
      return;
    }

    // 5x3 Video Slot (with cascading multipliers for Super Ace!)
    const isCascade = gameId === 'super-ace';
    const comboLevels = isCascade ? [1, 2, 3, 5] : [1];
    const cascades: Array<{
      grid: string[][];
      comboMultiplier: number;
      stepMult: number;
      winningLines: Array<{ lineIndex: number; symbol: string; count: number; mult: number }>;
      winningCells: string[];
    }> = [];

    let totalMult = 0;
    let currentGrid = generate5x3Grid();

    for (let step = 0; step < (isCascade ? 4 : 1); step++) {
      const evalRes = evaluate5x3Grid(currentGrid);
      const comboMult = comboLevels[step] || 5;
      const stepMult = roundMoney(evalRes.totalMult * comboMult);
      cascades.push({
        grid: currentGrid.map((col) => [...col]),
        comboMultiplier: comboMult,
        stepMult,
        winningLines: evalRes.winningLines,
        winningCells: evalRes.winningCells,
      });
      totalMult += stepMult;
      if (!isCascade || evalRes.winningCells.length === 0) break;

      // Cascade drop new symbols into winning cells
      const winSet = new Set(evalRes.winningCells);
      currentGrid = currentGrid.map((col, cIdx) => {
        const remaining = col.filter((_, rIdx) => !winSet.has(`${cIdx}-${rIdx}`));
        while (remaining.length < 3) {
          remaining.unshift(pickWeightedSlotSymbol());
        }
        return remaining;
      });
    }

    totalMult = roundMoney(totalMult);
    const payout = roundMoney(betAmount * totalMult);

    res.json({
      variant: 'video5x3',
      cascades,
      multiplier: totalMult,
      betAmount: roundMoney(betAmount),
      payout,
    });
  });

  // ---- SPORTSBOOK & VIRTUAL SPORTS ----
  router.get('/sports/matches', (_req: Request, res: Response) => {
    res.json({
      matches: getDynamicSportsMatches(),
      virtualCycleSeconds: 30,
      serverTime: Date.now(),
    });
  });

  router.post('/sports/bet', (req: Request, res: Response) => {
    const matchId = String(req.body?.matchId || '');
    const pick = String(req.body?.pick || 'home') as 'home' | 'draw' | 'away';
    const betAmount = Number(req.body?.betAmount);
    const isVirtual = Boolean(req.body?.isVirtual);

    if (!Number.isFinite(betAmount) || betAmount <= 0) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }

    const matches = getDynamicSportsMatches();
    const match = matches.find((m) => m.id === matchId) || matches[0];
    const odd =
      pick === 'home'
        ? match.odds.home
        : pick === 'draw'
        ? match.odds.draw || 3.2
        : match.odds.away;

    // Resolve using fair odds-implied probability (with 4% vig)
    const winProb = Math.min(0.88, Math.max(0.12, 0.96 / odd));
    const roll = crypto.randomInt(0, 10000) / 10000;
    const won = roll < winProb;

    const payout = won ? roundMoney(betAmount * odd) : 0;
    const simResult = isVirtual
      ? match.sport === 'Cricket'
        ? `${crypto.randomInt(155, 205)}/${crypto.randomInt(3, 8)} vs ${crypto.randomInt(140, 198)}/${crypto.randomInt(4, 9)}`
        : `${crypto.randomInt(0, 4)} - ${crypto.randomInt(0, 4)}`
      : won
      ? 'Bet Settled: Won'
      : 'Bet Settled: Lost';

    res.json({
      matchId: match.id,
      matchTitle: `${match.homeTeam} vs ${match.awayTeam}`,
      pick,
      odds: odd,
      won,
      simResult,
      betAmount: roundMoney(betAmount),
      payout,
      multiplier: won ? odd : 0,
    });
  });

  // ---- MINES (5x5 Diamond Grid) ----
  router.post('/mines/start', (req: Request, res: Response) => {
    cleanupExtendedRounds();
    const betAmount = Number(req.body?.betAmount);
    const minesCountRaw = Number(req.body?.minesCount || 3);
    const minesCount = Math.max(1, Math.min(12, Math.floor(minesCountRaw)));
    if (!Number.isFinite(betAmount) || betAmount <= 0 || betAmount > 1_000_000) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }

    const indices = Array.from({ length: 25 }, (_, i) => i);
    const mines = new Set<number>();
    for (let i = 0; i < minesCount; i++) {
      const idx = crypto.randomInt(0, indices.length);
      mines.add(indices.splice(idx, 1)[0]);
    }

    const roundId = `MN-${crypto.randomBytes(6).toString('hex')}`;
    minesRounds.set(roundId, {
      roundId,
      betAmount: roundMoney(betAmount),
      minesCount,
      mines,
      revealed: [],
      settled: false,
      createdAt: Date.now(),
    });

    res.json({
      roundId,
      minesCount,
      nextMultiplier: computeMinesMultiplier(1, minesCount),
    });
  });

  router.post('/mines/reveal', (req: Request, res: Response) => {
    const roundId = String(req.body?.roundId || '');
    const tileIndex = Number(req.body?.tileIndex);
    const round = minesRounds.get(roundId);
    if (!round || round.settled) {
      res.status(404).json({ error: 'Active mines round not found' });
      return;
    }
    if (!Number.isInteger(tileIndex) || tileIndex < 0 || tileIndex >= 25) {
      res.status(400).json({ error: 'Invalid tile index' });
      return;
    }
    if (round.revealed.includes(tileIndex)) {
      res.status(400).json({ error: 'Tile already opened' });
      return;
    }

    if (round.mines.has(tileIndex)) {
      round.settled = true;
      res.json({
        status: 'busted',
        tileIndex,
        mines: Array.from(round.mines),
        multiplier: 0,
        payout: 0,
      });
      return;
    }

    round.revealed.push(tileIndex);
    const mult = computeMinesMultiplier(round.revealed.length, round.minesCount);
    const safeTotal = 25 - round.minesCount;

    if (round.revealed.length >= safeTotal) {
      round.settled = true;
      res.json({
        status: 'completed',
        tileIndex,
        revealed: round.revealed,
        mines: Array.from(round.mines),
        multiplier: mult,
        payout: roundMoney(round.betAmount * mult),
      });
      return;
    }

    res.json({
      status: 'safe',
      tileIndex,
      revealed: round.revealed,
      multiplier: mult,
      nextMultiplier: computeMinesMultiplier(round.revealed.length + 1, round.minesCount),
      payoutIfCashout: roundMoney(round.betAmount * mult),
    });
  });

  router.post('/mines/cashout', (req: Request, res: Response) => {
    const roundId = String(req.body?.roundId || '');
    const round = minesRounds.get(roundId);
    if (!round || round.settled || round.revealed.length === 0) {
      res.status(400).json({ error: 'Cannot cash out yet' });
      return;
    }
    round.settled = true;
    const mult = computeMinesMultiplier(round.revealed.length, round.minesCount);
    const payout = roundMoney(round.betAmount * mult);
    res.json({
      status: 'cashed_out',
      mines: Array.from(round.mines),
      multiplier: mult,
      payout,
    });
  });

  // ---- PLINKO ----
  router.post('/plinko/drop', (req: Request, res: Response) => {
    const betAmount = Number(req.body?.betAmount);
    const rowsRaw = Number(req.body?.rows || 12);
    const rows: 8 | 12 | 16 = rowsRaw === 8 ? 8 : rowsRaw === 16 ? 16 : 12;
    const riskRaw = String(req.body?.risk || 'medium');
    const risk: 'low' | 'medium' | 'high' =
      riskRaw === 'low' || riskRaw === 'high' ? riskRaw : 'medium';

    if (!Number.isFinite(betAmount) || betAmount <= 0 || betAmount > 1_000_000) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }

    const path: number[] = [];
    let bucketIndex = 0;
    for (let i = 0; i < rows; i++) {
      const dir = crypto.randomInt(0, 2); // 0 = left, 1 = right
      path.push(dir);
      bucketIndex += dir;
    }

    const multipliers = PLINKO_MULTIPLIERS[rows][risk];
    const mult = multipliers[bucketIndex] ?? 1.0;
    const payout = roundMoney(betAmount * mult);

    res.json({
      rows,
      risk,
      path,
      bucketIndex,
      multiplier: mult,
      betAmount: roundMoney(betAmount),
      payout,
    });
  });

  // ---- DICE ROLL (OVER / UNDER SLIDER) ----
  router.post('/dice-roll/play', (req: Request, res: Response) => {
    const betAmount = Number(req.body?.betAmount);
    const targetRaw = Number(req.body?.target || 50);
    const direction = req.body?.direction === 'under' ? 'under' : 'over';

    if (!Number.isFinite(betAmount) || betAmount <= 0 || betAmount > 1_000_000) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }
    const target = Math.max(2, Math.min(98, Math.round(targetRaw)));
    const roll = roundMoney(crypto.randomInt(0, 10000) / 100);
    const winChance = direction === 'over' ? 100 - target : target;
    const multiplier = roundMoney(98 / winChance);
    const won = direction === 'over' ? roll > target : roll < target;
    const payout = won ? roundMoney(betAmount * multiplier) : 0;

    res.json({
      roll,
      target,
      direction,
      winChance,
      won,
      multiplier: won ? multiplier : 0,
      potentialMultiplier: multiplier,
      betAmount: roundMoney(betAmount),
      payout,
    });
  });

  // ---- HI-LO CARD STREAK ----
  router.post('/hilo/start', (req: Request, res: Response) => {
    cleanupExtendedRounds();
    const betAmount = Number(req.body?.betAmount);
    if (!Number.isFinite(betAmount) || betAmount <= 0 || betAmount > 1_000_000) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }

    const card = drawRandomCard();
    const roundId = `HL-${crypto.randomBytes(6).toString('hex')}`;
    hiLoRounds.set(roundId, {
      roundId,
      betAmount: roundMoney(betAmount),
      currentCard: card,
      history: [card],
      multiplier: 1.0,
      skipsLeft: 3,
      streak: 0,
      settled: false,
      createdAt: Date.now(),
    });

    res.json({
      roundId,
      currentCard: card,
      history: [card],
      multiplier: 1.0,
      skipsLeft: 3,
      options: getHiLoOptions(card.value),
    });
  });

  router.post('/hilo/guess', (req: Request, res: Response) => {
    const roundId = String(req.body?.roundId || '');
    const choice = req.body?.choice === 'low' ? 'low' : 'high';
    const round = hiLoRounds.get(roundId);
    if (!round || round.settled) {
      res.status(404).json({ error: 'Active Hi-Lo round not found' });
      return;
    }

    const prev = round.currentCard;
    const next = drawRandomCard();
    const opts = getHiLoOptions(prev.value);

    let won = false;
    let stepMult = 1;
    if (prev.value <= 2) {
      won = choice === 'high' ? next.value > 2 : next.value === 2;
      stepMult = choice === 'high' ? opts.highMult : opts.lowMult;
    } else if (prev.value >= 14) {
      won = choice === 'high' ? next.value === 14 : next.value < 14;
      stepMult = choice === 'high' ? opts.highMult : opts.lowMult;
    } else {
      won = choice === 'high' ? next.value >= prev.value : next.value <= prev.value;
      stepMult = choice === 'high' ? opts.highMult : opts.lowMult;
    }

    round.currentCard = next;
    round.history.push(next);

    if (!won) {
      round.settled = true;
      res.json({
        status: 'lost',
        nextCard: next,
        history: round.history.slice(-12),
        multiplier: 0,
        payout: 0,
      });
      return;
    }

    round.streak += 1;
    round.multiplier = Math.min(200, roundMoney(round.multiplier * stepMult));
    res.json({
      status: 'won',
      nextCard: next,
      history: round.history.slice(-12),
      streak: round.streak,
      multiplier: round.multiplier,
      payoutIfCashout: roundMoney(round.betAmount * round.multiplier),
      skipsLeft: round.skipsLeft,
      options: getHiLoOptions(next.value),
    });
  });

  router.post('/hilo/skip', (req: Request, res: Response) => {
    const roundId = String(req.body?.roundId || '');
    const round = hiLoRounds.get(roundId);
    if (!round || round.settled || round.skipsLeft <= 0) {
      res.status(400).json({ error: 'No skips remaining' });
      return;
    }
    const next = drawRandomCard();
    round.currentCard = next;
    round.skipsLeft -= 1;
    round.history.push(next);

    res.json({
      currentCard: next,
      history: round.history.slice(-12),
      skipsLeft: round.skipsLeft,
      multiplier: round.multiplier,
      options: getHiLoOptions(next.value),
    });
  });

  router.post('/hilo/cashout', (req: Request, res: Response) => {
    const roundId = String(req.body?.roundId || '');
    const round = hiLoRounds.get(roundId);
    if (!round || round.settled || round.streak === 0) {
      res.status(400).json({ error: 'Make at least 1 correct guess first' });
      return;
    }
    round.settled = true;
    const payout = roundMoney(round.betAmount * round.multiplier);
    res.json({
      status: 'cashed_out',
      multiplier: round.multiplier,
      payout,
      streak: round.streak,
    });
  });

  // ---- TOWER CLIMB ----
  router.post('/tower/start', (req: Request, res: Response) => {
    cleanupExtendedRounds();
    const betAmount = Number(req.body?.betAmount);
    const diffRaw = String(req.body?.difficulty || 'medium') as TowerDifficulty;
    const difficulty: TowerDifficulty = TOWER_CFG[diffRaw] ? diffRaw : 'medium';

    if (!Number.isFinite(betAmount) || betAmount <= 0 || betAmount > 1_000_000) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }

    const cfg = TOWER_CFG[difficulty];
    const floors = 8;
    const traps: number[][] = [];
    const multipliers: number[] = [];

    for (let f = 0; f < floors; f++) {
      const cols = Array.from({ length: cfg.cols }, (_, i) => i);
      const floorTraps: number[] = [];
      for (let t = 0; t < cfg.trapsPerFloor; t++) {
        const pick = crypto.randomInt(0, cols.length);
        floorTraps.push(cols.splice(pick, 1)[0]);
      }
      traps.push(floorTraps);
      multipliers.push(roundMoney(0.97 * Math.pow(cfg.stepRatio, f + 1)));
    }

    const roundId = `TW-${crypto.randomBytes(6).toString('hex')}`;
    towerRounds.set(roundId, {
      roundId,
      betAmount: roundMoney(betAmount),
      difficulty,
      cols: cfg.cols,
      floors,
      traps,
      multipliers,
      currentFloor: 0,
      settled: false,
      createdAt: Date.now(),
    });

    res.json({
      roundId,
      cols: cfg.cols,
      floors,
      multipliers,
    });
  });

  router.post('/tower/step', (req: Request, res: Response) => {
    const roundId = String(req.body?.roundId || '');
    const colIndex = Number(req.body?.colIndex);
    const round = towerRounds.get(roundId);
    if (!round || round.settled) {
      res.status(404).json({ error: 'Active tower round not found' });
      return;
    }
    if (!Number.isInteger(colIndex) || colIndex < 0 || colIndex >= round.cols) {
      res.status(400).json({ error: 'Invalid column' });
      return;
    }

    const fIdx = round.currentFloor;
    const floorTraps = round.traps[fIdx];
    if (floorTraps.includes(colIndex)) {
      round.settled = true;
      res.json({
        status: 'busted',
        floorIndex: fIdx,
        colIndex,
        floorTraps,
        allTraps: round.traps,
        multiplier: 0,
        payout: 0,
      });
      return;
    }

    round.currentFloor += 1;
    const mult = round.multipliers[fIdx];
    const payout = roundMoney(round.betAmount * mult);

    if (round.currentFloor >= round.floors) {
      round.settled = true;
      res.json({
        status: 'completed',
        floorIndex: fIdx,
        colIndex,
        floorTraps,
        allTraps: round.traps,
        multiplier: mult,
        payout,
      });
      return;
    }

    res.json({
      status: 'safe',
      floorIndex: fIdx,
      colIndex,
      floorTraps,
      multiplier: mult,
      payoutIfCashout: payout,
      nextFloor: round.currentFloor,
    });
  });

  router.post('/tower/cashout', (req: Request, res: Response) => {
    const roundId = String(req.body?.roundId || '');
    const round = towerRounds.get(roundId);
    if (!round || round.settled || round.currentFloor === 0) {
      res.status(400).json({ error: 'Climb at least 1 floor first' });
      return;
    }
    round.settled = true;
    const mult = round.multipliers[round.currentFloor - 1];
    res.json({
      status: 'cashed_out',
      multiplier: mult,
      payout: roundMoney(round.betAmount * mult),
      allTraps: round.traps,
    });
  });

  // ---- BLACKJACK 21 ----
  router.post('/blackjack/start', (req: Request, res: Response) => {
    cleanupExtendedRounds();
    const betAmount = Number(req.body?.betAmount);
    if (!Number.isFinite(betAmount) || betAmount <= 0 || betAmount > 1_000_000) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }

    const deck = createShuffledDeck();
    const playerHand = [deck.pop()!, deck.pop()!];
    const dealerHand = [deck.pop()!, deck.pop()!];

    const pEval = evaluateBlackjack(playerHand);
    const dEval = evaluateBlackjack(dealerHand);

    const roundId = `BJ-${crypto.randomBytes(6).toString('hex')}`;
    const round: BlackjackRound = {
      roundId,
      totalBet: roundMoney(betAmount),
      baseBet: roundMoney(betAmount),
      deck,
      playerHand,
      dealerHand,
      settled: false,
      createdAt: Date.now(),
    };
    blackjackRounds.set(roundId, round);

    // Check immediate natural Blackjack
    if (pEval.total === 21 || dEval.total === 21) {
      round.settled = true;
      let outcome: 'win' | 'loss' | 'push' = 'loss';
      let mult = 0;
      if (pEval.total === 21 && dEval.total === 21) {
        outcome = 'push';
        mult = 1;
      } else if (pEval.total === 21) {
        outcome = 'win';
        mult = 2.5; // 3:2 natural Blackjack
      }
      res.json({
        roundId,
        status: 'settled',
        outcome,
        isBlackjack: pEval.total === 21 && dEval.total !== 21,
        playerHand,
        dealerHand,
        playerTotal: pEval.total,
        dealerTotal: dEval.total,
        totalBet: round.totalBet,
        multiplier: mult,
        payout: roundMoney(round.totalBet * mult),
      });
      return;
    }

    res.json({
      roundId,
      status: 'playing',
      playerHand,
      dealerVisible: [dealerHand[0]],
      playerTotal: pEval.total,
      dealerVisibleTotal: evaluateBlackjack([dealerHand[0]]).total,
      totalBet: round.totalBet,
    });
  });

  router.post('/blackjack/action', (req: Request, res: Response) => {
    const roundId = String(req.body?.roundId || '');
    const action = String(req.body?.action || 'stand') as 'hit' | 'stand' | 'double';
    const round = blackjackRounds.get(roundId);
    if (!round || round.settled) {
      res.status(404).json({ error: 'Active Blackjack hand not found' });
      return;
    }

    if (action === 'hit') {
      round.playerHand.push(round.deck.pop()!);
      const pEval = evaluateBlackjack(round.playerHand);
      if (pEval.total > 21) {
        round.settled = true;
        res.json({
          status: 'settled',
          outcome: 'loss',
          reason: 'Bust',
          playerHand: round.playerHand,
          dealerHand: round.dealerHand,
          playerTotal: pEval.total,
          dealerTotal: evaluateBlackjack(round.dealerHand).total,
          totalBet: round.totalBet,
          multiplier: 0,
          payout: 0,
        });
        return;
      }
      if (pEval.total < 21) {
        res.json({
          status: 'playing',
          playerHand: round.playerHand,
          dealerVisible: [round.dealerHand[0]],
          playerTotal: pEval.total,
          dealerVisibleTotal: evaluateBlackjack([round.dealerHand[0]]).total,
          totalBet: round.totalBet,
        });
        return;
      }
      // Hit to exact 21 -> auto-stand and resolve dealer
    } else if (action === 'double') {
      round.totalBet = roundMoney(round.totalBet + round.baseBet);
      round.playerHand.push(round.deck.pop()!);
      const pEval = evaluateBlackjack(round.playerHand);
      if (pEval.total > 21) {
        round.settled = true;
        res.json({
          status: 'settled',
          outcome: 'loss',
          reason: 'Bust on Double',
          playerHand: round.playerHand,
          dealerHand: round.dealerHand,
          playerTotal: pEval.total,
          dealerTotal: evaluateBlackjack(round.dealerHand).total,
          totalBet: round.totalBet,
          multiplier: 0,
          payout: 0,
        });
        return;
      }
    }

    // Dealer draws to 17
    while (evaluateBlackjack(round.dealerHand).total < 17) {
      round.dealerHand.push(round.deck.pop()!);
    }

    round.settled = true;
    const pTotal = evaluateBlackjack(round.playerHand).total;
    const dTotal = evaluateBlackjack(round.dealerHand).total;

    let outcome: 'win' | 'loss' | 'push' = 'loss';
    let mult = 0;
    if (dTotal > 21 || pTotal > dTotal) {
      outcome = 'win';
      mult = 2;
    } else if (pTotal === dTotal) {
      outcome = 'push';
      mult = 1;
    }

    res.json({
      status: 'settled',
      outcome,
      playerHand: round.playerHand,
      dealerHand: round.dealerHand,
      playerTotal: pTotal,
      dealerTotal: dTotal,
      totalBet: round.totalBet,
      multiplier: mult,
      payout: roundMoney(round.totalBet * mult),
    });
  });

  // ---- TEXAS HOLD'EM POKER ----
  router.post('/holdem/start', (req: Request, res: Response) => {
    cleanupExtendedRounds();
    const betAmount = Number(req.body?.betAmount);
    if (!Number.isFinite(betAmount) || betAmount <= 0 || betAmount > 1_000_000) {
      res.status(400).json({ error: 'Invalid ante amount' });
      return;
    }

    const deck = createShuffledDeck();
    const playerCards = [deck.pop()!, deck.pop()!];
    const dealerCards = [deck.pop()!, deck.pop()!];
    const community = [deck.pop()!, deck.pop()!, deck.pop()!, deck.pop()!, deck.pop()!];

    const roundId = `PK-${crypto.randomBytes(6).toString('hex')}`;
    holdemRounds.set(roundId, {
      roundId,
      ante: roundMoney(betAmount),
      totalStake: roundMoney(betAmount),
      playerCards,
      dealerCards,
      community,
      stage: 'preflop',
      settled: false,
      createdAt: Date.now(),
    });

    const preHint = playerCards[0].rank === playerCards[1].rank ? `Pocket ${playerCards[0].rank}s` : 'Hole Cards Dealt';
    res.json({
      roundId,
      stage: 'preflop',
      playerCards,
      revealedCommunity: [],
      ante: roundMoney(betAmount),
      totalStake: roundMoney(betAmount),
      handHint: preHint,
    });
  });

  router.post('/holdem/action', (req: Request, res: Response) => {
    const roundId = String(req.body?.roundId || '');
    const action = String(req.body?.action || 'check') as 'check' | 'raise' | 'fold';
    const round = holdemRounds.get(roundId);
    if (!round || round.settled) {
      res.status(404).json({ error: 'Active poker hand not found' });
      return;
    }

    if (action === 'fold') {
      round.settled = true;
      res.json({
        status: 'settled',
        outcome: 'loss',
        folded: true,
        playerCards: round.playerCards,
        dealerCards: round.dealerCards,
        revealedCommunity: round.community,
        playerHandName: 'Folded',
        dealerHandName: evalSevenCardPokerHand([...round.dealerCards, ...round.community]).name,
        totalStake: round.totalStake,
        multiplier: 0,
        payout: 0,
      });
      return;
    }

    if (action === 'raise') {
      round.totalStake = roundMoney(round.totalStake + round.ante);
    }

    if (round.stage === 'preflop') {
      round.stage = 'flop';
      const revealed = round.community.slice(0, 3);
      res.json({
        status: 'playing',
        stage: 'flop',
        playerCards: round.playerCards,
        revealedCommunity: revealed,
        totalStake: round.totalStake,
        handHint: evalFiveCardPoker([...round.playerCards, ...revealed]).name,
      });
      return;
    }

    if (round.stage === 'flop') {
      round.stage = 'turn';
      const revealed = round.community.slice(0, 4);
      res.json({
        status: 'playing',
        stage: 'turn',
        playerCards: round.playerCards,
        revealedCommunity: revealed,
        totalStake: round.totalStake,
        handHint: evalSevenCardPokerHand([...round.playerCards, ...revealed]).name,
      });
      return;
    }

    // Turn -> River Showdown
    round.stage = 'river';
    round.settled = true;
    const pEval = evalSevenCardPokerHand([...round.playerCards, ...round.community]);
    const dEval = evalSevenCardPokerHand([...round.dealerCards, ...round.community]);

    let outcome: 'win' | 'loss' | 'push' = 'loss';
    let mult = 0;
    if (pEval.score > dEval.score) {
      outcome = 'win';
      const cat = Math.floor(pEval.score / 1_000_000_000);
      mult = cat >= 6 ? 3.0 : cat >= 4 ? 2.4 : 2.0;
    } else if (pEval.score === dEval.score) {
      outcome = 'push';
      mult = 1;
    }

    res.json({
      status: 'settled',
      outcome,
      folded: false,
      playerCards: round.playerCards,
      dealerCards: round.dealerCards,
      revealedCommunity: round.community,
      playerHandName: pEval.name,
      dealerHandName: dEval.name,
      totalStake: round.totalStake,
      multiplier: mult,
      payout: roundMoney(round.totalStake * mult),
    });
  });

  // ---- COIN FLIP (HEADS / TAILS) ----
  router.post('/coin-flip/play', (req: Request, res: Response) => {
    const betAmount = Number(req.body?.betAmount);
    const side = req.body?.side === 'tails' ? 'tails' : 'heads';
    if (!Number.isFinite(betAmount) || betAmount <= 0 || betAmount > 1_000_000) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }

    const result: 'heads' | 'tails' = crypto.randomInt(0, 2) === 0 ? 'heads' : 'tails';
    const won = result === side;
    const multiplier = won ? 1.96 : 0;
    const payout = won ? roundMoney(betAmount * multiplier) : 0;

    res.json({
      side,
      result,
      won,
      multiplier,
      betAmount: roundMoney(betAmount),
      payout,
    });
  });

  // ---- LIMBO (TARGET MULTIPLIER 1.05x - 1000x) ----
  router.post('/limbo/play', (req: Request, res: Response) => {
    const betAmount = Number(req.body?.betAmount);
    const targetRaw = Number(req.body?.targetMultiplier || 2.0);
    if (!Number.isFinite(betAmount) || betAmount <= 0 || betAmount > 1_000_000) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }
    const targetMultiplier = Math.max(1.05, Math.min(1000, Math.round(targetRaw * 100) / 100));

    const r = crypto.randomInt(1, 100001) / 100000;
    const raw = 0.975 / r;
    const rolledMultiplier = Math.min(1000, Math.max(1.0, Math.floor(raw * 100) / 100));
    const won = rolledMultiplier >= targetMultiplier;
    const multiplier = won ? targetMultiplier : 0;
    const payout = won ? roundMoney(betAmount * multiplier) : 0;

    res.json({
      targetMultiplier,
      rolledMultiplier,
      winChance: roundMoney(Math.min(95, 97.5 / targetMultiplier)),
      won,
      multiplier,
      betAmount: roundMoney(betAmount),
      payout,
    });
  });

  // ---- KENO (40-BALL PICK 1-10) ----
  router.post('/keno/play', (req: Request, res: Response) => {
    const betAmount = Number(req.body?.betAmount);
    const picksRaw = Array.isArray(req.body?.picks) ? req.body.picks : [];
    const picks = Array.from(
      new Set(
        picksRaw
          .map((n: unknown) => Math.floor(Number(n)))
          .filter((n: number) => Number.isInteger(n) && n >= 1 && n <= 40)
      )
    ).slice(0, 10) as number[];

    if (!Number.isFinite(betAmount) || betAmount <= 0 || betAmount > 1_000_000) {
      res.status(400).json({ error: 'Invalid bet amount' });
      return;
    }
    if (picks.length === 0) {
      res.status(400).json({ error: 'Select 1 to 10 numbers' });
      return;
    }

    const pool = Array.from({ length: 40 }, (_, i) => i + 1);
    const drawn: number[] = [];
    for (let i = 0; i < 10; i++) {
      const idx = crypto.randomInt(0, pool.length);
      drawn.push(pool.splice(idx, 1)[0]);
    }

    const drawnSet = new Set(drawn);
    const hits = picks.filter((p) => drawnSet.has(p));

    const PAYOUT_TABLE: Record<number, Record<number, number>> = {
      1: { 1: 3.85 },
      2: { 1: 1.0, 2: 8.5 },
      3: { 2: 2.6, 3: 24 },
      4: { 2: 1.6, 3: 6.5, 4: 60 },
      5: { 2: 1.1, 3: 3.5, 4: 18, 5: 100 },
      6: { 2: 0.5, 3: 2.4, 4: 9, 5: 38, 6: 150 },
      7: { 3: 1.8, 4: 5.5, 5: 20, 6: 75, 7: 250 },
      8: { 3: 1.4, 4: 3.8, 5: 12, 6: 42, 7: 120, 8: 350 },
      9: { 3: 1.1, 4: 2.8, 5: 8, 6: 25, 7: 75, 8: 200, 9: 500 },
      10: { 3: 0.8, 4: 2.2, 5: 6, 6: 16, 7: 45, 8: 120, 9: 300, 10: 750 },
    };

    const multiplier = PAYOUT_TABLE[picks.length]?.[hits.length] ?? 0;
    const payout = roundMoney(betAmount * multiplier);

    res.json({
      picks,
      drawn,
      hits,
      hitCount: hits.length,
      multiplier,
      betAmount: roundMoney(betAmount),
      payout,
    });
  });

  // ---- CASUAL, BOARD, ARCADE & PUZZLE SKILL SETTLEMENT ----
  router.post('/casual/start', (req: Request, res: Response) => {
    cleanupExtendedRounds();
    const engine = String(req.body?.engine || '').trim();
    const stake = Number(req.body?.stake || 0);
    if (!Object.prototype.hasOwnProperty.call(CASUAL_MAX_ALLOWED_MULT, engine)) {
      res.status(400).json({ error: 'Unsupported game engine' });
      return;
    }
    if (!Number.isFinite(stake) || stake <= 0 || stake > 1_000_000) {
      res.status(400).json({ error: 'Invalid stake amount' });
      return;
    }
    const roundId = `CS-${crypto.randomBytes(6).toString('hex')}`;
    const createdAt = Date.now();
    casualRounds.set(roundId, {
      roundId,
      engine,
      stake: roundMoney(stake),
      settled: false,
      createdAt,
    });
    res.json({
      ok: true,
      roundId,
      engine,
      maxMultiplier: CASUAL_MAX_ALLOWED_MULT[engine],
      expiresAt: createdAt + 20 * 60 * 1000,
    });
  });

  router.post('/casual/settle', (req: Request, res: Response) => {
    cleanupExtendedRounds();
    const engine = String(req.body?.engine || '').trim();
    const roundId = typeof req.body?.roundId === 'string' ? req.body.roundId.trim() : '';
    const stake = Number(req.body?.stake || 0);
    const won = Boolean(req.body?.won);
    const requestedMultRaw = req.body?.multiplier === undefined ? 0 : Number(req.body.multiplier);
    const scoreRaw = req.body?.score === undefined ? 0 : Number(req.body.score);

    if (!Object.prototype.hasOwnProperty.call(CASUAL_MAX_ALLOWED_MULT, engine)) {
      res.status(400).json({ error: 'Unsupported game engine' });
      return;
    }
    if (!Number.isFinite(stake) || stake <= 0 || stake > 1_000_000) {
      res.status(400).json({ error: 'Invalid stake amount' });
      return;
    }
    if (!Number.isFinite(scoreRaw) || scoreRaw < 0 || scoreRaw > 10_000_000) {
      res.status(400).json({ error: 'Invalid game score' });
      return;
    }
    if (!Number.isFinite(requestedMultRaw) || requestedMultRaw < 0 || requestedMultRaw > 100) {
      res.status(400).json({ error: 'Invalid multiplier' });
      return;
    }

    if (roundId) {
      const tracked = casualRounds.get(roundId);
      if (!tracked) {
        res.status(404).json({ error: 'Casual round not found or expired' });
        return;
      }
      if (tracked.settled) {
        res.status(409).json({ error: 'Casual round already settled' });
        return;
      }
      if (tracked.engine !== engine) {
        res.status(400).json({ error: 'Round engine mismatch' });
        return;
      }
      tracked.settled = true;
    }

    const score = scoreRaw;
    const requestedMult = requestedMultRaw;
    const cap = CASUAL_MAX_ALLOWED_MULT[engine];

    let finalMult = 0;
    if (engine === 'temple_run') {
      finalMult = Math.min(cap, Math.max(0, roundMoney(score / 600)));
    } else if (engine === 'fruit_slice') {
      finalMult = score >= 15 ? Math.min(cap, roundMoney(score / 45)) : 0;
    } else if (engine === 'knife_hit') {
      finalMult = won ? Math.min(cap, Math.max(1.2, roundMoney(requestedMult || score / 20))) : score >= 18 ? roundMoney(Math.min(1.5, score / 24)) : 0;
    } else if (engine === 'archery') {
      // 5 arrows max 50 points -> 35+ wins, up to 2.8x
      finalMult = score >= 32 ? Math.min(cap, roundMoney((score - 20) / 10.5)) : 0;
    } else if (engine === 'candy_match') {
      // 15 moves target >= 450 pts
      finalMult = score >= 450 ? Math.min(cap, roundMoney(score / 600)) : 0;
    } else if (engine === 'puzzle_2048') {
      // Score/MaxTile based: requestedMult capped if won or reached >= 256 tile
      finalMult = won || score >= 1800 ? Math.min(cap, Math.max(1.1, roundMoney(requestedMult || score / 2000))) : 0;
    } else if (engine === 'flappy_bird') {
      finalMult = score >= 5 ? Math.min(cap, roundMoney(1 + (score - 5) * 0.14)) : 0;
    } else if (engine === 'basketball_hoop') {
      finalMult = score >= 12 ? Math.min(cap, roundMoney(1 + (score - 12) * 0.09)) : 0;
    } else if (engine === 'bowling') {
      finalMult = score >= 45 ? Math.min(cap, roundMoney(0.9 + score / 55)) : 0;
    } else if (engine === 'brick_breaker' || engine === 'helix_jump' || engine === 'bubble_shooter' || engine === 'block_puzzle') {
      finalMult = won
        ? Math.min(cap, Math.max(1.2, roundMoney(requestedMult || 1.8)))
        : score >= 300
        ? Math.min(1.6, roundMoney(score / 420))
        : 0;
    } else if (won) {
      finalMult = Math.min(cap, Math.max(1.0, roundMoney(requestedMult || cap)));
    } else if (requestedMult > 0 && requestedMult < 1.0) {
      finalMult = Math.min(cap, roundMoney(requestedMult));
    }

    finalMult = Math.min(cap, Math.max(0, finalMult));
    const payout = roundMoney(stake * finalMult);
    res.json({
      ok: true,
      engine,
      multiplier: finalMult,
      payout,
    });
  });

  return router;
}
