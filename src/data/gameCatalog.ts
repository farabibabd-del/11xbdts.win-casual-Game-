import { GameEngineType, ManagedGame } from '../types';

export type GameCategory = 'all' | 'instant' | 'cards' | 'slots' | 'casual';

export interface GameCatalogMeta {
  engineType: GameEngineType;
  category: Exclude<GameCategory, 'all'>;
  subtitle: string;
  themeGradient: string;
  rtp: string;
  minBet: number;
  maxBet: number;
}

export const ENGINE_LABELS: Record<GameEngineType, string> = {
  crash: 'Crash / Aviator Multiplier',
  mines: 'Mines 5x5 Diamond Grid',
  plinko: 'Plinko Peg Pyramid',
  dice_roll: 'Dice Roll Over / Under',
  hi_lo: 'Hi-Lo Card Streak',
  wheel: 'Spin Wheel / Fortune Wheel',
  tower_climb: 'Tower Climb Multi-Floor',
  coin_flip: 'Coin Flip 50/50',
  limbo: 'Limbo Target Multiplier',
  keno: 'Keno 40-Ball Lottery',
  teen_patti: 'Teen Patti Royal Club',
  card_29: '29 Card & Call Break',
  rummy: 'Classic 7-Card Rummy',
  andar_bahar: 'Andar Bahar Showdown',
  texas_holdem: "Texas Hold'em Poker",
  blackjack: 'Blackjack 21',
  ludo: 'Quick Ludo 4-Color Board',
  carrom: 'Carrom Board Physics',
  pool_8ball: '8-Ball Pool Billiards',
  blitz_chess: 'Blitz Chess 3+0',
  snake_ludo: 'Snake & Ladders',
  fruit_slice: 'Fruit Slice Blade Arcade',
  knife_hit: 'Knife Hit Spinning Log',
  archery: 'Archery Target Pro',
  candy_match: 'Candy Match / Match-3',
  puzzle_2048: '2048 Sliding Puzzle',
  temple_run: 'Temple Run Runner',
  sports: 'Sportsbook',
  virtual_sports: 'Virtual Sports',
  road: 'Step Road Multiplier',
  roulette: 'European & Fire Roulette',
  baccarat: 'Baccarat Royale',
  dragon_tiger: 'Dragon Tiger Showdown',
  dice_7up: '7 Up 7 Down Dice',
  sicbo: 'Sic Bo Triple Dice',
  color_game: 'Color Dice Perya',
  bingo: 'Super Bingo 5x5',
  slots: 'Video Slots 5x3 & 3x1',
  checkers: 'Checkers 8x8 Draughts',
  tic_tac_toe: 'Tic-Tac-Toe Best of 3',
  dominoes: 'Classic Draw Dominoes',
  penalty_shootout: 'Penalty Shootout Soccer',
  basketball_hoop: 'Basketball Hoop Arcade',
  table_tennis: 'Table Tennis Ping-Pong',
  bowling: '10-Pin Bowling Alley',
  mini_golf: 'Mini Golf 3-Hole Course',
  flappy_bird: 'Flappy Dash Arcade',
  brick_breaker: 'Brick Breaker Arkanoid',
  helix_jump: 'Helix Jump 3D Tower',
  bubble_shooter: 'Bubble Shooter Pop',
  block_puzzle: '10x10 Block Puzzle',
  memory_match: 'Memory Card Match',
  solitaire: 'Klondike Solitaire',
};

export const GAME_CATEGORIES: Array<{ key: GameCategory; label: string; labelBn: string }> = [
  { key: 'all', label: 'All Games (59)', labelBn: 'সব গেম (৫৯)' },
  { key: 'instant', label: 'Crash & Instant', labelBn: 'ক্র্যাশ ও ইনস্ট্যান্ট' },
  { key: 'cards', label: 'Card Games', labelBn: 'কার্ড গেম' },
  { key: 'slots', label: 'Slots & Roulette', labelBn: 'স্লট ও রুলেট' },
  { key: 'casual', label: 'Casual & Board', labelBn: 'ক্যাজুয়াল ও বোর্ড' },
];

export const GAME_CATALOG_MAP: Record<string, GameCatalogMeta> = {
  // 1. Crash & Instant
  aviator: {
    engineType: 'crash',
    category: 'instant',
    subtitle: 'Fly High & Cash Out Before Takeoff Ends (Up to 50x)',
    themeGradient: 'from-rose-950 via-slate-950 to-red-950',
    rtp: '97.0%',
    minBet: 10,
    maxBet: 25000,
  },
  mines: {
    engineType: 'mines',
    category: 'instant',
    subtitle: '5x5 Diamond Minefield • Pick Safe Gems & Cash Out Anytime',
    themeGradient: 'from-emerald-950 via-slate-950 to-zinc-950',
    rtp: '97.5%',
    minBet: 10,
    maxBet: 25000,
  },
  plinko: {
    engineType: 'plinko',
    category: 'instant',
    subtitle: 'Drop Balls Through Pegs • Low, Medium & High Risk up to 26x',
    themeGradient: 'from-amber-950 via-slate-950 to-indigo-950',
    rtp: '97.2%',
    minBet: 10,
    maxBet: 20000,
  },
  'dice-roll': {
    engineType: 'dice_roll',
    category: 'instant',
    subtitle: 'Target Slider 2–98 • Roll Over or Under with Custom Multiplier',
    themeGradient: 'from-indigo-950 via-slate-950 to-cyan-950',
    rtp: '98.0%',
    minBet: 10,
    maxBet: 25000,
  },
  'hi-lo': {
    engineType: 'hi_lo',
    category: 'instant',
    subtitle: 'Predict Higher or Lower Card Streak • Cash Out Anytime',
    themeGradient: 'from-teal-950 via-slate-950 to-emerald-950',
    rtp: '97.5%',
    minBet: 10,
    maxBet: 20000,
  },
  'spin-wheel': {
    engineType: 'wheel',
    category: 'instant',
    subtitle: 'Spin the Fortune Wheel with Top Slot Multipliers up to 100x',
    themeGradient: 'from-fuchsia-950 via-slate-950 to-amber-950',
    rtp: '96.5%',
    minBet: 10,
    maxBet: 20000,
  },
  'tower-climb': {
    engineType: 'tower_climb',
    category: 'instant',
    subtitle: 'Climb 8 Floors Past Traps • Up to 16x Tower Top Payout',
    themeGradient: 'from-violet-950 via-slate-950 to-amber-950',
    rtp: '97.2%',
    minBet: 10,
    maxBet: 20000,
  },

  // 2. Card Games
  'teen-patti': {
    engineType: 'teen_patti',
    category: 'cards',
    subtitle: 'Classic 3-Card Club • Blind, See, Chaal & Showdown',
    themeGradient: 'from-emerald-950 via-slate-950 to-yellow-950',
    rtp: '97.5%',
    minBet: 20,
    maxBet: 25000,
  },
  'call-break': {
    engineType: 'card_29',
    category: 'cards',
    subtitle: '4-Player Call Break • Bid Your Tricks & Win with Spades Trump',
    themeGradient: 'from-teal-950 via-slate-950 to-indigo-950',
    rtp: '97.8%',
    minBet: 20,
    maxBet: 25000,
  },
  rummy: {
    engineType: 'rummy',
    category: 'cards',
    subtitle: '7-Card Indian Rummy Meld & Deadwood Showdown',
    themeGradient: 'from-green-950 via-slate-950 to-teal-950',
    rtp: '97.0%',
    minBet: 20,
    maxBet: 20000,
  },
  'andar-bahar': {
    engineType: 'andar_bahar',
    category: 'cards',
    subtitle: 'Traditional Joker Match Card Showdown (1.9x / 2.0x)',
    themeGradient: 'from-amber-950 via-slate-950 to-emerald-950',
    rtp: '97.5%',
    minBet: 20,
    maxBet: 25000,
  },
  'card-29': {
    engineType: 'card_29',
    category: 'cards',
    subtitle: '4-Player 29 Trump Trick-Taking • Bid 16–22 & Reveal Secret Trump',
    themeGradient: 'from-emerald-950 via-slate-950 to-amber-950',
    rtp: '98.0%',
    minBet: 20,
    maxBet: 25000,
  },
  'texas-holdem': {
    engineType: 'texas_holdem',
    category: 'cards',
    subtitle: "Texas Hold'em Poker • Flop, Turn, River & Raise vs Dealer",
    themeGradient: 'from-slate-900 via-emerald-950 to-black',
    rtp: '97.8%',
    minBet: 20,
    maxBet: 25000,
  },
  'blackjack-21': {
    engineType: 'blackjack',
    category: 'cards',
    subtitle: 'Blackjack 21 • Hit, Stand, Double Down (Blackjack Pays 3:2)',
    themeGradient: 'from-emerald-950 via-stone-950 to-amber-950',
    rtp: '99.2%',
    minBet: 20,
    maxBet: 25000,
  },

  // 3. Casual & Board Games
  'ludo-classic': {
    engineType: 'ludo',
    category: 'casual',
    subtitle: 'Quick Ludo 4-Color Cross Board with Safe Stars & Captures',
    themeGradient: 'from-indigo-950 via-slate-950 to-amber-950',
    rtp: '98.0%',
    minBet: 20,
    maxBet: 15000,
  },
  'carrom-board': {
    engineType: 'carrom',
    category: 'casual',
    subtitle: 'Rosewood Carrom Physics • Pocket Discs & Cover Red Queen',
    themeGradient: 'from-amber-950 via-stone-950 to-neutral-950',
    rtp: 'Skill 2.0x',
    minBet: 20,
    maxBet: 20000,
  },
  'pool-8ball': {
    engineType: 'pool_8ball',
    category: 'casual',
    subtitle: '60FPS 8-Ball Billiard Table • Cue Aiming & Pocket Physics vs AI',
    themeGradient: 'from-emerald-950 via-slate-950 to-stone-950',
    rtp: 'Skill 2.0x',
    minBet: 20,
    maxBet: 20000,
  },
  'blitz-chess': {
    engineType: 'blitz_chess',
    category: 'casual',
    subtitle: '3-Minute Blitz Chess vs Tactical AI • Checkmate for 2.2x',
    themeGradient: 'from-stone-900 via-amber-950 to-zinc-950',
    rtp: 'Skill 2.2x',
    minBet: 20,
    maxBet: 20000,
  },
  'snake-ludo': {
    engineType: 'snake_ludo',
    category: 'casual',
    subtitle: 'Snake & Ladders 1–100 Board • Climb Ladders & Dodge Serpents',
    themeGradient: 'from-emerald-950 via-stone-950 to-amber-950',
    rtp: '97.8%',
    minBet: 20,
    maxBet: 15000,
  },
  'fruit-slice': {
    engineType: 'fruit_slice',
    category: 'casual',
    subtitle: 'Slash Juicy Fruits with Blade Combos & Dodge Bombs',
    themeGradient: 'from-orange-950 via-stone-950 to-red-950',
    rtp: 'Skill 3.0x',
    minBet: 10,
    maxBet: 15000,
  },
  'knife-hit': {
    engineType: 'knife_hit',
    category: 'casual',
    subtitle: 'Throw Steel Knives into Rotating Wood Logs & Clear Stages',
    themeGradient: 'from-amber-950 via-zinc-950 to-stone-950',
    rtp: 'Skill 3.0x',
    minBet: 10,
    maxBet: 15000,
  },
  archery: {
    engineType: 'archery',
    category: 'casual',
    subtitle: 'Wind-Adjusted Target Shooting • Hit 10-Ring Bullseyes',
    themeGradient: 'from-emerald-950 via-slate-950 to-sky-950',
    rtp: 'Skill 2.8x',
    minBet: 10,
    maxBet: 15000,
  },
  'candy-match': {
    engineType: 'candy_match',
    category: 'casual',
    subtitle: '8x8 Match-3 Candy Cascade • Chain Combos in 15 Moves',
    themeGradient: 'from-fuchsia-950 via-purple-950 to-indigo-950',
    rtp: 'Skill 2.5x',
    minBet: 10,
    maxBet: 15000,
  },
  'game-2048': {
    engineType: 'puzzle_2048',
    category: 'casual',
    subtitle: 'Slide & Merge Tiles to 512 / 1024 / 2048 for Bonus Payouts',
    themeGradient: 'from-amber-950 via-stone-950 to-zinc-950',
    rtp: 'Skill 3.0x',
    minBet: 10,
    maxBet: 15000,
  },
  'temple-run': {
    engineType: 'temple_run',
    category: 'casual',
    subtitle: 'Endless Runner · Dodge Pillars, Jump & Collect Golden Idols',
    themeGradient: 'from-amber-950 via-stone-950 to-emerald-950',
    rtp: 'Skill 3.5x',
    minBet: 10,
    maxBet: 15000,
  },
  checkers: {
    engineType: 'checkers',
    category: 'casual',
    subtitle: '8x8 Classic Draughts · Forced Multi-Jumps & King Crowns',
    themeGradient: 'from-stone-900 via-amber-950 to-black',
    rtp: 'Skill 2.0x',
    minBet: 20,
    maxBet: 20000,
  },
  'tic-tac-toe': {
    engineType: 'tic_tac_toe',
    category: 'casual',
    subtitle: 'Best-of-3 Tactical 3x3 Match vs Smart Opponent',
    themeGradient: 'from-slate-900 via-indigo-950 to-black',
    rtp: 'Skill 1.9x',
    minBet: 10,
    maxBet: 15000,
  },
  dominoes: {
    engineType: 'dominoes',
    category: 'casual',
    subtitle: 'Classic 28-Tile Draw Dominoes · Clear Your Hand First',
    themeGradient: 'from-emerald-950 via-stone-950 to-black',
    rtp: 'Skill 2.1x',
    minBet: 20,
    maxBet: 20000,
  },
  'penalty-shootout': {
    engineType: 'penalty_shootout',
    category: 'casual',
    subtitle: '5-Kick Stadium Penalty Shootout vs Diving Goalkeeper',
    themeGradient: 'from-emerald-950 via-slate-950 to-black',
    rtp: 'Skill 2.8x',
    minBet: 10,
    maxBet: 20000,
  },
  'basketball-hoop': {
    engineType: 'basketball_hoop',
    category: 'casual',
    subtitle: '45s Arcade Swish Shooter · Moving Hoop & Combo Streaks',
    themeGradient: 'from-orange-950 via-slate-950 to-black',
    rtp: 'Skill 2.8x',
    minBet: 10,
    maxBet: 20000,
  },
  'table-tennis': {
    engineType: 'table_tennis',
    category: 'casual',
    subtitle: '60FPS Ping-Pong Rally · First to 7 Points Wins 2.1x',
    themeGradient: 'from-blue-950 via-slate-950 to-black',
    rtp: 'Skill 2.1x',
    minBet: 10,
    maxBet: 20000,
  },
  bowling: {
    engineType: 'bowling',
    category: 'casual',
    subtitle: '10-Pin Maple Lane Bowling · Aim, Spin & Strike Bonus',
    themeGradient: 'from-amber-950 via-stone-950 to-black',
    rtp: 'Skill 2.8x',
    minBet: 10,
    maxBet: 20000,
  },
  'mini-golf': {
    engineType: 'mini_golf',
    category: 'casual',
    subtitle: '3-Hole Putting Course · Beat Par 9 Over Walls & Sand',
    themeGradient: 'from-emerald-950 via-green-950 to-black',
    rtp: 'Skill 2.6x',
    minBet: 10,
    maxBet: 20000,
  },
  'flappy-bird': {
    engineType: 'flappy_bird',
    category: 'casual',
    subtitle: 'Flappy Dash Arcade · Soar Through Pipes up to 3.0x',
    themeGradient: 'from-sky-950 via-slate-950 to-black',
    rtp: 'Skill 3.0x',
    minBet: 10,
    maxBet: 15000,
  },
  'brick-breaker': {
    engineType: 'brick_breaker',
    category: 'casual',
    subtitle: 'Classic Arkanoid Smash · Break 40 Bricks for 2.8x',
    themeGradient: 'from-indigo-950 via-slate-950 to-black',
    rtp: 'Skill 2.8x',
    minBet: 10,
    maxBet: 15000,
  },
  'helix-jump': {
    engineType: 'helix_jump',
    category: 'casual',
    subtitle: 'Rotating Tower Drop · Fireball Smash to Bottom for 2.8x',
    themeGradient: 'from-cyan-950 via-slate-950 to-black',
    rtp: 'Skill 2.8x',
    minBet: 10,
    maxBet: 15000,
  },
  'bubble-shooter': {
    engineType: 'bubble_shooter',
    category: 'casual',
    subtitle: 'Match-3 Color Bubble Cannon · Clear Grid up to 2.6x',
    themeGradient: 'from-purple-950 via-slate-950 to-black',
    rtp: 'Skill 2.6x',
    minBet: 10,
    maxBet: 15000,
  },
  'block-puzzle': {
    engineType: 'block_puzzle',
    category: 'casual',
    subtitle: '10x10 Wooden Block Puzzle · Clear Rows & Columns',
    themeGradient: 'from-amber-950 via-stone-950 to-black',
    rtp: 'Skill 2.8x',
    minBet: 10,
    maxBet: 15000,
  },
  'memory-match': {
    engineType: 'memory_match',
    category: 'casual',
    subtitle: '4x4 Card Pair Memory Challenge · Beat in 16 Moves',
    themeGradient: 'from-emerald-950 via-slate-950 to-black',
    rtp: 'Skill 2.5x',
    minBet: 10,
    maxBet: 15000,
  },
  solitaire: {
    engineType: 'solitaire',
    category: 'cards',
    subtitle: 'Classic Klondike Solitaire · Build 4 Suit Foundations up to 3.0x',
    themeGradient: 'from-emerald-950 via-stone-950 to-black',
    rtp: 'Skill 3.0x',
    minBet: 10,
    maxBet: 20000,
  },

  // 4. Additional Self-Hosted Non-Live Betting Games
  'chicken-road': {
    engineType: 'road',
    category: 'instant',
    subtitle: 'Cross 8 Traffic Lanes Step-by-Step · Easy to Hardcore Multipliers',
    themeGradient: 'from-amber-950 via-stone-950 to-zinc-950',
    rtp: '97.2%',
    minBet: 10,
    maxBet: 25000,
  },
  'cricket-road': {
    engineType: 'road',
    category: 'instant',
    subtitle: 'Beat Pitch Traps Across 8 Overs & Cash Out Anytime',
    themeGradient: 'from-emerald-950 via-slate-950 to-zinc-950',
    rtp: '97.2%',
    minBet: 10,
    maxBet: 25000,
  },
  'coin-flip': {
    engineType: 'coin_flip',
    category: 'instant',
    subtitle: 'Heads or Tails 50/50 Golden Coin Toss (Pays 1.96x)',
    themeGradient: 'from-amber-950 via-stone-950 to-black',
    rtp: '98.0%',
    minBet: 10,
    maxBet: 25000,
  },
  limbo: {
    engineType: 'limbo',
    category: 'instant',
    subtitle: 'Set Custom Target Multiplier 1.05x–1000x & Beat the Roll',
    themeGradient: 'from-cyan-950 via-slate-950 to-black',
    rtp: '97.5%',
    minBet: 10,
    maxBet: 25000,
  },
  keno: {
    engineType: 'keno',
    category: 'instant',
    subtitle: 'Pick 1–10 Numbers on 40-Ball Grid • Win Up to 750x',
    themeGradient: 'from-purple-950 via-slate-950 to-black',
    rtp: '97.0%',
    minBet: 10,
    maxBet: 20000,
  },
  'seven-up-seven-down': {
    engineType: 'dice_7up',
    category: 'instant',
    subtitle: 'Twin Dice Roll • Bet Under 7, Lucky 7 (5x), or Over 7',
    themeGradient: 'from-blue-950 via-slate-950 to-black',
    rtp: '97.2%',
    minBet: 10,
    maxBet: 25000,
  },
  sicbo: {
    engineType: 'sicbo',
    category: 'instant',
    subtitle: 'Classic 3-Dice Small/Big, Odd/Even & Triple Multiplier Board',
    themeGradient: 'from-red-950 via-stone-950 to-black',
    rtp: '97.2%',
    minBet: 10,
    maxBet: 25000,
  },
  'color-game': {
    engineType: 'color_game',
    category: 'instant',
    subtitle: '6-Color Dice Fiesta • Match 1, 2 or 3 Dice Colors',
    themeGradient: 'from-pink-950 via-slate-950 to-black',
    rtp: '97.0%',
    minBet: 10,
    maxBet: 20000,
  },
  ak47: {
    engineType: 'teen_patti',
    category: 'cards',
    subtitle: 'AK47 Teen Patti Variant • A, K, 4, 7 Act as Wild Jokers',
    themeGradient: 'from-emerald-950 via-slate-950 to-red-950',
    rtp: '97.5%',
    minBet: 20,
    maxBet: 25000,
  },
  baccarat: {
    engineType: 'baccarat',
    category: 'cards',
    subtitle: 'RNG Baccarat Royale • Player, Banker (1.95x) & Tie (9x)',
    themeGradient: 'from-emerald-950 via-stone-950 to-amber-950',
    rtp: '98.9%',
    minBet: 20,
    maxBet: 25000,
  },
  'dragon-tiger': {
    engineType: 'dragon_tiger',
    category: 'cards',
    subtitle: 'Fast Single-Card Duel • Dragon vs Tiger or Tie (9x)',
    themeGradient: 'from-red-950 via-slate-950 to-amber-950',
    rtp: '97.5%',
    minBet: 20,
    maxBet: 25000,
  },
  'european-roulette': {
    engineType: 'roulette',
    category: 'slots',
    subtitle: 'Single-Zero 37-Pocket Wheel • Straight 36x, Color & Dozens',
    themeGradient: 'from-emerald-950 via-zinc-950 to-black',
    rtp: '97.3%',
    minBet: 10,
    maxBet: 25000,
  },
  'mega-fire-blaze-roulette': {
    engineType: 'roulette',
    category: 'slots',
    subtitle: 'Fire Blaze Roulette • Random 50x–500x Lightning Numbers',
    themeGradient: 'from-rose-950 via-stone-950 to-amber-950',
    rtp: '97.3%',
    minBet: 10,
    maxBet: 25000,
  },
  'super-bingo': {
    engineType: 'bingo',
    category: 'slots',
    subtitle: '5x5 Bingo Card • 30-Ball Instant Draw up to 50x Lines',
    themeGradient: 'from-indigo-950 via-purple-950 to-black',
    rtp: '96.8%',
    minBet: 10,
    maxBet: 15000,
  },
  'super-ace': {
    engineType: 'slots',
    category: 'slots',
    subtitle: '5x3 Cascading Card Slot • Combo Multipliers 1x → 2x → 3x → 5x',
    themeGradient: 'from-amber-950 via-red-950 to-black',
    rtp: '97.0%',
    minBet: 10,
    maxBet: 20000,
  },
  'money-coming': {
    engineType: 'slots',
    category: 'slots',
    subtitle: 'Classic 3-Reel + Bonus Wheel Multiplier up to 10x Boost',
    themeGradient: 'from-emerald-950 via-amber-950 to-black',
    rtp: '97.2%',
    minBet: 10,
    maxBet: 20000,
  },
  crazy777: {
    engineType: 'slots',
    category: 'slots',
    subtitle: 'Retro Triple-777 Reel + Instant Multiplier Wheel',
    themeGradient: 'from-rose-950 via-amber-950 to-black',
    rtp: '97.0%',
    minBet: 10,
    maxBet: 20000,
  },
  'fortune-gems': {
    engineType: 'slots',
    category: 'slots',
    subtitle: '5x3 Jewel & Crown Payline Slot with Wilds & Scatters',
    themeGradient: 'from-cyan-950 via-indigo-950 to-black',
    rtp: '97.0%',
    minBet: 10,
    maxBet: 20000,
  },
  'boxing-king': {
    engineType: 'slots',
    category: 'slots',
    subtitle: 'Championship 5x3 Arena Video Slot with 9 Paylines',
    themeGradient: 'from-red-950 via-zinc-950 to-black',
    rtp: '96.9%',
    minBet: 10,
    maxBet: 20000,
  },
};

export function inferEngineType(game: ManagedGame): GameEngineType {
  if (game.engineType && ENGINE_LABELS[game.engineType]) {
    return game.engineType;
  }
  if (GAME_CATALOG_MAP[game.id]) {
    return GAME_CATALOG_MAP[game.id].engineType;
  }
  const text = `${game.id} ${game.nameEn} ${game.provider || ''}`.toLowerCase();
  if (text.includes('aviator') || text.includes('crash')) return 'crash';
  if (text.includes('mine')) return 'mines';
  if (text.includes('plinko')) return 'plinko';
  if (text.includes('coin')) return 'coin_flip';
  if (text.includes('limbo')) return 'limbo';
  if (text.includes('keno')) return 'keno';
  if (text.includes('road')) return 'road';
  if (text.includes('7up') || text.includes('seven-up')) return 'dice_7up';
  if (text.includes('sicbo')) return 'sicbo';
  if (text.includes('color')) return 'color_game';
  if (text.includes('bingo')) return 'bingo';
  if (text.includes('roulette')) return 'roulette';
  if (text.includes('baccarat')) return 'baccarat';
  if (text.includes('dragon')) return 'dragon_tiger';
  if (text.includes('ace') || text.includes('money') || text.includes('777') || text.includes('gem') || text.includes('boxing') || text.includes('slot')) return 'slots';
  if (text.includes('dice')) return 'dice_roll';
  if (text.includes('hi-lo') || text.includes('hilo')) return 'hi_lo';
  if (text.includes('wheel')) return 'wheel';
  if (text.includes('tower')) return 'tower_climb';
  if (text.includes('patti') || text.includes('ak47')) return 'teen_patti';
  if (text.includes('29') || text.includes('call')) return 'card_29';
  if (text.includes('rummy')) return 'rummy';
  if (text.includes('andar')) return 'andar_bahar';
  if (text.includes('holdem') || text.includes('poker')) return 'texas_holdem';
  if (text.includes('blackjack') || text.includes('21')) return 'blackjack';
  if (text.includes('snake')) return 'snake_ludo';
  if (text.includes('ludo')) return 'ludo';
  if (text.includes('carrom')) return 'carrom';
  if (text.includes('pool') || text.includes('8-ball')) return 'pool_8ball';
  if (text.includes('chess')) return 'blitz_chess';
  if (text.includes('fruit')) return 'fruit_slice';
  if (text.includes('knife')) return 'knife_hit';
  if (text.includes('archery')) return 'archery';
  if (text.includes('candy') || text.includes('match-3')) return 'candy_match';
  if (text.includes('2048')) return 'puzzle_2048';
  if (text.includes('temple') || text.includes('runner')) return 'temple_run';
  if (text.includes('checker')) return 'checkers';
  if (text.includes('tic-tac') || text.includes('tictactoe')) return 'tic_tac_toe';
  if (text.includes('domino')) return 'dominoes';
  if (text.includes('penalty')) return 'penalty_shootout';
  if (text.includes('basketball') || text.includes('hoop')) return 'basketball_hoop';
  if (text.includes('tennis') || text.includes('ping')) return 'table_tennis';
  if (text.includes('bowling')) return 'bowling';
  if (text.includes('golf')) return 'mini_golf';
  if (text.includes('flappy')) return 'flappy_bird';
  if (text.includes('brick')) return 'brick_breaker';
  if (text.includes('helix')) return 'helix_jump';
  if (text.includes('bubble')) return 'bubble_shooter';
  if (text.includes('block')) return 'block_puzzle';
  if (text.includes('memory')) return 'memory_match';
  if (text.includes('solitaire')) return 'solitaire';
  return 'ludo';
}

export function engineToCategory(engine: GameEngineType): Exclude<GameCategory, 'all'> {
  if (
    engine === 'crash' ||
    engine === 'mines' ||
    engine === 'plinko' ||
    engine === 'dice_roll' ||
    engine === 'hi_lo' ||
    engine === 'wheel' ||
    engine === 'tower_climb' ||
    engine === 'road' ||
    engine === 'coin_flip' ||
    engine === 'limbo' ||
    engine === 'keno' ||
    engine === 'dice_7up' ||
    engine === 'sicbo' ||
    engine === 'color_game'
  ) {
    return 'instant';
  }
  if (
    engine === 'teen_patti' ||
    engine === 'card_29' ||
    engine === 'rummy' ||
    engine === 'andar_bahar' ||
    engine === 'texas_holdem' ||
    engine === 'blackjack' ||
    engine === 'baccarat' ||
    engine === 'dragon_tiger' ||
    engine === 'solitaire'
  ) {
    return 'cards';
  }
  if (engine === 'slots' || engine === 'roulette' || engine === 'bingo') {
    return 'slots';
  }
  return 'casual';
}

export function resolveGameMeta(game: ManagedGame): GameCatalogMeta {
  const engine = inferEngineType(game);
  const preset = GAME_CATALOG_MAP[game.id];
  if (preset && preset.engineType === engine) {
    return preset;
  }
  return {
    engineType: engine,
    category: engineToCategory(engine),
    subtitle: `${game.provider || '11XBDT Studio'} • Instant Server Play`,
    themeGradient: 'from-slate-900 via-zinc-950 to-amber-950',
    rtp: '97.5%',
    minBet: 10,
    maxBet: 25000,
  };
}

export function resolveInternalPlayUrl(game: ManagedGame): string {
  const custom = game.playUrl?.trim();
  if (custom && custom.startsWith('/') && !custom.startsWith('//')) {
    return custom;
  }
  return `/play/${encodeURIComponent(game.id)}`;
}

export function resolveAuthenticatedGameUrl(gameId: string, isLoggedIn: boolean): string {
  const encoded = encodeURIComponent(gameId);
  return isLoggedIn ? `/play/${encoded}` : `/login?game=${encoded}`;
}
