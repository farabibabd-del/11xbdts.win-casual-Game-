import React from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  User,
  ShieldCheck,
  Phone,
  ArrowDownCircle,
  ArrowUpCircle,
  Clock,
  MessageCircle,
  LogOut,
  Gamepad2,
  CheckCircle2,
} from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { CONFIG } from '../config';

export default function Profile() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { currentPlayer, playerWallet, logoutPlayer, supportWhatsAppUrl } = useAppContext();

  const requestedGame = searchParams.get('game');
  if (requestedGame) {
    return (
      <Navigate
        to={
          currentPlayer
            ? `/play/${encodeURIComponent(requestedGame)}`
            : `/login?game=${encodeURIComponent(requestedGame)}`
        }
        replace
      />
    );
  }

  const handleLogout = () => {
    logoutPlayer();
    navigate('/');
  };

  if (!currentPlayer) {
    return (
      <div className="flex-1 bg-[#f1f5f9] py-12 px-4 flex items-center justify-center pb-20 md:pb-12">
        <div className="max-w-md w-full bg-[#1e1e1e] border border-slate-200 rounded-2xl p-6 text-center shadow-xl">
          <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center mx-auto mb-4 text-[#E5B54F]">
            <User className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">কোনো একাউন্ট লগইন করা নেই</h2>
          <p className="text-gray-300 text-sm mb-6">
            গেম খেলতে ও আপনার ওয়ালেট দেখতে অনুগ্রহ করে লগইন করুন অথবা নতুন একাউন্ট রেজিস্টার করুন।
          </p>
          <div className="space-y-3">
            <Link
              to="/login"
              className="block w-full bg-[#FFCC00] hover:bg-[#eab308] text-black font-bold py-3 rounded-xl transition-all text-sm tracking-wide"
            >
              লগইন করুন
            </Link>
            <Link
              to="/register"
              className="block w-full bg-white/10 hover:bg-white/15 text-white font-medium py-3 rounded-xl transition-all text-sm"
            >
              নতুন একাউন্ট রেজিস্টার করুন
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const balance = playerWallet?.balance ?? 0;

  return (
    <div className="flex-1 bg-[#0b0e14] text-white py-6 px-3 sm:px-5 pb-24 md:pb-12">
      <div className="max-w-lg mx-auto space-y-4">
        <div className="bg-gradient-to-br from-[#1b1f2a] via-[#1d1810] to-[#12151d] border border-[#E5B54F]/40 rounded-2xl p-5 shadow-2xl space-y-5">
          <div className="flex items-center gap-3.5">
            <div className="relative shrink-0">
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#FFF4D0] via-[#E5B54F] to-[#B37822] p-0.5 shadow-[0_0_20px_rgba(229,181,79,0.45)]">
                <div className="w-full h-full rounded-full bg-black flex items-center justify-center text-[#E5B54F]">
                  <User className="w-7 h-7" />
                </div>
              </div>
              <div className="absolute -bottom-0.5 -right-0.5 bg-emerald-500 text-white rounded-full p-0.5 border-2 border-black">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-black text-white truncate">
                  {currentPlayer.username}
                </h1>
                <span className="text-emerald-400 text-[11px] font-bold inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> ভেরিফাইড
                </span>
              </div>
              <p className="text-xs text-gray-300 flex flex-wrap items-center gap-x-2 mt-0.5">
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3 text-[#E5B54F]" />
                  {currentPlayer.mobile || 'Member'}
                </span>
                {currentPlayer.id && (
                  <span className="text-[#E5B54F] font-mono text-[11px]">
                    · {currentPlayer.id}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="bg-black/65 border border-white/10 rounded-xl p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] text-gray-400 uppercase tracking-wider font-semibold">
                ওয়ালেট ব্যালেন্স
              </p>
              <p className="text-2xl font-black font-mono tabular-nums text-[#E5B54F] mt-0.5">
                ৳{balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
            <Link
              to="/"
              className="bg-[#FFCC00] hover:bg-[#eab308] text-black font-black text-xs px-3.5 py-2.5 rounded-xl transition inline-flex items-center gap-1.5 shrink-0"
            >
              <Gamepad2 size={15} />
              <span>গেম খেলুন</span>
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Link
              to="/deposit"
              className="bg-[#148035] hover:brightness-110 text-white font-bold text-xs py-3 rounded-xl transition flex items-center justify-center gap-1.5"
            >
              <ArrowDownCircle size={15} />
              <span>ডিপোজিট</span>
            </Link>
            <Link
              to="/withdraw"
              className="bg-[#801436] hover:brightness-110 text-white font-bold text-xs py-3 rounded-xl transition flex items-center justify-center gap-1.5"
            >
              <ArrowUpCircle size={15} />
              <span>উত্তোলন</span>
            </Link>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10 text-xs">
            <Link
              to="/status"
              className="text-gray-300 hover:text-white inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5"
            >
              <Clock size={14} className="text-sky-400" />
              <span>লেনদেন স্ট্যাটাস</span>
            </Link>
            <a
              href={supportWhatsAppUrl || CONFIG.CONTACT_WHATSAPP}
              target="_blank"
              rel="noreferrer"
              className="text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20"
            >
              <MessageCircle size={14} />
              <span>সাপোর্ট</span>
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="bg-white/10 hover:bg-red-500/20 text-red-300 font-bold px-3 py-2 rounded-lg border border-white/10 transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut size={14} />
              <span>লগআউট</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
