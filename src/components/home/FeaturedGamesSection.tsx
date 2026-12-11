import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Gamepad2, Play } from 'lucide-react';
import { resolveGameImage } from '../../data/featuredGames';
import { ManagedGame } from '../../types';
import { useAppContext } from '../../context/AppContext';
import {
  GameCategory,
  resolveAuthenticatedGameUrl,
  resolveGameMeta,
} from '../../data/gameCatalog';

const UNIFORM_GRID_CLASS =
  'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 sm:gap-3';

const GameCard: React.FC<{
  game: ManagedGame;
  isLoggedIn: boolean;
}> = ({ game, isLoggedIn }) => {
  const imageSrc = resolveGameImage(game.id, game.image);
  const to = resolveAuthenticatedGameUrl(game.id, isLoggedIn);
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <Link
      to={to}
      className="group relative flex flex-col rounded-lg overflow-hidden border border-slate-200/90 hover:border-[#FFB800]/90 bg-[#0b101b] shadow-sm hover:shadow-lg transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98]"
    >
      <div className="relative w-full aspect-[16/10] overflow-hidden bg-gradient-to-br from-slate-800 via-[#10182b] to-[#080c16]">
        {!imgFailed ? (
          <img
            src={imageSrc}
            alt={game.nameEn}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center group-hover:scale-[1.06] transition-transform duration-300 ease-out"
            loading="lazy"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 px-2 text-center bg-gradient-to-br from-slate-800 via-slate-900 to-black">
            <Gamepad2 size={24} className="text-amber-400/90" />
            <span className="text-[11px] font-bold text-slate-200 truncate max-w-full">
              {game.nameEn}
            </span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090d16]/85 via-black/5 to-transparent pointer-events-none" />
        <div className="absolute inset-0 ring-1 ring-inset ring-white/10 pointer-events-none" />
      </div>

      <div className="h-9 sm:h-10 bg-[#0b101b] px-2 sm:px-2.5 flex items-center justify-between gap-1.5 border-t border-white/10">
        <span className="text-slate-100 group-hover:text-[#FFD24C] font-semibold text-[11px] sm:text-xs md:text-[13px] tracking-tight truncate transition-colors">
          {game.nameEn}
        </span>

        <span className="inline-flex items-center gap-1 bg-[#FFB800] group-hover:bg-[#ffc833] text-slate-950 font-extrabold text-[10px] sm:text-[11px] px-2 sm:px-2.5 py-1 rounded-[5px] shrink-0 whitespace-nowrap shadow-sm transition-colors">
          <Play size={9} className="fill-current shrink-0" />
          <span>{game.actionText?.trim() || 'Play'}</span>
        </span>
      </div>
    </Link>
  );
};

export const FeaturedGamesSection: React.FC<{
  categoryFilter?: GameCategory;
  searchQuery?: string;
}> = ({ categoryFilter = 'all', searchQuery = '' }) => {
  const { games, currentPlayer } = useAppContext();
  const isLoggedIn = Boolean(currentPlayer);

  const q = searchQuery.trim().toLowerCase();
  const isFiltered = categoryFilter !== 'all' || q.length > 0;

  if (isFiltered) {
    const matched = games.filter((g) => {
      const meta = resolveGameMeta(g);
      const catOk = categoryFilter === 'all' || meta.category === categoryFilter;
      const queryOk =
        !q ||
        g.nameEn.toLowerCase().includes(q) ||
        (g.provider || '').toLowerCase().includes(q) ||
        meta.category.includes(q);
      return catOk && queryOk;
    });

    if (matched.length === 0) {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500">
          <Gamepad2 size={36} className="mx-auto mb-2 text-slate-300" />
          <p className="text-sm font-bold text-slate-700">কোনো গেম পাওয়া যায়নি</p>
          <p className="text-xs mt-1">অন্য ক্যাটাগরি অথবা অন্য নাম দিয়ে সার্চ করে দেখুন।</p>
        </div>
      );
    }

    return (
      <div className={UNIFORM_GRID_CLASS}>
        {matched.map((game) => (
          <GameCard key={game.id} game={game} isLoggedIn={isLoggedIn} />
        ))}
      </div>
    );
  }

  const orderedGames = [...games].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));

  const casualGames = orderedGames.filter(
    (g) => resolveGameMeta(g).category === 'casual'
  );
  const otherGames = orderedGames.filter(
    (g) => resolveGameMeta(g).category !== 'casual'
  );

  const combinedGames = [...casualGames, ...otherGames];

  return (
    <div className="w-full">
      <div className={UNIFORM_GRID_CLASS}>
        {combinedGames.map((game) => (
          <GameCard key={game.id} game={game} isLoggedIn={isLoggedIn} />
        ))}
      </div>
    </div>
  );
};

export default FeaturedGamesSection;
