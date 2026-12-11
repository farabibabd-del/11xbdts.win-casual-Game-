import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { 
  collection, 
  doc, 
  setDoc, 
  updateDoc, 
  deleteDoc,
  onSnapshot, 
  query, 
  orderBy,
  where,
  limit,
  increment,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  runTransaction
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DepositRequest,
  WithdrawalRequest,
  UserRegistration,
  VerifiedUser,
  ReferralCode,
  PaymentSettings,
  TutorialVideo,
  ManagedGame,
  GameEngineType,
  PlayerWallet,
  GameRoundRecord,
  WalletAdjustment,
} from '../types';
import { CONFIG } from '../config';
import { DEFAULT_MANAGED_GAMES } from '../data/featuredGames';
import { createWhatsAppUrl, formatWhatsAppNumber } from '../utils/whatsapp';
import { 
  sendTelegramMessage, 
  formatDepositTelegramMessage, 
  formatWithdrawalTelegramMessage, 
  formatRegistrationTelegramMessage 
} from '../services/telegramService';
import {
  sendWhatsAppNotification,
  formatDepositWhatsAppMessage,
  formatWithdrawalWhatsAppMessage,
  formatRegistrationWhatsAppMessage,
} from '../services/whatsappService';
import { formatDhakaTime, postToAppsScriptWebhook } from '../services/googleSheetsService';
import {
  generatePasswordSalt,
  hashPasswordWithSalt,
  verifyPlayerPassword,
} from '../utils/passwordHash';

interface AppContextType {
  isAdmin: boolean;
  loginAdmin: () => void;
  logoutAdmin: () => void;
  
  deposits: DepositRequest[];
  addDeposit: (req: Omit<DepositRequest, 'id' | 'status' | 'date'>) => Promise<string>;
  updateDepositStatus: (id: string, status: DepositRequest['status']) => Promise<void>;
  deleteDeposit: (id: string) => Promise<void>;
  
  withdrawals: WithdrawalRequest[];
  addWithdrawal: (req: Omit<WithdrawalRequest, 'id' | 'status' | 'date'>) => Promise<string>;
  updateWithdrawalStatus: (id: string, status: WithdrawalRequest['status']) => Promise<void>;
  deleteWithdrawal: (id: string) => Promise<void>;

  registrations: UserRegistration[];
  addRegistration: (req: Omit<UserRegistration, 'id' | 'status' | 'date'>) => Promise<string>;
  updateRegistrationStatus: (id: string, status: UserRegistration['status']) => Promise<void>;
  deleteRegistration: (id: string) => Promise<void>;
  deleteAllUserHistoryByUsername: (username: string) => Promise<{
    deposits: number;
    withdrawals: number;
    registrations: number;
    verified: number;
  }>;

  verifiedUsers: VerifiedUser[];
  addVerifiedUser: (username: string, note?: string) => Promise<string>;
  addMultipleVerifiedUsers: (usernames: string[]) => Promise<number>;
  deleteVerifiedUser: (id: string) => Promise<void>;
  verifyUsernameOnServer: (username: string) => Promise<{
    verified: boolean;
    canonicalUsername?: string;
    referralCode?: string;
    source?: 'registration' | 'verified_list';
    reason?: 'not_found' | 'pending' | 'rejected' | 'error';
  }>;
  verifyWithdrawCredentialsOnServer: (username: string, password: string) => Promise<{
    verified: boolean;
    matchedUsername?: string;
    referralCode?: string;
    balance?: number;
    source?: 'registration' | 'verified_list';
    reason?: 'empty' | 'not_found' | 'wrong_password' | 'rejected' | 'error';
  }>;

  referralCodes: ReferralCode[];
  addReferralCode: (code: string, label?: string) => Promise<string>;
  addMultipleReferralCodes: (codes: string[], label?: string) => Promise<number>;
  toggleReferralCodeStatus: (id: string, isActive: boolean) => Promise<void>;
  deleteReferralCode: (id: string) => Promise<void>;
  verifyReferralCodeOnServer: (code: string) => Promise<{
    valid: boolean;
    canonicalCode?: string;
    reason?: 'empty' | 'not_found' | 'inactive' | 'no_codes_configured' | 'error';
  }>;
  
  paymentSettings: PaymentSettings;
  updatePaymentSettings: (settings: PaymentSettings) => Promise<void>;

  tutorials: TutorialVideo[];
  saveTutorials: (videos: TutorialVideo[]) => Promise<void>;
  addTutorial: (tutorial: Omit<TutorialVideo, 'id'>) => Promise<string>;
  updateTutorial: (id: string, updates: Partial<TutorialVideo>) => Promise<void>;
  deleteTutorial: (id: string) => Promise<void>;

  games: ManagedGame[];
  saveGames: (items: ManagedGame[]) => Promise<void>;
  addGame: (game: Omit<ManagedGame, 'id'>) => Promise<string>;
  updateGame: (id: string, updates: Partial<ManagedGame>) => Promise<void>;
  deleteGame: (id: string) => Promise<void>;
  resetGamesToDefault: () => Promise<void>;

  supportWhatsAppUrl: string;
  supportWhatsAppNumber: string;

  getWhatsAppUrlForDeposit: (dep: DepositRequest) => string;
  getWhatsAppUrlForWithdrawal: (wd: WithdrawalRequest) => string;
  getWhatsAppUrlForRegistration: (reg: UserRegistration) => string;
  activateFullSync: () => void;
  lookupRequestById: (id: string) => Promise<
    | (DepositRequest & { type: 'Deposit' })
    | (WithdrawalRequest & { type: 'Withdrawal' })
    | (Omit<UserRegistration, 'status'> & {
        type: 'Registration';
        status: DepositRequest['status'];
        amount?: number;
        paymentMethod?: string;
      })
    | null
  >;

  // Player session, wallet & self-hosted game ledger
  currentPlayer: PlayerSession | null;
  playerWallet: PlayerWallet | null;
  demoBalance: number;
  recentGameRounds: GameRoundRecord[];
  loginPlayer: (username: string, password: string) => Promise<{
    ok: boolean;
    reason?: 'empty' | 'not_found' | 'wrong_password' | 'rejected' | 'error';
  }>;
  logoutPlayer: () => void;
  refreshPlayerSession: (user: Partial<PlayerSession> & { username: string }) => Promise<void>;
  resetDemoBalance: () => void;
  placeGameWager: (mode: 'real' | 'demo', betAmount: number) => Promise<boolean>;
  settleGameRound: (params: {
    roundId?: string;
    gameId: string;
    gameName: string;
    engineType: GameEngineType;
    mode: 'real' | 'demo';
    betAmount: number;
    payout: number;
    multiplier: number;
    outcome: 'win' | 'loss' | 'push';
    summary: string;
  }) => Promise<void>;

  // Admin Wallet Management
  playerWallets: PlayerWallet[];
  walletAdjustments: WalletAdjustment[];
  adjustUserBalance: (params: {
    username: string;
    type: 'credit' | 'debit';
    amount: number;
    note?: string;
  }) => Promise<{
    username: string;
    previousBalance: number;
    newBalance: number;
    adjustmentId: string;
  }>;
}

export interface PlayerSession {
  username: string;
  usernameLower: string;
  mobile?: string;
  id?: string;
  status?: string;
  date?: string;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const DEFAULT_TUTORIALS: TutorialVideo[] = [
  {
    id: 'tut-register',
    title: 'কিভাবে একাউন্ট তৈরি ও রেজিস্টার করবেন',
    category: 'register',
    videoUrl: 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs/view?usp=sharing',
    description: '11XBDT প্ল্যাটফর্মে মোবাইল নাম্বার ও রেফারেল কোড দিয়ে নতুন একাউন্ট খোলার সহজ নিয়মাবলী।',
    order: 1,
    date: '2026-10-01'
  },
  {
    id: 'tut-deposit',
    title: 'কিভাবে সহজে টাকা ডিপোজিট করবেন',
    category: 'deposit',
    videoUrl: 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs/view?usp=sharing',
    description: 'বিকাশ, নগদ বা রকেটের মাধ্যমে টাকা ডিপোজিট করার এবং ট্রানজেকশন আইডি (TrxID) সাবমিট করার সম্পূর্ণ গাইড।',
    order: 2,
    date: '2026-10-01'
  },
  {
    id: 'tut-withdraw',
    title: 'কিভাবে উইথড্র বা টাকা উত্তোলন করবেন',
    category: 'withdraw',
    videoUrl: 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs/view?usp=sharing',
    description: 'গেমিং একাউন্ট থেকে নিরাপদে আপনার বিকাশ, নগদ বা রকেট নাম্বারে টাকা উত্তোলন করার নিয়ম।',
    order: 3,
    date: '2026-10-01'
  }
];

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [isAdmin, setIsAdmin] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return sessionStorage.getItem('admin_panel_authenticated') === '1';
    } catch {
      return false;
    }
  });
  const [fullSyncEnabled, setFullSyncEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const p = window.location.pathname;
    return p.startsWith('/admin');
  });
  const activateFullSync = React.useCallback(() => {
    setFullSyncEnabled(true);
  }, []);
  
  const [deposits, setDeposits] = useState<DepositRequest[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [registrations, setRegistrations] = useState<UserRegistration[]>([]);
  const [verifiedUsers, setVerifiedUsers] = useState<VerifiedUser[]>([]);
  const [referralCodes, setReferralCodes] = useState<ReferralCode[]>([]);
  const [tutorials, setTutorials] = useState<TutorialVideo[]>(DEFAULT_TUTORIALS);
  const [games, setGames] = useState<ManagedGame[]>(DEFAULT_MANAGED_GAMES);

  const [currentPlayer, setCurrentPlayer] = useState<PlayerSession | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem('world999_user');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<PlayerSession>;
      const uname = (parsed?.username || '').trim();
      if (!uname) return null;
      return {
        username: uname,
        usernameLower: (parsed.usernameLower || uname).trim().toLowerCase(),
        mobile: parsed.mobile,
        id: parsed.id,
        status: parsed.status || 'Approved',
        date: parsed.date,
      };
    } catch {
      return null;
    }
  });

  const [playerWallet, setPlayerWallet] = useState<PlayerWallet | null>(null);
  const [demoBalance, setDemoBalance] = useState<number>(() => {
    if (typeof window === 'undefined') return 10000;
    try {
      const saved = Number(localStorage.getItem('world999_demo_balance'));
      return Number.isFinite(saved) && saved >= 0 ? saved : 10000;
    } catch {
      return 10000;
    }
  });
  const demoBalanceRef = useRef<number>(demoBalance);
  useEffect(() => {
    demoBalanceRef.current = demoBalance;
  }, [demoBalance]);

  const [recentGameRounds, setRecentGameRounds] = useState<GameRoundRecord[]>([]);
  const [playerWallets, setPlayerWallets] = useState<PlayerWallet[]>([]);
  const [walletAdjustments, setWalletAdjustments] = useState<WalletAdjustment[]>([]);

  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>({
    paymentMethod: CONFIG.DEFAULT_PAYMENT_METHOD,
    paymentNumber: CONFIG.DEFAULT_PAYMENT_NUMBER,
    accountType: CONFIG.DEFAULT_ACCOUNT_TYPE,
    minimumDeposit: CONFIG.DEFAULT_MINIMUM_DEPOSIT,
    maximumDeposit: CONFIG.DEFAULT_MAXIMUM_DEPOSIT,
    // Dedicated Gateway Defaults
    bkashNumber: CONFIG.DEFAULT_PAYMENT_NUMBER || '01700000000',
    bkashType: 'Personal',
    bkashActive: true,
    nagadNumber: '01600000000',
    nagadType: 'Personal',
    nagadActive: true,
    rocketNumber: '01900000000',
    rocketType: 'Agent',
    rocketActive: true,
    upayNumber: '01800000000',
    upayType: 'Personal',
    upayActive: true,
    bankNumber: '1234-5678-9012-3456',
    bankType: 'Current Account',
    bankName: 'Dutch Bangla Bank',
    bankBranch: 'Gulshan Branch',
    bankAccountName: '11XBDT Services',
    bankActive: true,
    whatsappNumber: CONFIG.CONTACT_NUMBER,
    supportWhatsappNumber: CONFIG.CONTACT_NUMBER,
    whatsappNotificationsEnabled: true,
    whatsappCallMeBotApiKey: '',
    whatsappWebhookUrl: '',
    mainSiteUrl: CONFIG.MAIN_SITE_URL,
    newsTickerText: 'Aviator, Mines, Plinko, Limbo, Keno, Coin Flip, Chicken Road, Roulette, Super Ace, Teen Patti, 29 Card, Ludo, Carrom ও 8-Ball Pool ✅ সব ৪৩টি গেম এখন নিজস্ব সার্ভারে!',
    homeBanners: ['', '', '', '', ''],
    instructions: "টাকা পাঠানোর আগে অনুগ্রহ করে পেমেন্ট নম্বরটি সতর্কতার সাথে যাচাই করে নিন। সেন্ড মানি করে পেমেন্ট সম্পন্ন করার পর নিচে আপনার ট্রানজেকশন তথ্য সাবমিট করুন।",
    depositBannerUrl: '',
    depositPageTitle: 'Payment Instructions',
    depositNoticeText: 'টাকা পাঠানোর আগে পেমেন্ট নাম্বারটি সতর্কতার সাথে যাচাই করুন। সেন্ড মানি করে পেমেন্ট সম্পন্ন করার পর, যাচাইকরণের জন্য নিচে আপনার লেনদেনের তথ্য জমা দিন।',
    withdrawBannerUrl: '',
    withdrawPageTitle: 'Submit Withdrawal Request',
    withdrawInstructions: 'আপনার একাউন্ট থেকে টাকা উত্তোলনের জন্য নিচের ফর্মটি সঠিক তথ্য দিয়ে পূরণ করে সাবমিট করুন।'
  });

  const rawSupportPhone = paymentSettings.supportWhatsappNumber || paymentSettings.whatsappNumber || CONFIG.CONTACT_NUMBER;
  const formattedSupportPhone = formatWhatsAppNumber(rawSupportPhone);
  const supportWhatsAppUrl = `https://wa.me/${formattedSupportPhone}`;
  const supportWhatsAppNumber = rawSupportPhone;

  const targetWhatsApp = paymentSettings.whatsappNumber || CONFIG.CONTACT_NUMBER;

  // 1. Subscribe to Deposits from Firestore (strictly Admin-only so 200-300+ concurrent players stay fast)
  useEffect(() => {
    if (!isAdmin || !fullSyncEnabled) return;
    try {
      const q = query(collection(db, 'deposits'), orderBy('date', 'desc'), limit(300));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const list: DepositRequest[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as DepositRequest);
        });
        setDeposits(list);
      }, (error) => {
        console.warn('Firestore deposits subscription notice:', error);
      });
      return () => unsubscribe();
    } catch (e) {
      console.warn('Firestore deposits init error:', e);
    }
  }, [isAdmin, fullSyncEnabled]);

  // 2. Subscribe to Withdrawals from Firestore (strictly Admin-only)
  useEffect(() => {
    if (!isAdmin || !fullSyncEnabled) return;
    try {
      const q = query(collection(db, 'withdrawals'), orderBy('date', 'desc'), limit(300));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const list: WithdrawalRequest[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as WithdrawalRequest);
        });
        setWithdrawals(list);
      }, (error) => {
        console.warn('Firestore withdrawals subscription notice:', error);
      });
      return () => unsubscribe();
    } catch (e) {
      console.warn('Firestore withdrawals init error:', e);
    }
  }, [isAdmin, fullSyncEnabled]);

  // 3. Subscribe to Registrations from Firestore (strictly Admin-only)
  useEffect(() => {
    if (!isAdmin || !fullSyncEnabled) return;
    try {
      const q = query(collection(db, 'registrations'), orderBy('date', 'desc'), limit(300));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const list: UserRegistration[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as UserRegistration);
        });
        setRegistrations(list);
      }, (error) => {
        console.warn('Firestore registrations subscription notice:', error);
      });
      return () => unsubscribe();
    } catch (e) {
      console.warn('Firestore registrations init error:', e);
    }
  }, [isAdmin, fullSyncEnabled]);

  // 4. Subscribe to Payment Settings from Firestore
  useEffect(() => {
    try {
      const settingsDocRef = doc(db, 'settings', 'payment');
      const unsubscribe = onSnapshot(settingsDocRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as PaymentSettings;
          setPaymentSettings(prev => ({
            ...prev,
            ...data,
            logoUrl: data.logoVersion === 'v2_11xbdt' ? (data.logoUrl || '') : '',
            logoVersion: data.logoVersion || ''
          }));
        }
      }, (error) => {
        console.warn('Firestore payment settings notice:', error);
      });
      return () => unsubscribe();
    } catch (e) {
      console.warn('Firestore settings init error:', e);
    }
  }, []);

  // 5. Subscribe to Tutorials from Firestore (admin or on-demand)
  useEffect(() => {
    if (!isAdmin || !fullSyncEnabled) return;
    try {
      const tutorialsDocRef = doc(db, 'settings', 'tutorials');
      const unsubscribe = onSnapshot(tutorialsDocRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (Array.isArray(data.videos) && data.videos.length > 0) {
            setTutorials(data.videos);
          }
        }
      }, (error) => {
        console.warn('Firestore tutorials notice:', error);
      });
      return () => unsubscribe();
    } catch (e) {
      console.warn('Firestore tutorials init error:', e);
    }
  }, [isAdmin, fullSyncEnabled]);

  // 6. Subscribe to Verified Users from Firestore (strictly Admin-only)
  useEffect(() => {
    if (!isAdmin || !fullSyncEnabled) return;
    try {
      const q = query(collection(db, 'verified_users'), orderBy('createdAt', 'desc'), limit(300));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const list: VerifiedUser[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as VerifiedUser);
        });
        setVerifiedUsers(list);
      }, (error) => {
        console.warn('Firestore verified_users subscription notice:', error);
      });
      return () => unsubscribe();
    } catch (e) {
      console.warn('Firestore verified_users init error:', e);
    }
  }, [isAdmin, fullSyncEnabled]);

  // 7. Subscribe to Referral Codes from Firestore (strictly Admin-only; Register verifies on-demand)
  useEffect(() => {
    if (!isAdmin || !fullSyncEnabled) return;
    try {
      const refDoc = doc(db, 'settings', 'referral_codes');
      const unsubscribe = onSnapshot(refDoc, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (Array.isArray(data?.codes)) {
            setReferralCodes(data.codes as ReferralCode[]);
          } else {
            setReferralCodes([]);
          }
        } else {
          setReferralCodes([]);
        }
      }, (error) => {
        console.warn('Firestore settings/referral_codes subscription notice:', error);
      });
      return () => unsubscribe();
    } catch (e) {
      console.warn('Firestore settings/referral_codes init error:', e);
    }
  }, [isAdmin, fullSyncEnabled]);

  // 8. Subscribe to Games from Firestore (settings/games) - always active for standalone homepage
  useEffect(() => {
    const CASUAL_CATALOG_VERSION = 'casual_first_59_v8';
    try {
      const gamesDocRef = doc(db, 'settings', 'games');
      const unsubscribe = onSnapshot(gamesDocRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (Array.isArray(data?.items) && data?.catalogVersion === CASUAL_CATALOG_VERSION) {
            setGames(data.items as ManagedGame[]);
          } else {
            setGames(DEFAULT_MANAGED_GAMES);
          }
        }
      }, (error) => {
        console.warn('Firestore settings/games subscription notice:', error);
      });
      return () => unsubscribe();
    } catch (e) {
      console.warn('Firestore settings/games init error:', e);
    }
  }, []);

  // 9. Subscribe to logged-in player's BDT wallet & recent game rounds
  useEffect(() => {
    const unameLower = currentPlayer?.usernameLower;
    if (!unameLower) {
      setPlayerWallet(null);
      return;
    }

    const walletRef = doc(db, 'player_wallets', unameLower);
    const unsubWallet = onSnapshot(
      walletRef,
      (docSnap) => {
        if (docSnap.exists()) {
          setPlayerWallet(docSnap.data() as PlayerWallet);
        } else {
          setPlayerWallet({
            username: currentPlayer.username,
            usernameLower: unameLower,
            balance: 0,
            totalDeposited: 0,
            totalWithdrawn: 0,
            totalWagered: 0,
            totalWon: 0,
            updatedAt: new Date().toISOString(),
          });
        }
      },
      (err) => {
        console.warn('Player wallet subscription notice:', err);
      }
    );

    const roundsQuery = query(
      collection(db, 'game_rounds'),
      where('usernameLower', '==', unameLower),
      limit(15)
    );
    const unsubRounds = onSnapshot(
      roundsQuery,
      (snap) => {
        const list: GameRoundRecord[] = [];
        snap.forEach((d) => list.push(d.data() as GameRoundRecord));
        list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setRecentGameRounds(list.slice(0, 15));
      },
      (err) => {
        console.warn('Game rounds subscription notice:', err);
      }
    );

    return () => {
      unsubWallet();
      unsubRounds();
    };
  }, [currentPlayer?.usernameLower, currentPlayer?.username]);

  // 10. Admin subscription to all player_wallets and wallet_adjustments
  useEffect(() => {
    if (!isAdmin || !fullSyncEnabled) {
      setPlayerWallets([]);
      setWalletAdjustments([]);
      return;
    }

    const walletsQuery = query(collection(db, 'player_wallets'), limit(500));
    const unsubWallets = onSnapshot(
      walletsQuery,
      (snap) => {
        const list: PlayerWallet[] = [];
        snap.forEach((d) => list.push(d.data() as PlayerWallet));
        list.sort((a, b) => (b.balance || 0) - (a.balance || 0));
        setPlayerWallets(list);
      },
      (err) => {
        console.warn('Admin player_wallets subscription notice:', err);
      }
    );

    const adjQuery = query(
      collection(db, 'wallet_adjustments'),
      orderBy('createdAt', 'desc'),
      limit(150)
    );
    const unsubAdj = onSnapshot(
      adjQuery,
      (snap) => {
        const list: WalletAdjustment[] = [];
        snap.forEach((d) => list.push(d.data() as WalletAdjustment));
        setWalletAdjustments(list);
      },
      (err) => {
        console.warn('Admin wallet_adjustments subscription notice:', err);
      }
    );

    return () => {
      unsubWallets();
      unsubAdj();
    };
  }, [isAdmin, fullSyncEnabled]);

  const loginAdmin = () => setIsAdmin(true);
  const logoutAdmin = () => setIsAdmin(false);

  const lookupLocalReferralCode = (rawUsername: string): string => {
    const targetLower = rawUsername.trim().toLowerCase();
    if (!targetLower) return '';
    const matches = registrations.filter(
      r =>
        ((r.usernameLower || r.username.trim().toLowerCase()) === targetLower) &&
        Boolean(r.referralCode?.trim())
    );
    if (matches.length === 0) return '';
    const approved = matches.find(r => r.status === 'Approved');
    return (approved?.referralCode || matches[0]?.referralCode || '').trim();
  };

  const resolveReferralCodeByUsername = async (rawUsername: string): Promise<string> => {
    const localCode = lookupLocalReferralCode(rawUsername);
    if (localCode) return localCode;

    const targetLower = rawUsername.trim().toLowerCase();
    if (!targetLower) return '';

    try {
      const q = query(collection(db, 'registrations'), where('usernameLower', '==', targetLower));
      let snap;
      try {
        snap = await getDocsFromServer(q);
      } catch {
        snap = await getDocs(q);
      }

      const matched: UserRegistration[] = [];
      snap.forEach(docSnap => {
        const d = docSnap.data() as UserRegistration;
        if (d.referralCode?.trim()) matched.push(d);
      });

      if (matched.length === 0) {
        let allSnap;
        try {
          allSnap = await getDocsFromServer(collection(db, 'registrations'));
        } catch {
          allSnap = await getDocs(collection(db, 'registrations'));
        }
        allSnap.forEach(docSnap => {
          const d = docSnap.data() as UserRegistration;
          if (
            (d.usernameLower || d.username?.trim().toLowerCase()) === targetLower &&
            d.referralCode?.trim()
          ) {
            matched.push(d);
          }
        });
      }

      if (matched.length === 0) return '';
      const approved = matched.find(r => r.status === 'Approved');
      return (approved?.referralCode || matched[0]?.referralCode || '').trim();
    } catch {
      return '';
    }
  };

  const triggerWhatsAppAutoNotify = (
    message: string,
    event: 'deposit' | 'withdrawal' | 'registration',
    payload: Record<string, unknown>
  ) => {
    if (paymentSettings?.whatsappNotificationsEnabled === false) return;
    const phone = paymentSettings?.whatsappNumber?.trim() || '';
    const apiKey = paymentSettings?.whatsappCallMeBotApiKey?.trim() || '';
    const webhookUrl = paymentSettings?.whatsappWebhookUrl?.trim() || '';
    if (!webhookUrl && (!phone || !apiKey)) return;

    sendWhatsAppNotification(
      message,
      { phone, apiKey, webhookUrl },
      { event, payload }
    ).catch(err => console.warn('WhatsApp notification failed:', err));
  };

  // Helper WhatsApp message builders
  const getWhatsAppUrlForDeposit = (dep: DepositRequest) => {
    const referralCode = dep.referralCode?.trim() || lookupLocalReferralCode(dep.username);
    const msg = formatDepositWhatsAppMessage({ ...dep, referralCode });
    return createWhatsAppUrl(targetWhatsApp, msg);
  };

  const getWhatsAppUrlForWithdrawal = (wd: WithdrawalRequest) => {
    const referralCode = wd.referralCode?.trim() || lookupLocalReferralCode(wd.username);
    const msg = formatWithdrawalWhatsAppMessage({ ...wd, referralCode });
    return createWhatsAppUrl(targetWhatsApp, msg);
  };

  const getWhatsAppUrlForRegistration = (reg: UserRegistration) => {
    const msg = formatRegistrationWhatsAppMessage(reg);
    return createWhatsAppUrl(targetWhatsApp, msg);
  };

  // Add Deposit
  const addDeposit = async (req: Omit<DepositRequest, 'id' | 'status' | 'date'>): Promise<string> => {
    const id = `DEP-${Math.floor(10000 + Math.random() * 90000)}`;
    const resolvedReferralCode =
      req.referralCode?.trim() || (await resolveReferralCodeByUsername(req.username));
    const newReq: DepositRequest = {
      ...req,
      ...(resolvedReferralCode ? { referralCode: resolvedReferralCode } : {}),
      id,
      status: 'Pending',
      date: new Date().toISOString()
    };

    // Optimistic local update
    setDeposits(prev => [newReq, ...prev]);

    // Save to Firestore
    try {
      await setDoc(doc(db, 'deposits', id), newReq);
    } catch (err) {
      setDeposits(prev => prev.filter(d => d.id !== id));
      console.error('Failed to save deposit to Firestore:', err);
      throw err;
    }

    // Send Telegram Notification
    if (
      paymentSettings?.telegramNotificationsEnabled !== false &&
      paymentSettings?.telegramBotToken &&
      paymentSettings?.telegramChatId
    ) {
      sendTelegramMessage(formatDepositTelegramMessage(newReq), {
        botToken: paymentSettings.telegramBotToken,
        chatId: paymentSettings.telegramChatId
      }).catch(err => console.warn('Telegram notification failed:', err));
    }

    // Send Automatic Background WhatsApp Notification (if configured)
    triggerWhatsAppAutoNotify(
      formatDepositWhatsAppMessage(newReq),
      'deposit',
      newReq as unknown as Record<string, unknown>
    );

    // 24/7 Google Apps Script Auto-Sync Webhook (if configured)
    if (paymentSettings?.googleAppsScriptEnabled && paymentSettings?.googleAppsScriptUrl) {
      postToAppsScriptWebhook(paymentSettings.googleAppsScriptUrl, {
        type: 'deposit',
        item: { ...newReq, dateFormatted: formatDhakaTime(newReq.date) }
      }).catch(() => {});
    }

    return id;
  };

  const updateDepositStatus = async (id: string, status: DepositRequest['status']) => {
    const existingDep = deposits.find(d => d.id === id);
    setDeposits(prev => prev.map(d => d.id === id ? { ...d, status } : d));
    try {
      const depRef = doc(db, 'deposits', id);
      await runTransaction(db, async (tx) => {
        const depSnap = await tx.get(depRef);
        if (!depSnap.exists()) return;
        const depData = depSnap.data() as DepositRequest;
        const prevStatus = depData.status;
        if (prevStatus === status) return;

        const cleanUname = (depData.username || '').trim();
        const unameLower = cleanUname.toLowerCase();
        const depAmount = Math.round(Number(depData.amount || 0) * 100) / 100;
        const wasCredited = prevStatus === 'Verified' || prevStatus === 'Completed';
        const willBeCredited = status === 'Verified' || status === 'Completed';
        const shouldAdjustWallet =
          Boolean(cleanUname) &&
          Number.isFinite(depAmount) &&
          depAmount > 0 &&
          wasCredited !== willBeCredited;

        const walletRef = shouldAdjustWallet ? doc(db, 'player_wallets', unameLower) : null;
        const walletSnap = walletRef ? await tx.get(walletRef) : null;

        tx.update(depRef, { status });

        if (walletRef && walletSnap) {
          const cur = walletSnap.exists() ? (walletSnap.data() as Partial<PlayerWallet>) : null;
          const curBal = Math.round(Number(cur?.balance || 0) * 100) / 100;
          const curDep = Math.round(Number(cur?.totalDeposited || 0) * 100) / 100;
          const nowIso = new Date().toISOString();

          const nextBal = willBeCredited
            ? Math.round((curBal + depAmount) * 100) / 100
            : Math.max(0, Math.round((curBal - depAmount) * 100) / 100);
          const nextDep = willBeCredited
            ? Math.round((curDep + depAmount) * 100) / 100
            : Math.max(0, Math.round((curDep - depAmount) * 100) / 100);

          tx.set(walletRef, {
            username: cur?.username || cleanUname,
            usernameLower: unameLower,
            balance: nextBal,
            totalDeposited: nextDep,
            totalWithdrawn: Number(cur?.totalWithdrawn || 0),
            totalWagered: Number(cur?.totalWagered || 0),
            totalWon: Number(cur?.totalWon || 0),
            updatedAt: nowIso,
          });
        }
      });
    } catch (err) {
      console.error('Failed to update deposit status in Firestore:', err);
    }

    if (existingDep && paymentSettings?.googleAppsScriptEnabled && paymentSettings?.googleAppsScriptUrl) {
      const updated = { ...existingDep, status };
      postToAppsScriptWebhook(paymentSettings.googleAppsScriptUrl, {
        type: 'deposit',
        item: { ...updated, dateFormatted: formatDhakaTime(updated.date) }
      }).catch(() => {});
    }
  };

  const deleteDeposit = async (id: string) => {
    const prev = deposits;
    setDeposits(p => p.filter(d => d.id !== id));
    try {
      await deleteDoc(doc(db, 'deposits', id));
    } catch (err) {
      setDeposits(prev);
      console.error('Failed to delete deposit from Firestore:', err);
      throw err;
    }
  };

  // Add Withdrawal (atomically checks & holds player wallet balance in Firestore)
  const addWithdrawal = async (req: Omit<WithdrawalRequest, 'id' | 'status' | 'date'>): Promise<string> => {
    const cleanUsername = req.username.trim();
    const unameLower = cleanUsername.toLowerCase();
    const wdAmount = Math.round(Number(req.amount || 0) * 100) / 100;

    if (!cleanUsername || !/^[a-zA-Z0-9_.\-]+$/.test(unameLower)) {
      throw new Error('সঠিক ইউজারনেম দিন');
    }
    if (!Number.isFinite(wdAmount) || wdAmount <= 0 || wdAmount > 100_000_000) {
      throw new Error('উত্তোলনের সঠিক পরিমাণ দিন');
    }

    const id = `WD-${Math.floor(10000 + Math.random() * 90000)}`;
    const resolvedReferralCode =
      req.referralCode?.trim() || (await resolveReferralCodeByUsername(cleanUsername));
    const nowIso = new Date().toISOString();
    const newReq: WithdrawalRequest = {
      ...req,
      username: cleanUsername,
      amount: wdAmount,
      ...(resolvedReferralCode ? { referralCode: resolvedReferralCode } : {}),
      id,
      status: 'Pending',
      date: nowIso,
    };

    const wdRef = doc(db, 'withdrawals', id);
    const walletRef = doc(db, 'player_wallets', unameLower);

    await runTransaction(db, async (tx) => {
      const walletSnap = await tx.get(walletRef);
      const cur = walletSnap.exists() ? (walletSnap.data() as Partial<PlayerWallet>) : null;
      const curBal = Math.round(Number(cur?.balance || 0) * 100) / 100;

      if (curBal < wdAmount) {
        throw new Error(
          `আপনার ওয়ালেটে পর্যাপ্ত ব্যালেন্স নেই! বর্তমান ব্যালেন্স: ৳${curBal.toFixed(2)}`
        );
      }

      const nextBal = Math.round((curBal - wdAmount) * 100) / 100;

      tx.set(walletRef, {
        username: cur?.username || cleanUsername,
        usernameLower: unameLower,
        balance: nextBal,
        totalDeposited: Number(cur?.totalDeposited || 0),
        totalWithdrawn: Number(cur?.totalWithdrawn || 0),
        totalWagered: Number(cur?.totalWagered || 0),
        totalWon: Number(cur?.totalWon || 0),
        updatedAt: nowIso,
      });

      tx.set(wdRef, newReq);
    });

    // Update local state after confirmed atomic transaction
    setWithdrawals(prev => [newReq, ...prev]);

    // Send Telegram Notification
    if (
      paymentSettings?.telegramNotificationsEnabled !== false &&
      paymentSettings?.telegramBotToken &&
      paymentSettings?.telegramChatId
    ) {
      sendTelegramMessage(formatWithdrawalTelegramMessage(newReq), {
        botToken: paymentSettings.telegramBotToken,
        chatId: paymentSettings.telegramChatId
      }).catch(err => console.warn('Telegram notification failed:', err));
    }

    // Send Automatic Background WhatsApp Notification (if configured)
    triggerWhatsAppAutoNotify(
      formatWithdrawalWhatsAppMessage(newReq),
      'withdrawal',
      newReq as unknown as Record<string, unknown>
    );

    // 24/7 Google Apps Script Auto-Sync Webhook (if configured)
    if (paymentSettings?.googleAppsScriptEnabled && paymentSettings?.googleAppsScriptUrl) {
      postToAppsScriptWebhook(paymentSettings.googleAppsScriptUrl, {
        type: 'withdrawal',
        item: { ...newReq, dateFormatted: formatDhakaTime(newReq.date) }
      }).catch(() => {});
    }

    return id;
  };

  const updateWithdrawalStatus = async (id: string, status: WithdrawalRequest['status']) => {
    const existingWd = withdrawals.find(w => w.id === id);
    const prevList = withdrawals;
    setWithdrawals(prev => prev.map(w => w.id === id ? { ...w, status } : w));
    try {
      const wdRef = doc(db, 'withdrawals', id);
      await runTransaction(db, async (tx) => {
        const wdSnap = await tx.get(wdRef);
        if (!wdSnap.exists()) return;
        const wdData = wdSnap.data() as WithdrawalRequest;
        const prevStatus = wdData.status;
        if (prevStatus === status) return;

        const cleanUname = (wdData.username || '').trim();
        const unameLower = cleanUname.toLowerCase();
        const wdAmount = Math.round(Number(wdData.amount || 0) * 100) / 100;

        // Balance is held on submit (any status !== 'Rejected') and refunded only if 'Rejected'
        const wasHeld = prevStatus !== 'Rejected';
        const willBeHeld = status !== 'Rejected';
        const wasCountedWithdrawn = prevStatus === 'Verified' || prevStatus === 'Completed';
        const willBeCountedWithdrawn = status === 'Verified' || status === 'Completed';

        const needWalletRead =
          Boolean(cleanUname) &&
          Number.isFinite(wdAmount) &&
          wdAmount > 0 &&
          (wasHeld !== willBeHeld || wasCountedWithdrawn !== willBeCountedWithdrawn);

        const walletRef = needWalletRead ? doc(db, 'player_wallets', unameLower) : null;
        const walletSnap = walletRef ? await tx.get(walletRef) : null;

        tx.update(wdRef, { status });

        if (walletRef && walletSnap && walletSnap.exists()) {
          const cur = walletSnap.data() as Partial<PlayerWallet>;
          const curBal = Math.round(Number(cur.balance || 0) * 100) / 100;
          const curWd = Math.round(Number(cur.totalWithdrawn || 0) * 100) / 100;
          const nowIso = new Date().toISOString();

          let nextBal = curBal;
          if (wasHeld && !willBeHeld) {
            nextBal = Math.round((curBal + wdAmount) * 100) / 100;
          } else if (!wasHeld && willBeHeld) {
            if (curBal < wdAmount) {
              throw new Error('ইউজারের ওয়ালেটে পুনরায় কেটে নেওয়ার মতো পর্যাপ্ত ব্যালেন্স নেই');
            }
            nextBal = Math.round((curBal - wdAmount) * 100) / 100;
          }

          let nextWd = curWd;
          if (!wasCountedWithdrawn && willBeCountedWithdrawn) {
            nextWd = Math.round((curWd + wdAmount) * 100) / 100;
          } else if (wasCountedWithdrawn && !willBeCountedWithdrawn) {
            nextWd = Math.max(0, Math.round((curWd - wdAmount) * 100) / 100);
          }

          tx.set(walletRef, {
            username: cur.username || cleanUname,
            usernameLower: unameLower,
            balance: nextBal,
            totalDeposited: Number(cur.totalDeposited || 0),
            totalWithdrawn: nextWd,
            totalWagered: Number(cur.totalWagered || 0),
            totalWon: Number(cur.totalWon || 0),
            updatedAt: nowIso,
          });
        }
      });
    } catch (err) {
      setWithdrawals(prevList);
      console.error('Failed to update withdrawal status in Firestore:', err);
      throw err;
    }

    if (existingWd && paymentSettings?.googleAppsScriptEnabled && paymentSettings?.googleAppsScriptUrl) {
      const updated = { ...existingWd, status };
      postToAppsScriptWebhook(paymentSettings.googleAppsScriptUrl, {
        type: 'withdrawal',
        item: { ...updated, dateFormatted: formatDhakaTime(updated.date) }
      }).catch(() => {});
    }
  };

  const deleteWithdrawal = async (id: string) => {
    const prev = withdrawals;
    setWithdrawals(p => p.filter(w => w.id !== id));
    try {
      await deleteDoc(doc(db, 'withdrawals', id));
    } catch (err) {
      setWithdrawals(prev);
      console.error('Failed to delete withdrawal from Firestore:', err);
      throw err;
    }
  };

  // Add Registration (checks duplicate username and hashes password with salted SHA-256)
  const addRegistration = async (req: Omit<UserRegistration, 'id' | 'status' | 'date'>): Promise<string> => {
    const cleanUsername = req.username.trim();
    const targetLower = cleanUsername.toLowerCase();

    if (cleanUsername.length < 3 || cleanUsername.length > 50 || !/^[a-zA-Z0-9_.\-]+$/.test(cleanUsername)) {
      throw new Error('ইউজারনেম ৩ থেকে ৫০ অক্ষরের হতে হবে (শুধু ইংরেজি অক্ষর, সংখ্যা, _, ., - ব্যবহার করুন)');
    }
    if (!req.password || req.password.length < 6) {
      throw new Error('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে');
    }

    // Check username uniqueness in Firestore before creating account
    const regCheckQ = query(
      collection(db, 'registrations'),
      where('usernameLower', '==', targetLower),
      limit(1)
    );
    const verCheckQ = query(
      collection(db, 'verified_users'),
      where('usernameLower', '==', targetLower),
      limit(1)
    );
    let existingRegSnap;
    let existingVerSnap;
    try {
      [existingRegSnap, existingVerSnap] = await Promise.all([
        getDocsFromServer(regCheckQ),
        getDocsFromServer(verCheckQ),
      ]);
    } catch {
      [existingRegSnap, existingVerSnap] = await Promise.all([
        getDocs(regCheckQ),
        getDocs(verCheckQ),
      ]);
    }

    if (!existingRegSnap.empty || !existingVerSnap.empty) {
      throw new Error('DUPLICATE_USERNAME: এই ইউজারনেমটি ইতিমধ্যেই ব্যবহৃত হচ্ছে — অনুগ্রহ করে অন্য একটি ইউজারনেম দিন');
    }

    const id = `REG-${Math.floor(10000 + Math.random() * 90000)}`;
    const passwordSalt = generatePasswordSalt();
    const passwordHash = await hashPasswordWithSalt(passwordSalt, req.password);

    const newReq: UserRegistration = {
      id,
      username: cleanUsername,
      usernameLower: targetLower,
      passwordHash,
      passwordSalt,
      mobile: req.mobile.trim(),
      ...(req.referralCode?.trim() ? { referralCode: req.referralCode.trim() } : {}),
      status: 'Pending',
      date: new Date().toISOString(),
    };

    // Save to Firestore
    await setDoc(doc(db, 'registrations', id), newReq);
    setRegistrations(prev => [newReq, ...prev]);

    // Pre-create initial wallet document for instant access
    void ensurePlayerWalletDoc(cleanUsername);

    // Send Telegram Notification
    if (
      paymentSettings?.telegramNotificationsEnabled !== false &&
      paymentSettings?.telegramBotToken &&
      paymentSettings?.telegramChatId
    ) {
      sendTelegramMessage(formatRegistrationTelegramMessage(newReq), {
        botToken: paymentSettings.telegramBotToken,
        chatId: paymentSettings.telegramChatId
      }).catch(err => console.warn('Telegram notification failed:', err));
    }

    // Send Automatic Background WhatsApp Notification (if configured)
    triggerWhatsAppAutoNotify(
      formatRegistrationWhatsAppMessage(newReq),
      'registration',
      newReq as unknown as Record<string, unknown>
    );

    return id;
  };

  const updateRegistrationStatus = async (id: string, status: UserRegistration['status']) => {
    setRegistrations(prev => prev.map(r => r.id === id ? { ...r, status } : r));
    try {
      await updateDoc(doc(db, 'registrations', id), { status });
    } catch (err) {
      console.error('Failed to update registration status in Firestore:', err);
    }
  };

  const deleteRegistration = async (id: string) => {
    const prev = registrations;
    setRegistrations(p => p.filter(r => r.id !== id));
    try {
      await deleteDoc(doc(db, 'registrations', id));
    } catch (err) {
      setRegistrations(prev);
      console.error('Failed to delete registration from Firestore:', err);
      throw err;
    }
  };

  const deleteAllUserHistoryByUsername = async (rawUsername: string) => {
    const targetLower = rawUsername.trim().toLowerCase();
    const depMatches = deposits.filter(d => d.username.trim().toLowerCase() === targetLower);
    const wdMatches = withdrawals.filter(w => w.username.trim().toLowerCase() === targetLower);
    const regMatches = registrations.filter(r => r.username.trim().toLowerCase() === targetLower);
    const verMatches = verifiedUsers.filter(
      v => (v.usernameLower || v.username.trim().toLowerCase()) === targetLower
    );

    await Promise.all([
      ...depMatches.map(d => deleteDoc(doc(db, 'deposits', d.id))),
      ...wdMatches.map(w => deleteDoc(doc(db, 'withdrawals', w.id))),
      ...regMatches.map(r => deleteDoc(doc(db, 'registrations', r.id))),
      ...verMatches.map(v => deleteDoc(doc(db, 'verified_users', v.id)))
    ]);

    setDeposits(p => p.filter(d => d.username.trim().toLowerCase() !== targetLower));
    setWithdrawals(p => p.filter(w => w.username.trim().toLowerCase() !== targetLower));
    setRegistrations(p => p.filter(r => r.username.trim().toLowerCase() !== targetLower));
    setVerifiedUsers(p =>
      p.filter(v => (v.usernameLower || v.username.trim().toLowerCase()) !== targetLower)
    );

    return {
      deposits: depMatches.length,
      withdrawals: wdMatches.length,
      registrations: regMatches.length,
      verified: verMatches.length
    };
  };

  // Update Payment Settings
  const updatePaymentSettings = async (settings: PaymentSettings) => {
    const sanitized = Object.fromEntries(
      Object.entries(settings).filter(([, value]) => value !== undefined)
    ) as PaymentSettings;
    setPaymentSettings(sanitized);
    try {
      await setDoc(doc(db, 'settings', 'payment'), sanitized, { merge: true });
    } catch (err) {
      console.error('Failed to update payment settings in Firestore:', err);
      throw err;
    }
  };

  // Tutorials Management
  const saveTutorials = async (videos: TutorialVideo[]) => {
    setTutorials(videos);
    try {
      await setDoc(doc(db, 'settings', 'tutorials'), {
        videos,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (err) {
      console.error('Failed to save tutorials to Firestore:', err);
      throw err;
    }
  };

  const addTutorial = async (tut: Omit<TutorialVideo, 'id'>): Promise<string> => {
    const id = `tut-${Date.now()}`;
    const newTutorial: TutorialVideo = {
      ...tut,
      id,
      date: tut.date || new Date().toISOString()
    };
    const updated = [...tutorials, newTutorial];
    await saveTutorials(updated);
    return id;
  };

  const updateTutorial = async (id: string, updates: Partial<TutorialVideo>) => {
    const updated = tutorials.map(t => t.id === id ? { ...t, ...updates } : t);
    await saveTutorials(updated);
  };

  const deleteTutorial = async (id: string) => {
    const updated = tutorials.filter(t => t.id !== id);
    await saveTutorials(updated);
  };

  // Games Management (persisted in settings/games)
  const saveGames = async (items: ManagedGame[]) => {
    const prev = games;
    const sanitized = items.map(item =>
      Object.fromEntries(
        Object.entries(item).filter(([, value]) => value !== undefined)
      ) as ManagedGame
    );
    setGames(sanitized);
    try {
      await setDoc(doc(db, 'settings', 'games'), {
        items: sanitized,
        catalogVersion: 'casual_first_59_v8',
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      setGames(prev);
      console.error('Failed to save games to Firestore:', err);
      throw err;
    }
  };

  const addGame = async (game: Omit<ManagedGame, 'id'>): Promise<string> => {
    const id = `game-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const newGame: ManagedGame = {
      ...game,
      id,
      order: game.order ?? games.length + 1
    };
    await saveGames([...games, newGame]);
    return id;
  };

  const updateGame = async (id: string, updates: Partial<ManagedGame>) => {
    const updated = games.map(g => g.id === id ? { ...g, ...updates } : g);
    await saveGames(updated);
  };

  const deleteGame = async (id: string) => {
    const updated = games.filter(g => g.id !== id);
    await saveGames(updated);
  };

  const resetGamesToDefault = async () => {
    await saveGames(DEFAULT_MANAGED_GAMES);
  };

  // Verified Users (Deposit Whitelist) Management
  const addVerifiedUser = async (username: string, note = 'Added by Admin'): Promise<string> => {
    const clean = username.trim();
    const lower = clean.toLowerCase();
    const existing = verifiedUsers.find(u => u.usernameLower === lower);
    if (existing) {
      return existing.id;
    }
    const id = `USR-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const newUser: VerifiedUser = {
      id,
      username: clean,
      usernameLower: lower,
      note,
      createdAt: new Date().toISOString()
    };
    setVerifiedUsers(prev => [newUser, ...prev]);
    await setDoc(doc(db, 'verified_users', id), newUser);
    return id;
  };

  const addMultipleVerifiedUsers = async (usernames: string[]): Promise<number> => {
    const existingLowers = new Set(verifiedUsers.map(u => u.usernameLower));
    let addedCount = 0;
    for (const raw of usernames) {
      const clean = raw.trim();
      const lower = clean.toLowerCase();
      if (clean.length >= 2 && clean.length <= 50 && !existingLowers.has(lower)) {
        existingLowers.add(lower);
        await addVerifiedUser(clean, 'Bulk Import');
        addedCount++;
      }
    }
    return addedCount;
  };

  const deleteVerifiedUser = async (id: string) => {
    setVerifiedUsers(prev => prev.filter(u => u.id !== id));
    await deleteDoc(doc(db, 'verified_users', id));
  };

  // Authoritative Server Username Verification for Deposit Page
  const verifyUsernameOnServer = async (rawUsername: string) => {
    const clean = rawUsername.trim();
    const targetLower = clean.toLowerCase();
    if (clean.length < 2) {
      return { verified: false as const, reason: 'not_found' as const };
    }

    try {
      // 1. Query verified_users by indexed usernameLower (O(1) read for 300+ concurrent logins)
      const vq = query(
        collection(db, 'verified_users'),
        where('usernameLower', '==', targetLower),
        limit(5)
      );
      let serverVerifiedSnap;
      try {
        serverVerifiedSnap = await getDocsFromServer(vq);
      } catch {
        serverVerifiedSnap = await getDocs(vq);
      }

      for (const docSnap of serverVerifiedSnap.docs) {
        const data = docSnap.data() as VerifiedUser;
        return {
          verified: true as const,
          canonicalUsername: data.username,
          source: 'verified_list' as const
        };
      }

      // 2. Query registrations by indexed usernameLower
      const rq = query(
        collection(db, 'registrations'),
        where('usernameLower', '==', targetLower),
        limit(10)
      );
      let serverRegSnap;
      try {
        serverRegSnap = await getDocsFromServer(rq);
      } catch {
        serverRegSnap = await getDocs(rq);
      }

      const matchedRegs: UserRegistration[] = [];
      for (const docSnap of serverRegSnap.docs) {
        matchedRegs.push(docSnap.data() as UserRegistration);
      }

      if (matchedRegs.length > 0) {
        const activeReg =
          matchedRegs.find(r => r.status === 'Approved') ||
          matchedRegs.find(r => r.status === 'Pending');
        if (activeReg) {
          return {
            verified: true as const,
            canonicalUsername: activeReg.username,
            referralCode: activeReg.referralCode || '',
            source: 'registration' as const
          };
        }
        return {
          verified: false as const,
          reason: 'rejected' as const
        };
      }

      return { verified: false as const, reason: 'not_found' as const };
    } catch (err) {
      console.error('Server username verification error:', err);
      const localVerified = verifiedUsers.find(u => u.usernameLower === targetLower);
      if (localVerified) {
        return { verified: true as const, canonicalUsername: localVerified.username, source: 'verified_list' as const };
      }
      const localRegs = registrations.filter(r => r.username.trim().toLowerCase() === targetLower);
      if (localRegs.length > 0) {
        const activeReg =
          localRegs.find(r => r.status === 'Approved') ||
          localRegs.find(r => r.status === 'Pending');
        if (activeReg) {
          return {
            verified: true as const,
            canonicalUsername: activeReg.username,
            referralCode: activeReg.referralCode || '',
            source: 'registration' as const
          };
        }
        return {
          verified: false as const,
          reason: 'rejected' as const
        };
      }
      return { verified: false as const, reason: 'error' as const };
    }
  };

  // Authoritative Server Username + Password + Wallet Balance Verification for Withdraw Page
  const verifyWithdrawCredentialsOnServer = async (rawUsername: string, rawPassword: string) => {
    const cleanUser = rawUsername.trim();
    const targetLower = cleanUser.toLowerCase();
    if (cleanUser.length < 2 || rawPassword.length < 2) {
      return { verified: false as const, reason: 'empty' as const };
    }

    const fetchWalletBalance = async (): Promise<number> => {
      try {
        const wRef = doc(db, 'player_wallets', targetLower);
        let wSnap;
        try {
          wSnap = await getDocFromServer(wRef);
        } catch {
          wSnap = await getDoc(wRef);
        }
        if (wSnap.exists()) {
          return Math.round(Number((wSnap.data() as PlayerWallet).balance || 0) * 100) / 100;
        }
      } catch {
        // Fallback to zero if wallet document does not exist yet
      }
      return 0;
    };

    try {
      const rq = query(
        collection(db, 'registrations'),
        where('usernameLower', '==', targetLower),
        limit(10)
      );
      let serverRegSnap;
      try {
        serverRegSnap = await getDocsFromServer(rq);
      } catch {
        serverRegSnap = await getDocs(rq);
      }

      const matchedRegs: UserRegistration[] = [];
      serverRegSnap.forEach(docSnap => {
        matchedRegs.push(docSnap.data() as UserRegistration);
      });

      if (matchedRegs.length > 0) {
        const nonRejected = matchedRegs.filter(r => r.status !== 'Rejected');
        if (nonRejected.length === 0) {
          return { verified: false as const, reason: 'rejected' as const };
        }
        let passMatch: UserRegistration | undefined;
        for (const r of nonRejected) {
          if (await verifyPlayerPassword(rawPassword, r)) {
            passMatch = r;
            break;
          }
        }
        if (!passMatch) {
          return { verified: false as const, reason: 'wrong_password' as const };
        }
        const balance = await fetchWalletBalance();
        return {
          verified: true as const,
          matchedUsername: passMatch.username,
          referralCode: passMatch.referralCode || '',
          balance,
          source: 'registration' as const,
        };
      }

      const vq = query(
        collection(db, 'verified_users'),
        where('usernameLower', '==', targetLower),
        limit(5)
      );
      let serverVerifiedSnap;
      try {
        serverVerifiedSnap = await getDocsFromServer(vq);
      } catch {
        serverVerifiedSnap = await getDocs(vq);
      }

      for (const docSnap of serverVerifiedSnap.docs) {
        const v = docSnap.data() as VerifiedUser;
        if (!(await verifyPlayerPassword(rawPassword, v))) {
          return { verified: false as const, reason: 'wrong_password' as const };
        }
        const balance = await fetchWalletBalance();
        return {
          verified: true as const,
          matchedUsername: v.username,
          balance,
          source: 'verified_list' as const,
        };
      }

      return { verified: false as const, reason: 'not_found' as const };
    } catch (err) {
      console.error('Server withdraw credential verification error:', err);
      return { verified: false as const, reason: 'error' as const };
    }
  };

  // Referral Codes Management (Admin Whitelist persisted in settings/referral_codes)
  const fetchLatestReferralCodes = async (): Promise<ReferralCode[]> => {
    try {
      const refDoc = doc(db, 'settings', 'referral_codes');
      let snap;
      try {
        snap = await getDocFromServer(refDoc);
      } catch {
        snap = await getDoc(refDoc);
      }
      if (snap.exists() && Array.isArray(snap.data()?.codes)) {
        return snap.data().codes as ReferralCode[];
      }
      return [];
    } catch {
      return referralCodes;
    }
  };

  const persistReferralCodes = async (nextCodes: ReferralCode[]) => {
    const prevCodes = referralCodes;
    setReferralCodes(nextCodes);
    try {
      await setDoc(doc(db, 'settings', 'referral_codes'), {
        codes: nextCodes,
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      setReferralCodes(prevCodes);
      console.error('Failed to persist referral codes to Firestore:', err);
      throw err;
    }
  };

  const addReferralCode = async (rawCode: string, label = ''): Promise<string> => {
    const clean = rawCode.trim();
    if (clean.length < 2 || clean.length > 50) {
      throw new Error('রেফারেল কোড ২ থেকে ৫০ অক্ষরের মধ্যে হতে হবে');
    }
    const lower = clean.toLowerCase();
    const currentCodes = await fetchLatestReferralCodes();
    const existing = currentCodes.find(
      r => (r.codeLower || r.code.trim().toLowerCase()) === lower
    );
    if (existing) {
      throw new Error(`"${clean}" রেফারেল কোডটি ইতিমধ্যেই যুক্ত আছে`);
    }
    const id = `REF-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const newItem: ReferralCode = {
      id,
      code: clean,
      codeLower: lower,
      label: label.trim(),
      isActive: true,
      createdAt: new Date().toISOString()
    };
    await persistReferralCodes([newItem, ...currentCodes]);
    return id;
  };

  const addMultipleReferralCodes = async (codes: string[], label = ''): Promise<number> => {
    const currentCodes = await fetchLatestReferralCodes();
    const existingLowers = new Set(
      currentCodes.map(c => (c.codeLower || c.code.trim().toLowerCase()))
    );
    const itemsToAdd: ReferralCode[] = [];
    for (const raw of codes) {
      const clean = raw.trim();
      const lower = clean.toLowerCase();
      if (clean.length >= 2 && clean.length <= 50 && !existingLowers.has(lower)) {
        existingLowers.add(lower);
        const id = `REF-${Date.now()}-${Math.floor(100 + Math.random() * 900)}-${itemsToAdd.length}`;
        itemsToAdd.push({
          id,
          code: clean,
          codeLower: lower,
          label: label.trim(),
          isActive: true,
          createdAt: new Date().toISOString()
        });
      }
    }
    if (itemsToAdd.length > 0) {
      await persistReferralCodes([...itemsToAdd, ...currentCodes]);
    }
    return itemsToAdd.length;
  };

  const toggleReferralCodeStatus = async (id: string, isActive: boolean) => {
    const currentCodes = await fetchLatestReferralCodes();
    const updated = currentCodes.map(c => (c.id === id ? { ...c, isActive } : c));
    await persistReferralCodes(updated);
  };

  const deleteReferralCode = async (id: string) => {
    const currentCodes = await fetchLatestReferralCodes();
    const updated = currentCodes.filter(c => c.id !== id);
    await persistReferralCodes(updated);
  };

  // Authoritative Server Referral Code Verification for Registration Page
  const verifyReferralCodeOnServer = async (rawCode: string) => {
    const clean = rawCode.trim();
    const targetLower = clean.toLowerCase();
    if (clean.length < 2) {
      return { valid: false as const, reason: 'empty' as const };
    }

    try {
      const refDoc = doc(db, 'settings', 'referral_codes');
      let snap;
      try {
        snap = await getDocFromServer(refDoc);
      } catch {
        snap = await getDoc(refDoc);
      }

      const list: ReferralCode[] =
        snap.exists() && Array.isArray(snap.data()?.codes)
          ? (snap.data().codes as ReferralCode[])
          : [];

      if (list.length === 0) {
        return { valid: false as const, reason: 'no_codes_configured' as const };
      }

      const match = list.find(
        data => (data.codeLower || data.code || '').trim().toLowerCase() === targetLower
      );
      if (match) {
        if (match.isActive === false) {
          return { valid: false as const, reason: 'inactive' as const };
        }
        return { valid: true as const, canonicalCode: match.code };
      }

      return { valid: false as const, reason: 'not_found' as const };
    } catch (err) {
      console.error('Server referral code verification error:', err);
      if (referralCodes.length === 0) {
        return { valid: false as const, reason: 'error' as const };
      }
      const match = referralCodes.find(
        c => (c.codeLower || c.code.trim().toLowerCase()) === targetLower
      );
      if (match) {
        if (match.isActive === false) {
          return { valid: false as const, reason: 'inactive' as const };
        }
        return { valid: true as const, canonicalCode: match.code };
      }
      return { valid: false as const, reason: 'not_found' as const };
    }
  };

  const ensurePlayerWalletDoc = async (username: string) => {
    const clean = username.trim();
    const lower = clean.toLowerCase();
    const walletRef = doc(db, 'player_wallets', lower);
    try {
      const snap = await getDoc(walletRef);
      if (!snap.exists()) {
        const initial: PlayerWallet = {
          username: clean,
          usernameLower: lower,
          balance: 0,
          totalDeposited: 0,
          totalWithdrawn: 0,
          totalWagered: 0,
          totalWon: 0,
          updatedAt: new Date().toISOString(),
        };
        await setDoc(walletRef, initial, { merge: true });
      }
    } catch (err) {
      console.warn('ensurePlayerWalletDoc notice:', err);
    }
  };

  const refreshPlayerSession = async (user: Partial<PlayerSession> & { username: string }) => {
    const clean = user.username.trim();
    const lower = (user.usernameLower || clean).trim().toLowerCase();
    const sessionObj: PlayerSession = {
      username: clean,
      usernameLower: lower,
      mobile: user.mobile,
      id: user.id,
      status: user.status || 'Approved',
      date: user.date || new Date().toISOString(),
    };
    try {
      localStorage.setItem('world999_user', JSON.stringify(sessionObj));
    } catch {
      // Ignore storage error
    }
    setCurrentPlayer(sessionObj);
    await ensurePlayerWalletDoc(clean);
  };

  const loginPlayer = async (rawUsername: string, rawPassword: string) => {
    const cleanUser = rawUsername.trim();
    const targetLower = cleanUser.toLowerCase();
    if (cleanUser.length < 2 || rawPassword.length < 2) {
      return { ok: false, reason: 'empty' as const };
    }

    try {
      // Indexed query on usernameLower for fast scalable login under 200-300+ concurrent users
      const rq = query(
        collection(db, 'registrations'),
        where('usernameLower', '==', targetLower),
        limit(10)
      );
      let regSnap;
      try {
        regSnap = await getDocsFromServer(rq);
      } catch {
        regSnap = await getDocs(rq);
      }

      const matchedRegs: UserRegistration[] = [];
      regSnap.forEach((docSnap) => {
        matchedRegs.push(docSnap.data() as UserRegistration);
      });

      if (matchedRegs.length > 0) {
        const nonRejected = matchedRegs.filter((r) => r.status !== 'Rejected');
        if (nonRejected.length === 0) {
          return { ok: false, reason: 'rejected' as const };
        }
        let passMatch: UserRegistration | undefined;
        for (const r of nonRejected) {
          if (await verifyPlayerPassword(rawPassword, r)) {
            passMatch = r;
            break;
          }
        }
        if (!passMatch) {
          return { ok: false, reason: 'wrong_password' as const };
        }
        await refreshPlayerSession({
          username: passMatch.username,
          usernameLower: targetLower,
          mobile: passMatch.mobile,
          id: passMatch.id,
          status: passMatch.status,
          date: passMatch.date,
        });
        return { ok: true };
      }

      // Check verified_users collection using indexed usernameLower (requires stored password/hash)
      const vq = query(
        collection(db, 'verified_users'),
        where('usernameLower', '==', targetLower),
        limit(5)
      );
      let verSnap;
      try {
        verSnap = await getDocsFromServer(vq);
      } catch {
        verSnap = await getDocs(vq);
      }

      for (const docSnap of verSnap.docs) {
        const v = docSnap.data() as VerifiedUser;
        if (!(await verifyPlayerPassword(rawPassword, v))) {
          return { ok: false, reason: 'wrong_password' as const };
        }
        await refreshPlayerSession({
          username: v.username,
          usernameLower: targetLower,
          id: v.id,
          status: 'Approved',
          date: v.createdAt,
        });
        return { ok: true };
      }

      return { ok: false, reason: 'not_found' as const };
    } catch (err) {
      console.error('Player login error:', err);
      return { ok: false, reason: 'error' as const };
    }
  };

  const logoutPlayer = () => {
    try {
      localStorage.removeItem('world999_user');
    } catch {
      // Ignore storage error
    }
    setCurrentPlayer(null);
    setPlayerWallet(null);
    setRecentGameRounds([]);
  };

  const resetDemoBalance = () => {
    demoBalanceRef.current = 10000;
    setDemoBalance(10000);
    try {
      localStorage.setItem('world999_demo_balance', '10000');
    } catch {
      // Ignore
    }
  };

  const lookupRequestById: AppContextType['lookupRequestById'] = async (rawId: string) => {
    const id = rawId.trim().toUpperCase();
    if (!id) return null;
    try {
      if (id.startsWith('DEP-')) {
        const s = await getDoc(doc(db, 'deposits', id));
        if (s.exists()) return { ...(s.data() as DepositRequest), type: 'Deposit' };
      } else if (id.startsWith('WD-')) {
        const s = await getDoc(doc(db, 'withdrawals', id));
        if (s.exists()) return { ...(s.data() as WithdrawalRequest), type: 'Withdrawal' };
      } else if (id.startsWith('REG-')) {
        const s = await getDoc(doc(db, 'registrations', id));
        if (s.exists()) {
          const reg = s.data() as UserRegistration;
          return {
            ...reg,
            type: 'Registration',
            status: (reg.status === 'Approved' ? 'Completed' : reg.status) as DepositRequest['status'],
            paymentMethod: 'Account Sign-up',
          };
        }
      }
      // Fallback check across all 3 collections by document ID
      const [depS, wdS, regS] = await Promise.all([
        getDoc(doc(db, 'deposits', id)),
        getDoc(doc(db, 'withdrawals', id)),
        getDoc(doc(db, 'registrations', id)),
      ]);
      if (depS.exists()) return { ...(depS.data() as DepositRequest), type: 'Deposit' };
      if (wdS.exists()) return { ...(wdS.data() as WithdrawalRequest), type: 'Withdrawal' };
      if (regS.exists()) {
        const reg = regS.data() as UserRegistration;
        return {
          ...reg,
          type: 'Registration',
          status: (reg.status === 'Approved' ? 'Completed' : reg.status) as DepositRequest['status'],
          paymentMethod: 'Account Sign-up',
        };
      }
    } catch (err) {
      console.warn('lookupRequestById error:', err);
    }
    return null;
  };

  const placeGameWager = async (mode: 'real' | 'demo', betAmount: number): Promise<boolean> => {
    const cleanBet = Math.round(Number(betAmount) * 100) / 100;
    if (!Number.isFinite(cleanBet) || cleanBet <= 0) return false;

    if (mode === 'demo') {
      const currentDemo = Math.round(demoBalanceRef.current * 100) / 100;
      if (currentDemo < cleanBet) return false;
      const next = Math.round((currentDemo - cleanBet) * 100) / 100;
      demoBalanceRef.current = next;
      setDemoBalance(next);
      try {
        localStorage.setItem('world999_demo_balance', String(next));
      } catch {
        // Ignore
      }
      return true;
    }

    if (!currentPlayer) return false;
    const walletRef = doc(db, 'player_wallets', currentPlayer.usernameLower);
    try {
      const deducted = await runTransaction(db, async (tx) => {
        const snap = await tx.get(walletRef);
        const existing = snap.exists() ? (snap.data() as Partial<PlayerWallet>) : null;
        const curBal = Math.round(Number(existing?.balance || 0) * 100) / 100;
        if (curBal < cleanBet) {
          return false;
        }
        const nextBal = Math.round((curBal - cleanBet) * 100) / 100;
        const nextWagered = Math.round((Number(existing?.totalWagered || 0) + cleanBet) * 100) / 100;
        tx.set(walletRef, {
          username: existing?.username || currentPlayer.username,
          usernameLower: currentPlayer.usernameLower,
          balance: nextBal,
          totalDeposited: Number(existing?.totalDeposited || 0),
          totalWithdrawn: Number(existing?.totalWithdrawn || 0),
          totalWagered: nextWagered,
          totalWon: Number(existing?.totalWon || 0),
          updatedAt: new Date().toISOString(),
        });
        return true;
      });
      return deducted;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `player_wallets/${currentPlayer.usernameLower}`);
      return false;
    }
  };

  const settleGameRound: AppContextType['settleGameRound'] = async ({
    roundId: suppliedRoundId,
    gameId,
    gameName,
    engineType,
    mode,
    betAmount,
    payout,
    multiplier,
    outcome,
    summary,
  }) => {
    const cleanBet = Math.max(0.01, Math.round(Number(betAmount) * 100) / 100);
    const cleanPayout = Math.max(0, Math.round(Number(payout) * 100) / 100);
    const roundId = suppliedRoundId?.trim() || `RND-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const nowIso = new Date().toISOString();

    if (mode === 'demo') {
      if (cleanPayout > 0) {
        const next = Math.round((demoBalanceRef.current + cleanPayout) * 100) / 100;
        demoBalanceRef.current = next;
        setDemoBalance(next);
        try {
          localStorage.setItem('world999_demo_balance', String(next));
        } catch {
          // Ignore
        }
      }
      const localRound: GameRoundRecord = {
        id: roundId,
        usernameLower: currentPlayer?.usernameLower || 'demo',
        username: currentPlayer?.username || 'Practice Player',
        gameId,
        gameName,
        engineType,
        mode: 'demo',
        betAmount: cleanBet,
        payout: cleanPayout,
        multiplier,
        outcome,
        summary,
        createdAt: nowIso,
      };
      setRecentGameRounds((prev) => [localRound, ...prev].slice(0, 15));
      return;
    }

    if (!currentPlayer) return;

    const walletRef = doc(db, 'player_wallets', currentPlayer.usernameLower);
    const roundRef = doc(db, 'game_rounds', roundId);
    const roundDoc: GameRoundRecord = {
      id: roundId,
      usernameLower: currentPlayer.usernameLower,
      username: currentPlayer.username,
      gameId,
      gameName,
      engineType,
      mode: 'real',
      betAmount: cleanBet,
      payout: cleanPayout,
      multiplier,
      outcome,
      summary,
      createdAt: nowIso,
    };

    try {
      await runTransaction(db, async (tx) => {
        // Idempotency guard: if this roundId was already settled, do NOT pay again
        const existingRound = await tx.get(roundRef);
        if (existingRound.exists()) return;

        if (cleanPayout > 0) {
          const walletSnap = await tx.get(walletRef);
          const cur = walletSnap.exists() ? (walletSnap.data() as Partial<PlayerWallet>) : null;
          const curBal = Math.round(Number(cur?.balance || 0) * 100) / 100;
          const curWon = Math.round(Number(cur?.totalWon || 0) * 100) / 100;
          const nextBal = Math.round((curBal + cleanPayout) * 100) / 100;
          const nextWon = Math.round((curWon + cleanPayout) * 100) / 100;

          tx.set(walletRef, {
            username: cur?.username || currentPlayer.username,
            usernameLower: currentPlayer.usernameLower,
            balance: nextBal,
            totalDeposited: Number(cur?.totalDeposited || 0),
            totalWithdrawn: Number(cur?.totalWithdrawn || 0),
            totalWagered: Number(cur?.totalWagered || 0),
            totalWon: nextWon,
            updatedAt: nowIso,
          });
        }

        tx.set(roundRef, roundDoc);
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `game_rounds/${roundId}`);
    }
  };

  const adjustUserBalance: AppContextType['adjustUserBalance'] = async ({
    username,
    type,
    amount,
    note,
  }) => {
    if (!isAdmin) {
      throw new Error('শুধুমাত্র অ্যাডমিন ইউজারের ব্যালেন্স পরিবর্তন করতে পারবেন');
    }

    const rawClean = username.trim();
    const targetLower = rawClean.toLowerCase();
    if (rawClean.length < 2 || rawClean.length > 50 || !/^[a-zA-Z0-9_.-]+$/.test(targetLower)) {
      throw new Error('সঠিক ইউজারনেম দিন (কমপক্ষে ২ অক্ষর, শুধু অক্ষর/সংখ্যা/._-)');
    }

    const cleanAmount = Math.round(Number(amount) * 100) / 100;
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0 || cleanAmount > 100_000_000) {
      throw new Error('সঠিক টাকার পরিমাণ লিখুন (০ এর বেশি)');
    }

    const matchedReg = registrations.find(
      (r) => (r.usernameLower || r.username.trim().toLowerCase()) === targetLower
    );
    const matchedVer = verifiedUsers.find(
      (v) => (v.usernameLower || v.username.trim().toLowerCase()) === targetLower
    );
    const canonicalUsername = (
      matchedReg?.username ||
      matchedVer?.username ||
      rawClean
    ).trim();

    const cleanNote = (note || '').trim().slice(0, 200);
    const nowIso = new Date().toISOString();
    const adjustmentId = `ADJ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const walletRef = doc(db, 'player_wallets', targetLower);
    const adjRef = doc(db, 'wallet_adjustments', adjustmentId);

    try {
      const result = await runTransaction(db, async (tx) => {
        const snap = await tx.get(walletRef);
        const existing = snap.exists() ? (snap.data() as Partial<PlayerWallet>) : null;
        const previousBalance = Math.round(Number(existing?.balance || 0) * 100) / 100;

        if (type === 'debit' && previousBalance < cleanAmount) {
          throw new Error(
            `ইউজারের একাউন্টে পর্যাপ্ত ব্যালেন্স নেই! বর্তমান ব্যালেন্স: ৳${previousBalance.toFixed(2)}`
          );
        }

        const newBalance =
          type === 'credit'
            ? Math.round((previousBalance + cleanAmount) * 100) / 100
            : Math.round((previousBalance - cleanAmount) * 100) / 100;

        const nextWallet: PlayerWallet = {
          username: existing?.username || canonicalUsername,
          usernameLower: targetLower,
          balance: newBalance,
          totalDeposited: Number(existing?.totalDeposited || 0),
          totalWithdrawn: Number(existing?.totalWithdrawn || 0),
          totalWagered: Number(existing?.totalWagered || 0),
          totalWon: Number(existing?.totalWon || 0),
          updatedAt: nowIso,
        };

        const adjDoc: WalletAdjustment = {
          id: adjustmentId,
          username: nextWallet.username,
          usernameLower: targetLower,
          type,
          amount: cleanAmount,
          previousBalance,
          newBalance,
          ...(cleanNote ? { note: cleanNote } : {}),
          createdAt: nowIso,
        };

        tx.set(walletRef, nextWallet);
        tx.set(adjRef, adjDoc);

        return {
          username: nextWallet.username,
          previousBalance,
          newBalance,
          adjustmentId,
        };
      });

      return result;
    } catch (err) {
      if (err instanceof Error && (err.message.includes('পর্যাপ্ত ব্যালেন্স') || err.message.includes('সঠিক'))) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission')) {
        handleFirestoreError(err, OperationType.WRITE, `player_wallets/${targetLower}`);
      }
      throw err;
    }
  };

  return (
    <AppContext.Provider value={{
      isAdmin, loginAdmin, logoutAdmin,
      deposits, addDeposit, updateDepositStatus, deleteDeposit,
      withdrawals, addWithdrawal, updateWithdrawalStatus, deleteWithdrawal,
      registrations, addRegistration, updateRegistrationStatus, deleteRegistration, deleteAllUserHistoryByUsername,
      verifiedUsers, addVerifiedUser, addMultipleVerifiedUsers, deleteVerifiedUser, verifyUsernameOnServer, verifyWithdrawCredentialsOnServer,
      referralCodes, addReferralCode, addMultipleReferralCodes, toggleReferralCodeStatus, deleteReferralCode, verifyReferralCodeOnServer,
      paymentSettings, updatePaymentSettings,
      tutorials, saveTutorials, addTutorial, updateTutorial, deleteTutorial,
      games, saveGames, addGame, updateGame, deleteGame, resetGamesToDefault,
      supportWhatsAppUrl,
      supportWhatsAppNumber,
      getWhatsAppUrlForDeposit,
      getWhatsAppUrlForWithdrawal,
      getWhatsAppUrlForRegistration,
      activateFullSync,
      lookupRequestById,
      currentPlayer,
      playerWallet,
      demoBalance,
      recentGameRounds,
      loginPlayer,
      logoutPlayer,
      refreshPlayerSession,
      resetDemoBalance,
      placeGameWager,
      settleGameRound,
      playerWallets,
      walletAdjustments,
      adjustUserBalance,
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};
