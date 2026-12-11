import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { KeyRound, Eye, EyeOff, CheckCircle2, ShieldCheck, Loader2, ArrowRight } from 'lucide-react';
import {
  getAdminAuthMeta,
  verifyAdminCredentials,
  updateAdminCredentials,
} from '../../services/adminAuthService';

export const AdminCredentialsCard: React.FC = () => {
  const [currentUsername, setCurrentUsername] = useState('admin');
  const [isDefaultCreds, setIsDefaultCreds] = useState(true);

  const [step, setStep] = useState<'verify' | 'reset'>('verify');
  const [prevUsername, setPrevUsername] = useState('');
  const [prevPassword, setPrevPassword] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPrevPass, setShowPrevPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    void getAdminAuthMeta().then((meta) => {
      setCurrentUsername(meta.username);
      setIsDefaultCreds(meta.isDefault);
    });
  }, []);

  const handleVerifyPrevious = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!prevUsername.trim() || !prevPassword) {
      setErrorMsg('আগের ইউজারনেম ও পাসওয়ার্ড দিন।');
      return;
    }

    setIsBusy(true);
    try {
      const res = await verifyAdminCredentials(prevUsername, prevPassword);
      if (!res.valid) {
        const msg =
          res.reason === 'error'
            ? 'সার্ভারের সাথে সংযোগ সমস্যা হয়েছে। আবার চেষ্টা করুন।'
            : 'আগের ইউজারনেম বা পাসওয়ার্ড সঠিক নয়!';
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      setNewUsername(res.canonicalUsername || prevUsername.trim());
      setStep('reset');
      toast.success('আগের তথ্য যাচাই সফল হয়েছে! এখন নতুন তথ্য সেভ করুন।');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (newUsername.trim().length < 2) {
      setErrorMsg('নতুন ইউজারনেম কমপক্ষে ২ অক্ষরের হতে হবে।');
      return;
    }
    if (newPassword.length < 4) {
      setErrorMsg('নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('নতুন পাসওয়ার্ড দুটি মিলছে না।');
      return;
    }

    setIsBusy(true);
    try {
      const saved = await updateAdminCredentials({
        previousUsername: prevUsername,
        previousPassword: prevPassword,
        newUsername,
        newPassword,
      });
      setCurrentUsername(saved.username);
      setIsDefaultCreds(false);
      setPrevUsername('');
      setPrevPassword('');
      setNewUsername('');
      setNewPassword('');
      setConfirmPassword('');
      setStep('verify');
      toast.success('নতুন অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড সফলভাবে সেভ হয়েছে!');
    } catch (err: any) {
      const msg = err?.message || 'সেভ করতে সমস্যা হয়েছে।';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="bg-[#14161f] border border-amber-500/30 rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-3">
        <div>
          <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-[#FFCC00] flex items-center justify-center border border-amber-500/30">
              <KeyRound size={16} />
            </div>
            অ্যাডমিন লগইন ও পাসওয়ার্ড পরিবর্তন (Admin Security)
          </h3>
          <p className="text-xs text-gray-400 mt-1">
            বর্তমান ইউজারনেম:{' '}
            <span className="font-mono font-bold text-[#FFCC00]">{currentUsername}</span>
            {isDefaultCreds && (
              <span className="ml-2 text-[11px] bg-amber-500/15 text-amber-300 px-2 py-0.5 rounded-full border border-amber-500/30">
                ডিফল্ট পাসওয়ার্ড চালু আছে
              </span>
            )}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-xs rounded-xl px-3.5 py-2.5">
          {errorMsg}
        </div>
      )}

      {step === 'verify' ? (
        <form onSubmit={handleVerifyPrevious} className="space-y-3">
          <p className="text-xs text-gray-300">
            নতুন ইউজারনেম ও পাসওয়ার্ড সেট করতে প্রথমে আপনার <strong>আগের ইউজারনেম এবং পাসওয়ার্ড</strong> সঠিকভাবে দিয়ে যাচাই করুন:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1">
                আগের ইউজারনেম (Previous Username)
              </label>
              <input
                type="text"
                value={prevUsername}
                onChange={(e) => setPrevUsername(e.target.value)}
                placeholder="আগের ইউজারনেম লিখুন"
                className="w-full px-3.5 py-2.5 rounded-xl border border-white/10 bg-[#0b0d13] text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#FFCC00]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1">
                আগের পাসওয়ার্ড (Previous Password)
              </label>
              <div className="relative">
                <input
                  type={showPrevPass ? 'text' : 'password'}
                  value={prevPassword}
                  onChange={(e) => setPrevPassword(e.target.value)}
                  placeholder="আগের পাসওয়ার্ড লিখুন"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-white/10 bg-[#0b0d13] text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#FFCC00]"
                />
                <button
                  type="button"
                  onClick={() => setShowPrevPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                >
                  {showPrevPass ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isBusy}
              className="px-4 py-2.5 rounded-xl bg-[#FFCC00] hover:bg-yellow-400 text-black text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isBusy ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
              যাচাই করে এগিয়ে যান
              <ArrowRight size={14} />
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSaveNew} className="space-y-3">
          <div className="flex items-center justify-between bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3.5 py-2 text-xs text-emerald-300">
            <span className="flex items-center gap-1.5 font-semibold">
              <CheckCircle2 size={14} />
              আগের ইউজারনেম ও পাসওয়ার্ড যাচাই হয়েছে — এখন নতুন তথ্য দিন
            </span>
            <button
              type="button"
              onClick={() => {
                setStep('verify');
                setErrorMsg('');
              }}
              className="text-gray-300 hover:text-white underline text-[11px]"
            >
              বাতিল
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1">
                নতুন ইউজারনেম (New Username)
              </label>
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="নতুন ইউজারনেম"
                className="w-full px-3.5 py-2.5 rounded-xl border border-white/10 bg-[#0b0d13] text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#FFCC00]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1">
                নতুন পাসওয়ার্ড (New Password)
              </label>
              <div className="relative">
                <input
                  type={showNewPass ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="নতুন পাসওয়ার্ড"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-white/10 bg-[#0b0d13] text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#FFCC00]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                >
                  {showNewPass ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1">
                পাসওয়ার্ড নিশ্চিত করুন
              </label>
              <input
                type={showNewPass ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="পুনরায় নতুন পাসওয়ার্ড"
                className="w-full px-3.5 py-2.5 rounded-xl border border-white/10 bg-[#0b0d13] text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#FFCC00]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setStep('verify');
                setErrorMsg('');
              }}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-bold cursor-pointer"
            >
              পিছনে যান
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isBusy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              নতুন ইউজারনেম ও পাসওয়ার্ড সেভ করুন
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
