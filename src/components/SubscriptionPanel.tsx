import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Crown,
  Loader2,
  Unlock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Zap,
  CalendarClock,
  CreditCard,
  LogIn,
} from 'lucide-react';
import BackButton from './BackButton';
import { getSupportContacts } from '../utils/supportConfig';
import type {
  ClassLevelId,
  StudentOnboardingProfile,
  SubscriptionTier,
} from '../types';

interface SubscriptionPanelProps {
  tier: SubscriptionTier;
  planName?: string | null;
  expiresAt?: string | null;
  isAdmin?: boolean;
  userId?: string | null;
  studentProfile: StudentOnboardingProfile;
  userEmail?: string | null;
  isSignedIn: boolean;
  onBackToDashboard: () => void;
  onOpenAuthModal?: (tab?: 'login' | 'signup') => void;
  onRefreshProfile?: () => Promise<unknown> | void;
}

interface PlanCardConfig {
  id: 'free' | 'pro_monthly' | 'utme_season';
  name: string;
  tagline: string;
  priceNaira: string;
  cadence: string;
  savingsNote?: string;
  badgeText?: string;
  accent: 'neutral' | 'emerald' | 'gold';
  features: string[];
  whatsappPlanLabel?: string;
}

const PLAN_CARDS: PlanCardConfig[] = [
  {
    id: 'free',
    name: 'Free Starter',
    tagline: 'For everyday revision & getting started',
    priceNaira: '₦0',
    cadence: '/ forever',
    accent: 'neutral',
    features: [
      'Daily Real Past Questions',
      'Basic Practice CBT',
      'Weekly & Monthly Compete Leaderboard',
      'Cloud Sync across devices',
    ],
  },
  {
    id: 'pro_monthly',
    name: 'NaijaPass Pro Monthly',
    tagline: 'For serious WAEC, NECO & JAMB candidates',
    priceNaira: '₦1,500',
    cadence: '/ month',
    badgeText: 'Most Popular',
    accent: 'emerald',
    features: [
      'Unlimited Real Past Questions (JAMB / WAEC / NECO)',
      'Unlimited 4-Subject UTME Mocks (/400)',
      'Unlimited Gemini AI Teacher Step-by-Step Explanations',
      'Deep Study Assistant (PDFs & Flashcards)',
      'Mistake Bank Auto-Remediation',
      'Priority WhatsApp Support',
    ],
    whatsappPlanLabel: 'NaijaPass Pro Monthly (₦1,500/month)',
  },
  {
    id: 'utme_season',
    name: 'UTME Season Pass',
    tagline: 'Full exam-season coverage — best savings',
    priceNaira: '₦3,500',
    cadence: '/ 3 months',
    savingsNote: 'Save ₦1,000 vs monthly',
    badgeText: 'Best Value',
    accent: 'gold',
    features: [
      'Everything in Pro for the full exam season (save ₦1,000)',
      'Unlimited 4-Subject UTME Mocks & AI Teacher',
      'Offline Low-Data Practice Packs',
      'Early Access to new exam tools',
      'Priority WhatsApp Activation & Support',
    ],
    whatsappPlanLabel: 'UTME Season Pass (₦3,500)',
  },
];

const FAQ_ITEMS: { id: string; question: string; answer: string }[] = [
  {
    id: 'free-now',
    question: 'Is NaijaPass free right now?',
    answer:
      'Yes — Founding Beta testers get full access free during beta, including 4-Subject UTME Mocks (/400), Unlimited Gemini AI Teacher explanations, Study Assistant, Mistake Bank, and Compete Leaderboards.',
  },
  {
    id: 'how-to-pay',
    question: 'How do I pay for NaijaPass Pro?',
    answer:
      'Pay instantly online with Paystack (Debit Card, Direct Bank Transfer, USSD, or OPay) for automatic Pro activation — or message our official WhatsApp support for quick manual transfer activation.',
  },
  {
    id: 'keep-history',
    question: 'Will I lose my exam history or Mistake Bank?',
    answer:
      'No — your exam scores, Mistake Bank questions, Topic Recovery progress, and Study Library stay permanently synced to your NaijaPass cloud account.',
  },
];

function formatExpiryDate(iso: string | null | undefined): string | null {
  if (!iso || !iso.trim()) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatPlanDisplayName(planId: string | null | undefined): string {
  if (planId === 'utme_season') return 'UTME Season Pass (90 Days)';
  if (planId === 'pro_monthly') return 'NaijaPass Pro Monthly (30 Days)';
  return planId || 'NaijaPass Pro';
}

export default function SubscriptionPanel({
  tier,
  planName,
  expiresAt,
  isAdmin = false,
  userId,
  studentProfile,
  userEmail,
  isSignedIn,
  onBackToDashboard,
  onOpenAuthModal,
  onRefreshProfile,
}: SubscriptionPanelProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0].id);
  const [initializingPlan, setInitializingPlan] = useState<
    'pro_monthly' | 'utme_season' | null
  >(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [verifyingPaystack, setVerifyingPaystack] = useState<boolean>(false);
  const [verifiedBanner, setVerifiedBanner] = useState<{
    plan: string;
    amountNgn: number;
    expiresAt: string | null;
  } | null>(null);

  const plansSectionRef = useRef<HTMLDivElement | null>(null);
  const verifiedRefSet = useRef<Set<string>>(new Set());

  const support = useMemo(() => getSupportContacts(), []);
  const formattedExpiry = useMemo(() => formatExpiryDate(expiresAt), [expiresAt]);

  // Automatically verify Paystack payment when redirected back with ?reference=... or ?trxref=...
  useEffect(() => {
    const refParam = (
      searchParams.get('reference') ||
      searchParams.get('trxref') ||
      ''
    ).trim();

    if (!refParam || verifiedRefSet.current.has(refParam)) {
      return;
    }

    verifiedRefSet.current.add(refParam);
    let cancelled = false;
    setVerifyingPaystack(true);
    setCheckoutError(null);

    const runVerification = async () => {
      try {
        const res = await fetch(
          `/api/paystack/verify/${encodeURIComponent(refParam)}`
        );
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          plan?: string;
          amount_ngn?: number;
          expires_at?: string;
          error?: string;
        };

        if (cancelled) return;

        if (!res.ok || !data.ok) {
          setCheckoutError(
            data.error ||
              'We could not confirm this Paystack reference automatically. Contact WhatsApp support with your receipt.'
          );
        } else {
          setVerifiedBanner({
            plan: formatPlanDisplayName(data.plan),
            amountNgn: Number(data.amount_ngn || 0),
            expiresAt: data.expires_at ?? null,
          });
          if (onRefreshProfile) {
            await onRefreshProfile();
          }
        }
      } catch {
        if (!cancelled) {
          setCheckoutError(
            'Network error while confirming your Paystack payment. Please refresh or message WhatsApp support.'
          );
        }
      } finally {
        if (!cancelled) {
          setVerifyingPaystack(false);
          // Clean Paystack query parameters while preserving subscription tab
          const nextParams = new URLSearchParams(searchParams);
          nextParams.delete('reference');
          nextParams.delete('trxref');
          nextParams.delete('paystack_ref');
          nextParams.set('tab', 'subscription');
          setSearchParams(nextParams, { replace: true });
        }
      }
    };

    void runVerification();

    return () => {
      cancelled = true;
    };
  }, [searchParams, setSearchParams, onRefreshProfile]);

  const buildPlanWhatsAppUrl = (chosenPlanLabel: string): string => {
    const cleanName = (studentProfile.studentName || 'Student').trim();
    const cleanClass: ClassLevelId = studentProfile.classLevel || 'SS3';
    const identity = userEmail
      ? `${cleanName} (${userEmail} · ${cleanClass})`
      : `${cleanName} (${cleanClass} · Guest Account)`;
    const message = `Hi NaijaPass Support, I'm ${identity}. I'd like to activate the ${chosenPlanLabel}.`;
    return support.buildWhatsAppUrl(message);
  };

  const handlePaystackCheckout = async (planId: 'pro_monthly' | 'utme_season') => {
    setCheckoutError(null);

    if (!isSignedIn || !userId || !userEmail) {
      if (onOpenAuthModal) {
        onOpenAuthModal('login');
      } else {
        setCheckoutError(
          'Please sign in to your student account before starting Paystack checkout.'
        );
      }
      return;
    }

    setInitializingPlan(planId);
    try {
      const response = await fetch('/api/paystack/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: userEmail,
          userId,
          plan: planId,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        authorization_url?: string;
        reference?: string;
        error?: string;
      };

      if (!response.ok || !payload.authorization_url) {
        setCheckoutError(
          payload.error ||
            'Could not launch Paystack checkout. Please use WhatsApp activation below.'
        );
        setInitializingPlan(null);
        return;
      }

      // Security check: only redirect to validated https:// Paystack checkout URL
      if (!payload.authorization_url.startsWith('https://')) {
        setCheckoutError(
          'Invalid checkout URL returned. Please try again or use WhatsApp activation.'
        );
        setInitializingPlan(null);
        return;
      }

      window.location.assign(payload.authorization_url);
    } catch {
      setCheckoutError(
        'Unable to reach Paystack right now. Check your internet connection or use WhatsApp activation below.'
      );
      setInitializingPlan(null);
    }
  };

  const scrollToPlans = () => {
    plansSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  return (
    <div className="space-y-6 sm:space-y-7">
      {/* Top-Left Back Navigation + Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <BackButton
            label="Back to Dashboard"
            onClick={onBackToDashboard}
          />
          <span className="hidden sm:inline-flex items-center gap-2 text-xs font-bold text-zinc-500 dark:text-zinc-400 truncate">
            <span className="text-zinc-300 dark:text-white/25" aria-hidden="true">
              /
            </span>
            <span className="text-zinc-800 dark:text-zinc-200 truncate">
              Subscription
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          <span className="truncate max-w-[220px]">
            {studentProfile.studentName} · {studentProfile.classLevel}
          </span>
          {userEmail && (
            <>
              <span aria-hidden="true">·</span>
              <span className="hidden sm:inline truncate max-w-[220px]">
                {userEmail}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Paystack Verification Loading Banner */}
      {verifyingPaystack && (
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/12 border border-emerald-500/45 px-5 py-4 flex items-center gap-3 text-sm font-bold text-emerald-800 dark:text-emerald-200">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Confirming your Paystack payment and activating NaijaPass Pro...</span>
        </div>
      )}

      {/* Celebratory Payment Confirmed Banner */}
      {verifiedBanner && (
        <div className="rounded-3xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-500/55 px-5 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base sm:text-lg font-extrabold text-emerald-950 dark:text-white">
                Payment Confirmed — NaijaPass Pro Activated!
              </h2>
              <p className="text-xs sm:text-sm text-emerald-900/90 dark:text-emerald-200 leading-relaxed tabular-nums">
                {verifiedBanner.plan}
                {verifiedBanner.amountNgn > 0
                  ? ` · ₦${verifiedBanner.amountNgn.toLocaleString()} received`
                  : ''}
                {verifiedBanner.expiresAt
                  ? ` · Active until ${formatExpiryDate(verifiedBanner.expiresAt)}`
                  : ''}
                . All unlimited CBT, UTME Mock &amp; AI Teacher features are unlocked!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setVerifiedBanner(null)}
            className="px-3.5 py-2 rounded-xl bg-emerald-600/15 dark:bg-white/10 hover:bg-emerald-600/25 text-emerald-900 dark:text-white text-xs font-extrabold shrink-0 self-start sm:self-center"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Checkout Error Alert */}
      {checkoutError && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 dark:bg-amber-500/12 border border-amber-400/60 dark:border-amber-500/40 px-4 sm:px-5 py-3.5 flex items-start gap-3 text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200"
        >
          <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <span className="flex-1">{checkoutError}</span>
        </div>
      )}

      {/* =========================================================
          1. ACTIVE STATUS HERO BANNER
      ========================================================= */}
      {isAdmin ? (
        <section className="relative overflow-hidden rounded-3xl bg-white dark:bg-[#121216] border border-amber-500/65 dark:border-amber-500/55 p-6 sm:p-8 shadow-sm">
          <div
            className="pointer-events-none absolute -top-24 -right-16 w-72 h-72 rounded-full bg-amber-500/[0.12] dark:bg-amber-500/[0.18] blur-3xl"
            aria-hidden="true"
          />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/18 border border-amber-400 dark:border-amber-500/50 text-amber-900 dark:text-amber-300 text-xs font-extrabold">
                <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Admin — Unlimited Pro Plus</span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white text-balance">
                Admin — Unlimited Pro Plus Active
              </h1>

              <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                Signed in with administrator privileges. You automatically have{' '}
                <strong className="text-zinc-950 dark:text-white">
                  100% unlimited Pro Plus access
                </strong>{' '}
                across every CBT exam, 4-Subject UTME Mock (/400), Gemini AI
                Teacher breakdown, Study Assistant, Offline Practice Pack, and
                Adaptive Drill — with zero paywalls or limits.
              </p>
            </div>

            <div className="px-5 py-4 rounded-2xl bg-amber-50/90 dark:bg-amber-500/12 border border-amber-400/70 dark:border-amber-500/40 text-left lg:text-right shrink-0 space-y-1">
              <p className="text-[11px] font-extrabold text-amber-800 dark:text-amber-300 flex items-center lg:justify-end gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Unrestricted Access</span>
              </p>
              <p className="text-lg font-extrabold text-zinc-950 dark:text-white">
                Pro Plus · Permanent
              </p>
              <p className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                Zero billing limits applied
              </p>
            </div>
          </div>
        </section>
      ) : tier === 'beta' ? (
        <section className="relative overflow-hidden rounded-3xl bg-white dark:bg-[#121216] border border-amber-400/60 dark:border-amber-500/40 p-6 sm:p-8 shadow-sm">
          <div
            className="pointer-events-none absolute -top-24 -right-16 w-72 h-72 rounded-full bg-amber-500/[0.08] dark:bg-amber-500/[0.14] blur-3xl"
            aria-hidden="true"
          />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 text-xs font-extrabold">
                <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Founding Beta Pass</span>
                <span aria-hidden="true">·</span>
                <span>Active</span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white text-balance">
                Founding Beta Pass — Active (Free Full Access)
              </h1>

              <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                As an early beta tester, every Pro feature — including{' '}
                <strong className="text-zinc-950 dark:text-white">
                  4-Subject UTME Mocks (/400)
                </strong>
                ,{' '}
                <strong className="text-zinc-950 dark:text-white">
                  Unlimited Gemini AI Teacher
                </strong>
                ,{' '}
                <strong className="text-zinc-950 dark:text-white">
                  Study Assistant
                </strong>
                , and{' '}
                <strong className="text-zinc-950 dark:text-white">
                  Compete Leaderboards
                </strong>{' '}
                — is completely unlocked free while you test NaijaPass CBT.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
              <div className="px-4 py-3 rounded-2xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-300/80 dark:border-amber-500/30 text-left lg:text-right">
                <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center lg:justify-end gap-1.5">
                  <Unlock className="w-3.5 h-3.5 shrink-0" />
                  <span>All Features Unlocked</span>
                </p>
                <p className="text-lg font-extrabold text-zinc-950 dark:text-white tabular-nums mt-0.5">
                  ₦0 <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">during beta</span>
                </p>
              </div>

              {!isSignedIn && onOpenAuthModal && (
                <button
                  type="button"
                  onClick={() => onOpenAuthModal('login')}
                  className="liquid-btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In to Lock In Beta Pass</span>
                </button>
              )}
            </div>
          </div>
        </section>
      ) : tier === 'pro' ? (
        <section className="relative overflow-hidden rounded-3xl bg-white dark:bg-[#121216] border border-emerald-500/60 dark:border-emerald-500/50 p-6 sm:p-8 shadow-sm">
          <div
            className="pointer-events-none absolute -top-24 -right-16 w-72 h-72 rounded-full bg-emerald-500/[0.08] dark:bg-emerald-500/[0.16] blur-3xl"
            aria-hidden="true"
          />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
                <Zap className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>NaijaPass Pro</span>
                <span aria-hidden="true">·</span>
                <span>Active</span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white text-balance">
                NaijaPass Pro — Active
              </h1>

              <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                Your Pro membership is active with unlimited real past questions,
                full 4-Subject UTME Mocks, unlimited Gemini AI Teacher breakdowns,
                Study Assistant PDF &amp; Flashcard generation, and priority support.
              </p>
            </div>

            <div className="px-5 py-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/35 space-y-1.5 shrink-0 min-w-[220px]">
              <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                Active Plan
              </p>
              <p className="text-base font-extrabold text-zinc-950 dark:text-white">
                {formatPlanDisplayName(planName)}
              </p>
              {formattedExpiry && (
                <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5 pt-1 tabular-nums">
                  <CalendarClock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Valid until {formattedExpiry}</span>
                </p>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section className="relative overflow-hidden rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/15 p-6 sm:p-8 shadow-sm">
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-100 dark:bg-white/[0.07] border border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-300 text-xs font-extrabold">
                <CreditCard className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Free Starter</span>
                <span aria-hidden="true">·</span>
                <span>Active</span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white text-balance">
                Free Plan — Active
              </h1>

              <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                Upgrade anytime via instant Paystack checkout (Card, Transfer, USSD
                or OPay) or WhatsApp activation to unlock uninterrupted Pro access
                all exam season.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={scrollToPlans}
                className="liquid-btn-primary inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl text-xs sm:text-sm font-extrabold whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Explore Pro Plans</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* =========================================================
          2. 3-COLUMN RESPONSIVE PLAN COMPARISON CARDS
      ========================================================= */}
      <section ref={plansSectionRef} className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
              Transparent Student Pricing
            </h2>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Built for Nigerian JSS 1 – SS 3, WAEC, NECO, and JAMB UTME students.
              No hidden charges.
            </p>
          </div>
          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
            Instant Paystack activation · Card, Transfer, USSD &amp; OPay
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
          {PLAN_CARDS.map((plan) => {
            const isEmerald = plan.accent === 'emerald';
            const isGold = plan.accent === 'gold';
            const isPaidPlan =
              plan.id === 'pro_monthly' || plan.id === 'utme_season';
            const isLaunchingThisPlan = initializingPlan === plan.id;

            const cardBorderClass = isEmerald
              ? 'border-emerald-500/70 dark:border-emerald-500/60 ring-1 ring-emerald-500/20 dark:ring-emerald-500/25'
              : isGold
              ? 'border-amber-500/65 dark:border-amber-500/50 ring-1 ring-amber-500/15 dark:ring-amber-500/20'
              : 'border-zinc-200 dark:border-white/10';

            const badgeClass = isEmerald
              ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C]'
              : 'bg-amber-500 text-zinc-950';

            const checkWrapClass = isEmerald
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400'
              : isGold
              ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/35 text-amber-700 dark:text-amber-400'
              : 'bg-zinc-100 dark:bg-white/[0.06] border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-300';

            const whatsappUrl = plan.whatsappPlanLabel
              ? buildPlanWhatsAppUrl(plan.whatsappPlanLabel)
              : null;

            return (
              <div
                key={plan.id}
                className={`relative rounded-3xl bg-white dark:bg-[#121216] border ${cardBorderClass} p-6 flex flex-col justify-between transition-colors`}
              >
                <div className="space-y-5">
                  {/* Plan Header */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 min-h-[26px]">
                      <h3 className="text-lg font-extrabold text-zinc-950 dark:text-white tracking-tight">
                        {plan.name}
                      </h3>
                      {plan.badgeText && (
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap shrink-0 ${badgeClass}`}
                        >
                          {plan.badgeText}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      {plan.tagline}
                    </p>
                  </div>

                  {/* Price Row */}
                  <div className="pb-5 border-b border-zinc-200 dark:border-white/10">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-zinc-950 dark:text-white tabular-nums">
                        {plan.priceNaira}
                      </span>
                      <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                        {plan.cadence}
                      </span>
                    </div>
                    {plan.savingsNote ? (
                      <p className="text-xs font-extrabold text-amber-700 dark:text-amber-400 mt-1.5 tabular-nums">
                        {plan.savingsNote}
                      </p>
                    ) : (
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mt-1.5">
                        {plan.id === 'free'
                          ? 'No credit card required'
                          : 'One-time pass · Renew anytime'}
                      </p>
                    )}
                  </div>

                  {/* Feature List */}
                  <ul className="space-y-3">
                    {plan.features.map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2.5 text-xs sm:text-[13px] text-zinc-800 dark:text-zinc-200 leading-snug"
                      >
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${checkWrapClass}`}
                        >
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                        <span className="font-medium">{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Action Footer */}
                <div className="pt-6 mt-6 border-t border-zinc-200 dark:border-white/10 space-y-2.5">
                  {isPaidPlan ? (
                    <>
                      <button
                        type="button"
                        disabled={Boolean(initializingPlan) || verifyingPaystack}
                        onClick={() =>
                          void handlePaystackCheckout(
                            plan.id as 'pro_monthly' | 'utme_season'
                          )
                        }
                        className={`w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-xs font-extrabold transition-all disabled:opacity-60 ${
                          isEmerald
                            ? 'bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-[#02130C] shadow-emerald-glow'
                            : 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
                        }`}
                      >
                        {isLaunchingThisPlan ? (
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        ) : (
                          <CreditCard className="w-4 h-4 shrink-0" />
                        )}
                        <span className="truncate">
                          {isLaunchingThisPlan
                            ? 'Connecting to Paystack...'
                            : 'Pay with Paystack (Card / Transfer / USSD / OPay)'}
                        </span>
                      </button>

                      {whatsappUrl && (
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold border border-zinc-300 dark:border-white/15 bg-zinc-50 hover:bg-zinc-100 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-zinc-700 dark:text-zinc-200 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>Upgrade via WhatsApp</span>
                        </a>
                      )}
                    </>
                  ) : (
                    <div className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-xs font-extrabold bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>
                        {isAdmin
                          ? 'Included in Admin Pro Plus'
                          : tier === 'free'
                          ? 'Your Current Plan'
                          : 'Included in Your Active Pass'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Secure Paystack Checkout Assurance Note */}
        <div className="rounded-2xl bg-zinc-50 dark:bg-[#121216] border border-zinc-200 dark:border-white/10 px-4 sm:px-5 py-3.5 flex items-start sm:items-center gap-3">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
          <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
            Payments are securely processed by{' '}
            <strong className="text-zinc-950 dark:text-white">Paystack</strong>{' '}
            (Card, Bank Transfer, USSD &amp; OPay) with instant automatic Pro
            activation. Prefer direct bank transfer with human help? Tap{' '}
            <strong className="text-zinc-950 dark:text-white">
              Upgrade via WhatsApp
            </strong>{' '}
            above.
          </p>
        </div>
      </section>

      {/* =========================================================
          3. COMPACT FAQ ACCORDION (3 SHORT ITEMS)
      ========================================================= */}
      <section className="rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white">
            Frequently Asked Questions
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Quick answers about beta access, payments, and your synced study history
          </p>
        </div>

        <div className="divide-y divide-zinc-200 dark:divide-white/10 border-t border-zinc-200 dark:border-white/10">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openFaqId === item.id;
            return (
              <div key={item.id} className="py-3.5 first:pt-4 last:pb-1">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                  className="w-full flex items-center justify-between gap-4 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 rounded-lg py-0.5"
                >
                  <span className="text-sm font-extrabold text-zinc-950 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''
                    }`}
                  />
                </button>

                {isOpen && (
                  <p className="mt-2.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed pr-6">
                    {item.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* =========================================================
          4. PAYSTACK-COMPLIANT LEGAL & BILLING POLICY LINKS
      ========================================================= */}
      <footer className="rounded-2xl bg-zinc-50 dark:bg-[#121216]/80 border border-zinc-200 dark:border-white/10 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <p className="text-zinc-600 dark:text-zinc-400 font-medium">
          Transparent digital passes &amp; 48-hour billing resolution via{' '}
          <a
            href="mailto:cbtnaija1795pass@gmail.com"
            className="font-bold text-zinc-900 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 underline underline-offset-2"
          >
            cbtnaija1795pass@gmail.com
          </a>
        </p>
        <nav
          aria-label="Subscription legal policies"
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-bold shrink-0"
        >
          <Link
            to="/privacy"
            className="text-zinc-700 dark:text-zinc-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
          >
            Privacy Policy
          </Link>
          <span className="text-zinc-300 dark:text-white/20" aria-hidden="true">
            ·
          </span>
          <Link
            to="/terms"
            className="text-zinc-700 dark:text-zinc-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
          >
            Terms of Service
          </Link>
          <span className="text-zinc-300 dark:text-white/20" aria-hidden="true">
            ·
          </span>
          <Link
            to="/refund-policy"
            className="text-zinc-700 dark:text-zinc-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
          >
            Refund Policy
          </Link>
        </nav>
      </footer>
    </div>
  );
}
