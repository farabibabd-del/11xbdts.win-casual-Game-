import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  KeyRound,
  Eye,
  EyeOff,
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useAppContext } from '../../context/AppContext';
import { BrandLogo } from '../../components/brand/BrandLogo';
import {
  verifyAdminCredentials,
  updateAdminCredentials,
} from '../../services/adminAuthService';

export default function AdminLogin() {
  const navigate = useNavigate();
  const { loginAdmin, isAdmin } = useAppContext();

  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [forgotStep, setForgotStep] = useState<'verify' | 'reset'>('verify');

  // Login form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Forgot / Reset password state
  const [prevUsername, setPrevUsername] = useState('');
  const [prevPassword, setPrevPassword] = useState('');
  const [showPrevPass, setShowPrevPass] = useState(false);

  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isAdmin) {
      navigate('/admin/dashboard');
    }
  }, [isAdmin, navigate]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!username.trim() || !password) {
      setErrorMsg('অনুগ্রহ করে ইউজারনেম এবং পাসওয়ার্ড লিখুন');
      toast.error('Please fill in all fields');
      return;
    }

    setIsLoading(true);
    try {
      const result = await verifyAdminCredentials(username, password);
      if (!result.valid) {
        const msg =
          result.reason === 'error'
            ? 'ডাটাবেজের সাথে সংযোগ সমস্যা হয়েছে। আবার চেষ্টা করুন।'
            : 'ইউজারনেম বা পাসওয়ার্ড সঠিক নয়!';
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      loginAdmin();
      toast.success('সফলভাবে লগইন হয়েছে!');
      navigate('/admin/dashboard');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyPrevious = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!prevUsername.trim() || !prevPassword) {
      setErrorMsg('আগের ইউজারনেম এবং পাসওয়ার্ড দিন');
      return;
    }

    setIsLoading(true);
    try {
      const result = await verifyAdminCredentials(prevUsername, prevPassword);
      if (!result.valid) {
        const msg =
          result.reason === 'error'
            ? 'ডাটাবেজের সাথে সংযোগ সমস্যা হয়েছে। আবার চেষ্টা করুন।'
            : 'আগের ইউজারনেম বা পাসওয়ার্ড সঠিক নয়!';
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      setNewUsername(result.canonicalUsername || prevUsername.trim());
      setForgotStep('reset');
      toast.success('আগের ইউজারনেম ও পাসওয়ার্ড সঠিক হয়েছে! এখন নতুন তথ্য সেট করুন।');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (newUsername.trim().length < 2) {
      setErrorMsg('নতুন ইউজারনেম কমপক্ষে ২ অক্ষরের হতে হবে');
      return;
    }
    if (newPassword.length < 4) {
      setErrorMsg('নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('নতুন পাসওয়ার্ড দুটি মিলছে না');
      return;
    }

    setIsLoading(true);
    try {
      const saved = await updateAdminCredentials({
        previousUsername: prevUsername,
        previousPassword: prevPassword,
        newUsername,
        newPassword,
      });

      toast.success('নতুন ইউজারনেম ও পাসওয়ার্ড সফলভাবে সেভ হয়েছে!');
      setUsername(saved.username);
      setPassword('');
      setPrevUsername('');
      setPrevPassword('');
      setNewUsername('');
      setNewPassword('');
      setConfirmPassword('');
      setForgotStep('verify');
      setMode('login');
    } catch (err: any) {
      const msg = err?.message || 'সেভ করতে সমস্যা হয়েছে';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const openForgotMode = () => {
    setErrorMsg('');
    setPrevUsername(username.trim());
    setPrevPassword('');
    setNewUsername('');
    setNewPassword('');
    setConfirmPassword('');
    setForgotStep('verify');
    setMode('forgot');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-bg-base px-4 py-8">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="mx-auto inline-flex items-center justify-center bg-[#060709] border border-white/15 px-5 py-3 rounded-2xl shadow-md mb-4">
            <BrandLogo className="h-12 w-auto max-w-[220px]" />
          </div>
          <h1 className="text-2xl font-bold mb-2">
            {mode === 'login' ? 'Moderator Login' : 'Reset Admin Credentials'}
          </h1>
          <p className="text-text-secondary text-sm">
            {mode === 'login'
              ? 'Sign in to manage requests and settings.'
              : forgotStep === 'verify'
                ? 'আগের ইউজারনেম ও পাসওয়ার্ড সঠিকভাবে দিয়ে যাচাই করুন।'
                : 'এখন আপনার নতুন ইউজারনেম ও পাসওয়ার্ড সেভ করুন।'}
          </p>
        </div>

        <Card>
          <CardContent className="p-6 md:p-8">
            {errorMsg && (
              <div className="mb-4 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {errorMsg}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-5">
                <Input
                  label="Username / Email"
                  type="text"
                  placeholder="Enter admin username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                />

                <div className="w-full">
                  <label className="block text-xs md:text-sm font-medium text-text-secondary mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      className="flex h-10 md:h-12 w-full rounded-lg border border-border-subtle bg-white px-3 md:px-4 pr-10 py-1.5 md:py-2 text-xs md:text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:ring-2 focus:ring-brand-primary focus:border-transparent transition-all shadow-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <Button type="submit" fullWidth size="lg" disabled={isLoading}>
                  {isLoading ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 size={18} className="animate-spin" />
                      VERIFYING...
                    </span>
                  ) : (
                    'LOGIN TO DASHBOARD'
                  )}
                </Button>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={openForgotMode}
                    className="inline-flex items-center gap-1.5 text-xs md:text-sm font-semibold text-brand-primary hover:underline cursor-pointer"
                  >
                    <KeyRound size={14} />
                    Forgot Password? (ইউজারনেম / পাসওয়ার্ড পরিবর্তন)
                  </button>
                </div>
              </form>
            ) : forgotStep === 'verify' ? (
              <form onSubmit={handleVerifyPrevious} className="space-y-4">
                <Input
                  label="আগের ইউজারনেম (Previous Username)"
                  type="text"
                  placeholder="আগের ইউজারনেম লিখুন"
                  value={prevUsername}
                  onChange={(e) => setPrevUsername(e.target.value)}
                  autoComplete="username"
                />

                <div className="w-full">
                  <label className="block text-xs md:text-sm font-medium text-text-secondary mb-1">
                    আগের পাসওয়ার্ড (Previous Password)
                  </label>
                  <div className="relative">
                    <input
                      type={showPrevPass ? 'text' : 'password'}
                      placeholder="আগের পাসওয়ার্ড লিখুন"
                      value={prevPassword}
                      onChange={(e) => setPrevPassword(e.target.value)}
                      autoComplete="current-password"
                      className="flex h-10 md:h-12 w-full rounded-lg border border-border-subtle bg-white px-3 md:px-4 pr-10 py-1.5 md:py-2 text-xs md:text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:ring-2 focus:ring-brand-primary focus:border-transparent transition-all shadow-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPrevPass((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showPrevPass ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <Button type="submit" fullWidth size="lg" disabled={isLoading}>
                  {isLoading ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 size={18} className="animate-spin" />
                      যাচাই করা হচ্ছে...
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2">
                      <ShieldCheck size={18} />
                      যাচাই করে এগিয়ে যান
                      <ArrowRight size={16} />
                    </span>
                  )}
                </Button>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setMode('login');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-text-secondary hover:text-text-primary pt-1 cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  লগইন পেজে ফিরে যান
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetSave} className="space-y-4">
                <div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 size={15} className="shrink-0" />
                  আগের ইউজারনেম ও পাসওয়ার্ড যাচাই সম্পন্ন হয়েছে।
                </div>

                <Input
                  label="নতুন ইউজারনেম (New Username)"
                  type="text"
                  placeholder="নতুন ইউজারনেম লিখুন"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                />

                <div className="w-full">
                  <label className="block text-xs md:text-sm font-medium text-text-secondary mb-1">
                    নতুন পাসওয়ার্ড (New Password)
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPass ? 'text' : 'password'}
                      placeholder="কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="flex h-10 md:h-12 w-full rounded-lg border border-border-subtle bg-white px-3 md:px-4 pr-10 py-1.5 md:py-2 text-xs md:text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:ring-2 focus:ring-brand-primary focus:border-transparent transition-all shadow-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPass((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showNewPass ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <Input
                  label="নতুন পাসওয়ার্ড নিশ্চিত করুন (Confirm Password)"
                  type={showNewPass ? 'text' : 'password'}
                  placeholder="আবার নতুন পাসওয়ার্ড লিখুন"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />

                <Button type="submit" fullWidth size="lg" disabled={isLoading}>
                  {isLoading ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 size={18} className="animate-spin" />
                      সেভ করা হচ্ছে...
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2">
                      <CheckCircle2 size={18} />
                      নতুন ইউজারনেম ও পাসওয়ার্ড সেভ করুন
                    </span>
                  )}
                </Button>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setForgotStep('verify');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-text-secondary hover:text-text-primary pt-1 cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  পিছনে যান
                </button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
