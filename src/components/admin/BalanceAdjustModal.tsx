import React, { useEffect, useMemo, useState } from 'react';
import { Wallet, PlusCircle, MinusCircle, X, Loader2, ArrowRight, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAppContext } from '../../context/AppContext';

interface BalanceAdjustModalProps {
  isOpen: boolean;
  onClose: () => void;
  username: string;
  initialType?: 'credit' | 'debit';
}

const PRESET_AMOUNTS = [100, 500, 1000, 5000, 10000];

export const BalanceAdjustModal: React.FC<BalanceAdjustModalProps> = ({
  isOpen,
  onClose,
  username,
  initialType = 'credit',
}) => {
  const { playerWallets, adjustUserBalance } = useAppContext();

  const [type, setType] = useState<'credit' | 'debit'>(initialType);
  const [amountInput, setAmountInput] = useState('');
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setType(initialType);
      setAmountInput('');
      setNote('');
    }
  }, [isOpen, initialType, username]);

  const currentBalance = useMemo(() => {
    const lower = username.trim().toLowerCase();
    const w = playerWallets.find((item) => item.usernameLower === lower);
    return Number(w?.balance || 0);
  }, [playerWallets, username]);

  if (!isOpen) return null;

  const parsedAmount = Math.round(Number(amountInput) * 100) / 100;
  const isValidAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const insufficientForDebit = type === 'debit' && isValidAmount && parsedAmount > currentBalance;

  const projectedBalance = !isValidAmount
    ? currentBalance
    : type === 'credit'
    ? Math.round((currentBalance + parsedAmount) * 100) / 100
    : Math.max(0, Math.round((currentBalance - parsedAmount) * 100) / 100);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAmount) {
      toast.error('সঠিক টাকার পরিমাণ দিন');
      return;
    }
    if (insufficientForDebit) {
      toast.error('ইউজারের একাউন্টে পর্যাপ্ত ব্যালেন্স নেই');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await adjustUserBalance({
        username,
        type,
        amount: parsedAmount,
        note,
      });
      toast.success(
        type === 'credit'
          ? `"${res.username}"-এর একাউন্টে +৳${parsedAmount.toLocaleString()} যোগ হয়েছে (নতুন ব্যালেন্স: ৳${res.newBalance.toLocaleString()})`
          : `"${res.username}"-এর একাউন্ট থেকে -৳${parsedAmount.toLocaleString()} বিয়োগ হয়েছে (নতুন ব্যালেন্স: ৳${res.newBalance.toLocaleString()})`
      );
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ব্যালেন্স পরিবর্তন করতে সমস্যা হয়েছে';
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-[#14161f] border border-[#FFCC00]/30 p-5 shadow-2xl text-white space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FFCC00]/15 text-[#FFCC00] flex items-center justify-center shrink-0 border border-[#FFCC00]/30">
              <Wallet size={18} />
            </div>
            <div>
              <h4 className="text-sm sm:text-base font-black text-white">
                ইউজার ব্যালেন্স যোগ / বিয়োগ
              </h4>
              <p className="text-[11px] text-gray-400">
                ইউজার: <strong className="text-[#FFCC00]">{username}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="text-gray-400 hover:text-white p-1 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Live Balance Summary */}
        <div className="bg-[#0f1118] border border-white/10 rounded-xl p-3 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] text-gray-400">বর্তমান ব্যালেন্স</div>
            <div className="text-base sm:text-lg font-black font-mono tabular-nums text-white">
              ৳{currentBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          {isValidAmount && (
            <>
              <ArrowRight size={16} className="text-gray-500 shrink-0" />
              <div className="text-right">
                <div className="text-[11px] text-gray-400">পরিবর্তনের পর</div>
                <div
                  className={`text-base sm:text-lg font-black font-mono tabular-nums ${
                    insufficientForDebit
                      ? 'text-red-400'
                      : type === 'credit'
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Action Type Toggle */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setType('credit')}
              className={`py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 border transition cursor-pointer ${
                type === 'credit'
                  ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 shadow-sm'
                  : 'bg-[#0f1118] border-white/10 text-gray-400 hover:text-white'
              }`}
            >
              <PlusCircle size={15} />
              টাকা যোগ (+)
            </button>
            <button
              type="button"
              onClick={() => setType('debit')}
              className={`py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 border transition cursor-pointer ${
                type === 'debit'
                  ? 'bg-rose-500/20 border-rose-500 text-rose-300 shadow-sm'
                  : 'bg-[#0f1118] border-white/10 text-gray-400 hover:text-white'
              }`}
            >
              <MinusCircle size={15} />
              টাকা বিয়োগ (-)
            </button>
          </div>

          {/* Amount Field + Preset Chips */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-gray-300">
              টাকার পরিমাণ (BDT)
            </label>
            <input
              type="number"
              step="0.01"
              min="1"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="পরিমাণ লিখুন (যেমন: 500)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#0f1118] text-sm font-mono font-bold text-white placeholder:text-gray-500 focus:outline-none focus:ring-1 focus:ring-[#FFCC00]"
              autoFocus
            />
            <div className="flex flex-wrap gap-1.5">
              {PRESET_AMOUNTS.map((amt) => (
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
          </div>

          {insufficientForDebit && (
            <div className="flex items-center gap-2 rounded-xl bg-rose-500/15 border border-rose-500/35 px-3 py-2 text-xs text-rose-300">
              <AlertCircle size={15} className="shrink-0" />
              <span>বিয়োগের পরিমাণ বর্তমান ব্যালেন্স (৳{currentBalance.toFixed(2)}) এর চেয়ে বেশি হতে পারবে না।</span>
            </div>
          )}

          {/* Optional Note */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-gray-300">
              কারণ / নোট (ঐচ্ছিক)
            </label>
            <input
              type="text"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={type === 'credit' ? 'যেমন: বোনাস / ম্যানুয়াল ডিপোজিট' : 'যেমন: ভুল এন্ট্রি / ম্যানুয়াল সমন্বয়'}
              className="w-full px-3.5 py-2 rounded-xl border border-white/15 bg-[#0f1118] text-xs text-white placeholder:text-gray-500 focus:outline-none focus:ring-1 focus:ring-[#FFCC00]"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-gray-200 text-xs font-bold transition cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !isValidAmount || insufficientForDebit}
              className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                type === 'credit'
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-black'
                  : 'bg-rose-500 hover:bg-rose-400 text-white'
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  প্রসেস হচ্ছে...
                </>
              ) : type === 'credit' ? (
                <>
                  <PlusCircle size={14} />
                  ৳{isValidAmount ? parsedAmount.toLocaleString() : '0'} যোগ করুন
                </>
              ) : (
                <>
                  <MinusCircle size={14} />
                  ৳{isValidAmount ? parsedAmount.toLocaleString() : '0'} বিয়োগ করুন
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
