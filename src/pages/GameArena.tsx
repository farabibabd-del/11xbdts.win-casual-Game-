import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Coins,
  RotateCcw,
  ShieldCheck,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { DEFAULT_MANAGED_GAMES, resolveGameImage } from '../data/featuredGames';
import { resolveGameMeta } from '../data/gameCatalog';
import { gameSound } from '../utils/gameSound';
import { RoundResultData, RoundResultModal } from '../components/games/GameSharedUI';

const CrashGame = lazy(() => import('../components/games/CrashGame'));
const SportsBookGame = lazy(() => import('../components/games/SportsBookGame'));
const RoadGame = lazy(() => import('../components/games/RoadGame'));
const RouletteGame = lazy(() => import('../components/games/RouletteGame'));
const WheelShowGame = lazy(() => import('../components/games/WheelShowGame'));
const BaccaratGame = lazy(() => import('../components/games/BaccaratGame'));
const CardShowdownGame = lazy(() => import('../components/games/CardShowdownGame'));
const DiceColorBoardGame = lazy(() => import('../components/games/DiceColorBoardGame'));
const SlotsGame = lazy(() => import('../components/games/SlotsGame'));
const LudoBoardGame = lazy(() => import('../components/games/LudoBoardGame'));
const SnakeLudoGame = lazy(() => import('../components/games/SnakeLudoGame'));
const CarromBoardGame = lazy(() => import('../components/games/CarromBoardGame'));
const TempleRunGame = lazy(() => import('../components/games/TempleRunGame'));
const Card29Game = lazy(() => import('../components/games/Card29Game'));
const TeenPattiInteractiveGame = lazy(() => import('../components/games/TeenPattiInteractiveGame'));
const MinesGame = lazy(() => import('../components/games/MinesGame'));
const PlinkoGame = lazy(() => import('../components/games/PlinkoGame'));
const DiceRollGame = lazy(() => import('../components/games/DiceRollGame'));
const HiLoGame = lazy(() => import('../components/games/HiLoGame'));
const TowerClimbGame = lazy(() => import('../components/games/TowerClimbGame'));
const BlackjackGame = lazy(() => import('../components/games/BlackjackGame'));
const TexasHoldemGame = lazy(() => import('../components/games/TexasHoldemGame'));
const Pool8BallGame = lazy(() => import('../components/games/Pool8BallGame'));
const BlitzChessGame = lazy(() => import('../components/games/BlitzChessGame'));
const FruitSliceGame = lazy(() => import('../components/games/FruitSliceGame'));
const KnifeHitGame = lazy(() => import('../components/games/KnifeHitGame'));
const ArcheryGame = lazy(() => import('../components/games/ArcheryGame'));
const CandyMatchGame = lazy(() => import('../components/games/CandyMatchGame'));
const Game2048 = lazy(() => import('../components/games/Game2048'));
const CoinFlipGame = lazy(() => import('../components/games/CoinFlipGame'));
const LimboGame = lazy(() => import('../components/games/LimboGame'));
const KenoGame = lazy(() => import('../components/games/KenoGame'));
const CheckersGame = lazy(() => import('../components/games/CheckersGame'));
const TicTacToeGame = lazy(() => import('../components/games/TicTacToeGame'));
const DominoesGame = lazy(() => import('../components/games/DominoesGame'));
const PenaltyShootoutGame = lazy(() => import('../components/games/PenaltyShootoutGame'));
const BasketballHoopGame = lazy(() => import('../components/games/BasketballHoopGame'));
const TableTennisGame = lazy(() => import('../components/games/TableTennisGame'));
const BowlingGame = lazy(() => import('../components/games/BowlingGame'));
const MiniGolfGame = lazy(() => import('../components/games/MiniGolfGame'));
const FlappyBirdGame = lazy(() => import('../components/games/FlappyBirdGame'));
const BrickBreakerGame = lazy(() => import('../components/games/BrickBreakerGame'));
const HelixJumpGame = lazy(() => import('../components/games/HelixJumpGame'));
const BubbleShooterGame = lazy(() => import('../components/games/BubbleShooterGame'));
const BlockPuzzleGame = lazy(() => import('../components/games/BlockPuzzleGame'));
const MemoryMatchGame = lazy(() => import('../components/games/MemoryMatchGame'));
const SolitaireGame = lazy(() => import('../components/games/SolitaireGame'));

export function GameArenaExperience({
  gameId,
  embedded = false,
}: {
  gameId: string;
  embedded?: boolean;
}) {
  const navigate = useNavigate();
  const {
    games,
    currentPlayer,
    playerWallet,
    demoBalance,
    resetDemoBalance,
    placeGameWager,
    settleGameRound,
  } = useAppContext();

  const game = useMemo(() => {
    return (
      games.find((g) => g.id === gameId) ||
      DEFAULT_MANAGED_GAMES.find((g) => g.id === gameId) ||
      games[0] ||
      DEFAULT_MANAGED_GAMES[0]
    );
  }, [games, gameId]);

  const meta = useMemo(() => resolveGameMeta(game), [game]);

  const realBalance = playerWallet?.balance ?? 0;
  const [playMode, setPlayMode] = useState<'real' | 'demo'>(() =>
    currentPlayer && realBalance > 0 ? 'real' : 'demo'
  );
  const [muted, setMuted] = useState<boolean>(() => gameSound.isMuted());
  const [globalResultModal, setGlobalResultModal] = useState<RoundResultData | null>(null);

  // Authentic third-party provider game launch splash (~1.65s) while lazy engine preloads behind it
  const [launchProgress, setLaunchProgress] = useState<number>(0);
  const [launching, setLaunching] = useState<boolean>(true);

  useEffect(() => {
    setLaunching(true);
    setLaunchProgress(8);
    const start = performance.now();
    const duration = 1650;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / duration);
      // Smooth ease-out curve for realistic studio asset hydration feel
      const eased = 1 - Math.pow(1 - ratio, 2.2);
      const pct = Math.min(100, Math.round(8 + eased * 92));
      setLaunchProgress(pct);
      if (ratio < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setLaunching(false);
        gameSound.playLaunch();
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [game.id]);

  const launchStageLabel =
    launchProgress < 42
      ? 'গেম অ্যাসেট ও গ্রাফিক্স লোড হচ্ছে...'
      : launchProgress < 82
        ? 'সার্ভার ও ওয়ালেট সংযুক্ত হচ্ছে...'
        : 'গেম টেবিল প্রস্তুত!';

  const activeMode: 'real' | 'demo' =
    playMode === 'real' && currentPlayer ? 'real' : 'demo';
  const availableBalance = activeMode === 'real' ? realBalance : demoBalance;

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    gameSound.setMuted(next);
  };

  // Track active wagered stakes per mode to prevent duplicate/unbacked settlement
  // (Supports Crash dual-bet where slot1 + slot2 are wagered together and settled separately)
  const pendingWagerPoolRef = useRef<{ real: number; demo: number }>({ real: 0, demo: 0 });
  useEffect(() => {
    pendingWagerPoolRef.current = { real: 0, demo: 0 };
  }, [game.id]);

  const handlePlaceWager = async (betAmount: number) => {
    const cleanBet = Math.round(Number(betAmount) * 100) / 100;
    if (!Number.isFinite(cleanBet) || cleanBet <= 0 || cleanBet > 1_000_000) {
      return false;
    }
    const ok = await placeGameWager(activeMode, cleanBet);
    if (ok) {
      pendingWagerPoolRef.current[activeMode] =
        Math.round((pendingWagerPoolRef.current[activeMode] + cleanBet) * 100) / 100;
    }
    return ok;
  };

  const MAX_ENGINE_MULT_CAP: Record<string, number> = {
    limbo: 1000,
    keno: 750,
    roulette: 500,
    wheel: 1000,
    mines: 5000,
    tower_climb: 250,
    road: 200,
    slots: 300,
    crash: 50,
    hi_lo: 50,
    plinko: 26,
    dice_roll: 98,
    dice_7up: 6,
    sicbo: 180,
    color_game: 4,
    bingo: 15,
    sports: 50,
    virtual_sports: 50,
  };

  const handleSettleRound = async (params: {
    betAmount: number;
    payout: number;
    multiplier: number;
    outcome: 'win' | 'loss' | 'push';
    summary: string;
    skipArenaModal?: boolean;
  }) => {
    const cleanBet = Math.round(Number(params.betAmount) * 100) / 100;
    if (!Number.isFinite(cleanBet) || cleanBet <= 0) return;

    const currentPool = pendingWagerPoolRef.current[activeMode];
    if (currentPool + 0.01 < cleanBet) {
      console.warn('Ignored settlement without matching active wager pool:', {
        gameId: game.id,
        cleanBet,
        currentPool,
      });
      return;
    }
    pendingWagerPoolRef.current[activeMode] = Math.max(
      0,
      Math.round((currentPool - cleanBet) * 100) / 100
    );

    const multCap = MAX_ENGINE_MULT_CAP[meta.engineType] ?? 20;
    const rawMult = Number(params.multiplier);
    const safeMult = Number.isFinite(rawMult) && rawMult >= 0 ? Math.min(multCap, rawMult) : 0;
    const rawPayout = Number(params.payout);
    const maxAllowedPayout = Math.round(cleanBet * multCap * 100) / 100;
    const safePayout =
      Number.isFinite(rawPayout) && rawPayout >= 0
        ? Math.min(maxAllowedPayout, Math.round(rawPayout * 100) / 100)
        : 0;

    await settleGameRound({
      gameId: game.id,
      gameName: game.nameEn,
      engineType: meta.engineType,
      mode: activeMode,
      betAmount: cleanBet,
      payout: safePayout,
      multiplier: safeMult,
      outcome: params.outcome,
      summary: params.summary,
    });

    if (!params.skipArenaModal) {
      setGlobalResultModal({
        outcome: params.outcome,
        betAmount: cleanBet,
        payout: safePayout,
        multiplier: safeMult,
        summary: params.summary,
      });
    }
  };

  const renderEngine = () => {
    const commonProps = {
      game,
      meta,
      mode: activeMode,
      availableBalance,
      onPlaceWager: handlePlaceWager,
      onSettleRound: handleSettleRound,
    };

    switch (meta.engineType) {
      case 'mines':
        return <MinesGame {...commonProps} />;
      case 'plinko':
        return <PlinkoGame {...commonProps} />;
      case 'dice_roll':
        return <DiceRollGame {...commonProps} />;
      case 'hi_lo':
        return <HiLoGame {...commonProps} />;
      case 'tower_climb':
        return <TowerClimbGame {...commonProps} />;
      case 'coin_flip':
        return <CoinFlipGame {...commonProps} />;
      case 'limbo':
        return <LimboGame {...commonProps} />;
      case 'keno':
        return <KenoGame {...commonProps} />;
      case 'blackjack':
        return <BlackjackGame {...commonProps} />;
      case 'texas_holdem':
        return <TexasHoldemGame {...commonProps} />;
      case 'pool_8ball':
        return <Pool8BallGame {...commonProps} />;
      case 'blitz_chess':
        return <BlitzChessGame {...commonProps} />;
      case 'fruit_slice':
        return <FruitSliceGame {...commonProps} />;
      case 'knife_hit':
        return <KnifeHitGame {...commonProps} />;
      case 'archery':
        return <ArcheryGame {...commonProps} />;
      case 'candy_match':
        return <CandyMatchGame {...commonProps} />;
      case 'puzzle_2048':
        return <Game2048 {...commonProps} />;
      case 'ludo':
        return <LudoBoardGame {...commonProps} />;
      case 'snake_ludo':
        return <SnakeLudoGame {...commonProps} />;
      case 'carrom':
        return <CarromBoardGame {...commonProps} />;
      case 'temple_run':
        return <TempleRunGame {...commonProps} />;
      case 'checkers':
        return <CheckersGame {...commonProps} />;
      case 'tic_tac_toe':
        return <TicTacToeGame {...commonProps} />;
      case 'dominoes':
        return <DominoesGame {...commonProps} />;
      case 'penalty_shootout':
        return <PenaltyShootoutGame {...commonProps} />;
      case 'basketball_hoop':
        return <BasketballHoopGame {...commonProps} />;
      case 'table_tennis':
        return <TableTennisGame {...commonProps} />;
      case 'bowling':
        return <BowlingGame {...commonProps} />;
      case 'mini_golf':
        return <MiniGolfGame {...commonProps} />;
      case 'flappy_bird':
        return <FlappyBirdGame {...commonProps} />;
      case 'brick_breaker':
        return <BrickBreakerGame {...commonProps} />;
      case 'helix_jump':
        return <HelixJumpGame {...commonProps} />;
      case 'bubble_shooter':
        return <BubbleShooterGame {...commonProps} />;
      case 'block_puzzle':
        return <BlockPuzzleGame {...commonProps} />;
      case 'memory_match':
        return <MemoryMatchGame {...commonProps} />;
      case 'solitaire':
        return <SolitaireGame {...commonProps} />;
      case 'card_29':
        return <Card29Game {...commonProps} />;
      case 'teen_patti':
        return <TeenPattiInteractiveGame {...commonProps} />;
      case 'crash':
        return <CrashGame {...commonProps} />;
      case 'sports':
      case 'virtual_sports':
        return <SportsBookGame {...commonProps} />;
      case 'road':
        return <RoadGame {...commonProps} />;
      case 'roulette':
        return <RouletteGame {...commonProps} />;
      case 'wheel':
        return <WheelShowGame {...commonProps} />;
      case 'baccarat':
        return <BaccaratGame {...commonProps} />;
      case 'andar_bahar':
      case 'dragon_tiger':
      case 'rummy':
        return <CardShowdownGame {...commonProps} />;
      case 'dice_7up':
      case 'sicbo':
      case 'color_game':
      case 'bingo':
        return <DiceColorBoardGame {...commonProps} />;
      case 'slots':
      default:
        return <SlotsGame {...commonProps} />;
    }
  };

  const bannerImg = resolveGameImage(game.id, game.image);
  const studioName = game.provider || '11XBDT Studio';

  return (
    <div
      className={`bg-gradient-to-b ${meta.themeGradient} text-white ${
        embedded
          ? 'rounded-2xl border border-white/15 overflow-hidden shadow-2xl'
          : 'flex-1 pb-20 md:pb-10'
      }`}
    >
      {/* Compact Arena Header */}
      <div
        className={`bg-black/80 border-b border-white/10 backdrop-blur-md ${
          embedded ? '' : 'sticky top-0 z-30'
        }`}
      >
        <div className="container mx-auto px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 max-w-5xl">
          <div className="flex items-center gap-2.5 min-w-0">
            {!embedded && (
              <button
                type="button"
                onClick={() => navigate('/')}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-white transition cursor-pointer shrink-0"
                aria-label="Back to Games"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            {bannerImg && (
              <img
                src={bannerImg}
                alt={game.nameEn}
                className="w-9 h-9 rounded-lg object-cover border border-white/20 shrink-0"
              />
            )}
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-white truncate">
                {game.nameEn}
              </h2>
              <p className="text-[10px] text-amber-300/80 font-bold tracking-wider uppercase truncate">
                {studioName}
              </p>
            </div>
          </div>

          {/* Wallet Mode Switcher, Coin Balance & Sound Toggle */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex rounded-xl bg-white/5 border border-white/10 p-0.5">
              <button
                type="button"
                onClick={() => setPlayMode('real')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  activeMode === 'real'
                    ? 'bg-[#FFCC00] text-black'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                Real BDT
              </button>
              <button
                type="button"
                onClick={() => setPlayMode('demo')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  activeMode === 'demo'
                    ? 'bg-emerald-500 text-black'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                Demo Coins
              </button>
            </div>

            <div className="flex items-center gap-1.5 bg-black/70 border border-[#FFCC00]/45 rounded-xl px-3 py-1.5">
              {activeMode === 'real' ? (
                <Wallet size={14} className="text-[#FFCC00]" />
              ) : (
                <Coins size={14} className="text-emerald-400" />
              )}
              <span className="text-xs sm:text-sm font-black font-mono tabular-nums text-white">
                {activeMode === 'real' ? '৳' : '🪙 '}
                {availableBalance.toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
              {activeMode === 'demo' && availableBalance < 500 && (
                <button
                  type="button"
                  onClick={resetDemoBalance}
                  title="Reset Demo 10,000 Coins"
                  className="ml-1 text-emerald-400 hover:text-emerald-300 cursor-pointer"
                >
                  <RotateCcw size={13} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={toggleSound}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-gray-100 cursor-pointer flex items-center gap-1 text-[11px] font-bold"
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              title={muted ? 'Unmute Sound' : 'Mute Sound'}
            >
              {muted ? <VolumeX size={15} className="text-rose-300" /> : <Volume2 size={15} className="text-emerald-300" />}
              <span className="hidden sm:inline">{muted ? 'Muted' : 'Sound'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Game Container */}
      <div className="container mx-auto px-3 sm:px-5 py-4 sm:py-5 max-w-5xl space-y-5">
        {activeMode === 'real' && currentPlayer && realBalance < meta.minBet && (
          <div className="bg-rose-500/15 border border-rose-400/35 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-rose-200 font-medium">
              আপনার রিয়েল ওয়ালেট ব্যালেন্স কম ({realBalance.toFixed(2)} টাকা)। ডিপোজিট করুন অথবা উপরে Demo Coins সিলেক্ট করুন।
            </span>
            <Link to="/deposit" className="px-3 py-1 rounded-lg bg-[#148035] text-white font-bold">
              Deposit Now
            </Link>
          </div>
        )}

        {/* Active Game Stage with Provider-Style Launch Overlay */}
        <div className="relative min-h-[460px]">
          {launching && (
            <div className="absolute inset-0 z-20 rounded-2xl bg-[#070a12]/98 border border-amber-400/25 shadow-2xl flex flex-col items-center justify-center p-6 text-center backdrop-blur-md">
              <div className="relative mb-5">
                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden border-2 border-amber-400/60 shadow-[0_0_40px_rgba(255,204,0,0.28)]">
                  {bannerImg ? (
                    <img
                      src={bannerImg}
                      alt={game.nameEn}
                      className="w-full h-full object-cover animate-pulse"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-amber-500 to-emerald-700" />
                  )}
                </div>
                <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-[10px] font-black uppercase tracking-widest text-amber-300">
                  <ShieldCheck size={12} />
                  {studioName}
                </div>
              </div>

              <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight mb-1">
                {game.nameEn}
              </h3>
              <p className="text-xs text-slate-300 max-w-md mb-6">
                {launchStageLabel}
              </p>

              <div className="w-full max-w-xs space-y-2">
                <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden border border-white/10 p-0.5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 transition-all duration-100"
                    style={{ width: `${launchProgress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-amber-200/90 tabular-nums">
                  <span>RTP {meta.rtp}</span>
                  <span className="font-black">{launchProgress}%</span>
                </div>
              </div>
            </div>
          )}

          <div
            className={
              launching
                ? 'opacity-0 pointer-events-none select-none'
                : 'opacity-100 transition-opacity duration-300'
            }
          >
            <Suspense
              fallback={
                <div className="min-h-[460px] rounded-2xl bg-black/40 border border-white/10 flex flex-col items-center justify-center gap-3 text-xs text-amber-200">
                  <div className="w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
                  <span>গেম ইঞ্জিন প্রস্তুত হচ্ছে...</span>
                </div>
              }
            >
              {renderEngine()}
            </Suspense>
          </div>
        </div>
      </div>

      {/* Universal Round-End Result Modal for all games */}
      {globalResultModal && (
        <RoundResultModal
          open={Boolean(globalResultModal)}
          gameName={game.nameEn}
          outcome={globalResultModal.outcome}
          betAmount={globalResultModal.betAmount}
          payout={globalResultModal.payout}
          multiplier={globalResultModal.multiplier}
          summary={globalResultModal.summary}
          mode={activeMode}
          onClose={() => setGlobalResultModal(null)}
        />
      )}
    </div>
  );
}

export default function GameArena({ forceGameId }: { forceGameId?: string }) {
  const { gameId: routeGameId } = useParams<{ gameId: string }>();
  const { currentPlayer } = useAppContext();
  const targetId = forceGameId || routeGameId || 'ludo-classic';

  if (!currentPlayer) {
    return <Navigate to={`/login?game=${encodeURIComponent(targetId)}`} replace />;
  }

  return <GameArenaExperience gameId={targetId} />;
}
