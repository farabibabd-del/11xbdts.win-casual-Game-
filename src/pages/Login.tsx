import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Gamepad2, Lock, LogIn, User } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAppContext } from '../context/AppContext';
import { BrandLogo } from '../components/brand/BrandLogo';
import { DEFAULT_MANAGED_GAMES } from '../data/featuredGames';

export default function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { loginPlayer, currentPlayer, games } = useAppContext();

  const requestedGameId = searchParams.get('game') || '';
  const requestedGame = useMemo(() => {
    if (!requestedGameId) return null;
    return (
      games.find((g) => g.id === requestedGameId) ||
      DEFAULT_MANAGED_GAMES.find((g) => g.id === requestedGameId) ||
      null
    );
  }, [games, requestedGameId]);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (currentPlayer) {
      navigate(
        requestedGameId ? `/play/${encodeURIComponent(requestedGameId)}` : '/',
        { replace: true }
      );
    }
  }, [currentPlayer, navigate, requestedGameId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (username.trim().length < 2 || password.length < 2) {
      const msg = 'অনুগ্রহ করে সঠিক ইউজারনেম এবং পাসওয়ার্ড দিন';
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await loginPlayer(username, password);
      if (res.ok) {
        toast.success(`স্বাগতম ${username.trim()}!`);
        navigate(
          requestedGameId ? `/play/${encodeURIComponent(requestedGameId)}` : '/',
          { replace: true }
        );
        return;
      }

      const map: Record<string, string> = {
        empty: 'অনুগ্রহ করে ইউজারনেম ও পাসওয়ার্ড লিখুন।',
        rejected: 'দুঃখিত! এই একাউন্টটি বাতিল করা হয়েছে।',
        wrong_password: 'পাসওয়ার্ড সঠিক নয়! অনুগ্রহ করে আবার চেষ্টা করুন।',
        not_found: 'এই ইউজারনেমের কোনো একাউন্ট পাওয়া যায়নি। প্রথমে সাইন আপ করুন।',
        error: 'সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে।',
      };
      const msg = map[res.reason || 'error'];
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex-1 bg-[radial-gradient(circle_at_top,#2a210c_0%,#111319_55%,#07080c_100%)] py-8 sm:py-12 px-4 flex items-center justify-center pb-24 md:pb-12">
      <div className="w-full max-w-md bg-[#141720] border border-[#FFCC00]/35 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-5">
        <div className="text-center space-y-2">
          <div className="flex justify-center mb-2">
            <BrandLogo className="h-10 w-auto" />
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-white">প্লেয়ার লগইন</h1>
          <p className="text-xs sm:text-sm text-gray-400">
            আপনার একাউন্টে লগইন করে সরাসরি পছন্দের গেম খেলুন
          </p>
        </div>

        {requestedGameId && (
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-semibold flex items-center gap-2.5">
            <Gamepad2 size={17} className="text-[#FFCC00] shrink-0" />
            <span>
              <strong>{requestedGame?.nameEn || requestedGameId}</strong> খেলতে অনুগ্রহ করে প্রথমে লগইন করুন।
              লগইন করার সাথে সাথেই গেমটি চালু হবে।
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-gray-300 mb-1.5">
              ইউজারনেম (Username)
            </label>
            <div className="relative">
              <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="আপনার ইউজারনেম লিখুন"
                required
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#0b0d13] border border-white/15 text-white text-sm font-semibold placeholder:text-gray-500 focus:outline-none focus:border-[#FFCC00]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-300 mb-1.5">
              পাসওয়ার্ড (Password)
            </label>
            <div className="relative">
              <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="আপনার পাসওয়ার্ড লিখুন"
                required
                className="w-full pl-10 pr-11 py-3 rounded-xl bg-[#0b0d13] border border-white/15 text-white text-sm font-semibold placeholder:text-gray-500 focus:outline-none focus:border-[#FFCC00]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <Eye size={17} /> : <EyeOff size={17} />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-semibold flex items-start gap-2">
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 hover:brightness-105 text-black font-black text-sm sm:text-base shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <LogIn size={18} />
            <span>{isSubmitting ? 'যাচাই করা হচ্ছে...' : 'লগইন করুন ও গেম খেলুন'}</span>
          </button>
        </form>

        <div className="pt-4 border-t border-white/10 text-center">
          <p className="text-xs text-gray-400">
            একাউন্ট নেই?{' '}
            <Link
              to={requestedGameId ? `/register?game=${encodeURIComponent(requestedGameId)}` : '/register'}
              className="text-[#FFCC00] font-bold hover:underline"
            >
              নতুন একাউন্ট রেজিস্টার করুন
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
