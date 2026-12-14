import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Crown,
  FileText,
  Inbox,
  Loader2,
  Lock,
  Megaphone,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import BackButton from '../components/BackButton';
import ThemeToggle from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import {
  broadcastAdminAnnouncement,
  checkIsNaijapassAdmin,
  fetchAdminFeedback,
  fetchAdminOverview,
  fetchAdminUsers,
  replyToAdminFeedback,
  updateAdminUserTier,
  type AdminFeedbackRecord,
  type AdminOverviewStats,
  type AdminUserRecord,
} from '../services/adminService';
import type { SubscriptionTier } from '../types';

type AdminTabId = 'students' | 'feedback' | 'broadcast';
type TierFilter = 'all' | SubscriptionTier;
type FeedbackFilter = 'all' | 'open' | 'replied';

interface TierActionPreset {
  id: string;
  label: string;
  shortLabel: string;
  tier: SubscriptionTier;
  plan: string;
  days: number;
  tone: 'emerald' | 'gold' | 'neutral';
}

const TIER_ACTION_PRESETS: TierActionPreset[] = [
  {
    id: 'pro_30',
    label: 'Pro (30d)',
    shortLabel: 'Pro 30d',
    tier: 'pro',
    plan: 'pro_monthly',
    days: 30,
    tone: 'emerald',
  },
  {
    id: 'utme_90',
    label: 'UTME Season (90d)',
    shortLabel: 'Season 90d',
    tier: 'pro',
    plan: 'utme_season',
    days: 90,
    tone: 'gold',
  },
  {
    id: 'beta',
    label: 'Founding Beta',
    shortLabel: 'Beta',
    tier: 'beta',
    plan: 'founding_beta',
    days: 0,
    tone: 'gold',
  },
  {
    id: 'free',
    label: 'Free',
    shortLabel: 'Free',
    tier: 'free',
    plan: 'free',
    days: 0,
    tone: 'neutral',
  },
];

const FEEDBACK_CATEGORY_LABELS: Record<
  string,
  { label: string; className: string }
> = {
  bug: {
    label: 'Bug Report',
    className:
      'bg-red-50 dark:bg-red-500/15 border-red-300 dark:border-red-500/35 text-red-700 dark:text-red-300',
  },
  question_issue: {
    label: 'Wrong Answer / Formula',
    className:
      'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/35 text-amber-800 dark:text-amber-300',
  },
  feature: {
    label: 'Feature Idea',
    className:
      'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300',
  },
  general: {
    label: 'General',
    className:
      'bg-zinc-100 dark:bg-white/[0.07] border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-300',
  },
};

function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTimeShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-NG', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getTierBadgeMeta(tier: SubscriptionTier): {
  label: string;
  className: string;
} {
  if (tier === 'pro') {
    return {
      label: 'Pro',
      className:
        'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300',
    };
  }
  if (tier === 'beta') {
    return {
      label: 'Founding Beta',
      className:
        'bg-amber-50 dark:bg-amber-500/15 border-amber-500/45 text-amber-800 dark:text-amber-300',
    };
  }
  return {
    label: 'Free',
    className:
      'bg-zinc-100 dark:bg-white/[0.07] border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-300',
  };
}

export default function AdminDashboard() {
  const { user, loading: authLoading } = useAuth();

  // Server-authoritative verification on mount
  const [verifyingAccess, setVerifyingAccess] = useState<boolean>(true);
  const [hasAdminAccess, setHasAdminAccess] = useState<boolean>(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTabId>('students');
  const [loadingData, setLoadingData] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [feedbackList, setFeedbackList] = useState<AdminFeedbackRecord[]>([]);

  // Students tab filters & loading
  const [userSearch, setUserSearch] = useState<string>('');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [updatingActionId, setUpdatingActionId] = useState<string | null>(null);

  // Feedback tab state
  const [feedbackFilter, setFeedbackFilter] = useState<FeedbackFilter>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReplyId, setSendingReplyId] = useState<string | null>(null);

  // Broadcast tab state
  const [broadcastTitle, setBroadcastTitle] = useState<string>('');
  const [broadcastMessage, setBroadcastMessage] = useState<string>('');
  const [confirmBroadcastOpen, setConfirmBroadcastOpen] =
    useState<boolean>(false);
  const [sendingBroadcast, setSendingBroadcast] = useState<boolean>(false);

  // Toast notifications
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const showToast = useCallback(
    (type: 'success' | 'error', message: string) => {
      setToast({ type, message });
      window.setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 4800);
    },
    []
  );

  const loadAllAdminData = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = Boolean(options?.silent);
      if (silent) {
        setRefreshing(true);
      } else {
        setLoadingData(true);
      }
      setLoadError(null);

      const [overviewRes, usersRes, feedbackRes] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminUsers(),
        fetchAdminFeedback(),
      ]);

      const errors = [
        overviewRes.error,
        usersRes.error,
        feedbackRes.error,
      ].filter((e): e is string => Boolean(e));

      if (overviewRes.data) {
        setOverview(overviewRes.data);
      }
      if (!usersRes.error) {
        setUsers(usersRes.items);
      }
      if (!feedbackRes.error) {
        setFeedbackList(feedbackRes.items);
      }

      if (errors.length > 0) {
        setLoadError(errors[0]);
      }

      setLoadingData(false);
      setRefreshing(false);
    },
    []
  );

  // Verify admin access directly via supabase.rpc('is_naijapass_admin') on mount
  useEffect(() => {
    let cancelled = false;

    if (authLoading) {
      return;
    }

    if (!user) {
      setHasAdminAccess(false);
      setVerifyingAccess(false);
      return;
    }

    setVerifyingAccess(true);
    void checkIsNaijapassAdmin().then((allowed) => {
      if (cancelled) return;
      setHasAdminAccess(allowed === true);
      setVerifyingAccess(false);
      if (allowed === true) {
        void loadAllAdminData();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [user, authLoading, loadAllAdminData]);

  // Filtered students list
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((student) => {
      if (tierFilter !== 'all' && student.subscriptionTier !== tierFilter) {
        return false;
      }
      if (!q) return true;
      return (
        student.fullName.toLowerCase().includes(q) ||
        student.email.toLowerCase().includes(q) ||
        student.classLevel.toLowerCase().includes(q) ||
        student.department.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, tierFilter]);

  // Filtered feedback list
  const openFeedbackCount = useMemo(
    () =>
      overview?.openFeedback ??
      feedbackList.filter((f) => f.status === 'open').length,
    [overview?.openFeedback, feedbackList]
  );

  const filteredFeedback = useMemo(() => {
    if (feedbackFilter === 'all') return feedbackList;
    if (feedbackFilter === 'open') {
      return feedbackList.filter((item) => item.status === 'open');
    }
    return feedbackList.filter((item) => item.status !== 'open');
  }, [feedbackList, feedbackFilter]);

  // Action: Update student subscription tier
  const handleUpdateUserTier = async (
    student: AdminUserRecord,
    preset: TierActionPreset
  ) => {
    if (updatingUserId) return;
    setUpdatingUserId(student.id);
    setUpdatingActionId(`${student.id}:${preset.id}`);

    const res = await updateAdminUserTier({
      userId: student.id,
      tier: preset.tier,
      plan: preset.plan,
      days: preset.days,
    });

    setUpdatingUserId(null);
    setUpdatingActionId(null);

    if (!res.ok) {
      showToast(
        'error',
        res.error || `Failed to update ${student.fullName}'s plan.`
      );
      return;
    }

    showToast(
      'success',
      `Updated ${student.fullName} to ${preset.label}.`
    );
    await loadAllAdminData({ silent: true });
  };

  // Action: Reply to student feedback
  const handleSendFeedbackReply = async (item: AdminFeedbackRecord) => {
    const draft = (replyDrafts[item.id] || '').trim();
    if (!draft) {
      showToast('error', 'Please type a reply message before sending.');
      return;
    }

    setSendingReplyId(item.id);
    const res = await replyToAdminFeedback({
      feedbackId: item.id,
      replyText: draft,
    });
    setSendingReplyId(null);

    if (!res.ok) {
      showToast(
        'error',
        res.error || 'Could not deliver reply to student Notification Bell.'
      );
      return;
    }

    setReplyDrafts((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });

    // Immediately show saved reply locally while refreshing overview & inbox
    setFeedbackList((prev) =>
      prev.map((entry) =>
        entry.id === item.id
          ? {
              ...entry,
              status: 'replied',
              adminReply: draft,
              repliedAt: new Date().toISOString(),
            }
          : entry
      )
    );

    showToast(
      'success',
      `Reply delivered to ${item.studentName}'s Notification Bell.`
    );
    await loadAllAdminData({ silent: true });
  };

  // Action: Send broadcast announcement
  const handleConfirmBroadcast = async () => {
    if (sendingBroadcast) return;
    setSendingBroadcast(true);

    const res = await broadcastAdminAnnouncement({
      title: broadcastTitle,
      message: broadcastMessage,
    });

    setSendingBroadcast(false);
    setConfirmBroadcastOpen(false);

    if (!res.ok) {
      showToast(
        'error',
        res.error || 'Failed to broadcast announcement to students.'
      );
      return;
    }

    const countLabel =
      res.recipientCount !== null
        ? `${res.recipientCount.toLocaleString()} ${
            res.recipientCount === 1 ? 'student' : 'students'
          }`
        : `${(overview?.totalUsers ?? users.length).toLocaleString()} students`;

    setBroadcastTitle('');
    setBroadcastMessage('');
    showToast(
      'success',
      `Announcement sent! Delivered to ${countLabel}'s Notification Bell.`
    );
  };

  // =========================================================
  // GUARD STATE 1: VERIFYING ACCESS
  // =========================================================
  if (authLoading || verifyingAccess) {
    return (
      <div className="min-h-screen liquid-canvas text-zinc-950 dark:text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-400/50 dark:border-amber-500/35 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-extrabold text-zinc-950 dark:text-white">
              Verifying Admin Access
            </h1>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Checking administrator privileges with NaijaPass Cloud...
            </p>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================
  // GUARD STATE 2: ACCESS RESTRICTED (NON-ADMIN OR GUEST)
  // =========================================================
  if (!hasAdminAccess) {
    return (
      <div className="min-h-screen liquid-canvas text-zinc-950 dark:text-white flex flex-col">
        <header className="h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between border-b border-zinc-200 dark:border-white/10 np-header">
          <BackButton label="Back to Dashboard" to="/dashboard" />
          <ThemeToggle compact />
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-7 sm:p-8 text-center space-y-5 shadow-sm">
            <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-500/15 border border-red-300 dark:border-red-500/35 text-red-600 dark:text-red-400 mx-auto flex items-center justify-center">
              <Lock className="w-6 h-6" />
            </div>

            <div className="space-y-2">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
                Access Restricted
              </h1>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {user
                  ? 'Your current account does not have administrator permissions for the NaijaPass Admin Console.'
                  : 'You must be signed in with an authorized administrator account to access this console.'}
              </p>
            </div>

            <div className="pt-1 flex justify-center">
              <BackButton label="Back to Dashboard" to="/dashboard" />
            </div>
          </div>
        </main>
      </div>
    );
  }

  // =========================================================
  // AUTHORIZED ADMIN CONSOLE
  // =========================================================
  const planBetaCount = overview?.betaUsers ?? 0;
  const planProCount = overview?.proUsers ?? 0;
  const planFreeCount = overview?.freeUsers ?? 0;

  return (
    <div className="min-h-screen liquid-canvas text-zinc-950 dark:text-white flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 np-header border-b border-zinc-200 dark:border-white/10 px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BackButton label="Back to Dashboard" to="/dashboard" variant="compact" />
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-400/60 dark:border-amber-500/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-zinc-950 dark:text-white truncate">
                  NaijaPass Admin Console
                </h1>
                <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate hidden sm:block">
                  Signed in as {user?.email}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={refreshing || loadingData}
              onClick={() => void loadAllAdminData({ silent: true })}
              className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 ${
                  refreshing || loadingData ? 'animate-spin' : ''
                }`}
              />
              <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Load Error Banner */}
        {loadError && (
          <div className="rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-300 dark:border-red-500/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs font-bold text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadAllAdminData()}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold transition-colors"
            >
              Retry
            </button>
          </div>
        )}

        {/* =========================================================
            1. OVERVIEW KPI BENTO ROW (admin_get_overview)
        ========================================================= */}
        <section
          aria-label="Platform overview metrics"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
        >
          {/* KPI 1: Total Students */}
          <div className="rounded-2xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-5 flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                Total Students
              </p>
              {loadingData && !overview ? (
                <div className="h-8 w-20 rounded-lg bg-zinc-200 dark:bg-white/10 animate-pulse" />
              ) : (
                <p className="text-2xl sm:text-3xl font-extrabold text-zinc-950 dark:text-white tabular-nums tracking-tight">
                  {(overview?.totalUsers ?? users.length).toLocaleString()}
                </p>
              )}
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Registered cloud accounts
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </div>

          {/* KPI 2: Exams Today */}
          <div className="rounded-2xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-5 flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                Exams Today
              </p>
              {loadingData && !overview ? (
                <div className="h-8 w-20 rounded-lg bg-zinc-200 dark:bg-white/10 animate-pulse" />
              ) : (
                <p className="text-2xl sm:text-3xl font-extrabold text-zinc-950 dark:text-white tabular-nums tracking-tight">
                  {(overview?.examsToday ?? 0).toLocaleString()}
                </p>
              )}
              <p className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 tabular-nums">
                Total exams: {(overview?.totalExams ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
          </div>

          {/* KPI 3: Open Feedback */}
          <button
            type="button"
            onClick={() => setActiveTab('feedback')}
            className={`rounded-2xl p-5 flex items-start justify-between gap-3 text-left transition-colors border ${
              openFeedbackCount > 0
                ? 'bg-amber-50/70 dark:bg-amber-500/[0.08] border-amber-400/70 dark:border-amber-500/45 hover:border-amber-500'
                : 'bg-white dark:bg-[#121216] border-zinc-200 dark:border-white/10 hover:border-emerald-500/40'
            }`}
          >
            <div className="space-y-1.5 min-w-0">
              <p
                className={`text-xs font-bold ${
                  openFeedbackCount > 0
                    ? 'text-amber-800 dark:text-amber-300'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                Open Feedback
              </p>
              {loadingData && !overview ? (
                <div className="h-8 w-16 rounded-lg bg-zinc-200 dark:bg-white/10 animate-pulse" />
              ) : (
                <p
                  className={`text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight ${
                    openFeedbackCount > 0
                      ? 'text-red-700 dark:text-amber-300'
                      : 'text-zinc-950 dark:text-white'
                  }`}
                >
                  {openFeedbackCount.toLocaleString()}
                </p>
              )}
              <p className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                {openFeedbackCount > 0
                  ? 'Needs reply · Click to view'
                  : 'Inbox cleared'}
              </p>
            </div>
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                openFeedbackCount > 0
                  ? 'bg-red-50 dark:bg-red-500/20 border-red-300 dark:border-red-500/40 text-red-700 dark:text-red-300'
                  : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {openFeedbackCount > 0 ? (
                <ShieldAlert className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              )}
            </div>
          </button>

          {/* KPI 4: Plan Breakdown */}
          <div className="rounded-2xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                Plan Breakdown
              </p>
              <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            </div>

            {loadingData && !overview ? (
              <div className="grid grid-cols-3 gap-2">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="h-11 rounded-xl bg-zinc-200 dark:bg-white/10 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300/80 dark:border-amber-500/30 px-2 py-2">
                  <p className="text-[10px] font-extrabold text-amber-800 dark:text-amber-300">
                    Beta
                  </p>
                  <p className="text-base font-extrabold text-zinc-950 dark:text-white tabular-nums">
                    {planBetaCount.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300/80 dark:border-emerald-500/30 px-2 py-2">
                  <p className="text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                    Pro
                  </p>
                  <p className="text-base font-extrabold text-zinc-950 dark:text-white tabular-nums">
                    {planProCount.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl bg-zinc-100 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/10 px-2 py-2">
                  <p className="text-[10px] font-extrabold text-zinc-600 dark:text-zinc-400">
                    Free
                  </p>
                  <p className="text-base font-extrabold text-zinc-950 dark:text-white tabular-nums">
                    {planFreeCount.toLocaleString()}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* =========================================================
            2. NAVIGATION TABS
        ========================================================= */}
        <div
          role="tablist"
          aria-label="Admin Console Sections"
          className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-zinc-100 dark:bg-[#121216] border border-zinc-200 dark:border-white/10 overflow-x-auto no-scrollbar"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'students'}
            onClick={() => setActiveTab('students')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'students'
                ? 'bg-white dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/45 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white border border-transparent'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>Students &amp; Subscriptions</span>
            <span className="text-[11px] font-bold opacity-80 tabular-nums">
              ({users.length})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'feedback'}
            onClick={() => setActiveTab('feedback')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'feedback'
                ? 'bg-white dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/45 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white border border-transparent'
            }`}
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span>Feedback Inbox</span>
            {openFeedbackCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-red-500 text-white text-[10px] font-extrabold tabular-nums">
                {openFeedbackCount}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'broadcast'}
            onClick={() => setActiveTab('broadcast')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'broadcast'
                ? 'bg-white dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/45 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white border border-transparent'
            }`}
          >
            <Megaphone className="w-4 h-4 shrink-0" />
            <span>Broadcast Announcement</span>
          </button>
        </div>

        {/* =========================================================
            TAB 1: STUDENTS & SUBSCRIPTIONS
        ========================================================= */}
        {activeTab === 'students' && (
          <section className="rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search by student name, email, or class (e.g. SS3)..."
                  className="liquid-input w-full pl-10 pr-9 py-2.5 rounded-xl text-xs sm:text-sm font-medium"
                />
                {userSearch && (
                  <button
                    type="button"
                    onClick={() => setUserSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: 'all', label: 'All Plans' },
                    { id: 'beta', label: 'Founding Beta' },
                    { id: 'pro', label: 'Pro' },
                    { id: 'free', label: 'Free' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTierFilter(item.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors whitespace-nowrap ${
                      tierFilter === item.id
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                        : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {loadingData && users.length === 0 ? (
              <div className="space-y-3">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-14 rounded-2xl bg-zinc-100 dark:bg-white/[0.04] animate-pulse"
                  />
                ))}
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2 border border-dashed border-zinc-200 dark:border-white/10 rounded-2xl">
                <Users className="w-7 h-7 text-zinc-400 mx-auto" />
                <p className="text-sm font-extrabold text-zinc-950 dark:text-white">
                  No matching students found
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Try clearing your search query or switching the plan filter.
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table View */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-white/10 text-[11px] font-extrabold text-zinc-500 dark:text-zinc-400">
                        <th className="py-3 pr-4">Student</th>
                        <th className="py-3 px-3">Class / Dept</th>
                        <th className="py-3 px-3 text-right">Exams</th>
                        <th className="py-3 px-3">Joined</th>
                        <th className="py-3 px-3">Current Plan</th>
                        <th className="py-3 pl-3 text-right">Quick Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-white/10 text-xs">
                      {filteredUsers.map((student) => {
                        const badge = getTierBadgeMeta(
                          student.subscriptionTier
                        );
                        const isRowBusy = updatingUserId === student.id;
                        return (
                          <tr
                            key={student.id}
                            className="hover:bg-zinc-50 dark:hover:bg-white/[0.02] transition-colors"
                          >
                            <td className="py-3.5 pr-4">
                              <p className="font-extrabold text-zinc-950 dark:text-white">
                                {student.fullName}
                              </p>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                {student.email || 'No email'}
                              </p>
                            </td>
                            <td className="py-3.5 px-3 text-zinc-700 dark:text-zinc-300 font-semibold whitespace-nowrap">
                              <span>{student.classLevel}</span>
                              {student.department && (
                                <span className="text-zinc-400 dark:text-zinc-500">
                                  {' '}
                                  · {student.department}
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-3 text-right font-extrabold text-zinc-950 dark:text-white tabular-nums">
                              {student.examsCount}
                            </td>
                            <td className="py-3.5 px-3 text-zinc-600 dark:text-zinc-400 font-medium tabular-nums whitespace-nowrap">
                              {formatDateShort(student.createdAt)}
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <div className="space-y-1">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${badge.className}`}
                                >
                                  {student.subscriptionTier === 'pro' ? (
                                    <Zap className="w-3 h-3" />
                                  ) : student.subscriptionTier === 'beta' ? (
                                    <Crown className="w-3 h-3" />
                                  ) : null}
                                  <span>{badge.label}</span>
                                </span>
                                {student.subscriptionTier === 'pro' &&
                                  student.subscriptionExpiresAt && (
                                    <p className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 tabular-nums">
                                      Exp:{' '}
                                      {formatDateShort(
                                        student.subscriptionExpiresAt
                                      )}
                                    </p>
                                  )}
                              </div>
                            </td>
                            <td className="py-3.5 pl-3">
                              <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                {TIER_ACTION_PRESETS.map((preset) => {
                                  const actionKey = `${student.id}:${preset.id}`;
                                  const isThisSaving =
                                    updatingActionId === actionKey;
                                  const btnStyle =
                                    preset.tone === 'emerald'
                                      ? 'bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-600 hover:text-white dark:hover:bg-emerald-500 dark:hover:text-[#02130C] border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                      : preset.tone === 'gold'
                                      ? 'bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-500 hover:text-zinc-950 border-amber-500/40 text-amber-800 dark:text-amber-300'
                                      : 'bg-zinc-100 dark:bg-white/[0.06] hover:bg-zinc-200 dark:hover:bg-white/15 border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-300';

                                  return (
                                    <button
                                      key={preset.id}
                                      type="button"
                                      disabled={Boolean(updatingUserId)}
                                      onClick={() =>
                                        void handleUpdateUserTier(
                                          student,
                                          preset
                                        )
                                      }
                                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-extrabold whitespace-nowrap transition-colors disabled:opacity-50 ${btnStyle}`}
                                    >
                                      {isThisSaving && (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      )}
                                      <span>{preset.label}</span>
                                    </button>
                                  );
                                })}
                                {isRowBusy && !updatingActionId && (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile & Tablet Card View */}
                <div className="lg:hidden space-y-3">
                  {filteredUsers.map((student) => {
                    const badge = getTierBadgeMeta(student.subscriptionTier);
                    return (
                      <div
                        key={student.id}
                        className="rounded-2xl bg-zinc-50 dark:bg-[#09090B]/70 border border-zinc-200 dark:border-white/10 p-4 space-y-3.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-zinc-950 dark:text-white truncate">
                              {student.fullName}
                            </p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                              {student.email || 'No email'}
                            </p>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border shrink-0 ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                          <span>
                            {student.classLevel}
                            {student.department
                              ? ` · ${student.department}`
                              : ''}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            <strong className="text-zinc-950 dark:text-white">
                              {student.examsCount}
                            </strong>{' '}
                            exams
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Joined {formatDateShort(student.createdAt)}</span>
                          {student.subscriptionTier === 'pro' &&
                            student.subscriptionExpiresAt && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  Exp{' '}
                                  {formatDateShort(
                                    student.subscriptionExpiresAt
                                  )}
                                </span>
                              </>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-200 dark:border-white/10">
                          {TIER_ACTION_PRESETS.map((preset) => {
                            const actionKey = `${student.id}:${preset.id}`;
                            const isThisSaving =
                              updatingActionId === actionKey;
                            const btnStyle =
                              preset.tone === 'emerald'
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                : preset.tone === 'gold'
                                ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
                                : 'bg-white dark:bg-white/[0.06] border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-300';
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                disabled={Boolean(updatingUserId)}
                                onClick={() =>
                                  void handleUpdateUserTier(student, preset)
                                }
                                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors disabled:opacity-50 ${btnStyle}`}
                              >
                                {isThisSaving && (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                )}
                                <span>{preset.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        )}

        {/* =========================================================
            TAB 2: FEEDBACK INBOX
        ========================================================= */}
        {activeTab === 'feedback' && (
          <section className="rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                  Student Feedback &amp; Bug Reports
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Open items appear first. Replies push directly to the student’s
                  in-app Notification Bell.
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${feedbackList.length})` },
                    {
                      id: 'open',
                      label: `Open (${
                        feedbackList.filter((f) => f.status === 'open').length
                      })`,
                    },
                    {
                      id: 'replied',
                      label: `Replied (${
                        feedbackList.filter((f) => f.status !== 'open').length
                      })`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFeedbackFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors whitespace-nowrap tabular-nums ${
                      feedbackFilter === tab.id
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                        : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {loadingData && feedbackList.length === 0 ? (
              <div className="space-y-3">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="h-32 rounded-2xl bg-zinc-100 dark:bg-white/[0.04] animate-pulse"
                  />
                ))}
              </div>
            ) : filteredFeedback.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2 border border-dashed border-zinc-200 dark:border-white/10 rounded-2xl">
                <Inbox className="w-7 h-7 text-zinc-400 mx-auto" />
                <p className="text-sm font-extrabold text-zinc-950 dark:text-white">
                  No feedback reports in this view
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Student bug reports, wrong-answer flags, and ideas will appear
                  here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredFeedback.map((item) => {
                  const isOpen = item.status === 'open';
                  const catMeta =
                    FEEDBACK_CATEGORY_LABELS[item.category] ||
                    FEEDBACK_CATEGORY_LABELS.general;
                  const draftValue = replyDrafts[item.id] ?? '';
                  const isSending = sendingReplyId === item.id;

                  return (
                    <article
                      key={item.id}
                      className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
                        isOpen
                          ? 'bg-zinc-50 dark:bg-[#09090B]/70 border-amber-400/55 dark:border-amber-500/35'
                          : 'bg-zinc-50/60 dark:bg-[#09090B]/40 border-zinc-200 dark:border-white/10'
                      }`}
                    >
                      {/* Header Row */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                                isOpen
                                  ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-400 dark:border-amber-500/45 text-amber-800 dark:text-amber-300'
                                  : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-400 dark:border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {isOpen ? 'Open' : 'Replied'}
                            </span>
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${catMeta.className}`}
                            >
                              {catMeta.label}
                            </span>
                            {item.pageUrl && (
                              <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                                {item.pageUrl}
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-extrabold text-zinc-950 dark:text-white">
                            {item.studentName}
                            {item.studentEmail && (
                              <span className="font-medium text-xs text-zinc-500 dark:text-zinc-400">
                                {' '}
                                · {item.studentEmail}
                              </span>
                            )}
                          </p>
                        </div>

                        <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                          {formatDateTimeShort(item.createdAt)}
                        </span>
                      </div>

                      {/* Student Message */}
                      <p className="text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line break-words">
                        {item.message}
                      </p>

                      {/* Saved Admin Reply */}
                      {item.adminReply && (
                        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/30 p-3.5 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400">
                            <span className="inline-flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Sent to Student Bell</span>
                            </span>
                            {item.repliedAt && (
                              <span className="font-semibold opacity-80 tabular-nums">
                                {formatDateTimeShort(item.repliedAt)}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-emerald-950 dark:text-zinc-100 leading-relaxed whitespace-pre-line">
                            {item.adminReply}
                          </p>
                        </div>
                      )}

                      {/* Inline Reply Composer */}
                      <div className="pt-2 border-t border-zinc-200 dark:border-white/10 space-y-2.5">
                        <textarea
                          rows={2}
                          value={draftValue}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          placeholder={
                            item.adminReply
                              ? 'Send a follow-up reply to this student...'
                              : 'Write a clear, helpful reply to send straight to the student’s Notification Bell...'
                          }
                          className="liquid-input w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm resize-y"
                        />
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {item.userId
                              ? 'Delivers directly to student’s bell & marks report replied'
                              : 'Guest report (saved in admin log)'}
                          </span>
                          <button
                            type="button"
                            disabled={isSending || !draftValue.trim()}
                            onClick={() => void handleSendFeedbackReply(item)}
                            className="liquid-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap disabled:opacity-50"
                          >
                            {isSending ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {isSending
                                ? 'Sending...'
                                : 'Send Reply to Student Bell'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* =========================================================
            TAB 3: BROADCAST ANNOUNCEMENT
        ========================================================= */}
        {activeTab === 'broadcast' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Composer Form */}
            <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-5 sm:p-6 space-y-5">
              <div className="space-y-1">
                <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                  Broadcast Announcement to All Students
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Push an instant notification into every registered student’s
                  Dashboard Notification Bell.
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="broadcast-title"
                    className="block text-xs font-extrabold text-zinc-700 dark:text-zinc-300"
                  >
                    Announcement Title
                  </label>
                  <input
                    id="broadcast-title"
                    type="text"
                    maxLength={120}
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                    placeholder="New 2025 JAMB Past Questions Added!"
                    className="liquid-input w-full px-4 py-3 rounded-xl text-sm font-bold"
                  />
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 text-right tabular-nums">
                    {broadcastTitle.length}/120
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="broadcast-message"
                    className="block text-xs font-extrabold text-zinc-700 dark:text-zinc-300"
                  >
                    Message
                  </label>
                  <textarea
                    id="broadcast-message"
                    rows={5}
                    maxLength={800}
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                    placeholder="We just added fresh 2025 JAMB & WAEC past questions across Physics, Chemistry, Biology, and Use of English. Launch a timed 4-Subject UTME Mock today!"
                    className="liquid-input w-full px-4 py-3 rounded-xl text-sm leading-relaxed resize-y"
                  />
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 text-right tabular-nums">
                    {broadcastMessage.length}/800
                  </p>
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 tabular-nums">
                    Audience:{' '}
                    <strong className="text-zinc-950 dark:text-white">
                      {(overview?.totalUsers ?? users.length).toLocaleString()}{' '}
                      registered students
                    </strong>
                  </span>

                  <button
                    type="button"
                    disabled={
                      sendingBroadcast ||
                      !broadcastTitle.trim() ||
                      !broadcastMessage.trim()
                    }
                    onClick={() => setConfirmBroadcastOpen(true)}
                    className="liquid-btn-primary inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-xs sm:text-sm font-extrabold whitespace-nowrap disabled:opacity-50"
                  >
                    <Megaphone className="w-4 h-4 shrink-0" />
                    <span>Send to All Students</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Live Student Notification Bell Preview */}
            <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-5 sm:p-6 space-y-4">
              <div className="space-y-0.5">
                <h3 className="text-sm font-extrabold text-zinc-950 dark:text-white">
                  Live Student Bell Preview
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Exactly how this announcement will appear inside the Dashboard
                  Notification Bell
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-200 dark:border-white/15 bg-white dark:bg-[#09090B] overflow-hidden shadow-sm">
                {/* Mock Popover Header */}
                <div className="px-4 py-3 border-b border-zinc-200 dark:border-white/10 flex items-center justify-between bg-zinc-50 dark:bg-white/[0.03]">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-950 dark:text-white">
                      Notifications
                    </span>
                    <span className="text-[11px] font-extrabold text-red-600 dark:text-red-400">
                      · 1 unread
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
                    Preview
                  </span>
                </div>

                {/* Mock Unread Notification Row */}
                <div className="px-4 py-3.5 bg-emerald-50/70 dark:bg-emerald-500/[0.10] flex items-start gap-3">
                  <span
                    className="w-2 h-2 rounded-full mt-1.5 shrink-0 bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.65)]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-extrabold text-zinc-950 dark:text-white leading-snug break-words">
                        {broadcastTitle.trim() ||
                          'New 2025 JAMB Past Questions Added!'}
                      </p>
                      <span className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 shrink-0">
                        Just now
                      </span>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed whitespace-pre-line break-words">
                      {broadcastMessage.trim() ||
                        'Your announcement message will appear here cleanly formatted for every student.'}
                    </p>
                    <span className="inline-block text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                      Tap to mark as read
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* =========================================================
          CONFIRMATION MODAL FOR BROADCAST ANNOUNCEMENT
      ========================================================= */}
      {confirmBroadcastOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-broadcast-heading"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/15 p-6 space-y-5 shadow-2xl animate-modal-in">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-400/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Megaphone className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="confirm-broadcast-heading"
                    className="text-base font-extrabold text-zinc-950 dark:text-white"
                  >
                    Confirm Broadcast
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    Will notify all{' '}
                    {(overview?.totalUsers ?? users.length).toLocaleString()}{' '}
                    registered students
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={sendingBroadcast}
                onClick={() => setConfirmBroadcastOpen(false)}
                aria-label="Close confirmation dialog"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-zinc-50 dark:bg-[#09090B] border border-zinc-200 dark:border-white/10 p-4 space-y-1.5">
              <p className="text-xs font-extrabold text-zinc-950 dark:text-white">
                {broadcastTitle.trim()}
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                {broadcastMessage.trim()}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={sendingBroadcast}
                onClick={() => setConfirmBroadcastOpen(false)}
                className="liquid-btn-ghost px-4 py-2.5 rounded-xl text-xs font-extrabold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sendingBroadcast}
                onClick={() => void handleConfirmBroadcast()}
                className="liquid-btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-extrabold disabled:opacity-60"
              >
                {sendingBroadcast ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>
                  {sendingBroadcast ? 'Broadcasting...' : 'Confirm & Send Now'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          TOAST NOTIFICATION
      ========================================================= */}
      {toast && (
        <div
          role="status"
          className={`animate-toast-in fixed bottom-5 right-4 sm:right-5 z-50 max-w-sm liquid-glass-elevated px-4 py-3 rounded-2xl flex items-center gap-2.5 text-xs font-bold border ${
            toast.type === 'success'
              ? 'border-emerald-500/45 text-zinc-900 dark:text-zinc-100'
              : 'border-red-500/45 text-red-700 dark:text-red-300'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="p-1 rounded-lg text-zinc-500 hover:text-zinc-950 dark:hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
