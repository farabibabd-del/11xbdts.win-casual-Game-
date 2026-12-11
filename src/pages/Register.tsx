import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Gamepad2,
  Key,
  Lock,
  LogIn,
  User,
  UserPlus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { COUNTRIES, Country } from '../data/countries';
import { CountryCodeSelect } from '../components/CountryCodeSelect';
import { BrandLogo } from '../components/brand/BrandLogo';
import { DEFAULT_MANAGED_GAMES } from '../data/featuredGames';

export default function Register() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedGameId = searchParams.get('game') || '';
  const { addRegistration, verifyReferralCodeOnServer, games } = useAppContext();

  const requestedGame = useMemo(() => {
    if (!requestedGameId) return null;
    return (
      games.find((g) => g.id === requestedGameId) ||
      DEFAULT_MANAGED_GAMES.find((g) => g.id === requestedGameId) ||
      null
    );
  }, [games, requestedGameId]);

  const [formData, setFormData] = useState({
    username: '',
    password: '',
    confirmPassword: '',
    mobile: '',
    referralCode: '',
  });

  const [selectedCountry, setSelectedCountry] = useState<Country>(COUNTRIES[0]);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [usernameError, setUsernameError] = useState('');
  const [mobileError, setMobileError] = useState('');
  const [referralError, setReferralError] = useState('');
  const [registeredUsername, setRegisteredUsername] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    if (name === 'username' && usernameError) {
      setUsernameError('');
    }
    if (name === 'referralCode' && referralError) {
      setReferralError('');
    }
    if (name === 'mobile') {
      const hasInvalidChar = /[^0-9]/.test(value);
      const digitsOnly = value.replace(/[^0-9]/g, '');
      if (hasInvalidChar) {
        setMobileError('ফোন নম্বরের ঘরে শুধু সংখ্যা (0-9) দিন — অক্ষর বা চিহ্ন দেওয়া যাবে না');
      } else if (mobileError) {
        setMobileError('');
      }
      setFormData({
        ...formData,
        mobile: digitsOnly,
      });
      return;
    }
    setFormData({
      ...formData,
      [name]: value,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsernameError('');
    setMobileError('');
    setReferralError('');

    const cleanUserInput = formData.username.trim();
    if (!cleanUserInput) {
      const msg = 'অনুগ্রহ করে ইউজারনেম লিখুন';
      setUsernameError(msg);
      toast.error(msg);
      return;
    }
    if (cleanUserInput.length < 3 || cleanUserInput.length > 50 || !/^[a-zA-Z0-9_.\-]+$/.test(cleanUserInput)) {
      const msg = 'ইউজারনেম কমপক্ষে ৩ অক্ষরের হতে হবে (শুধু ইংরেজি অক্ষর, সংখ্যা, _, ., -)';
      setUsernameError(msg);
      toast.error(msg);
      return;
    }
    if (!formData.password) {
      toast.error('অনুগ্রহ করে পাসওয়ার্ড দিন');
      return;
    }
    if (formData.password.length < 6) {
      toast.error('পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      toast.error('পাসওয়ার্ড দুটি মিলছে না!');
      return;
    }

    const rawMobile = formData.mobile.trim();
    if (!rawMobile) {
      const msg = 'অনুগ্রহ করে মোবাইল নম্বর লিখুন';
      setMobileError(msg);
      toast.error(msg);
      return;
    }
    if (!/^[0-9]+$/.test(rawMobile)) {
      const msg = 'ফোন নম্বরের ঘরে শুধু সংখ্যা (0-9) ব্যবহার করুন — অক্ষর বা অন্য কিছু দিলে সাইন আপ হবে না';
      setMobileError(msg);
      toast.error(msg);
      return;
    }
    if (rawMobile.length < 7 || rawMobile.length > 15) {
      const msg = 'সঠিক ফোন নম্বর দিন (কমপক্ষে ৭ থেকে ১৫ সংখ্যার হতে হবে)';
      setMobileError(msg);
      toast.error(msg);
      return;
    }

    if (!formData.referralCode.trim()) {
      const msg = 'অনুগ্রহ করে রেফারেল কোড (Referral Code) লিখুন';
      setReferralError(msg);
      toast.error(msg);
      return;
    }

    setIsSubmitting(true);

    try {
      const refCheck = await verifyReferralCodeOnServer(formData.referralCode);
      if (!refCheck.valid) {
        const msg =
          refCheck.reason === 'inactive'
            ? 'এই রেফারেল কোডটি বর্তমানে বন্ধ রয়েছে। অনুগ্রহ করে সক্রিয় রেফারেল কোড দিন।'
            : refCheck.reason === 'error'
            ? 'রেফারেল কোড যাচাই করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'অবৈধ রেফারেল কোড! অনুগ্রহ করে অ্যাডমিনের দেওয়া সঠিক রেফারেল কোড ব্যবহার করুন।';
        setReferralError(msg);
        toast.error(msg);
        setIsSubmitting(false);
        return;
      }

      const formattedMobile = `${selectedCountry.dialCode} ${rawMobile}`;

      const regPayload = {
        username: cleanUserInput,
        password: formData.password,
        mobile: formattedMobile,
        referralCode: refCheck.canonicalCode || formData.referralCode.trim(),
      };

      await addRegistration(regPayload);
      toast.success('সাইন আপ সফল হয়েছে! এখন লগইন করুন।');
      setRegisteredUsername(cleanUserInput);

      setFormData({
        username: '',
        password: '',
        confirmPassword: '',
        mobile: '',
        referralCode: '',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('DUPLICATE_USERNAME')) {
        const cleanMsg = 'এই ইউজারনেমটি ইতিমধ্যেই ব্যবহৃত হচ্ছে — অন্য একটি ইউজারনেম দিন';
        setUsernameError(cleanMsg);
        toast.error(cleanMsg);
      } else {
        console.error(err);
        toast.error('রেজিস্ট্রেশন জমা দিতে সমস্যা হয়েছে, অনুগ্রহ করে আবার চেষ্টা করুন');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const loginHref = requestedGameId
    ? `/login?game=${encodeURIComponent(requestedGameId)}`
    : '/login';

  return (
    <div className="flex-1 bg-[radial-gradient(circle_at_top,#2a210c_0%,#111319_55%,#07080c_100%)] py-8 sm:py-12 px-4 flex items-center justify-center pb-24 md:pb-12">
      <div
        id="registration-form"
        className="w-full max-w-md bg-[#141720] border border-[#FFCC00]/35 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-5 scroll-mt-6"
      >
        {/* Header matching Login page */}
        <div className="text-center space-y-2">
          <div className="flex justify-center mb-2">
            <BrandLogo className="h-10 w-auto" />
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-white">প্লেয়ার সাইন আপ</h1>
          <p className="text-xs sm:text-sm text-gray-400">
            নতুন একাউন্ট তৈরি করে সরাসরি পছন্দের গেম খেলুন
          </p>
        </div>

        {registeredUsername ? (
          <div className="py-4 text-center space-y-5 animate-in fade-in-0 zoom-in-95 duration-200">
            <div className="flex justify-center">
              <div className="w-16 h-16 rounded-full bg-emerald-500/15 border-2 border-emerald-400 flex items-center justify-center shadow-[0_0_25px_rgba(16,185,129,0.4)]">
                <CheckCircle2 className="w-9 h-9 text-emerald-400" />
              </div>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-lg sm:text-xl font-black text-white">
                সাইন আপ সফল হয়েছে!
              </h2>
              <p className="text-xs sm:text-sm text-gray-300 leading-relaxed">
                স্বাগতম <strong className="text-[#FFCC00]">{registeredUsername}</strong>! আপনার একাউন্ট তৈরি হয়ে গেছে। এখন নিচের বাটন থেকে লগইন করুন।
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate(loginHref)}
              className="w-full py-3.5 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 hover:brightness-105 text-black font-black text-sm sm:text-base shadow-lg transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn size={18} />
              <span>লগইন করুন (Login Now)</span>
            </button>

            <button
              type="button"
              onClick={() => setRegisteredUsername(null)}
              className="text-xs text-gray-400 hover:text-white underline cursor-pointer"
            >
              আরেকটি একাউন্ট তৈরি করুন
            </button>
          </div>
        ) : (
          <>
            {requestedGameId && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-semibold flex items-center gap-2.5">
                <Gamepad2 size={17} className="text-[#FFCC00] shrink-0" />
                <span>
                  <strong>{requestedGame?.nameEn || requestedGameId}</strong> খেলতে অনুগ্রহ করে সাইন আপ করুন।
                  একাউন্ট তৈরি হওয়ার সাথে সাথেই লগইন করে খেলতে পারবেন।
                </span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* Username */}
              <div>
                <label className="block text-xs font-bold text-gray-300 mb-1.5">
                  ইউজারনেম (Username)
                </label>
                <div className="relative">
                  <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    name="username"
                    required
                    placeholder="Username (a-z, 0-9, _, ., -)"
                    value={formData.username}
                    onChange={handleChange}
                    className={`w-full pl-10 pr-4 py-3 rounded-xl bg-[#0b0d13] border text-white text-sm font-semibold placeholder:text-gray-500 focus:outline-none transition-all ${
                      usernameError
                        ? 'border-red-500/70 focus:border-red-400'
                        : 'border-white/15 focus:border-[#FFCC00]'
                    }`}
                  />
                </div>
                {usernameError && (
                  <div className="mt-2 p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-semibold flex items-start gap-2">
                    <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-400" />
                    <span>{usernameError}</span>
                  </div>
                )}
              </div>

              {/* Password */}
              <div>
                <label className="block text-xs font-bold text-gray-300 mb-1.5">
                  পাসওয়ার্ড (Password)
                </label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    required
                    placeholder="Password"
                    value={formData.password}
                    onChange={handleChange}
                    className="w-full pl-10 pr-11 py-3 rounded-xl bg-[#0b0d13] border border-white/15 text-white text-sm font-semibold placeholder:text-gray-500 focus:outline-none focus:border-[#FFCC00]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <Eye size={17} /> : <EyeOff size={17} />}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label className="block text-xs font-bold text-gray-300 mb-1.5">
                  পাসওয়ার্ড নিশ্চিত করুন (Confirm Password)
                </label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    name="confirmPassword"
                    required
                    placeholder="Confirm password"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    className="w-full pl-10 pr-11 py-3 rounded-xl bg-[#0b0d13] border border-white/15 text-white text-sm font-semibold placeholder:text-gray-500 focus:outline-none focus:border-[#FFCC00]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white cursor-pointer"
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirmPassword ? <Eye size={17} /> : <EyeOff size={17} />}
                  </button>
                </div>
              </div>

              {/* Phone Number with International Country Code Picker */}
              <div>
                <label className="block text-xs font-bold text-gray-300 mb-1.5">
                  মোবাইল নম্বর (Phone Number)
                </label>
                <div
                  className={`relative flex bg-[#0b0d13] rounded-xl border transition-all ${
                    mobileError
                      ? 'border-red-500/70 focus-within:border-red-400'
                      : 'border-white/15 focus-within:border-[#FFCC00]'
                  }`}
                >
                  <CountryCodeSelect
                    selectedCountry={selectedCountry}
                    onSelectCountry={setSelectedCountry}
                    dark
                  />
                  <input
                    type="tel"
                    name="mobile"
                    inputMode="numeric"
                    pattern="[0-9]{7,15}"
                    maxLength={15}
                    required
                    placeholder={selectedCountry.dialCode === '+880' ? 'Enter Phone Number (e.g. 017...)' : 'Enter Phone Number'}
                    value={formData.mobile}
                    onChange={handleChange}
                    className="flex-1 px-3.5 py-3 bg-transparent text-white text-sm font-semibold placeholder:text-gray-500 focus:outline-none rounded-r-xl"
                  />
                </div>
                {mobileError && (
                  <div className="mt-2 p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-semibold flex items-start gap-2">
                    <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-400" />
                    <span>{mobileError}</span>
                  </div>
                )}
              </div>

              {/* Referral Code */}
              <div>
                <label className="block text-xs font-bold text-gray-300 mb-1.5">
                  রেফারেল কোড (Referral Code)
                </label>
                <div className="relative">
                  <Key size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    name="referralCode"
                    required
                    placeholder="Referral Code"
                    value={formData.referralCode}
                    onChange={handleChange}
                    className={`w-full pl-10 pr-4 py-3 rounded-xl bg-[#0b0d13] border text-white text-sm font-semibold placeholder:text-gray-500 focus:outline-none transition-all ${
                      referralError
                        ? 'border-red-500/70 focus:border-red-400'
                        : 'border-white/15 focus:border-[#FFCC00]'
                    }`}
                  />
                </div>
                {referralError && (
                  <div className="mt-2 p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-semibold flex items-start gap-2">
                    <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-400" />
                    <span>{referralError}</span>
                  </div>
                )}
              </div>

              {/* Submit Button matching Login CTA */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 rounded-xl bg-gradient-to-b from-[#FFCC00] to-amber-500 hover:brightness-105 text-black font-black text-sm sm:text-base shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <UserPlus size={18} />
                <span>{isSubmitting ? 'সাইন আপ হচ্ছে...' : 'Sign Up'}</span>
              </button>
            </form>

            {/* Bottom Footer matching Login page */}
            <div className="pt-4 border-t border-white/10 text-center">
              <p className="text-xs text-gray-400">
                Already have an account?{' '}
                <Link
                  to={loginHref}
                  className="text-[#FFCC00] font-bold hover:underline"
                >
                  Login
                </Link>
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
