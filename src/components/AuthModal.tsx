import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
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

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setErrorMessage(null);
      setSuccessMessage(null);
      setSubmitting(false);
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

    const result = await signUp(email, password, fullName, classLevel, department);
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
      className="fixed inset-0 z-[60] bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="animate-modal-in bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden my-auto">
        {/* Brand Navy Header */}
        <div className="bg-[#123D83] text-white px-6 py-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#19A66A] flex items-center justify-center text-white shadow-sm shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <h2
                  id="auth-modal-title"
                  className="text-lg font-extrabold tracking-tight leading-tight"
                >
                  NaijaPass <span className="text-[#19A66A]">Student Account</span>
                </h2>
                <p className="text-xs text-slate-200 mt-0.5">
                  Save your profile, subjects &amp; exam progress across devices
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              aria-label="Close authentication modal"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Segmented Tabs */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-white/10">
            <button
              type="button"
              onClick={() => handleTabSwitch('login')}
              className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-all ${
                activeTab === 'login'
                  ? 'bg-white text-[#123D83] shadow-xs'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => handleTabSwitch('signup')}
              className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-all ${
                activeTab === 'signup'
                  ? 'bg-[#19A66A] text-white shadow-xs'
                  : 'text-slate-200 hover:text-white'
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
          {!isSupabaseConfigured && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Guest Mode Active:</strong> Cloud authentication keys
                are not connected yet. You can continue using all CBT, Study
                Assistant, and Mistake Bank features locally.
              </p>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs font-semibold text-rose-800"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="p-3.5 rounded-2xl bg-emerald-50 border border-[#19A66A]/40 flex items-start gap-2.5 text-xs font-semibold text-emerald-900"
            >
              <CheckCircle2 className="w-4 h-4 text-[#19A66A] shrink-0 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}

          {activeTab === 'signup' && (
            <div className="space-y-1.5">
              <label
                htmlFor="auth-full-name"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500"
              >
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-full-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Amina Yusuf"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-brand-bg border border-slate-200 focus:border-[#19A66A] focus:bg-white text-sm font-semibold text-brand-navy outline-none transition-colors"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor={`auth-email-${activeTab}`}
              className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-brand-bg border border-slate-200 focus:border-[#19A66A] focus:bg-white text-sm font-semibold text-brand-navy outline-none transition-colors"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={`auth-password-${activeTab}`}
              className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-brand-bg border border-slate-200 focus:border-[#19A66A] focus:bg-white text-sm font-semibold text-brand-navy outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-brand-navy"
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
                  className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500"
                >
                  Class Level
                </label>
                <select
                  id="auth-class-level"
                  value={classLevel}
                  onChange={(e) =>
                    handleClassChange(e.target.value as ClassLevelId)
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-bg border border-slate-200 focus:border-[#19A66A] focus:bg-white text-xs font-extrabold text-brand-navy outline-none"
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
                  className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500"
                >
                  Department
                </label>
                <select
                  id="auth-department"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-bg border border-slate-200 focus:border-[#19A66A] focus:bg-white text-xs font-extrabold text-brand-navy outline-none"
                >
                  {DEPARTMENT_OPTIONS.map((dept) => (
                    <option key={dept.value} value={dept.value}>
                      {dept.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !isSupabaseConfigured}
            className="w-full py-3 px-5 rounded-xl bg-[#19A66A] hover:bg-[#148A58] disabled:opacity-55 text-white text-sm font-extrabold shadow-sm transition-colors flex items-center justify-center gap-2"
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

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() =>
                handleTabSwitch(activeTab === 'login' ? 'signup' : 'login')
              }
              className="font-bold text-[#123D83] hover:underline"
            >
              {activeTab === 'login'
                ? 'New here? Create free account'
                : 'Already have an account? Log in'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="font-bold text-slate-500 hover:text-brand-navy"
            >
              Continue as Guest
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
