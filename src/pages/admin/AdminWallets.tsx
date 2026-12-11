import React, { useMemo, useState } from 'react';
import {
  Wallet,
  Search,
  PlusCircle,
  MinusCircle,
  History,
  Users,
  ArrowUpRight,
  ArrowDownLeft,
  Loader2,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAppContext } from '../../context/AppContext';
import { BalanceAdjustModal } from '../../components/admin/BalanceAdjustModal';

const QUICK_AMOUNTS = [100, 500, 1000, 2000, 5000, 10000];

interface UnifiedUserWalletRow {
  username: string;
  usernameLower: string;
  mobile?: string;
  sourceLabel: string;
  statusLabel: string;
  balance: number;
  totalDeposited: number;
  totalWithdrawn: number;
  totalWagered: number;
  totalWon: number;
  updatedAt?: string;
}

export default function AdminWallets() {
  const {
    playerWallets,
    walletAdjustments,
    registrations,
    verifiedUsers,
    adjustUserBalance,
  } = useAppContext();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUsername, setSelectedUsername] = useState('');
  const [adjustType, setAdjustType] = useState<'credit' | 'debit'>('credit');
  const [amountInput, setAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [modalTarget, setModalTarget] = useState<{
    username: string;
    type: 'credit' | 'debit';
  } | null>(null);

  // Merge all known users (wallets + registrations + verifiedUsers)
  const unifiedUsers = useMemo<UnifiedUserWalletRow[]>(() => {
    const map = new Map<string, UnifiedUserWalletRow>();

    for (const w of playerWallets) {
      const lower = (w.usernameLower || w.username).trim().toLowerCase();
      if (!lower) continue;
      map.set(lower, {
        username: w.username,
        usernameLower: lower,
        sourceLabel: 'ওয়ালেট সক্রিয়',
        statusLabel: 'Active',
        balance: Number(w.balance || 0),
        totalDeposited: Number(w.totalDeposited || 0),
        totalWithdrawn: Number(w.totalWithdrawn || 0),
        totalWagered: Number(w.totalWagered || 0),
        totalWon: Number(w.totalWon || 0),
        updatedAt: w.updatedAt,
      });
    }

    for (const reg of registrations) {
      const lower = (reg.usernameLower || reg.username).trim().toLowerCase();
      if (!lower) continue;
      const existing = map.get(lower);
      if (existing) {
        if (!existing.mobile && reg.mobile) existing.mobile = reg.mobile;
        if (reg.status === 'Approved') {
          existing.statusLabel = 'অনুমোদিত';
        } else if (existing.statusLabel === 'Active') {
          existing.statusLabel = reg.status === 'Pending' ? 'অপেক্ষমান' : 'বাতিল';
        }
      } else {
        map.set(lower, {
          username: reg.username.trim(),
          usernameLower: lower,
          mobile: reg.mobile,
          sourceLabel: 'রেজিস্ট্রেশন',
          statusLabel:
            reg.status === 'Approved'
              ? 'অনুমোদিত'
              : reg.status === 'Pending'
              ? 'অপেক্ষমান'
              : 'বাতিল',
          balance: 0,
          totalDeposited: 0,
          totalWithdrawn: 0,
          totalWagered: 0,
          totalWon: 0,
        });
      }
    }

    for (const ver of verifiedUsers) {
      const lower = (ver.usernameLower || ver.username).trim().toLowerCase();
      if (!lower) continue;
      const existing = map.get(lower);
      if (!existing) {
        map.set(lower, {
          username: ver.username.trim(),
          usernameLower: lower,
          sourceLabel: 'সার্ভার ভেরিফাইড',
          statusLabel: 'ভেরিফাইড',
          balance: 0,
          totalDeposited: 0,
          totalWithdrawn: 0,
          totalWagered: 0,
          totalWon: 0,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (b.balance !== a.balance) return b.balance - a.balance;
      return a.username.localeCompare(b.username);
    });
  }, [playerWallets, registrations, verifiedUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return unifiedUsers;
    return unifiedUsers.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.usernameLower.includes(q) ||
        (u.mobile && u.mobile.includes(q))
    );
  }, [unifiedUsers, searchTerm]);

  const selectedLower = selectedUsername.trim().toLowerCase();
  const matchedSelectedUser = useMemo(
    () => unifiedUsers.find((u) => u.usernameLower === selectedLower),
    [unifiedUsers, selectedLower]
  );

  const selectedCurrentBalance = matchedSelectedUser?.balance ?? 0;
  const parsedAmount = Math.round(Number(amountInput) * 100) / 100;
  const isValidAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const insufficientDebit =
    adjustType === 'debit' && isValidAmount && parsedAmount > selectedCurrentBalance;

  const projectedBalance = !isValidAmount
    ? selectedCurrentBalance
    : adjustType === 'credit'
    ? Math.round((selectedCurrentBalance + parsedAmount) * 100) / 100
    : Math.max(0, Math.round((selectedCurrentBalance - parsedAmount) * 100) / 100);

  // KPI Metrics
  const totalWalletBalance = useMemo(
    () => unifiedUsers.reduce((sum, u) => sum + u.balance, 0),
    [unifiedUsers]
  );
  const totalCredits = useMemo(
    () =>
      walletAdjustments
        .filter((a) => a.type === 'credit')
        .reduce((sum, a) => sum + a.amount, 0),
    [walletAdjustments]
  );
  const totalDebits = useMemo(
    () =>
      walletAdjustments
        .filter((a) => a.type === 'debit')
        .reduce((sum, a) => sum + a.amount, 0),
    [walletAdjustments]
  );

  const handleQuickAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetName = selectedUsername.trim();
    if (targetName.length < 2) {
      toast.error('অনুগ্রহ করে ইউজারনেম লিখুন বা তালিকা থেকে সিলেক্ট করুন');
      return;
    }
    if (!isValidAmount) {
      toast.error('সঠিক টাকার পরিমাণ দিন');
      return;
    }
    if (insufficientDebit) {
      toast.error('ইউজারের একাউন্টে পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await adjustUserBalance({
        username: targetName,
        type: adjustType,
        amount: parsedAmount,
        note: noteInput,
      });
      toast.success(
        adjustType === 'credit'
          ? `"${res.username}"-এ +৳${parsedAmount.toLocaleString()} যোগ হয়েছে! নতুন ব্যালেন্স: ৳${res.newBalance.toLocaleString()}`
          : `"${res.username}" থেকে -৳${parsedAmount.toLocaleString()} বিয়োগ হয়েছে! নতুন ব্যালেন্স: ৳${res.newBalance.toLocaleString()}`
      );
      setAmountInput('');
      setNoteInput('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ব্যালেন্স আপডেট ব্যর্থ হয়েছে';
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Header Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#14161f] border border-[#FFCC00]/25 rounded-xl p-4">
          <div className="text-[11px] text-gray-400 font-semibold">মোট ইউজার ব্যালেন্স</div>
          <div className="text-xl sm:text-2xl font-black font-mono tabular-nums text-[#FFCC00] mt-1">
            ৳{totalWalletBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-gray-400 mt-1">সব একাউন্ট মিলিয়ে</div>
        </div>

        <div className="bg-[#14161f] border border-white/10 rounded-xl p-4">
          <div className="text-[11px] text-gray-400 font-semibold">মোট ইউজার একাউন্ট</div>
          <div className="text-xl sm:text-2xl font-black font-mono tabular-nums text-white mt-1 flex items-center gap-2">
            <span>{unifiedUsers.length}</span>
            <Users size={18} className="text-purple-400" />
          </div>
          <div className="text-[11px] text-gray-400 mt-1">ওয়ালেট ও রেজিস্ট্রেশন</div>
        </div>

        <div className="bg-[#14161f] border border-emerald-500/20 rounded-xl p-4">
          <div className="text-[11px] text-gray-400 font-semibold">মোট অ্যাডমিন যোগ (+)</div>
          <div className="text-xl sm:text-2xl font-black font-mono tabular-nums text-emerald-400 mt-1">
            +৳{totalCredits.toLocaleString()}
          </div>
          <div className="text-[11px] text-gray-400 mt-1">ম্যানুয়াল ক্রেডিট হিস্ট্রি</div>
        </div>

        <div className="bg-[#14161f] border border-rose-500/20 rounded-xl p-4">
          <div className="text-[11px] text-gray-400 font-semibold">মোট অ্যাডমিন বিয়োগ (-)</div>
          <div className="text-xl sm:text-2xl font-black font-mono tabular-nums text-rose-400 mt-1">
            -৳{totalDebits.toLocaleString()}
          </div>
          <div className="text-[11px] text-gray-400 mt-1">ম্যানুয়াল ডেবিট হিস্ট্রি</div>
        </div>
      </div>

      {/* Quick Direct Balance Adjustment Form */}
      <div className="bg-[#14161f] border border-[#FFCC00]/30 rounded-2xl p-4 sm:p-5 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FFCC00]/15 border border-[#FFCC00]/30 flex items-center justify-center text-[#FFCC00]">
              <Wallet size={18} />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-white">
                সরাসরি ইউজার একাউন্টে টাকা যোগ বা বিয়োগ করুন
              </h2>
              <p className="text-xs text-gray-400">
                যেকোনো ইউজারনেম সিলেক্ট করে অথবা লিখে তাৎক্ষণিকভাবে ব্যালেন্স বাড়ান বা কমান
              </p>
            </div>
          </div>

          {selectedUsername.trim().length >= 2 && (
            <div className="bg-[#0f1118] border border-white/10 rounded-xl px-3.5 py-2 flex items-center gap-3">
              <div>
                <div className="text-[10px] text-gray-400">বর্তমান ব্যালেন্স</div>
                <div className="text-sm font-black font-mono tabular-nums text-white">
                  ৳{selectedCurrentBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>
              {isValidAmount && (
                <>
                  <ArrowRight size={14} className="text-gray-500" />
                  <div>
                    <div className="text-[10px] text-gray-400">নতুন ব্যালেন্স</div>
                    <div
                      className={`text-sm font-black font-mono tabular-nums ${
                        insufficientDebit
                          ? 'text-rose-400'
                          : adjustType === 'credit'
                          ? 'text-emerald-400'
                          : 'text-amber-300'
                      }`}
                    >
                      ৳{projectedBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <form onSubmit={handleQuickAdjustSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
          {/* Username Input with Datalist */}
          <div className="md:col-span-4 space-y-1.5">
            <label className="block text-xs font-bold text-gray-300">
              ইউজারনেম (লিখুন বা বাছাই করুন)
            </label>
            <input
              type="text"
              list="admin-wallet-users-list"
              value={selectedUsername}
              onChange={(e) => setSelectedUsername(e.target.value)}
              placeholder="ইউজারনেম লিখুন..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#0f1118] text-sm text-white placeholder:text-gray-500 focus:outline-none focus:ring-1 focus:ring-[#FFCC00]"
            />
            <datalist id="admin-wallet-users-list">
              {unifiedUsers.map((u) => (
                <option key={u.usernameLower} value={u.username}>
                  {u.username} — ৳{u.balance.toFixed(2)}
                </option>
              ))}
            </datalist>
          </div>

          {/* Credit / Debit Toggle */}
          <div className="md:col-span-3 space-y-1.5">
            <label className="block text-xs font-bold text-gray-300">অপারেশনের ধরন</label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setAdjustType('credit')}
                className={`py-2.5 px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1 border transition cursor-pointer ${
                  adjustType === 'credit'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                    : 'bg-[#0f1118] border-white/10 text-gray-400 hover:text-white'
                }`}
              >
                <PlusCircle size={14} />
                যোগ (+)
              </button>
              <button
                type="button"
                onClick={() => setAdjustType('debit')}
                className={`py-2.5 px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1 border transition cursor-pointer ${
                  adjustType === 'debit'
                    ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                    : 'bg-[#0f1118] border-white/10 text-gray-400 hover:text-white'
                }`}
              >
                <MinusCircle size={14} />
                বিয়োগ (-)
              </button>
            </div>
          </div>

          {/* Amount Input */}
          <div className="md:col-span-2 space-y-1.5">
            <label className="block text-xs font-bold text-gray-300">টাকা (৳)</label>
            <input
              type="number"
              step="0.01"
              min="1"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="500"
              className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#0f1118] text-sm font-mono font-bold text-white placeholder:text-gray-500 focus:outline-none focus:ring-1 focus:ring-[#FFCC00]"
            />
          </div>

          {/* Note + Submit */}
          <div className="md:col-span-3 flex gap-2">
            <div className="flex-1 space-y-1.5">
              <label className="block text-xs font-bold text-gray-300">নোট (ঐচ্ছিক)</label>
              <input
                type="text"
                maxLength={200}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="বোনাস / সমন্বয়"
                className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#0f1118] text-xs text-white placeholder:text-gray-500 focus:outline-none focus:ring-1 focus:ring-[#FFCC00]"
              />
            </div>
            <button
              type="submit"
              disabled={isSubmitting || insufficientDebit}
              className={`self-end h-[42px] px-4 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 shrink-0 transition cursor-pointer disabled:opacity-50 ${
                adjustType === 'credit'
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-black'
                  : 'bg-rose-500 hover:bg-rose-400 text-white'
              }`}
            >
              {isSubmitting ? <Loader2 size={15} className="animate-spin" /> : 'কনফার্ম'}
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-gray-400 mr-1">দ্রুত পরিমাণ:</span>
            {QUICK_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setAmountInput(String(amt))}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-mono font-bold text-gray-200 cursor-pointer"
              >
                ৳{amt.toLocaleString()}
              </button>
            ))}
          </div>

          {insufficientDebit && (
            <div className="flex items-center gap-1.5 text-xs text-rose-400 font-semibold">
              <AlertCircle size={14} />
              <span>বিয়োগের পরিমাণ বর্তমান ব্যালেন্স (৳{selectedCurrentBalance.toFixed(2)})-এর বেশি!</span>
            </div>
          )}
        </div>
      </div>

      {/* User Directory Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
          <input
            type="text"
            placeholder="ইউজারনেম বা মোবাইল নম্বর দিয়ে ইউজার খুঁজুন..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-white/10 bg-[#14161f] text-xs sm:text-sm text-white placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-[#FFCC00]"
          />
        </div>
        <div className="text-xs text-gray-400 px-2">
          মোট <strong className="text-white">{filteredUsers.length}</strong> জন ইউজার
        </div>
      </div>

      {/* Desktop User Wallets Table */}
      <div className="hidden lg:block bg-[#14161f] border border-white/10 rounded-xl overflow-hidden shadow-md">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
            <thead className="bg-[#0f1118] border-b border-white/10 text-xs text-gray-300 font-bold">
              <tr>
                <th className="py-3.5 px-4">ইউজারনেম</th>
                <th className="py-3.5 px-4">মোবাইল / স্ট্যাটাস</th>
                <th className="py-3.5 px-4">বর্তমান ব্যালেন্স</th>
                <th className="py-3.5 px-4">মোট ডিপোজিট</th>
                <th className="py-3.5 px-4">মোট বাজি / জয়</th>
                <th className="py-3.5 px-4 text-right">ব্যালেন্স অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-gray-400 text-sm">
                    কোনো ইউজার পাওয়া যায়নি
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => (
                  <tr key={u.usernameLower} className="hover:bg-white/[0.03] transition-colors">
                    <td className="py-3 px-4 font-bold text-white whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span>{u.username}</span>
                        {u.balance > 0 && (
                          <ShieldCheck size={14} className="text-emerald-400 shrink-0" />
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="text-gray-200 font-mono text-xs">
                        {u.mobile || '—'}
                      </div>
                      <div className="text-[11px] text-gray-400">{u.statusLabel}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-black font-mono tabular-nums text-base text-[#FFCC00]">
                        ৳{u.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-emerald-400 font-bold whitespace-nowrap">
                      ৳{u.totalDeposited.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-gray-300 whitespace-nowrap">
                      <span>Bet ৳{u.totalWagered.toLocaleString()}</span>
                      <span className="mx-1.5 text-white/25">·</span>
                      <span className="text-sky-300">Won ৳{u.totalWon.toLocaleString()}</span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setModalTarget({ username: u.username, type: 'credit' })}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                        >
                          <PlusCircle size={13} />
                          যোগ (+)
                        </button>
                        <button
                          type="button"
                          onClick={() => setModalTarget({ username: u.username, type: 'debit' })}
                          className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                        >
                          <MinusCircle size={13} />
                          বিয়োগ (-)
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile User Wallet Cards */}
      <div className="lg:hidden space-y-2.5">
        {filteredUsers.length === 0 ? (
          <div className="bg-[#14161f] border border-white/10 rounded-xl text-center py-8 text-gray-400 text-sm">
            কোনো ইউজার পাওয়া যায়নি
          </div>
        ) : (
          filteredUsers.map((u) => (
            <div
              key={u.usernameLower}
              className="bg-[#14161f] border border-white/10 rounded-xl p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-black text-sm text-white">{u.username}</div>
                  <div className="text-[11px] text-gray-400">
                    {u.mobile ? `${u.mobile} · ` : ''}
                    {u.statusLabel}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-gray-400">ব্যালেন্স</div>
                  <div className="font-black font-mono tabular-nums text-base text-[#FFCC00]">
                    ৳{u.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setModalTarget({ username: u.username, type: 'credit' })}
                  className="py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <PlusCircle size={14} />
                  টাকা যোগ (+)
                </button>
                <button
                  type="button"
                  onClick={() => setModalTarget({ username: u.username, type: 'debit' })}
                  className="py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MinusCircle size={14} />
                  টাকা বিয়োগ (-)
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Audit Log: Wallet Adjustment History */}
      <div className="bg-[#14161f] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
          <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
            <History size={16} className="text-[#FFCC00]" />
            অ্যাডমিন ব্যালেন্স যোগ / বিয়োগ হিস্ট্রি ({walletAdjustments.length})
          </h3>
          <span className="text-[11px] text-gray-400">সর্বশেষ ১৫০টি লেনদেন</span>
        </div>

        {walletAdjustments.length === 0 ? (
          <p className="text-xs text-gray-400 text-center py-6">
            এখনও কোনো ম্যানুয়াল ব্যালেন্স পরিবর্তন করা হয়নি।
          </p>
        ) : (
          <div className="divide-y divide-white/10 max-h-80 overflow-y-auto">
            {walletAdjustments.map((adj) => (
              <div
                key={adj.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      adj.type === 'credit'
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                    }`}
                  >
                    {adj.type === 'credit' ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-white">{adj.username}</span>
                      <span className="font-mono text-[10px] text-[#FFCC00] bg-yellow-500/10 px-1.5 py-0.5 rounded">
                        {adj.id}
                      </span>
                      {adj.note && (
                        <span className="text-gray-300 truncate max-w-[240px]">· {adj.note}</span>
                      )}
                    </div>
                    <div className="text-[11px] text-gray-400 font-mono tabular-nums mt-0.5">
                      আগে: ৳{adj.previousBalance.toFixed(2)} → পরে: ৳{adj.newBalance.toFixed(2)}
                      <span className="mx-1.5">·</span>
                      <span className="font-sans">
                        {new Date(adj.createdAt).toLocaleString('bn-BD', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                </div>

                <div
                  className={`font-black font-mono tabular-nums text-sm ${
                    adj.type === 'credit' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {adj.type === 'credit' ? '+' : '-'}৳{adj.amount.toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <BalanceAdjustModal
        isOpen={Boolean(modalTarget)}
        onClose={() => setModalTarget(null)}
        username={modalTarget?.username || ''}
        initialType={modalTarget?.type || 'credit'}
      />
    </div>
  );
}
