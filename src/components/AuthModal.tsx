import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Gift,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CLASS_LEVEL_METADATA } from '../data/curriculumData';
import {
  getPendingReferralCode,
  PENDING_REF_UPDATED_EVENT,
} from '../services/referralService';
import type { ClassLevelId } from '../types';

export type AuthModalTab = 'login' | 'signup';

interface AuthModalProps {
  isOpen: boolean;
  initialTab?: AuthModalTab;
  onClose: () => void;
  onAuthSuccess?: () => void;
}

const DEPARTMENT_OPTIONS = [
  { value: 'Sciences', label: 'Sciences' },
  { value: 'Arts', label: 'Arts' },
  { value: 'Commercial', label: 'Commercial' },
  { value: 'Junior Secondary', label: 'Junior Secondary' },
] as const;

export default function AuthModal({
  isOpen,
  initialTab = 'login',
  onClose,
  onAuthSuccess,
}: AuthModalProps) {
  const { signIn, signUp, isSupabaseConfigured } = useAuth();

  const [activeTab, setActiveTab] = useState<AuthModalTab>(initialTab);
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

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setErrorMessage(null);
      setSuccessMessage(null);
      setSubmitting(false);
      const pending = getPendingReferralCode();
      setPendingRefCode(pending);
      setReferralCodeInput(pending || '');
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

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

  const handleTabSwitch = (nextTab: AuthModalTab) => {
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

      setSuccessMessage('Welcome back! Syncing your NaijaPass profile...');
      window.setTimeout(() => {
        onAuthSuccess?.();
        onClose();
      }, 450);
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
        'Account created! Please check your email inbox and click the confirmation link before logging in.'
      );
      setPassword('');
      return;
    }

    setSuccessMessage(
      'Free student account created! Your profile is now synced to the cloud.'
    );
    window.setTimeout(() => {
      onAuthSuccess?.();
      onClose();
    }, 550);
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="liquid-glass-elevated animate-modal-in rounded-3xl max-w-md w-full overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-zinc-50 dark:bg-[#121216] border-b border-zinc-200 dark:border-white/10 px-6 py-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 dark:bg-emerald-500 flex items-center justify-center text-white dark:text-[#02130C] shadow-emerald-glow shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <h2
                  id="auth-modal-title"
                  className="text-lg font-extrabold tracking-tight leading-tight text-zinc-950 dark:text-white"
                >
                  NaijaPass <span className="text-emerald-600 dark:text-emerald-400">Student Account</span>
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Save your profile, subjects &amp; exam progress across devices
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              aria-label="Close authentication modal"
              className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Segmented Tabs */}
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

        {/* Form Body — keyed by activeTab so browser password managers distinguish login vs signup */}
        <form
          key={`auth-form-${activeTab}`}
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
                <strong className="text-amber-950 dark:text-amber-200">Guest Mode Active:</strong>{' '}
                Cloud authentication keys are not connected yet. You can
                continue using all CBT, Study Assistant, and Mistake Bank
                features locally.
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
                htmlFor="auth-full-name"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-full-name"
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
              htmlFor={`auth-email-${activeTab}`}
              className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                key={`auth-email-${activeTab}`}
                id={`auth-email-${activeTab}`}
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
              htmlFor={`auth-password-${activeTab}`}
              className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                key={`auth-password-${activeTab}`}
                id={`auth-password-${activeTab}`}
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
                  htmlFor="auth-class-level"
                  className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Class Level
                </label>
                <select
                  id="auth-class-level"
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
                  htmlFor="auth-department"
                  className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Department
                </label>
                <select
                  id="auth-department"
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
                  htmlFor="auth-referral-code"
                  className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Referral Code (Optional)
                </label>
                <div className="relative">
                  <Gift className="w-4 h-4 text-emerald-600 dark:text-emerald-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-referral-code"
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
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Have a friend&rsquo;s invite code? Enter it here when creating
                  your new account.
                </p>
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
                    ? 'Log In to NaijaPass'
                    : 'Create Free Account'}
                </span>
              </>
            )}
          </button>

          <div className="pt-3 border-t border-zinc-200 dark:border-white/10 flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() =>
                handleTabSwitch(activeTab === 'login' ? 'signup' : 'login')
              }
              className="font-bold text-emerald-700 dark:text-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-300 hover:underline transition-colors"
            >
              {activeTab === 'login'
                ? 'New here? Create free account'
                : 'Already have an account? Log in'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="font-bold text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors"
            >
              Continue as Guest
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
