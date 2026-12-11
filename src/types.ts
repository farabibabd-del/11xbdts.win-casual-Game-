export type RequestStatus = 'Pending' | 'Processing' | 'Verified' | 'Completed' | 'Rejected';

export interface DepositRequest {
  id: string;
  username: string;
  gamingId?: string;
  referralCode?: string;
  amount: number;
  paymentMethod: string;
  senderNumber: string;
  transactionId?: string;
  status: RequestStatus;
  date: string;
  screenshot?: string;
}

export interface WithdrawalRequest {
  id: string;
  username: string;
  gamingId?: string;
  referralCode?: string;
  amount: number;
  paymentMethod: string;
  receivingNumber: string;
  status: RequestStatus;
  date: string;
  note?: string;
}

export interface UserRegistration {
  id: string;
  username: string;
  usernameLower?: string;
  password?: string;
  passwordHash?: string;
  passwordSalt?: string;
  mobile: string;
  referralCode?: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  date: string;
}

export interface VerifiedUser {
  id: string;
  username: string;
  usernameLower: string;
  password?: string;
  passwordHash?: string;
  passwordSalt?: string;
  note?: string;
  createdAt: string;
}

export interface ReferralCode {
  id: string;
  code: string;
  codeLower: string;
  label?: string;
  isActive: boolean;
  createdAt: string;
}

export interface PaymentSettings {
  paymentMethod: string;
  paymentNumber: string;
  accountType: string;
  minimumDeposit: number;
  maximumDeposit: number;

  // Individual Payment Gateways
  bkashNumber?: string;
  bkashType?: string;
  bkashActive?: boolean;

  nagadNumber?: string;
  nagadType?: string;
  nagadActive?: boolean;

  rocketNumber?: string;
  rocketType?: string;
  rocketActive?: boolean;

  upayNumber?: string;
  upayType?: string;
  upayActive?: boolean;

  bankNumber?: string;
  bankType?: string;
  bankName?: string;
  bankBranch?: string;
  bankAccountName?: string;
  bankActive?: boolean;

  whatsappNumber?: string;
  supportWhatsappNumber?: string;
  whatsappNotificationsEnabled?: boolean;
  whatsappCallMeBotApiKey?: string;
  whatsappWebhookUrl?: string;
  telegramBotToken?: string;
  telegramChatId?: string;
  telegramNotificationsEnabled?: boolean;
  googleSheetId?: string;
  googleSheetTitle?: string;
  googleSheetUrl?: string;
  googleSheetAutoSync?: boolean;
  googleSheetLastSyncedAt?: string;
  googleConnectedEmail?: string;
  googleAppsScriptUrl?: string;
  googleAppsScriptEnabled?: boolean;
  instructions: string;
  registrationBannerUrl?: string;
  registrationPageTitle?: string;
  depositBannerUrl?: string;
  depositPageTitle?: string;
  depositNoticeText?: string;
  withdrawBannerUrl?: string;
  withdrawPageTitle?: string;
  withdrawInstructions?: string;
  mainSiteUrl?: string;
  newsTickerText?: string;
  homeBanners?: string[];
  logoUrl?: string;
  logoVersion?: string;
}

export type TutorialCategory = 'all' | 'register' | 'deposit' | 'withdraw' | 'general';

export interface TutorialVideo {
  id: string;
  title: string;
  category: 'register' | 'deposit' | 'withdraw' | 'general';
  videoUrl: string;
  description?: string;
  order?: number;
  date?: string;
}

export type GamePlacement = 'top_lobby' | 'top_pair' | 'middle_lobby' | 'grid';

export type GameEngineType =
  | 'crash'
  | 'mines'
  | 'plinko'
  | 'dice_roll'
  | 'hi_lo'
  | 'wheel'
  | 'tower_climb'
  | 'teen_patti'
  | 'card_29'
  | 'rummy'
  | 'andar_bahar'
  | 'texas_holdem'
  | 'blackjack'
  | 'ludo'
  | 'carrom'
  | 'pool_8ball'
  | 'blitz_chess'
  | 'snake_ludo'
  | 'fruit_slice'
  | 'knife_hit'
  | 'archery'
  | 'candy_match'
  | 'puzzle_2048'
  | 'temple_run'
  | 'sports'
  | 'virtual_sports'
  | 'road'
  | 'roulette'
  | 'baccarat'
  | 'dragon_tiger'
  | 'dice_7up'
  | 'sicbo'
  | 'color_game'
  | 'bingo'
  | 'slots'
  | 'coin_flip'
  | 'limbo'
  | 'keno'
  | 'checkers'
  | 'tic_tac_toe'
  | 'dominoes'
  | 'penalty_shootout'
  | 'basketball_hoop'
  | 'table_tennis'
  | 'bowling'
  | 'mini_golf'
  | 'flappy_bird'
  | 'brick_breaker'
  | 'helix_jump'
  | 'bubble_shooter'
  | 'block_puzzle'
  | 'memory_match'
  | 'solitaire';

export interface ManagedGame {
  id: string;
  nameEn: string;
  provider?: string;
  image: string;
  actionText?: string;
  playUrl?: string;
  engineType?: GameEngineType;
  placement: GamePlacement;
  showLiveScoreboard?: boolean;
  order?: number;
}

export interface PlayerWallet {
  username: string;
  usernameLower: string;
  balance: number;
  totalDeposited: number;
  totalWithdrawn: number;
  totalWagered: number;
  totalWon: number;
  updatedAt: string;
}

export interface GameRoundRecord {
  id: string;
  usernameLower: string;
  username: string;
  gameId: string;
  gameName: string;
  engineType: GameEngineType;
  mode: 'real' | 'demo';
  betAmount: number;
  payout: number;
  multiplier: number;
  outcome: 'win' | 'loss' | 'push';
  summary: string;
  createdAt: string;
}

export interface WalletAdjustment {
  id: string;
  username: string;
  usernameLower: string;
  type: 'credit' | 'debit';
  amount: number;
  previousBalance: number;
  newBalance: number;
  note?: string;
  createdAt: string;
}
