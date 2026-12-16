import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Gift,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CLASS_LEVEL_METADATA } from '../data/curriculumData';
import {
  getPendingReferralCode,
  PENDING_REF_UPDATED_EVENT,
} from '../services/referralService';
import type { ClassLevelId } from '../types';
import SkeletonLoader from './SkeletonLoader';
import ThemeToggle from './ThemeToggle';

type AuthGateTab = 'signup' | 'login';

const DEPARTMENT_OPTIONS = [
  { value: 'Sciences', label: 'Sciences' },
  { value: 'Arts', label: 'Arts' },
  { value: 'Commercial', label: 'Commercial' },
  { value: 'Junior Secondary', label: 'Junior Secondary' },
] as const;

interface RequireAuthProps {
  children: React.ReactNode;
}

export default function RequireAuth({ children }: RequireAuthProps) {
  const { user, loading, signIn, signUp, isSupabaseConfigured } = useAuth();
  const location = useLocation();

  const initialTabFromRoute: AuthGateTab = (() => {
    const params = new URLSearchParams(location.search);
    if (params.get('auth') === 'login') return 'login';
    const state = location.state as { authTab?: string } | null;
    if (state?.authTab === 'login') return 'login';
    return 'signup';
  })();

  const [activeTab, setActiveTab] = useState<AuthGateTab>(initialTabFromRoute);
  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [classLevel, setClassLevel] = useState<ClassLevelId>('SS3');
  const [department, setDepartment] = useState<string>('Sciences');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [pendingRefCode, setPendingRefCode] = useState<string | null>(() =>
    getPendingReferralCode()
  );
  const [referralCodeInput, setReferralCodeInput] = useState<string>(
    () => getPendingReferralCode() || ''
  );

  useEffect(() => {
    const syncPendingRef = () => {
      const code = getPendingReferralCode();
      setPendingRefCode(code);
      if (code) {
        setReferralCodeInput((prev) => prev || code);
      }
    };
    syncPendingRef();
    window.addEventListener(PENDING_REF_UPDATED_EVENT, syncPendingRef);
    return () =>
      window.removeEventListener(PENDING_REF_UPDATED_EVENT, syncPendingRef);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen liquid-canvas flex items-center justify-center px-4">
        <SkeletonLoader
          type="card"
          count={3}
          message="Verifying your NaijaPass student session..."
        />
      </div>
    );
  }

  if (user) {
    return <>{children}</>;
  }

  const handleClassChange = (nextClass: ClassLevelId) => {
    setClassLevel(nextClass);
    const isJss =
      nextClass === 'JSS1' || nextClass === 'JSS2' || nextClass === 'JSS3';
    if (isJss) {
      setDepartment('Junior Secondary');
    } else if (department === 'Junior Secondary') {
      setDepartment('Sciences');
    }
  };

  const handleTabSwitch = (nextTab: AuthGateTab) => {
    setActiveTab(nextTab);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setErrorMessage(null);
    setSuccessMessage(null);
    setSubmitting(true);

    if (activeTab === 'login') {
      const result = await signIn(email, password);
      setSubmitting(false);

      if (result.error) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage('Welcome back! Opening your NaijaPass workspace...');
      return;
    }

    const result = await signUp(
      email,
      password,
      fullName,
      classLevel,
      department,
      referralCodeInput.trim() || undefined
    );
    setSubmitting(false);

    if (result.error) {
      setErrorMessage(result.error);
      return;
    }

    if (result.requiresEmailConfirmation) {
      setSuccessMessage(
        'Account created! Please check your email inbox and click the confirmation link, then log in below.'
      );
      setPassword('');
      setActiveTab('login');
      return;
    }

    setSuccessMessage(
      'Student account created! Taking you into your dashboard...'
    );
  };

  const isExamDestination =
    location.pathname.startsWith('/exam') ||
    location.pathname.startsWith('/dashboard/practice');

  return (
    <div className="min-h-screen liquid-canvas text-zinc-950 dark:text-white flex flex-col">
      {/* Compact Header */}
      <header className="px-4 sm:px-6 pt-4">
        <div className="max-w-5xl mx-auto liquid-glass-elevated rounded-2xl px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5 group shrink-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 dark:bg-emerald-500 flex items-center justify-center text-white dark:text-[#02130C] shadow-emerald-glow border border-emerald-400/40">
              <GraduationCap className="w-5 h-5" />
            </div>
            <span className="font-extrabold text-base sm:text-lg tracking-tight text-zinc-950 dark:text-white">
              NaijaPass <span className="text-emerald-600 dark:text-emerald-400">CBT</span>
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <ThemeToggle compact />
            <Link
              to="/"
              className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Home</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Strict Auth Gate Body */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="max-w-5xl w-full grid lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          {/* Left Column: Value Context */}
          <div className="lg:col-span-6 space-y-5 order-2 lg:order-1">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Student Account Required</span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-zinc-950 dark:text-white leading-tight">
              {isExamDestination
                ? 'Sign in to launch your CBT Exam Simulator.'
                : 'Sign in to open your NaijaPass Student Dashboard.'}
            </h1>

            <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Every practice test, Mistake Bank entry, UTME mock score, and AI Teacher breakdown is synced to your personal student account so you never lose your progress.
            </p>

            <div className="grid sm:grid-cols-2 gap-3 pt-1">
              <div className="liquid-glass rounded-2xl p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-extrabold text-xs">
                  <BookOpen className="w-4 h-4" />
                  <span>Free Student Starter</span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  15 real JAMB, WAEC &amp; NECO past questions every day with instant scoring.
                </p>
              </div>
              <div className="liquid-glass rounded-2xl p-4 space-y-1.5 border-amber-500/25">
                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-extrabold text-xs">
                  <Sparkles className="w-4 h-4" />
                  <span>Deep AI Teacher</span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  Upgrade anytime from ₦1,000/wk or invite a friend to earn +1 Hour Free Pro.
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Non-Dismissible Auth Card */}
          <div className="lg:col-span-6 order-1 lg:order-2">
            <div className="liquid-glass-elevated rounded-3xl overflow-hidden w-full max-w-md mx-auto">
              {/* Header & Tabs */}
              <div className="bg-zinc-50 dark:bg-[#121216] border-b border-zinc-200 dark:border-white/10 px-6 py-5 space-y-4">
                <div>
                  <h2 className="text-lg font-extrabold tracking-tight text-zinc-950 dark:text-white">
                    {activeTab === 'signup'
                      ? 'Create Your Free Student Account'
                      : 'Log In to NaijaPass CBT'}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Takes less than 30 seconds — no card required.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-zinc-200/70 dark:bg-[#09090B] border border-zinc-300/70 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => handleTabSwitch('login')}
                    className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-all ${
                      activeTab === 'login'
                        ? 'bg-white dark:bg-emerald-500/[0.16] text-zinc-950 dark:text-emerald-300 border border-zinc-300 dark:border-emerald-500/50 shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white border border-transparent'
                    }`}
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTabSwitch('signup')}
                    className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-all ${
                      activeTab === 'signup'
                        ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    Create Free Account
                  </button>
                </div>
              </div>

              <form
                key={`gate-form-${activeTab}`}
                onSubmit={handleSubmit}
                className="p-6 space-y-4"
              >
                {pendingRefCode && activeTab === 'signup' && (
                  <div
                    role="status"
                    className="px-3.5 py-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-500/40 flex items-center gap-2 text-xs font-extrabold text-emerald-800 dark:text-emerald-300"
                  >
                    <Gift className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>
                      Invited by a friend — Referral Code{' '}
                      <span className="font-mono tracking-wider text-emerald-950 dark:text-emerald-200">
                        {pendingRefCode}
                      </span>{' '}
                      applied!
                    </span>
                  </div>
                )}

                {!isSupabaseConfigured && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/12 border border-amber-300 dark:border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-100">
                    <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      <strong className="text-amber-950 dark:text-amber-200">
                        Account Service Unavailable:
                      </strong>{' '}
                      Authentication is not configured in this environment yet. Please contact support or check your connection.
                    </p>
                  </div>
                )}

                {errorMessage && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-500/12 border border-red-300 dark:border-red-500/35 flex items-start gap-2.5 text-xs font-semibold text-red-700 dark:text-red-300"
                  >
                    <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {successMessage && (
                  <div
                    role="status"
                    className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-500/12 border border-emerald-300 dark:border-emerald-500/35 flex items-start gap-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>{successMessage}</span>
                  </div>
                )}

                {activeTab === 'signup' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="gate-full-name"
                      className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                    >
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="gate-full-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g., Amina Yusuf"
                        className="liquid-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm font-semibold"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor={`gate-email-${activeTab}`}
                    className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      key={`gate-email-${activeTab}`}
                      id={`gate-email-${activeTab}`}
                      name="email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@example.com"
                      className="liquid-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm font-semibold"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`gate-password-${activeTab}`}
                    className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      key={`gate-password-${activeTab}`}
                      id={`gate-password-${activeTab}`}
                      name={activeTab === 'login' ? 'password' : 'new-password'}
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete={
                        activeTab === 'login' ? 'current-password' : 'new-password'
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        activeTab === 'signup'
                          ? 'At least 6 characters'
                          : 'Enter your password'
                      }
                      className="liquid-input w-full pl-10 pr-10 py-2.5 rounded-xl text-sm font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500 hover:text-zinc-950 dark:hover:text-white transition-colors"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {activeTab === 'signup' && (
                  <div className="grid sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="gate-class-level"
                        className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                      >
                        Class Level
                      </label>
                      <select
                        id="gate-class-level"
                        value={classLevel}
                        onChange={(e) =>
                          handleClassChange(e.target.value as ClassLevelId)
                        }
                        className="liquid-input w-full px-3.5 py-2.5 rounded-xl text-xs font-extrabold"
                      >
                        {CLASS_LEVEL_METADATA.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.label} ({cls.tier})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="gate-department"
                        className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                      >
                        Department
                      </label>
                      <select
                        id="gate-department"
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className="liquid-input w-full px-3.5 py-2.5 rounded-xl text-xs font-extrabold"
                      >
                        {DEPARTMENT_OPTIONS.map((dept) => (
                          <option key={dept.value} value={dept.value}>
                            {dept.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2 space-y-1.5">
                      <label
                        htmlFor="gate-referral-code"
                        className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                      >
                        Referral Code (Optional)
                      </label>
                      <div className="relative">
                        <Gift className="w-4 h-4 text-emerald-600 dark:text-emerald-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="gate-referral-code"
                          type="text"
                          maxLength={32}
                          value={referralCodeInput}
                          onChange={(e) =>
                            setReferralCodeInput(e.target.value.toUpperCase())
                          }
                          placeholder="e.g., NP-4A9F2C"
                          className="liquid-input w-full pl-10 pr-4 py-2.5 rounded-xl text-xs sm:text-sm font-mono font-bold tracking-wider uppercase"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || !isSupabaseConfigured}
                  className="liquid-btn-primary w-full py-3 px-5 rounded-xl disabled:opacity-55 text-sm font-extrabold flex items-center justify-center gap-2"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        {activeTab === 'login'
                          ? 'Signing In...'
                          : 'Creating Account...'}
                      </span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        {activeTab === 'login'
                          ? 'Log In & Continue'
                          : 'Create Free Account & Start'}
                      </span>
                    </>
                  )}
                </button>

                <div className="pt-3 border-t border-zinc-200 dark:border-white/10 text-center text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      handleTabSwitch(activeTab === 'login' ? 'signup' : 'login')
                    }
                    className="font-bold text-emerald-700 dark:text-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-300 hover:underline transition-colors"
                  >
                    {activeTab === 'login'
                      ? 'New to NaijaPass? Create a free student account'
                      : 'Already have an account? Log in instead'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
