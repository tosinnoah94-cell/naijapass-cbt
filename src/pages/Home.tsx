import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Play,
  GraduationCap,
  Clock,
  Keyboard,
  BarChart3,
  BookOpen,
  ShieldCheck,
  Zap,
  Layers,
  Star,
  CheckCircle2,
  Gift,
  Crown,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import AuthModal, { type AuthModalTab } from '../components/AuthModal';
import { useAuth } from '../context/AuthContext';
import {
  getPendingReferralCode,
  PENDING_REF_UPDATED_EVENT,
} from '../services/referralService';
import Footer from '../components/Footer';
import {
  EXAM_BENEFITS,
  SUBJECT_CATEGORIES,
  HOW_IT_WORKS_STEPS,
  WHY_CHOOSE_FEATURES,
  WHY_STUDENTS_CHOOSE_CARDS,
} from '../data/homeData';
import { FeatureItem, StudentBenefitCard } from '../types';

const IconMap: Record<
  FeatureItem['iconName'],
  React.ComponentType<{ className?: string }>
> = {
  Clock,
  Keyboard,
  BarChart3,
  BookOpen,
  ShieldCheck,
  Zap,
};

const BenefitIconMap: Record<
  StudentBenefitCard['iconName'],
  React.ComponentType<{ className?: string }>
> = {
  BookOpen,
  Clock,
  BarChart3,
};

export default function Home() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [pendingRefCode, setPendingRefCode] = useState<string | null>(() =>
    getPendingReferralCode()
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthModalTab>('signup');
  const [pendingRedirectPath, setPendingRedirectPath] =
    useState<string>('/dashboard');

  const handleOpenAuth = (
    tab: AuthModalTab = 'signup',
    redirectTo = '/dashboard'
  ) => {
    if (user) {
      navigate(redirectTo);
      return;
    }
    setPendingRedirectPath(redirectTo);
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  };

  useEffect(() => {
    const syncPendingRef = () => setPendingRefCode(getPendingReferralCode());
    syncPendingRef();
    window.addEventListener(PENDING_REF_UPDATED_EVENT, syncPendingRef);
    return () =>
      window.removeEventListener(PENDING_REF_UPDATED_EVENT, syncPendingRef);
  }, []);

  return (
    <div className="min-h-screen flex flex-col liquid-canvas text-zinc-950 dark:text-white">
      {/* 1. Floating Glass Navigation Bar */}
      <Navbar onOpenAuth={handleOpenAuth} />

      <main className="flex-1">
        {/* 2. Carbon Black & Electric Emerald Hero Section */}
        <section className="relative py-12 md:py-20 overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Column: Framed Carbon Glass Showcase */}
            <div className="lg:col-span-6 relative">
              <div className="relative rounded-3xl liquid-glass-elevated min-h-[440px] sm:min-h-[510px] p-6 sm:p-8 flex flex-col justify-between overflow-hidden">
                {/* Single subtle emerald mist glow inside frame */}
                <div className="absolute -top-24 -right-20 w-72 h-72 rounded-full bg-emerald-500/12 dark:bg-emerald-500/15 blur-3xl pointer-events-none" />

                <div className="relative z-10 flex items-center justify-between gap-3">
                  <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] flex items-center justify-center shadow-emerald-glow border border-emerald-400/40">
                    <GraduationCap className="w-7 h-7" />
                  </div>
                  <span className="liquid-pill px-3.5 py-1.5 rounded-full text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                    JSS 1 – SS 3 &amp; UTME Edition
                  </span>
                </div>

                <div className="relative z-10 my-auto py-8 text-zinc-950 dark:text-white max-w-sm">
                  <p className="text-xs font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-400 mb-2">
                    Interactive Exam Hall
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-extrabold leading-snug tracking-tight">
                    Practise with real CBT timing &amp; keyboard controls.
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 mt-3 leading-relaxed">
                    Timed 4-subject JAMB UTME mocks scored out of 400, scientific calculator, and instant step-by-step explanations.
                  </p>
                </div>

                {/* Floating Glass Preview Card 1 */}
                <div className="sm:absolute sm:right-6 sm:top-1/2 sm:-translate-y-1/2 z-20 liquid-glass-elevated rounded-2xl p-4 flex items-center gap-3.5 max-w-[235px] mb-4 sm:mb-0">
                  <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-lg font-extrabold text-zinc-950 dark:text-white leading-none tabular-nums">
                      4 Subjects
                    </p>
                    <p className="text-xs font-semibold text-amber-600 dark:text-amber-400 mt-1">
                      Full UTME Combo (/400)
                    </p>
                  </div>
                </div>

                {/* Floating Glass Preview Card 2 */}
                <div className="relative z-20 liquid-glass-elevated rounded-2xl p-4 w-60">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-extrabold text-zinc-900 dark:text-white">
                      Topic Mastery Pace
                    </span>
                    <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      +18% Accuracy
                    </span>
                  </div>
                  <div className="flex items-end justify-between gap-2 h-14 px-1">
                    {[45, 70, 55, 85, 65, 95, 80].map((height, i) => (
                      <div
                        key={i}
                        className="w-3 rounded-full bg-gradient-to-t from-emerald-600 to-emerald-400 transition-transform duration-300"
                        style={{
                          height: `${height}%`,
                          opacity: i === 5 ? 1 : 0.72,
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Editorial Headline, CTAs & Glass Highlight Box */}
            <div className="lg:col-span-6 space-y-6">
              {pendingRefCode && (
                <div
                  role="status"
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-500/45 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold shadow-sm"
                >
                  <Gift className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    Invited by a friend — Referral Code{' '}
                    <span className="font-mono tracking-wider text-emerald-950 dark:text-emerald-200">
                      {pendingRefCode}
                    </span>{' '}
                    applied!
                  </span>
                </div>
              )}

              <div className="inline-flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-400 text-xs font-extrabold">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500 dark:fill-amber-400 dark:text-amber-400" />
                  CBT Ready
                </span>
                <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                  Prepare Smarter. Practise Better. Pass with Confidence.
                </span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-extrabold text-zinc-950 dark:text-white tracking-tight leading-[1.08]">
                Your Exam <br />
                Success <br />
                <span className="text-emerald-600 dark:text-emerald-400">
                  Starts Here.
                </span>
              </h1>

              <p className="text-base sm:text-lg text-zinc-600 dark:text-zinc-300 max-w-xl leading-relaxed">
                Master your Junior Secondary, Senior Secondary, and JAMB UTME
                subjects with realistic computer-based test simulations,
                topic-by-topic syllabus drills, and instant step-by-step
                corrections.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleOpenAuth('signup', '/dashboard')}
                  className="liquid-btn-primary inline-flex items-center gap-2.5 px-7 py-4 text-sm sm:text-base font-extrabold rounded-2xl"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {user ? 'Open Dashboard' : 'Start Practising Free'}
                </button>
                {!user ? (
                  <button
                    type="button"
                    onClick={() => handleOpenAuth('login', '/dashboard')}
                    className="liquid-btn-ghost inline-flex items-center gap-2 px-7 py-4 text-sm sm:text-base font-bold rounded-2xl"
                  >
                    Log In
                  </button>
                ) : (
                  <a
                    href="#features"
                    className="liquid-btn-ghost inline-flex items-center gap-2 px-7 py-4 text-sm sm:text-base font-bold rounded-2xl"
                  >
                    Explore Features
                  </a>
                )}
              </div>

              <div className="mt-6 p-5 sm:p-6 rounded-2xl liquid-glass flex items-start gap-4 border-emerald-500/25">
                <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] text-emerald-700 dark:text-emerald-300 font-extrabold text-xs flex items-center justify-center shrink-0 border border-emerald-500/40">
                  CBT
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200 leading-relaxed">
                    &ldquo;Experience a calm, distraction-free examination environment
                    designed to build your speed and accuracy before exam day.&rdquo;
                  </p>
                  <p className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 pt-1">
                    NaijaPass Study Mode •{' '}
                    <span className="font-medium text-zinc-500 dark:text-zinc-400">
                      JSS 1 – SS 3 &amp; UTME Simulator
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Examination Benefits (Bento Zinc Grid) */}
        <section
          id="features"
          className="py-16 md:py-24 border-y border-zinc-200 dark:border-white/10"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-14">
              <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                Examination Benefits
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-zinc-950 dark:text-white mt-2 tracking-tight">
                Practise Like It Is Already Exam Day
              </h2>
              <p className="text-base text-zinc-600 dark:text-zinc-400 mt-3">
                Familiarity removes fear. Our interface trains both your subject
                mastery and your computer-based test speed.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {EXAM_BENEFITS.map((benefit) => {
                const Icon = IconMap[benefit.iconName];
                return (
                  <div
                    key={benefit.id}
                    className="liquid-glass p-7 rounded-3xl hover:border-emerald-500/45 transition-all duration-200 group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.12] border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-5 group-hover:bg-emerald-600 dark:group-hover:bg-emerald-500 group-hover:text-white dark:group-hover:text-[#02130C] transition-all">
                      <Icon className="w-6 h-6" />
                    </div>
                    <h3 className="text-xl font-extrabold text-zinc-950 dark:text-white mb-2.5">
                      {benefit.title}
                    </h3>
                    <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {benefit.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Subject Categories */}
        <section id="subjects" className="py-16 md:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-4">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                  Curriculum Coverage
                </span>
                <h2 className="text-3xl sm:text-4xl font-extrabold text-zinc-950 dark:text-white mt-2 tracking-tight">
                  Explore Subject Categories
                </h2>
              </div>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-md">
                Organised by academic pathways so Junior Secondary, Science,
                Art, and Commercial candidates can practise their exact
                subjects.
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              {SUBJECT_CATEGORIES.map((category) => (
                <div
                  key={category.id}
                  className="liquid-glass rounded-3xl p-7 hover:border-emerald-500/40 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/10 text-zinc-800 dark:text-zinc-200">
                        {category.department}
                      </span>
                      <Layers className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <h3 className="text-xl font-extrabold text-zinc-950 dark:text-white mb-3.5">
                      {category.title}
                    </h3>
                    <div className="flex flex-wrap gap-2 mb-6">
                      {category.subjects.map((sub) => (
                        <span
                          key={sub}
                          className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-white/[0.05] text-xs font-semibold text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-white/10"
                        >
                          {sub}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="pt-4 border-t border-zinc-200 dark:border-white/10 flex items-center justify-between text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    <span>{category.questionFormat}</span>
                    <button
                      type="button"
                      onClick={() => handleOpenAuth('signup', '/dashboard')}
                      className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 font-bold inline-flex items-center gap-1 transition-colors"
                    >
                      Select in Dashboard <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. How It Works */}
        <section
          id="how-it-works"
          className="py-16 md:py-24 border-y border-zinc-200 dark:border-white/10 relative"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14">
              <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                Simple 3-Step Workflow
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-zinc-950 dark:text-white mt-2 tracking-tight">
                How NaijaPass CBT Works
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-3">
                Go from selecting your class and subjects to reviewing your
                topic mastery breakdown in minutes.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {HOW_IT_WORKS_STEPS.map((item) => (
                <div
                  key={item.stepNumber}
                  className="liquid-glass-elevated rounded-3xl p-7 space-y-4"
                >
                  <span className="inline-flex items-center justify-center px-3 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-500/35 font-mono text-lg font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {item.stepNumber}
                  </span>
                  <h3 className="text-xl font-extrabold text-zinc-950 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 6. Platform Architecture Highlights */}
        <section id="why-naijapass" className="py-16 md:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-14">
              <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                Built for Nigerian Scholars
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-zinc-950 dark:text-white mt-2 tracking-tight">
                Engineered for Focused Exam Preparation
              </h2>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {WHY_CHOOSE_FEATURES.map((feat) => {
                const Icon = IconMap[feat.iconName];
                return (
                  <div
                    key={feat.id}
                    className="liquid-glass p-7 rounded-3xl space-y-3 hover:border-emerald-500/40 transition-all"
                  >
                    <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                      {feat.title}
                    </h3>
                    <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {feat.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. Why Students Choose NaijaPass */}
        <section className="py-16 md:py-24 border-t border-zinc-200 dark:border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-14">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold uppercase tracking-wider mb-3">
                <CheckCircle2 className="w-3.5 h-3.5" /> Proven Study Advantage
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-zinc-950 dark:text-white tracking-tight">
                Why Students Choose NaijaPass
              </h2>
              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 mt-3 leading-relaxed">
                Everything you need to master the Nigerian secondary school
                curriculum and excel in computer-based examinations—all in one
                structured workspace.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {WHY_STUDENTS_CHOOSE_CARDS.map((card) => {
                const Icon = BenefitIconMap[card.iconName];
                return (
                  <div
                    key={card.id}
                    className="liquid-glass-elevated p-7 rounded-3xl hover:border-emerald-500/45 transition-all flex flex-col justify-between space-y-6"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <Icon className="w-6 h-6" />
                        </div>
                        <span className="liquid-pill px-3 py-1 rounded-full text-[11px] font-extrabold text-zinc-700 dark:text-zinc-200">
                          {card.badge}
                        </span>
                      </div>

                      <h3 className="text-xl font-extrabold text-zinc-950 dark:text-white">
                        {card.title}
                      </h3>

                      <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                        {card.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-zinc-200 dark:border-white/10 flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                        {card.highlightMetric}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenAuth('signup', '/dashboard/practice')
                        }
                        className="text-xs font-extrabold text-zinc-950 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-300 inline-flex items-center gap-1 shrink-0 transition-colors"
                      >
                        <span>Try Now</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 8. Transparent Student Pricing Preview */}
        <section
          id="pricing"
          className="py-16 md:py-24 border-t border-zinc-200 dark:border-white/10"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-12">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-400 text-xs font-extrabold uppercase tracking-wider mb-3">
                <Crown className="w-3.5 h-3.5" /> Flexible Student Plans
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-zinc-950 dark:text-white tracking-tight">
                Start Free, Upgrade Anytime
              </h2>
              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 mt-3 leading-relaxed">
                Create a free student account for 15 past questions every day, or unlock unlimited UTME mocks, deep Gemini AI Teacher explanations, Study Assistant &amp; Offline Packs.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  name: 'Free Starter',
                  price: '₦0',
                  period: 'Forever',
                  highlight: false,
                  badge: 'Daily Practice',
                  perks: [
                    '15 real past questions / day',
                    'Instant CBT scoring & timer',
                    'Personal Mistake Bank tracking',
                    'Invite friends for +1 Hr Free Pro',
                  ],
                  cta: 'Create Free Account',
                  target: '/dashboard',
                },
                {
                  name: 'Weekly Pro',
                  price: '₦1,000',
                  period: '7 Days',
                  highlight: false,
                  badge: 'Exam Week Sprint',
                  perks: [
                    'Unlimited JAMB, WAEC & NECO drills',
                    'Full 4-Subject UTME Mocks (/400)',
                    'Deep 5-Part Gemini AI Teacher',
                    'Study Assistant & Offline Packs',
                  ],
                  cta: 'Start Weekly Pro',
                  target: '/dashboard?tab=subscription',
                },
                {
                  name: 'Monthly Pro',
                  price: '₦2,500',
                  period: '30 Days',
                  highlight: true,
                  badge: 'Most Popular',
                  perks: [
                    'Everything in Weekly Pro',
                    'Upload PDFs & notebook photos',
                    'Adaptive Post-Exam Weak Drills',
                    'Priority cloud sync & support',
                  ],
                  cta: 'Start Monthly Pro',
                  target: '/dashboard?tab=subscription',
                },
                {
                  name: '3-Month Pass',
                  price: '₦6,000',
                  period: '90 Days',
                  highlight: false,
                  badge: 'Best Value',
                  perks: [
                    'Full JAMB / WAEC exam season',
                    'Save ₦1,500 vs monthly renewals',
                    'Unlimited AI Teacher & Study Packs',
                    'Instant Paystack activation',
                  ],
                  cta: 'Get 3-Month Pass',
                  target: '/dashboard?tab=subscription',
                },
              ].map((plan) => (
                <div
                  key={plan.name}
                  className={`rounded-3xl p-6 flex flex-col justify-between space-y-5 transition-all ${
                    plan.highlight
                      ? 'liquid-glass-elevated border-emerald-500/60 ring-1 ring-emerald-500/30'
                      : 'liquid-glass hover:border-emerald-500/40'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                          plan.highlight
                            ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                            : 'bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/10 text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        {plan.badge}
                      </span>
                      <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                        {plan.period}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                        {plan.name}
                      </h3>
                      <p className="text-3xl font-black text-zinc-950 dark:text-white mt-1 tabular-nums">
                        {plan.price}
                      </p>
                    </div>

                    <ul className="space-y-2 text-xs text-zinc-600 dark:text-zinc-300">
                      {plan.perks.map((perk) => (
                        <li key={perk} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenAuth('signup', plan.target)}
                    className={
                      plan.highlight
                        ? 'liquid-btn-primary w-full py-2.5 px-4 rounded-xl text-xs font-extrabold'
                        : 'liquid-btn-ghost w-full py-2.5 px-4 rounded-xl text-xs font-extrabold'
                    }
                  >
                    {plan.cta}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* 9. Carbon / Light Footer */}
      <Footer />

      <AuthModal
        isOpen={authModalOpen}
        initialTab={authModalTab}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={() => {
          setAuthModalOpen(false);
          navigate(pendingRedirectPath || '/dashboard');
        }}
      />
    </div>
  );
}