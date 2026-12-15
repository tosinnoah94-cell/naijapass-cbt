import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  GraduationCap,
  Lock,
  Mail,
  MessageCircle,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import BackButton from '../components/BackButton';
import ThemeToggle from '../components/ThemeToggle';

const SUPPORT_EMAIL = 'cbtnaija1795pass@gmail.com';
const SUPPORT_WHATSAPP_NUMBER = '2349012329777';
const SUPPORT_WHATSAPP_DISPLAY = '+234 901 232 9777';
const SUPPORT_WHATSAPP_URL = `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(
  'Hello NaijaPass CBT Support, I have a question regarding billing or my account.'
)}`;
const LAST_UPDATED_LABEL = 'Effective 2025 · Last Updated April 2025';

interface LegalShellProps {
  title: string;
  subtitle: string;
  badge: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}

const LEGAL_TABS = [
  { path: '/privacy', label: 'Privacy Policy', icon: Lock },
  { path: '/terms', label: 'Terms of Service', icon: Scale },
  { path: '/refund-policy', label: 'Refund Policy', icon: CreditCard },
] as const;

function LegalPageShell({
  title,
  subtitle,
  badge,
  icon,
  children,
}: LegalShellProps) {
  const location = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  return (
    <div className="min-h-screen liquid-canvas text-zinc-950 dark:text-white flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 np-header border-b border-zinc-200 dark:border-white/10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BackButton label="Back" fallbackTo="/" />
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-2 text-sm font-extrabold text-zinc-950 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
            >
              <span className="w-7 h-7 rounded-lg bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] flex items-center justify-center shrink-0">
                <GraduationCap className="w-4 h-4" />
              </span>
              <span>
                NaijaPass <span className="text-emerald-600 dark:text-emerald-400">CBT</span>
              </span>
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/dashboard"
              className="liquid-btn-ghost px-3 py-1.5 rounded-xl text-xs font-extrabold"
            >
              Dashboard
            </Link>
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        {/* Legal Navigation Pills */}
        <nav
          aria-label="Legal & Policy Pages"
          className="flex flex-wrap items-center gap-2"
        >
          {LEGAL_TABS.map((tab) => {
            const TabIcon = tab.icon;
            const active = location.pathname === tab.path;
            return (
              <Link
                key={tab.path}
                to={tab.path}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-colors ${
                  active
                    ? 'bg-emerald-50 dark:bg-emerald-500/[0.16] border-emerald-500/50 text-emerald-800 dark:text-emerald-300'
                    : 'bg-white dark:bg-[#121216] border-zinc-200 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-white/25 hover:text-zinc-950 dark:hover:text-white'
                }`}
              >
                <TabIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Hero Card */}
        <section className="liquid-glass-elevated rounded-3xl p-6 sm:p-8 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-emerald-500/10 blur-3xl"
          />
          <div className="relative z-10 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/[0.15] border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider">
                {icon}
                <span>{badge}</span>
              </span>
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                {LAST_UPDATED_LABEL}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
              {title}
            </h1>
            <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-2xl">
              {subtitle}
            </p>
          </div>
        </section>

        {/* Policy Body */}
        <article className="liquid-glass rounded-3xl p-6 sm:p-8 space-y-7 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          {children}
        </article>

        {/* Support Footer Card */}
        <section className="liquid-glass rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-emerald-500/25">
          <div className="space-y-1">
            <h2 className="text-sm font-extrabold text-zinc-950 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Questions about your data, account, or billing?</span>
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Our student support team replies fast via email and WhatsApp.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold"
            >
              <Mail className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{SUPPORT_EMAIL}</span>
            </a>
            <a
              href={SUPPORT_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="liquid-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp Support</span>
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      title="Privacy Policy"
      subtitle="How NaijaPass CBT collects, protects, and manages your student profile, practice history, and Mistake Bank data."
      badge="Student Data Protection"
      icon={<Lock className="w-3.5 h-3.5" />}
    >
      <section className="space-y-2.5">
        <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
          1. Information We Store in Supabase
        </h2>
        <p>
          When you create a free NaijaPass CBT student account, we store only the
          information required to personalise your Nigerian exam preparation and
          sync your progress securely across your phone and laptop via{' '}
          <strong className="text-zinc-950 dark:text-white">Supabase</strong>{' '}
          (protected by authentication and Row-Level Security):
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong className="text-zinc-950 dark:text-white">
              Account &amp; Profile Details:
            </strong>{' '}
            Full name, email address, class level (JSS 1 – SS 3), academic
            department, target exam (JAMB UTME, WAEC, NECO, Post-UTME), target
            subjects, and daily study goal.
          </li>
          <li>
            <strong className="text-zinc-950 dark:text-white">
              Exam Attempts &amp; Performance Analytics:
            </strong>{' '}
            Completed CBT test records, subject scores, UTME aggregate scores,
            study streaks, topic mastery progress, and Compete Leaderboard
            standings.
          </li>
          <li>
            <strong className="text-zinc-950 dark:text-white">
              Mistake Bank &amp; Bookmarks:
            </strong>{' '}
            Questions you missed or flagged so you can revise them and clear your
            Mistake Bank.
          </li>
          <li>
            <strong className="text-zinc-950 dark:text-white">
              Subscription &amp; Referral Records:
            </strong>{' '}
            Active plan tier (Free, Founding Beta, or Pro), expiry dates, and
            referral invite counts. We never store raw debit/credit card numbers
            or bank PINs on NaijaPass servers.
          </li>
        </ul>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
          2. Local Device Storage &amp; Offline Mode
        </h2>
        <p>
          If you use NaijaPass CBT as a Guest or download Offline Question Packs,
          your practice data and cached questions are stored locally in your
          browser&rsquo;s <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-white/10">localStorage</code>{' '}
          and Progressive Web App cache so you can practise with zero mobile
          data. When you sign in while online, queued offline exam attempts and
          Mistake Bank updates automatically sync to your Supabase account.
        </p>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
          3. How We Use Your Data
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Deliver tailored CBT mock simulations, adaptive post-exam drills, and
            AI Teacher step-by-step explanations.
          </li>
          <li>
            Display your chosen display name, class level, and earned points on
            the weekly/monthly Compete and Top Inviters leaderboards.
          </li>
          <li>
            Send important in-app study notifications, support replies, or billing
            confirmations.
          </li>
          <li>
            <strong className="text-zinc-950 dark:text-white">
              Zero Data Selling:
            </strong>{' '}
            We never sell, rent, or trade student emails or personal profiles to
            third-party advertisers.
          </li>
        </ul>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
          4. Data Security &amp; Retention
        </h2>
        <p>
          All traffic between your browser and NaijaPass CBT is encrypted over
          HTTPS/TLS. Passwords are hashed securely by Supabase Authentication and
          are never readable by NaijaPass staff. We retain your study history
          while your account remains active so you can track improvement through
          exam season.
        </p>
      </section>

      <section className="space-y-2.5 p-4 sm:p-5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/[0.08] border border-emerald-500/30">
        <h2 className="text-base font-extrabold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>5. Requesting Data Export or Account Deletion</span>
        </h2>
        <p className="text-zinc-800 dark:text-zinc-200">
          Students, parents, or guardians may request a copy or permanent
          deletion of their NaijaPass CBT account and all associated Supabase
          records (profile, exam attempts, and Mistake Bank) at any time by
          emailing{' '}
          <a
            href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
              'NaijaPass CBT Account Deletion Request'
            )}`}
            className="font-extrabold text-emerald-700 dark:text-emerald-300 underline underline-offset-2"
          >
            {SUPPORT_EMAIL}
          </a>{' '}
          from the registered email address. Verified deletion requests are
          completed within <strong className="text-zinc-950 dark:text-white">7 business days</strong>.
        </p>
      </section>
    </LegalPageShell>
  );
}

export function TermsOfServicePage() {
  return (
    <LegalPageShell
      title="Terms of Service"
      subtitle="Clear rules for fair CBT practice, AI Teacher usage, Compete leaderboard integrity, and digital subscription access on NaijaPass CBT."
      badge="Platform Terms"
      icon={<Scale className="w-3.5 h-3.5" />}
    >
      <section className="space-y-2.5">
        <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
          1. Acceptance &amp; Independent Educational Platform
        </h2>
        <p>
          By accessing or creating an account on{' '}
          <strong className="text-zinc-950 dark:text-white">NaijaPass CBT</strong>{' '}
          (<span className="font-mono text-xs">naijapass-cbt.vercel.app</span>),
          you agree to these Terms of Service. NaijaPass CBT is an independent
          Nigerian educational preparation platform and is not affiliated with,
          endorsed by, or officially connected to JAMB, WAEC, NECO, or any
          government examination board.
        </p>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
          2. Fair Use of CBT Practice &amp; AI Teacher
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Your account is for personal, non-commercial study. Please do not
            share one Pro account across multiple students or resell access to
            question packs or AI Teacher outputs.
          </li>
          <li>
            Automated scraping, bulk harvesting of past questions, or sending
            abusive/automated prompts to the AI Teacher endpoints is strictly
            prohibited and may result in temporary rate limits or account
            suspension.
          </li>
          <li>
            AI Teacher explanations and study summaries are designed as
            instructional study aids. Always verify critical syllabus details
            against official recommended textbooks and teachers.
          </li>
        </ul>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
          3. Compete Leaderboard &amp; Referral Integrity
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Rankings on the weekly and monthly{' '}
            <strong className="text-zinc-950 dark:text-white">
              Compete Leaderboard
            </strong>{' '}
            and{' '}
            <strong className="text-zinc-950 dark:text-white">
              Top Inviters Leaderboard
            </strong>{' '}
            must reflect genuine student effort and real classmate invitations.
          </li>
          <li>
            Creating fake/duplicate accounts to inflate referral milestones,
            using automated scripts, or submitting fraudulent exam data violates
            fair play. NaijaPass CBT reserves the right to audit, disqualify, or
            reset manipulated leaderboard scores and referral bonuses.
          </li>
        </ul>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
          4. Digital Subscription Access
        </h2>
        <p>
          Paid passes (including Monthly Pro and UTME Season Pass) grant digital
          access to premium study capabilities for the stated duration of your
          pass. Prices are stated transparently in Nigerian Naira (₦). During
          our Founding Beta window, eligible students receive complimentary
          access to core features as announced in the Subscription hub.
        </p>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
          5. Service Availability &amp; Contact
        </h2>
        <p>
          We strive for uninterrupted uptime and provide Offline Question Packs
          so students can practise even with unstable mobile networks. For
          questions regarding these Terms, contact{' '}
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="font-bold text-emerald-700 dark:text-emerald-400 underline underline-offset-2"
          >
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}

export function RefundPolicyPage() {
  return (
    <LegalPageShell
      title="Subscription & Refund Policy"
      subtitle="Transparent billing terms for NaijaPass Pro digital passes, payment verification, and our 48-hour resolution commitment."
      badge="Billing & Refunds"
      icon={<FileText className="w-3.5 h-3.5" />}
    >
      <section className="space-y-2.5">
        <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
          1. Digital Pass Plans &amp; Instant Access
        </h2>
        <p>
          NaijaPass CBT offers affordable, transparent digital study passes
          denominated in Nigerian Naira (₦), processed securely via authorized
          payment partners (such as Paystack) or verified direct transfers:
        </p>
        <div className="grid sm:grid-cols-3 gap-3.5 pt-1">
          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 space-y-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
              Weekly Pro Pass
            </p>
            <p className="text-lg font-black text-zinc-950 dark:text-white tabular-nums">
              ₦1,000{' '}
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                / 7 days
              </span>
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Full 7-day Pro access to unlimited questions, UTME mocks, AI
              Teacher, Study Assistant, and Offline Packs.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-emerald-400/50 space-y-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Monthly Pro Pass
            </p>
            <p className="text-lg font-black text-zinc-950 dark:text-white tabular-nums">
              ₦2,500{' '}
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                / 30 days
              </span>
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Full access to Unlimited AI Teacher, 4-subject UTME mocks, Offline
              Packs, and Mistake Bank analytics for 30 days.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-500/[0.08] border border-amber-400/40 space-y-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              3-Month UTME Season Pass
            </p>
            <p className="text-lg font-black text-zinc-950 dark:text-white tabular-nums">
              ₦6,000{' '}
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                / 90 days (3 months)
              </span>
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Best-value exam-season bundle covering 3 full months of Pro access
              through JAMB, WAEC, NECO, and Post-UTME.
            </p>
          </div>
        </div>
        <p className="pt-1">
          Digital passes activate immediately once payment confirmation is
          received. Passes do not impose hidden fees, and you may choose not to
          renew when your pass period ends.
        </p>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
          2. Eligibility for Refunds
        </h2>
        <p>
          Because NaijaPass Pro provides immediate digital access to premium
          practice banks, offline packs, and AI tutoring compute, completed and
          actively used digital passes are generally non-refundable once
          activated. However, we{' '}
          <strong className="text-zinc-950 dark:text-white">
            always issue a full refund or instant manual activation
          </strong>{' '}
          in any of the following cases:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong className="text-zinc-950 dark:text-white">
              Duplicate Charge:
            </strong>{' '}
            You were accidentally debited more than once for the same pass.
          </li>
          <li>
            <strong className="text-zinc-950 dark:text-white">
              Failed or Pending Transfer / Activation Error:
            </strong>{' '}
            Your bank or card was debited, but your NaijaPass Pro status did not
            activate.
          </li>
          <li>
            <strong className="text-zinc-950 dark:text-white">
              Unintended Purchase Before Use:
            </strong>{' '}
            You contact us within 48 hours of payment and have not yet consumed
            Pro features.
          </li>
        </ul>
      </section>

      <section className="space-y-2.5 p-4 sm:p-5 rounded-2xl bg-amber-50/70 dark:bg-amber-500/[0.08] border border-amber-500/35">
        <h2 className="text-base font-extrabold text-amber-800 dark:text-amber-300 flex items-center gap-2">
          <Clock className="w-4 h-4 shrink-0" />
          <span>3. 48-Hour Resolution Commitment</span>
        </h2>
        <p className="text-zinc-800 dark:text-zinc-200">
          Every verified report of a{' '}
          <strong className="text-zinc-950 dark:text-white">
            duplicate debit, failed transfer, or unactivated pass
          </strong>{' '}
          is investigated and resolved within{' '}
          <strong className="text-zinc-950 dark:text-white">48 hours</strong>.
          Approved refunds are returned to the original payment method or bank
          account (bank settlement times may take 1–3 business days after
          initiation).
        </p>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
          4. How to Reach Billing Support
        </h2>
        <p>
          For fast resolution, contact us with your{' '}
          <strong className="text-zinc-950 dark:text-white">
            registered email address
          </strong>
          ,{' '}
          <strong className="text-zinc-950 dark:text-white">
            payment reference or receipt screenshot
          </strong>
          , and the{' '}
          <strong className="text-zinc-950 dark:text-white">
            date/amount paid
          </strong>
          :
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong className="text-zinc-950 dark:text-white">
              WhatsApp Billing Desk:
            </strong>{' '}
            <a
              href={SUPPORT_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-emerald-700 dark:text-emerald-400 underline underline-offset-2"
            >
              {SUPPORT_WHATSAPP_DISPLAY}
            </a>{' '}
            (fastest response)
          </li>
          <li>
            <strong className="text-zinc-950 dark:text-white">
              Support Email:
            </strong>{' '}
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
                'NaijaPass CBT Billing / Refund Support'
              )}`}
              className="font-bold text-emerald-700 dark:text-emerald-400 underline underline-offset-2"
            >
              {SUPPORT_EMAIL}
            </a>
          </li>
        </ul>
      </section>
    </LegalPageShell>
  );
}
