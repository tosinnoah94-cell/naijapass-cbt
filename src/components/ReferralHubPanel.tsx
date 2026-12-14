import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Gift,
  LogIn,
  Medal,
  MessageCircle,
  RefreshCw,
  Share2,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  buildReferralLink,
  buildWhatsAppInviteUrl,
  fetchReferralLeaderboard,
  type ReferralLeaderboardEntry,
} from '../services/referralService';

interface ReferralHubPanelProps {
  studentName?: string;
  onOpenAuthModal: (tab?: 'login' | 'signup') => void;
}

interface ReferralMiniCardProps {
  studentName?: string;
  onOpenInviteHub: () => void;
  onOpenAuthModal: (tab?: 'login' | 'signup') => void;
}

const AMBASSADOR_TARGET = 3;
const LEGEND_TARGET = 10;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function ReferralHubPanel({
  studentName,
  onOpenAuthModal,
}: ReferralHubPanelProps) {
  const { user, profile } = useAuth();
  const [entries, setEntries] = useState<ReferralLeaderboardEntry[]>([]);
  const [loadingBoard, setLoadingBoard] = useState<boolean>(true);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const referralCode = profile?.referral_code ?? null;
  const referralCount = Math.max(0, profile?.referral_count ?? 0);

  const personalLink = useMemo(
    () => (referralCode ? buildReferralLink(referralCode) : ''),
    [referralCode]
  );

  const whatsappUrl = useMemo(
    () =>
      referralCode
        ? buildWhatsAppInviteUrl(
            referralCode,
            studentName || profile?.full_name
          )
        : '',
    [referralCode, studentName, profile?.full_name]
  );

  const loadLeaderboard = useCallback(async () => {
    setLoadingBoard(true);
    setBoardError(null);
    const result = await fetchReferralLeaderboard(user?.id ?? null);
    setEntries(result.entries);
    setBoardError(result.error);
    setLoadingBoard(false);
  }, [user?.id]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const handleCopyLink = async () => {
    if (!personalLink) return;
    const ok = await copyTextSafe(personalLink);
    if (ok) {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleCopyCode = async () => {
    if (!referralCode) return;
    const ok = await copyTextSafe(referralCode);
    if (ok) {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const progressPercent = Math.min(
    100,
    Math.round((referralCount / LEGEND_TARGET) * 100)
  );
  const ambassadorUnlocked = referralCount >= AMBASSADOR_TARGET;
  const legendUnlocked = referralCount >= LEGEND_TARGET;

  const currentRankEntry = useMemo(
    () => entries.find((e) => e.isCurrentUser) ?? null,
    [entries]
  );

  return (
    <div className="space-y-6">
      {/* =========================================================
          1. HERO INVITE & EARN CARD
      ========================================================= */}
      <section className="liquid-glass-elevated rounded-3xl p-5 sm:p-7 relative overflow-hidden border-emerald-500/30">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-emerald-500/[0.10] blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-amber-500/[0.08] blur-3xl"
        />

        <div className="relative z-10 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/[0.15] border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider">
                <Gift className="w-3.5 h-3.5 shrink-0" />
                <span>Invite Friends &amp; Earn Free Pro</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
                Share NaijaPass CBT With Your Classmates
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                Help your friends prepare for JAMB, WAEC, NECO &amp; Post-UTME
                with real past questions and AI Teacher explanations. Unlock
                ambassador badges and bonus Pro access as classmates join with
                your link.
              </p>
            </div>

            {user && (
              <div className="flex items-center gap-3 self-start rounded-2xl bg-zinc-50 dark:bg-[#09090B]/90 border border-zinc-200 dark:border-white/10 px-4 py-3 shrink-0">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.15] border border-emerald-500/35 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Your Invites
                  </p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-black text-zinc-950 dark:text-white tabular-nums leading-none">
                      {referralCount}
                    </span>
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      {legendUnlocked
                        ? 'UTME Legend'
                        : ambassadorUnlocked
                        ? 'Campus Ambassador'
                        : `${AMBASSADOR_TARGET - referralCount} to Ambassador`}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {!user ? (
            <div className="rounded-2xl bg-zinc-50 dark:bg-[#09090B]/85 border border-zinc-200 dark:border-white/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-zinc-950 dark:text-white">
                  Sign in to get your personal referral code
                </h3>
                <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                  Create a free NaijaPass account in 20 seconds to unlock your
                  unique invite link, track milestones, and climb the Top
                  Inviters board.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenAuthModal('signup')}
                className="liquid-btn-primary inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold shrink-0"
              >
                <LogIn className="w-4 h-4" />
                <span>Create Free Account</span>
              </button>
            </div>
          ) : (
            <div className="grid lg:grid-cols-12 gap-4">
              {/* Personal Code Box */}
              <div className="lg:col-span-4 rounded-2xl bg-zinc-50 dark:bg-[#09090B]/90 border border-zinc-200 dark:border-white/10 p-4 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Your Referral Code
                  </span>
                  {referralCode && (
                    <button
                      type="button"
                      onClick={() => void handleCopyCode()}
                      className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy Code</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
                <div className="font-mono text-2xl font-black tracking-wider text-zinc-950 dark:text-white tabular-nums">
                  {referralCode || 'Generating...'}
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Automatically applied when friends open your invite link.
                </p>
              </div>

              {/* Personal Link + Share Actions */}
              <div className="lg:col-span-8 rounded-2xl bg-zinc-50 dark:bg-[#09090B]/90 border border-zinc-200 dark:border-white/10 p-4 flex flex-col justify-between gap-3.5">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block mb-2">
                    Your Personal Invite Link
                  </span>
                  <div className="flex items-center gap-2 rounded-xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 px-3.5 py-2.5">
                    <span className="font-mono text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-200 truncate flex-1 select-all">
                      {personalLink || 'Sign in while online to sync your referral link'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!personalLink}
                    onClick={() => void handleCopyLink()}
                    className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all border disabled:opacity-50 ${
                      copiedLink
                        ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                        : 'liquid-btn-ghost'
                    }`}
                  >
                    {copiedLink ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>

                  {whatsappUrl ? (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="liquid-btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Share on WhatsApp</span>
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-zinc-200 dark:bg-white/10 text-zinc-500 dark:text-zinc-400">
                      <Share2 className="w-4 h-4" />
                      <span>Preparing Share Link...</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* =========================================================
          2. REFERRAL MILESTONES PROGRESS BAR
      ========================================================= */}
      <section className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
              <span>Referral Milestones &amp; Rewards</span>
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Every verified classmate who signs up via your link pushes you
              closer to free Pro access.
            </p>
          </div>
          <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
            {Math.min(referralCount, LEGEND_TARGET)} / {LEGEND_TARGET} Invites
          </span>
        </div>

        {/* Visual Progress Track */}
        <div className="space-y-2">
          <div className="relative h-3 w-full rounded-full bg-zinc-200 dark:bg-[#09090B] border border-zinc-300/70 dark:border-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-amber-400 transition-all duration-500"
              style={{ width: `${Math.max(referralCount > 0 ? 6 : 0, progressPercent)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500 dark:text-zinc-400 tabular-nums">
            <span>0 Invites</span>
            <span
              className={
                ambassadorUnlocked
                  ? 'text-emerald-700 dark:text-emerald-400 font-extrabold'
                  : ''
              }
            >
              3 Invites · Ambassador
            </span>
            <span
              className={
                legendUnlocked
                  ? 'text-amber-600 dark:text-amber-400 font-extrabold'
                  : ''
              }
            >
              10 Invites · UTME Legend
            </span>
          </div>
        </div>

        {/* Milestone Cards */}
        <div className="grid md:grid-cols-2 gap-4">
          {/* Tier 1: 3 Invites */}
          <div
            className={`rounded-2xl p-4 sm:p-5 border transition-colors ${
              ambassadorUnlocked
                ? 'bg-emerald-50/80 dark:bg-emerald-500/[0.12] border-emerald-500/45'
                : 'bg-zinc-50 dark:bg-white/[0.03] border-zinc-200 dark:border-white/10'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                    ambassadorUnlocked
                      ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-400/50 text-white dark:text-[#02130C]'
                      : 'bg-emerald-50 dark:bg-emerald-500/[0.12] border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 tabular-nums">
                    3 Invites
                  </p>
                  <h4 className="text-sm sm:text-base font-extrabold text-zinc-950 dark:text-white">
                    Campus Ambassador Badge
                  </h4>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold shrink-0 border tabular-nums ${
                  ambassadorUnlocked
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-zinc-100 dark:bg-white/[0.06] border-zinc-300 dark:border-white/10 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {ambassadorUnlocked
                  ? 'Unlocked'
                  : `${Math.max(0, AMBASSADOR_TARGET - referralCount)} left`}
              </span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-3 leading-relaxed">
              Earn the verified <strong className="text-zinc-950 dark:text-white">Campus Ambassador</strong> title plus{' '}
              <strong className="text-emerald-700 dark:text-emerald-300">
                +7 Days Bonus Pro
              </strong>{' '}
              when Pro billing launches.
            </p>
          </div>

          {/* Tier 2: 10 Invites */}
          <div
            className={`rounded-2xl p-4 sm:p-5 border transition-colors ${
              legendUnlocked
                ? 'bg-amber-50/80 dark:bg-amber-500/[0.12] border-amber-500/50'
                : 'bg-zinc-50 dark:bg-white/[0.03] border-zinc-200 dark:border-white/10'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                    legendUnlocked
                      ? 'bg-amber-500 border-amber-400 text-zinc-950'
                      : 'bg-amber-50 dark:bg-amber-500/[0.14] border-amber-500/35 text-amber-700 dark:text-amber-400'
                  }`}
                >
                  <Crown className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-400 tabular-nums">
                    10 Invites
                  </p>
                  <h4 className="text-sm sm:text-base font-extrabold text-zinc-950 dark:text-white">
                    UTME Legend Badge
                  </h4>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold shrink-0 border tabular-nums ${
                  legendUnlocked
                    ? 'bg-amber-500 text-zinc-950 border-amber-400'
                    : 'bg-zinc-100 dark:bg-white/[0.06] border-zinc-300 dark:border-white/10 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {legendUnlocked
                  ? 'Unlocked'
                  : `${Math.max(0, LEGEND_TARGET - referralCount)} left`}
              </span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-3 leading-relaxed">
              Unlock the prestigious <strong className="text-zinc-950 dark:text-white">UTME Legend</strong> crown and{' '}
              <strong className="text-amber-700 dark:text-amber-300">
                1 Month Free NaijaPass Pro
              </strong>{' '}
              (worth ₦1,500) credited to your student account.
            </p>
          </div>
        </div>
      </section>

      {/* =========================================================
          3. TOP INVITERS LEADERBOARD
      ========================================================= */}
      <section className="liquid-glass rounded-3xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-zinc-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/[0.14] border border-amber-400/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Trophy className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
                Top Inviters Leaderboard
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Student ambassadors helping the most classmates prepare for exam
                success
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {currentRankEntry && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/[0.16] border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold tabular-nums">
                You&rsquo;re #{currentRankEntry.rank}
              </span>
            )}
            <button
              type="button"
              onClick={() => void loadLeaderboard()}
              disabled={loadingBoard}
              className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingBoard ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {loadingBoard ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-12 rounded-xl bg-zinc-100 dark:bg-white/[0.05]"
              />
            ))}
          </div>
        ) : boardError ? (
          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-2.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-300">
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>{boardError}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadLeaderboard()}
              className="liquid-btn-ghost px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0"
            >
              Try Again
            </button>
          </div>
        ) : entries.length === 0 ? (
          <div className="p-8 sm:p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-500/[0.14] border border-amber-500/35 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
              <Crown className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h4 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
                Be the first to invite a classmate and claim #1!
              </h4>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Share your personal link in your class WhatsApp group to take
                the top spot on the Top Inviters Leaderboard.
              </p>
            </div>
            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="liquid-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Invite Classmates on WhatsApp</span>
              </a>
            ) : !user ? (
              <button
                type="button"
                onClick={() => onOpenAuthModal('signup')}
                className="liquid-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign Up &amp; Claim #1</span>
              </button>
            ) : null}
          </div>
        ) : (
          <div className="divide-y divide-zinc-200/80 dark:divide-white/[0.07]">
            {entries.map((entry) => {
              const badgeLabel =
                entry.referralCount >= LEGEND_TARGET
                  ? 'UTME Legend'
                  : entry.referralCount >= AMBASSADOR_TARGET
                  ? 'Ambassador'
                  : null;
              return (
                <div
                  key={`${entry.userId}-${entry.rank}`}
                  className={`px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                    entry.isCurrentUser
                      ? 'bg-emerald-50/85 dark:bg-emerald-500/[0.12]'
                      : 'hover:bg-zinc-50 dark:hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 text-center font-black text-sm tabular-nums shrink-0 ${
                        entry.rank === 1
                          ? 'text-amber-600 dark:text-amber-400'
                          : entry.rank === 2
                          ? 'text-zinc-600 dark:text-zinc-300'
                          : entry.rank === 3
                          ? 'text-amber-700 dark:text-amber-500'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {entry.rank === 1 ? (
                        <Crown className="w-4 h-4 mx-auto text-amber-500 dark:text-amber-400" />
                      ) : entry.rank === 2 ? (
                        <Medal className="w-4 h-4 mx-auto text-zinc-500 dark:text-zinc-300" />
                      ) : entry.rank === 3 ? (
                        <Award className="w-4 h-4 mx-auto text-amber-600 dark:text-amber-500" />
                      ) : (
                        `#${entry.rank}`
                      )}
                    </div>

                    <div
                      className={`w-9 h-9 rounded-xl text-xs font-extrabold flex items-center justify-center shrink-0 border ${
                        entry.isCurrentUser
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 border-emerald-500/45 text-emerald-800 dark:text-emerald-300'
                          : entry.rank === 1
                          ? 'bg-amber-500/20 border-amber-500/45 text-amber-700 dark:text-amber-300'
                          : 'bg-zinc-100 dark:bg-white/[0.06] border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-200'
                      }`}
                    >
                      {getInitials(entry.studentName)}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-extrabold text-zinc-950 dark:text-white truncate">
                          {entry.studentName}
                        </span>
                        {entry.isCurrentUser && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-600/15 dark:bg-emerald-500/20 border border-emerald-500/40 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300 shrink-0">
                            You
                          </span>
                        )}
                        {badgeLabel && (
                          <span
                            className={`hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 border ${
                              entry.referralCount >= LEGEND_TARGET
                                ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
                                : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {badgeLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {entry.classLevel}
                        {entry.department ? ` · ${entry.department}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-base font-black text-zinc-950 dark:text-white tabular-nums leading-none">
                      {entry.referralCount}
                    </p>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {entry.referralCount === 1 ? 'Invite' : 'Invites'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export function ReferralMiniCard({
  studentName,
  onOpenInviteHub,
  onOpenAuthModal,
}: ReferralMiniCardProps) {
  const { user, profile } = useAuth();
  const [copied, setCopied] = useState(false);

  const referralCode = profile?.referral_code ?? null;
  const referralCount = Math.max(0, profile?.referral_count ?? 0);
  const personalLink = referralCode ? buildReferralLink(referralCode) : '';
  const whatsappUrl = referralCode
    ? buildWhatsAppInviteUrl(referralCode, studentName || profile?.full_name)
    : '';

  const nextTarget =
    referralCount < AMBASSADOR_TARGET ? AMBASSADOR_TARGET : LEGEND_TARGET;
  const nextReward =
    referralCount < AMBASSADOR_TARGET
      ? 'Campus Ambassador (+7 Days Pro)'
      : referralCount < LEGEND_TARGET
      ? 'UTME Legend (1 Month Free Pro)'
      : 'UTME Legend Unlocked!';

  const handleCopy = async () => {
    if (!personalLink) return;
    const ok = await copyTextSafe(personalLink);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <section className="liquid-glass rounded-3xl p-5 sm:p-6 border-emerald-500/25 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="flex items-start gap-3.5 min-w-0">
        <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.15] border border-emerald-500/35 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
          <Gift className="w-5 h-5" />
        </div>
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm sm:text-base font-extrabold text-zinc-950 dark:text-white">
              Invite Friends &amp; Earn Free Pro
            </h3>
            {user && (
              <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold tabular-nums">
                {referralCount} / {nextTarget} Invites
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
            {user && referralCode ? (
              <>
                Code{' '}
                <strong className="font-mono text-emerald-700 dark:text-emerald-300">
                  {referralCode}
                </strong>{' '}
                · Next reward:{' '}
                <strong className="text-zinc-950 dark:text-white">
                  {nextReward}
                </strong>
              </>
            ) : (
              'Invite 3 classmates for Campus Ambassador (+7 Days Pro) or 10 for 1 Month Free Pro.'
            )}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {user && personalLink ? (
          <>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold"
            >
              {copied ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="liquid-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={onOpenInviteHub}
              className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold"
            >
              <span>Invite Hub</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onOpenInviteHub}
              className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold"
            >
              <span>View Rewards</span>
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => onOpenAuthModal('signup')}
                className="liquid-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Get My Link</span>
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
