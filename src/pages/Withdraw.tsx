import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  MessageCircle,
  ShieldCheck,
  AlertCircle,
  Loader2,
  KeyRound,
  Eye,
  EyeOff,
  RefreshCw,
  UserPlus,
  User,
  Wallet,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { useAppContext } from '../context/AppContext';
import bannerImg from '../assets/images/withdraw_banner_1789668490734.jpg.jpeg';

export default function Withdraw() {
  const navigate = useNavigate();
  const {
    addWithdrawal,
    getWhatsAppUrlForWithdrawal,
    paymentSettings,
    verifyWithdrawCredentialsOnServer,
    supportWhatsAppUrl,
    currentPlayer,
    playerWallet,
  } = useAppContext();

  // Step 0: Server Username + Password Verification Gate
  const [verifyUsernameInput, setVerifyUsernameInput] = useState(currentPlayer?.username || '');
  const [verifyPasswordInput, setVerifyPasswordInput] = useState('');
  const [showVerifyPassword, setShowVerifyPassword] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isPasswordVerified, setIsPasswordVerified] = useState(false);
  const [verifiedAccountName, setVerifiedAccountName] = useState<string | null>(null);
  const [verifiedReferralCode, setVerifiedReferralCode] = useState<string>('');
  const [verifiedBalance, setVerifiedBalance] = useState<number>(0);
  const [verifyError, setVerifyError] = useState<{
    type: 'not_found' | 'wrong_password' | 'rejected' | 'empty' | 'error';
  } | null>(null);

  const [formData, setFormData] = useState({
    username: '',
    amount: '',
    paymentMethod: 'bKash',
    receivingNumber: '',
  });
  
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [newRequestId, setNewRequestId] = useState('');
  const [lastWdData, setLastWdData] = useState<any>(null);

  useEffect(() => {
    if (currentPlayer?.username && !verifyUsernameInput && !isPasswordVerified) {
      setVerifyUsernameInput(currentPlayer.username);
    }
  }, [currentPlayer?.username, verifyUsernameInput, isPasswordVerified]);

  const activeWithdrawBalance =
    verifiedAccountName &&
    currentPlayer?.usernameLower === verifiedAccountName.trim().toLowerCase() &&
    playerWallet
      ? Math.round(Number(playerWallet.balance || 0) * 100) / 100
      : verifiedBalance;

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = verifyUsernameInput.trim();
    if (cleanUser.length < 2 || verifyPasswordInput.length < 2) {
      setVerifyError({ type: 'empty' });
      toast.error('অনুগ্রহ করে আপনার ইউজারনেম এবং পাসওয়ার্ড লিখুন');
      return;
    }

    setIsVerifying(true);
    setVerifyError(null);

    try {
      const res = await verifyWithdrawCredentialsOnServer(cleanUser, verifyPasswordInput);
      if (res.verified && res.matchedUsername) {
        setIsPasswordVerified(true);
        setVerifiedAccountName(res.matchedUsername);
        setVerifiedReferralCode(res.referralCode || '');
        setVerifiedBalance(Number(res.balance || 0));
        setFormData((prev) => ({ ...prev, username: res.matchedUsername! }));
        toast.success(`ভেরিফাই সফল! স্বাগতম ${res.matchedUsername}`);
      } else {
        setIsPasswordVerified(false);
        setVerifiedAccountName(null);
        setVerifiedReferralCode('');
        setVerifiedBalance(0);
        const reason = res.reason || 'not_found';
        setVerifyError({ type: reason });
        toast.error(
          reason === 'wrong_password'
            ? 'পাসওয়ার্ড সঠিক নয়! অনুগ্রহ করে আবার চেষ্টা করুন'
            : reason === 'rejected'
            ? 'দুঃখিত! এই একাউন্টটি বাতিল করা হয়েছে'
            : 'দুঃখিত! এই ইউজারনেমটি সার্ভারে পাওয়া যায়নি'
        );
      }
    } catch {
      setVerifyError({ type: 'error' });
      toast.error('সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResetVerification = () => {
    setIsPasswordVerified(false);
    setVerifiedAccountName(null);
    setVerifiedReferralCode('');
    setVerifiedBalance(0);
    setVerifyPasswordInput('');
    setVerifyError(null);
    setFormData((prev) => ({ ...prev, username: '' }));
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!isPasswordVerified || !verifiedAccountName) newErrors.username = 'Account verification is required';
    const amt = Number(formData.amount);
    if (!formData.amount || isNaN(amt) || amt <= 0) {
      newErrors.amount = 'সঠিক উত্তোলনের পরিমাণ লিখুন';
    } else if (amt > activeWithdrawBalance) {
      newErrors.amount = `পর্যাপ্ত ব্যালেন্স নেই! আপনার উত্তোলনযোগ্য ব্যালেন্স: ৳${activeWithdrawBalance.toLocaleString()}`;
    }
    if (!formData.paymentMethod) newErrors.paymentMethod = 'Payment method is required';
    if (!formData.receivingNumber.trim()) newErrors.receivingNumber = 'টাকা গ্রহণের নম্বর লিখুন';
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPasswordVerified || !verifiedAccountName) {
      toast.error('প্রথমে ইউজারনেম ও পাসওয়ার্ড ভেরিফাই করুন');
      return;
    }
    if (!validate()) {
      toast.error('অনুগ্রহ করে ফর্মের তথ্য যাচাই করুন');
      return;
    }

    setIsSubmitting(true);
    
    try {
      const amt = Math.round(Number(formData.amount) * 100) / 100;
      const wdPayload = {
        username: verifiedAccountName,
        gamingId: 'N/A',
        ...(verifiedReferralCode ? { referralCode: verifiedReferralCode } : {}),
        paymentMethod: formData.paymentMethod,
        amount: amt,
        receivingNumber: formData.receivingNumber.trim(),
        note: ''
      };

      const id = await addWithdrawal(wdPayload);
      setVerifiedBalance((prev) => Math.max(0, Math.round((prev - amt) * 100) / 100));
      setNewRequestId(id);
      setLastWdData({ ...wdPayload, id, status: 'Pending', date: new Date().toISOString() });
      setIsSubmitting(false);
      setSuccessModalOpen(true);
      toast.success('উইথড্র রিকোয়েস্ট সফলভাবে জমা হয়েছে');
    } catch (err) {
      console.error(err);
      setIsSubmitting(false);
      const msg = err instanceof Error ? err.message : 'উইথড্র রিকোয়েস্ট জমা দিতে সমস্যা হয়েছে';
      toast.error(msg);
    }
  };

  const activeBanner = paymentSettings?.withdrawBannerUrl || bannerImg;
  const pageTitle = paymentSettings?.withdrawPageTitle || "Submit Withdrawal Request";
  const instructionsText = paymentSettings?.withdrawInstructions || "আপনার গেইমিং অ্যাকাউন্ট থেকে টাকা উত্তোলনের জন্য নিচের ফর্মটি সঠিক তথ্য দিয়ে পূরণ করে সাবমিট করুন।";

  return (
    <div className="flex-1 bg-white flex flex-col pb-8 md:pb-12">
      
      {/* Header Banner - Clean Image Only */}
      <div className="w-full relative">
        <img 
          src={activeBanner} 
          alt="Withdrawal Banner" 
          className="w-full h-auto max-h-[140px] sm:max-h-[220px] md:max-h-[350px] object-cover object-top border-b-2 border-[#1A1A1A]" 
          referrerPolicy="no-referrer"
        />
      </div>

      <div className="container mx-auto max-w-3xl px-3 md:px-4 py-4 md:py-8 relative z-10 -mt-2 md:-mt-4">

        {/* STAGE 1: Username + Password Verification Gate */}
        {!isPasswordVerified ? (
          <Card className="border border-slate-200 shadow-xl bg-white rounded-xl md:rounded-2xl overflow-hidden">
            <CardContent className="p-5 md:p-8">
              <div className="flex items-center gap-3 mb-4 pb-4 border-b border-gray-100">
                <div className="w-11 h-11 rounded-xl bg-[#1f2c37]/10 text-[#1f2c37] flex items-center justify-center shrink-0 border border-[#1f2c37]/25">
                  <ShieldCheck size={24} />
                </div>
                <div>
                  <h2 className="text-base md:text-xl font-black text-[#2E2727]">
                    একাউন্ট যাচাই করুন
                  </h2>
                  <p className="text-xs md:text-sm text-gray-500 mt-0.5">
                    নিরাপদ উইথড্রয়ালের জন্য আপনার গেমিং ইউজারনেম ও পাসওয়ার্ড দিয়ে ভেরিফাই করুন।
                  </p>
                </div>
              </div>

              <form onSubmit={handleVerifySubmit} className="space-y-4">
                <div>
                  <label className="block text-xs md:text-sm font-bold text-gray-700 mb-1.5">
                    আপনার গেমিং ইউজারনেম (Username) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <User size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={verifyUsernameInput}
                      onChange={(e) => {
                        setVerifyUsernameInput(e.target.value);
                        if (verifyError) setVerifyError(null);
                      }}
                      placeholder="আপনার ইউজারনেম লিখুন"
                      className="w-full pl-10 pr-4 py-3 md:py-3.5 rounded-xl border-2 border-gray-200 bg-gray-50 text-sm md:text-base font-bold text-gray-900 placeholder:font-normal placeholder:text-gray-400 focus:outline-none focus:border-[#1f2c37] focus:bg-white transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs md:text-sm font-bold text-gray-700 mb-1.5">
                    আপনার একাউন্টের পাসওয়ার্ড (Account Password) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showVerifyPassword ? 'text' : 'password'}
                      value={verifyPasswordInput}
                      onChange={(e) => {
                        setVerifyPasswordInput(e.target.value);
                        if (verifyError) setVerifyError(null);
                      }}
                      placeholder="আপনার পাসওয়ার্ড লিখুন"
                      className="w-full pl-4 pr-11 py-3 md:py-3.5 rounded-xl border-2 border-gray-200 bg-gray-50 text-sm md:text-base font-bold text-gray-900 placeholder:font-normal placeholder:text-gray-400 focus:outline-none focus:border-[#1f2c37] focus:bg-white transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowVerifyPassword((prev) => !prev)}
                      aria-label={showVerifyPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-500 hover:text-gray-900 transition-colors cursor-pointer"
                    >
                      {showVerifyPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                    </button>
                  </div>
                </div>

                {verifyError && (
                  <div className="rounded-xl p-3.5 md:p-4 text-xs md:text-sm space-y-2.5 border bg-red-50 border-red-200 text-red-700">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle size={18} className="shrink-0 mt-0.5 text-red-600" />
                      <div>
                        {verifyError.type === 'empty' ? (
                          <p className="font-bold">অনুগ্রহ করে সঠিক ইউজারনেম এবং পাসওয়ার্ড লিখুন।</p>
                        ) : verifyError.type === 'wrong_password' ? (
                          <p className="font-bold">পাসওয়ার্ডটি সঠিক নয়! অনুগ্রহ করে সঠিক পাসওয়ার্ড দিয়ে আবার চেষ্টা করুন।</p>
                        ) : verifyError.type === 'rejected' ? (
                          <p className="font-bold">
                            দুঃখিত! এই একাউন্টটি এডমিন কর্তৃক বাতিল করা হয়েছে। অনুগ্রহ করে সাপোর্টে যোগাযোগ করুন।
                          </p>
                        ) : verifyError.type === 'error' ? (
                          <p className="font-bold">সার্ভারের সাথে সংযোগ করা যাচ্ছে না। অনুগ্রহ করে ইন্টারনেট সংযোগ চেক করে আবার চেষ্টা করুন।</p>
                        ) : (
                          <>
                            <p className="font-bold">
                              দুঃখিত! এই ইউজারনেমটি আমাদের সার্ভারে পাওয়া যায়নি।
                            </p>
                            <p className="text-red-600/90 text-xs mt-1">
                              সঠিক ইউজারনেম দিন অথবা নতুন একাউন্ট তৈরি করুন।
                            </p>
                          </>
                        )}
                      </div>
                    </div>

                    {verifyError.type === 'not_found' && (
                      <div className="flex flex-wrap gap-2 pt-1 pl-6">
                        <Link
                          to="/register"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFCC00] hover:bg-[#eab308] text-black text-xs font-bold shadow-sm transition"
                        >
                          <UserPlus size={14} />
                          নতুন একাউন্ট খুলুন
                        </Link>
                        <a
                          href={supportWhatsAppUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
                        >
                          <MessageCircle size={14} />
                          এডমিন সাপোর্ট
                        </a>
                      </div>
                    )}
                  </div>
                )}

                <Button
                  type="submit"
                  size="lg"
                  fullWidth
                  disabled={isVerifying}
                  className="!bg-[#FFCC00] hover:!bg-[#eab308] !text-black font-black tracking-wide text-sm md:text-base py-3 md:py-3.5 rounded-xl border-none shadow-md hover:shadow-lg flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
                >
                  {isVerifying ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      সার্ভারে যাচাই করা হচ্ছে...
                    </>
                  ) : (
                    <>
                      <KeyRound size={18} />
                      ভেরিফাই করুন (Verify)
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : (
          /* STAGE 2: Verified -> Show Verified Header + Live Balance + Withdrawal Form */
          <>
            {/* Verified Account Badge Bar */}
            <div className="mb-3 md:mb-5 bg-emerald-950/90 border border-emerald-500/40 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-lg">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                  <CheckCircle2 size={18} />
                </div>
                <div>
                  <p className="text-[11px] text-emerald-300 font-medium leading-tight">
                    সার্ভার ভেরিফিকেশন সম্পন্ন হয়েছে
                  </p>
                  <p className="text-sm md:text-base font-black text-white">
                    ইউজারনেম: <span className="text-[#FFCC00]">{verifiedAccountName}</span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="px-3 py-1.5 rounded-lg bg-black/40 border border-emerald-400/30 flex items-center gap-1.5">
                  <Wallet size={14} className="text-[#FFCC00]" />
                  <span className="text-xs text-gray-300">ব্যালেন্স:</span>
                  <span className="text-sm font-black font-mono text-[#FFCC00] tabular-nums">
                    ৳{activeWithdrawBalance.toLocaleString()}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleResetVerification}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-200 hover:text-white bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                >
                  <RefreshCw size={12} />
                  পরিবর্তন
                </button>
              </div>
            </div>

            <Card className="border border-slate-200 shadow-md md:shadow-xl bg-white rounded-xl md:rounded-2xl">
              <CardContent className="p-3.5 md:p-8">
                <h2 className="text-sm md:text-lg font-bold mb-3 md:mb-6 flex items-center gap-2 text-[#2E2727]">
                  <span className="bg-[#2E2727] text-white h-5 w-5 md:h-6 md:w-6 rounded-full flex items-center justify-center text-[11px] md:text-xs">1</span>
                  {pageTitle}
                </h2>

                {instructionsText && (
                  <div className="mb-4 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 md:p-3 text-[11px] md:text-sm text-emerald-900 leading-relaxed whitespace-pre-line">
                    <strong>নির্দেশনা:</strong> {instructionsText}
                  </div>
                )}
                
                <form onSubmit={handleSubmit} className="space-y-3 md:space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-6">
                    <div>
                      <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5 flex items-center justify-between">
                        <span>Gaming Username *</span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          <CheckCircle2 size={11} /> Verified
                        </span>
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={verifiedAccountName || formData.username}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-300 bg-emerald-50/60 text-sm md:text-base font-bold text-gray-900 cursor-not-allowed focus:outline-none"
                      />
                    </div>
                    <Input
                      label={`Withdrawal Amount * (উত্তোলনযোগ্য: ৳${activeWithdrawBalance.toLocaleString()})`}
                      type="number"
                      placeholder="e.g. 500"
                      value={formData.amount}
                      onChange={(e) => {
                        setFormData({ ...formData, amount: e.target.value });
                        if (errors.amount) setErrors({ ...errors, amount: '' });
                      }}
                      error={errors.amount}
                    />
                    <Select
                      label="Receive Method *"
                      value={formData.paymentMethod}
                      onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                      error={errors.paymentMethod}
                    >
                      <option value="bKash">bKash (বিকাশ)</option>
                      <option value="Nagad">Nagad (নগদ)</option>
                      <option value="Rocket">Rocket (রকেট)</option>
                      <option value="Upay">Upay (উপায়)</option>
                      <option value="Bank Deposit">Bank Deposit (ব্যাংক একাউন্ট)</option>
                    </Select>
                    <Input
                      label="Receiving Number *"
                      placeholder="যে নম্বরে টাকা নিতে চান"
                      value={formData.receivingNumber}
                      onChange={(e) => {
                        setFormData({ ...formData, receivingNumber: e.target.value });
                        if (errors.receivingNumber) setErrors({ ...errors, receivingNumber: '' });
                      }}
                      error={errors.receivingNumber}
                    />
                  </div>
                  
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-2.5 md:p-3 text-[11px] md:text-sm text-yellow-800 leading-relaxed">
                    <strong>গুরুত্বপূর্ণ:</strong> উইথড্র রিকোয়েস্ট সাবমিট করলে আপনার ওয়ালেট থেকে সমপরিমাণ টাকা হোল্ড করা হবে। রিকোয়েস্ট বাতিল হলে টাকা স্বয়ংক্রিয়ভাবে ওয়ালেটে ফেরত আসবে।
                  </div>
                  
                  <Button type="submit" size="lg" fullWidth disabled={isSubmitting || activeWithdrawBalance <= 0} className="!bg-[#FFCC00] hover:!bg-[#eab308] !text-black font-black tracking-wider text-sm md:text-lg py-2.5 md:py-4 rounded-lg md:rounded-xl mt-2 md:mt-4 border-none shadow-lg hover:shadow-xl h-auto transition-all active:scale-[0.99] disabled:opacity-50">
                    {isSubmitting ? 'SUBMITTING...' : activeWithdrawBalance <= 0 ? 'পর্যাপ্ত ব্যালেন্স নেই (৳0)' : 'SUBMIT WITHDRAWAL REQUEST'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <Modal 
        isOpen={successModalOpen} 
        onClose={() => {
          setSuccessModalOpen(false);
          navigate('/status', { state: { requestId: newRequestId } });
        }}
        title="উইথড্র রিকোয়েস্ট গৃহীত হয়েছে"
      >
        <div className="text-center py-4">
          <div className="h-14 w-14 bg-emerald-500/15 text-emerald-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 size={32} />
          </div>
          <h3 className="text-lg md:text-xl font-bold mb-1.5 text-gray-900">রিকোয়েস্ট জমা সম্পন্ন!</h3>
          <p className="text-text-secondary text-xs md:text-sm mb-4">
            আপনার উইথড্র রিকোয়েস্ট Firebase ডাটাবেজে সংরক্ষিত হয়েছে এবং পর্যালোচনার জন্য পাঠানো হয়েছে।
          </p>
          
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3.5 mb-6">
            <p className="text-xs text-text-secondary mb-0.5">ট্র্যাকিং রিকোয়েস্ট আইডি</p>
            <p className="text-xl md:text-2xl font-bold tracking-widest text-brand-primary">{newRequestId}</p>
          </div>

          <div className="space-y-3">
            {lastWdData && (
              <a
                href={getWhatsAppUrlForWithdrawal(lastWdData)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-[#25D366] hover:bg-[#20ba59] text-white font-bold py-3 px-4 rounded-lg flex items-center justify-center gap-2 text-sm md:text-base transition-colors shadow-sm"
              >
                <MessageCircle size={20} />
                WhatsApp-এ তথ্য পাঠান
              </a>
            )}

            <Button 
              fullWidth 
              onClick={() => {
                setSuccessModalOpen(false);
                navigate('/status', { state: { requestId: newRequestId } });
              }}
            >
              স্ট্যাটাস চেক করুন
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
