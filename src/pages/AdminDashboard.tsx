import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bell,
  CheckCircle2,
  CreditCard,
  Crown,
  Download,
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
  TrendingUp,
  Users,
  Wallet,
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
  fetchAdminPayments,
  fetchAdminRecentExams,
  fetchAdminRevenueStats,
  fetchAdminUsers,
  replyToAdminFeedback,
  sendDirectAdminNotification,
  updateAdminUserTier,
  type AdminFeedbackRecord,
  type AdminOverviewStats,
  type AdminPaymentRecord,
  type AdminRecentExamRecord,
  type AdminRevenueStats,
  type AdminUserRecord,
} from '../services/adminService';
import type { SubscriptionTier } from '../types';

type AdminTabId = 'students' | 'revenue' | 'feedback' | 'broadcast' | 'activity';
type TierFilter = 'all' | SubscriptionTier;
type FeedbackFilter = 'all' | 'open' | 'replied';

interface TierActionPreset {
  id: string;
  label: string;
  shortLabel: string;
  tier: SubscriptionTier;
  plan: string;
  days: number;
  defaultAmountNgn?: number;
  tone: 'emerald' | 'gold' | 'neutral';
}

const TIER_ACTION_PRESETS: TierActionPreset[] = [
  {
    id: 'pro_7',
    label: 'Weekly (7d)',
    shortLabel: 'Weekly 7d',
    tier: 'pro',
    plan: 'pro_weekly',
    days: 7,
    defaultAmountNgn: 1000,
    tone: 'emerald',
  },
  {
    id: 'pro_30',
    label: 'Monthly (30d)',
    shortLabel: 'Monthly 30d',
    tier: 'pro',
    plan: 'pro_monthly',
    days: 30,
    defaultAmountNgn: 2500,
    tone: 'emerald',
  },
  {
    id: 'utme_90',
    label: '3-Month (90d)',
    shortLabel: '3-Month 90d',
    tier: 'pro',
    plan: 'utme_season',
    days: 90,
    defaultAmountNgn: 6000,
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

function getExpiryMeta(iso: string | null | undefined): {
  label: string;
  className: string;
} | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const formatted = d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const nowMs = Date.now();
  const diffMs = d.getTime() - nowMs;
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  if (diffMs < 0) {
    return {
      label: `Expires ${formatted}`,
      className: 'text-red-600 dark:text-red-400 font-bold',
    };
  }
  if (diffMs <= sevenDaysMs) {
    return {
      label: `Expires ${formatted}`,
      className: 'text-amber-600 dark:text-amber-400 font-bold',
    };
  }
  return {
    label: `Expires ${formatted}`,
    className: 'text-zinc-500 dark:text-zinc-400 font-semibold',
  };
}

function formatExamModeLabel(rawMode: string): string {
  const clean = rawMode.trim().toLowerCase();
  if (!clean) return 'Practice';
  if (clean === 'timed_mock' || clean === 'timed-mock' || clean === 'mock') {
    return 'Timed Mock';
  }
  if (clean === 'utme_mock' || clean === 'utme-mock' || clean === 'utme') {
    return 'UTME Mock';
  }
  if (clean === 'practice') {
    return 'Practice';
  }
  return rawMode
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getScorePillClass(score: number): string {
  if (score >= 70) {
    return 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300';
  }
  if (score >= 50) {
    return 'bg-amber-50 dark:bg-amber-500/15 border-amber-500/45 text-amber-800 dark:text-amber-300';
  }
  return 'bg-red-50 dark:bg-red-500/15 border-red-500/45 text-red-700 dark:text-red-300';
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatNaira(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₦${safe.toLocaleString('en-NG')}`;
}

function formatPaymentPlanLabel(plan: string): string {
  const clean = plan.trim().toLowerCase();
  if (clean === 'utme_season') return '3-Month UTME Season Pass';
  if (clean === 'pro_monthly') return 'Monthly Pro';
  if (clean === 'pro_weekly') return 'Weekly Pro';
  if (clean === 'founding_beta') return 'Founding Beta';
  if (!clean) return 'Pro Plan';
  return plan
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function isPaystackChannel(channel: string): boolean {
  return channel.trim().toLowerCase().includes('paystack');
}

function formatChannelLabel(channel: string): string {
  if (isPaystackChannel(channel)) return 'Paystack';
  const clean = channel.trim().toLowerCase();
  if (clean.includes('whatsapp') || clean.includes('manual') || clean.includes('transfer')) {
    return 'Manual WhatsApp';
  }
  return channel
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function AdminDashboard() {
  const { user, loading: authLoading, refreshProfile } = useAuth();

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
  const [recentExams, setRecentExams] = useState<AdminRecentExamRecord[]>([]);
  const [revenueStats, setRevenueStats] = useState<AdminRevenueStats | null>(
    null
  );
  const [payments, setPayments] = useState<AdminPaymentRecord[]>([]);
  const [paymentSearch, setPaymentSearch] = useState<string>('');

  // Students tab filters & loading
  const [userSearch, setUserSearch] = useState<string>('');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [updatingActionId, setUpdatingActionId] = useState<string | null>(null);
  const updatingInFlightRef = useRef<boolean>(false);
  const [pendingTierUpgrade, setPendingTierUpgrade] = useState<{
    student: AdminUserRecord;
    preset: TierActionPreset;
  } | null>(null);

  // 1-on-1 Direct Notification modal state
  const [notifyTarget, setNotifyTarget] = useState<AdminUserRecord | null>(
    null
  );
  const [notifyTitle, setNotifyTitle] = useState<string>('');
  const [notifyMessage, setNotifyMessage] = useState<string>('');
  const [sendingDirectNotify, setSendingDirectNotify] =
    useState<boolean>(false);

  // Feedback tab state
  const [feedbackFilter, setFeedbackFilter] = useState<FeedbackFilter>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReplyId, setSendingReplyId] = useState<string | null>(null);

  // Exam Activity tab filters
  const [examSearch, setExamSearch] = useState<string>('');
  const [examModeFilter, setExamModeFilter] = useState<string>('all');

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

      const [
        overviewRes,
        usersRes,
        feedbackRes,
        examsRes,
        revenueRes,
        paymentsRes,
      ] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminUsers(),
        fetchAdminFeedback(),
        fetchAdminRecentExams(50),
        fetchAdminRevenueStats(),
        fetchAdminPayments(50),
      ]);

      const errors = [
        overviewRes.error,
        usersRes.error,
        feedbackRes.error,
        examsRes.error,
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
      if (!examsRes.error) {
        setRecentExams(examsRes.items);
      }
      if (revenueRes.data) {
        setRevenueStats(revenueRes.data);
      }
      if (!paymentsRes.error) {
        setPayments(paymentsRes.items);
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

  const availableExamModes = useMemo(() => {
    const modeSet = new Set<string>();
    recentExams.forEach((item) => {
      modeSet.add(formatExamModeLabel(item.examMode));
    });
    return Array.from(modeSet);
  }, [recentExams]);

  const filteredRecentExams = useMemo(() => {
    const q = examSearch.trim().toLowerCase();
    return recentExams.filter((attempt) => {
      const modeLabel = formatExamModeLabel(attempt.examMode);
      if (examModeFilter !== 'all' && modeLabel !== examModeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        attempt.studentName.toLowerCase().includes(q) ||
        attempt.studentEmail.toLowerCase().includes(q) ||
        attempt.subject.toLowerCase().includes(q) ||
        attempt.classLevel.toLowerCase().includes(q) ||
        modeLabel.toLowerCase().includes(q) ||
        attempt.examMode.toLowerCase().includes(q)
      );
    });
  }, [recentExams, examSearch, examModeFilter]);

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    if (!q) return payments;
    return payments.filter((p) => {
      const planLabel = formatPaymentPlanLabel(p.plan).toLowerCase();
      const channelLabel = formatChannelLabel(p.channel).toLowerCase();
      return (
        p.studentName.toLowerCase().includes(q) ||
        p.studentEmail.toLowerCase().includes(q) ||
        p.reference.toLowerCase().includes(q) ||
        planLabel.includes(q) ||
        channelLabel.includes(q) ||
        p.status.toLowerCase().includes(q)
      );
    });
  }, [payments, paymentSearch]);

  // Compute plan & channel breakdown with fallback from payments if RPC omits breakdown fields
  const revenueBreakdown = useMemo(() => {
    const successfulPayments = payments.filter(
      (p) => p.status === 'success' || p.status === 'completed' || p.status === 'paid'
    );

    const calcWeeklyNgn = successfulPayments
      .filter((p) => p.plan.toLowerCase().includes('weekly'))
      .reduce((sum, p) => sum + p.amountNgn, 0);
    const calcWeeklyCount = successfulPayments.filter((p) =>
      p.plan.toLowerCase().includes('weekly')
    ).length;

    const calcMonthlyNgn = successfulPayments
      .filter((p) => p.plan.toLowerCase().includes('monthly'))
      .reduce((sum, p) => sum + p.amountNgn, 0);
    const calcMonthlyCount = successfulPayments.filter((p) =>
      p.plan.toLowerCase().includes('monthly')
    ).length;

    const calcSeasonNgn = successfulPayments
      .filter((p) => p.plan.toLowerCase().includes('season'))
      .reduce((sum, p) => sum + p.amountNgn, 0);
    const calcSeasonCount = successfulPayments.filter((p) =>
      p.plan.toLowerCase().includes('season')
    ).length;

    const calcPaystackNgn = successfulPayments
      .filter((p) => isPaystackChannel(p.channel))
      .reduce((sum, p) => sum + p.amountNgn, 0);
    const calcPaystackCount = successfulPayments.filter((p) =>
      isPaystackChannel(p.channel)
    ).length;

    const calcWhatsappNgn = successfulPayments
      .filter((p) => !isPaystackChannel(p.channel))
      .reduce((sum, p) => sum + p.amountNgn, 0);
    const calcWhatsappCount = successfulPayments.filter(
      (p) => !isPaystackChannel(p.channel)
    ).length;

    const rpcHasPlans =
      (revenueStats?.proWeeklyNgn ?? 0) +
        (revenueStats?.proMonthlyNgn ?? 0) +
        (revenueStats?.utmeSeasonNgn ?? 0) >
      0;
    const rpcHasChannels =
      (revenueStats?.paystackNgn ?? 0) + (revenueStats?.whatsappNgn ?? 0) > 0;

    const proWeeklyNgn =
      (revenueStats?.proWeeklyNgn ?? 0) > 0
        ? revenueStats!.proWeeklyNgn
        : calcWeeklyNgn;
    const proWeeklyCount =
      (revenueStats?.proWeeklyCount ?? 0) > 0
        ? revenueStats!.proWeeklyCount
        : calcWeeklyCount;

    const proMonthlyNgn = rpcHasPlans
      ? revenueStats!.proMonthlyNgn
      : calcMonthlyNgn;
    const proMonthlyCount = rpcHasPlans
      ? revenueStats!.proMonthlyCount || calcMonthlyCount
      : calcMonthlyCount;

    const utmeSeasonNgn = rpcHasPlans
      ? revenueStats!.utmeSeasonNgn
      : calcSeasonNgn;
    const utmeSeasonCount = rpcHasPlans
      ? revenueStats!.utmeSeasonCount || calcSeasonCount
      : calcSeasonCount;

    const paystackNgn = rpcHasChannels
      ? revenueStats!.paystackNgn
      : calcPaystackNgn;
    const paystackCount = rpcHasChannels
      ? revenueStats!.paystackCount || calcPaystackCount
      : calcPaystackCount;

    const whatsappNgn = rpcHasChannels
      ? revenueStats!.whatsappNgn
      : calcWhatsappNgn;
    const whatsappCount = rpcHasChannels
      ? revenueStats!.whatsappCount || calcWhatsappCount
      : calcWhatsappCount;

    const planSum = proWeeklyNgn + proMonthlyNgn + utmeSeasonNgn;
    const planTotal = Math.max(1, planSum);
    const channelTotal = Math.max(1, paystackNgn + whatsappNgn);

    return {
      proWeeklyNgn,
      proWeeklyCount,
      proWeeklyPct:
        planSum > 0 ? Math.round((proWeeklyNgn / planTotal) * 100) : 0,
      proMonthlyNgn,
      proMonthlyCount,
      proMonthlyPct:
        planSum > 0 ? Math.round((proMonthlyNgn / planTotal) * 100) : 0,
      utmeSeasonNgn,
      utmeSeasonCount,
      utmeSeasonPct:
        planSum > 0 ? Math.round((utmeSeasonNgn / planTotal) * 100) : 0,
      paystackNgn,
      paystackCount,
      paystackPct:
        paystackNgn + whatsappNgn > 0
          ? Math.round((paystackNgn / channelTotal) * 100)
          : 0,
      whatsappNgn,
      whatsappCount,
      whatsappPct:
        paystackNgn + whatsappNgn > 0
          ? Math.round((whatsappNgn / channelTotal) * 100)
          : 0,
    };
  }, [revenueStats, payments]);

  // Action: Export Revenue Transactions as CSV
  const handleExportRevenueCsv = () => {
    const rowsToExport =
      filteredPayments.length > 0 ? filteredPayments : payments;
    if (rowsToExport.length === 0) {
      showToast('error', 'No transactions available to export.');
      return;
    }

    const header = [
      'Student Name',
      'Email',
      'Plan',
      'Amount (NGN)',
      'Channel',
      'Reference',
      'Status',
      'Date',
    ];

    const lines = [
      header.map(escapeCsvCell).join(','),
      ...rowsToExport.map((tx) =>
        [
          tx.studentName,
          tx.studentEmail,
          formatPaymentPlanLabel(tx.plan),
          tx.amountNgn,
          formatChannelLabel(tx.channel),
          tx.reference,
          tx.status,
          formatDateTimeShort(tx.createdAt),
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const filename = `naijapass-revenue-${yyyy}-${mm}-${dd}.csv`;

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(
      'success',
      `Exported ${rowsToExport.length.toLocaleString()} transactions to ${filename}.`
    );
  };

  // Action: Export currently loaded students as CSV
  const handleExportStudentsCsv = () => {
    const rowsToExport = filteredUsers.length > 0 ? filteredUsers : users;
    if (rowsToExport.length === 0) {
      showToast('error', 'No students available to export.');
      return;
    }

    const header = [
      'Name',
      'Email',
      'Class',
      'Department',
      'Plan',
      'Expires',
      'Exams',
      'Joined',
    ];

    const lines = [
      header.map(escapeCsvCell).join(','),
      ...rowsToExport.map((student) => {
        const planLabel = getTierBadgeMeta(student.subscriptionTier).label;
        const expiresLabel = student.subscriptionExpiresAt
          ? formatDateShort(student.subscriptionExpiresAt)
          : '';
        const joinedLabel = student.createdAt
          ? formatDateShort(student.createdAt)
          : '';
        return [
          student.fullName,
          student.email,
          student.classLevel,
          student.department,
          planLabel,
          expiresLabel,
          student.examsCount,
          joinedLabel,
        ]
          .map(escapeCsvCell)
          .join(',');
      }),
    ];

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const filename = `naijapass-students-${yyyy}-${mm}-${dd}.csv`;

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(
      'success',
      `Exported ${rowsToExport.length.toLocaleString()} students to ${filename}.`
    );
  };

  // Action: Open 1-on-1 Notify modal
  const handleOpenNotifyModal = (student: AdminUserRecord) => {
    setNotifyTarget(student);
    setNotifyTitle('');
    setNotifyMessage('');
  };

  // Action: Send 1-on-1 notification to student bell
  const handleSendDirectNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifyTarget || sendingDirectNotify) return;

    const cleanTitle = notifyTitle.trim();
    const cleanMessage = notifyMessage.trim();
    if (!cleanTitle || !cleanMessage) {
      showToast('error', 'Please enter both a title and message.');
      return;
    }

    setSendingDirectNotify(true);
    const res = await sendDirectAdminNotification({
      userId: notifyTarget.id,
      title: cleanTitle,
      message: cleanMessage,
    });
    setSendingDirectNotify(false);

    if (!res.ok) {
      showToast(
        'error',
        res.error || `Failed to notify ${notifyTarget.fullName}.`
      );
      return;
    }

    const recipientName = notifyTarget.fullName;
    setNotifyTarget(null);
    setNotifyTitle('');
    setNotifyMessage('');
    showToast(
      'success',
      `Notification sent to ${recipientName}'s Notification Bell.`
    );
  };

  // Action: Update student subscription tier (with optional manual revenue recording)
  const executeTierUpdate = async (
    student: AdminUserRecord,
    preset: TierActionPreset,
    amountNgn = 0
  ) => {
    if (updatingInFlightRef.current || updatingUserId) return;
    const targetUserId = student.user_id || student.id;
    if (!targetUserId) {
      showToast('error', 'Missing student ID. Please refresh and try again.');
      return;
    }

    updatingInFlightRef.current = true;
    setUpdatingUserId(targetUserId);
    setUpdatingActionId(`${targetUserId}:${preset.id}`);
    setPendingTierUpgrade(null);

    const isFree = preset.tier === 'free';
    const isBeta = preset.tier === 'beta';
    const resolvedDays = isFree || isBeta ? 0 : preset.days;
    const resolvedPlan = isFree ? 'free' : preset.plan;
    const resolvedAmountNgn =
      isFree || isBeta
        ? 0
        : typeof amountNgn === 'number' &&
          Number.isFinite(amountNgn) &&
          amountNgn > 0
        ? Math.round(amountNgn)
        : 0;

    try {
      const res = await updateAdminUserTier({
        userId: targetUserId,
        tier: preset.tier,
        plan: resolvedPlan,
        days: resolvedDays,
        amountNgn: resolvedAmountNgn,
      });

      if (!res.ok) {
        showToast(
          'error',
          res.error || `Failed to update ${student.fullName}'s plan.`
        );
        return;
      }

      const paymentSuffix =
        resolvedAmountNgn > 0
          ? ` & recorded ${formatNaira(resolvedAmountNgn)} manual payment`
          : '';

      showToast(
        'success',
        `Updated ${student.fullName} to ${preset.label}${paymentSuffix}.`
      );

      // Await full refresh of users list and overview stats BEFORE unlocking action buttons
      await loadAllAdminData({ silent: true });

      if (user?.id && targetUserId === user.id) {
        await refreshProfile();
      }
    } finally {
      updatingInFlightRef.current = false;
      setUpdatingUserId(null);
      setUpdatingActionId(null);
    }
  };

  const handleUpdateUserTier = (
    student: AdminUserRecord,
    preset: TierActionPreset
  ) => {
    if (updatingInFlightRef.current || updatingUserId || refreshing) return;
    const targetUserId = student.user_id || student.id;
    if (!targetUserId) {
      showToast('error', 'Missing student ID. Please refresh and try again.');
      return;
    }
    if (preset.defaultAmountNgn && preset.defaultAmountNgn > 0) {
      setPendingTierUpgrade({ student, preset });
      return;
    }
    void executeTierUpdate(student, preset, 0);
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
          className="liquid-switch-track flex items-center gap-1.5 p-1.5 rounded-2xl overflow-x-auto no-scrollbar"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'students'}
            onClick={() => setActiveTab('students')}
            className={`liquid-switch inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 border ${
              activeTab === 'students'
                ? 'liquid-glass-pill liquid-switch-active text-emerald-700 dark:text-emerald-300'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/[0.05] border-transparent'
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
            aria-selected={activeTab === 'revenue'}
            onClick={() => setActiveTab('revenue')}
            className={`liquid-switch inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 border ${
              activeTab === 'revenue'
                ? 'liquid-glass-pill liquid-switch-gold text-amber-800 dark:text-amber-300'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/[0.05] border-transparent'
            }`}
          >
            <Wallet className="w-4 h-4 shrink-0" />
            <span>Revenue &amp; Money</span>
            {revenueStats && revenueStats.allTimeNgn > 0 && (
              <span className="text-[11px] font-bold opacity-85 tabular-nums">
                ({formatNaira(revenueStats.allTimeNgn)})
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'feedback'}
            onClick={() => setActiveTab('feedback')}
            className={`liquid-switch inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 border ${
              activeTab === 'feedback'
                ? 'liquid-glass-pill liquid-switch-active text-emerald-700 dark:text-emerald-300'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/[0.05] border-transparent'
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
            className={`liquid-switch inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 border ${
              activeTab === 'broadcast'
                ? 'liquid-glass-pill liquid-switch-active text-emerald-700 dark:text-emerald-300'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/[0.05] border-transparent'
            }`}
          >
            <Megaphone className="w-4 h-4 shrink-0" />
            <span>Broadcast Announcement</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'activity'}
            onClick={() => setActiveTab('activity')}
            className={`liquid-switch inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 border ${
              activeTab === 'activity'
                ? 'liquid-glass-pill liquid-switch-active text-emerald-700 dark:text-emerald-300'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/[0.05] border-transparent'
            }`}
          >
            <Activity className="w-4 h-4 shrink-0" />
            <span>Exam Activity</span>
            <span className="text-[11px] font-bold opacity-80 tabular-nums">
              ({recentExams.length})
            </span>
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
                    disabled={Boolean(updatingUserId)}
                    onClick={() => setTierFilter(item.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors whitespace-nowrap disabled:opacity-50 ${
                      tierFilter === item.id
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                        : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={users.length === 0}
                  onClick={handleExportStudentsCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border border-zinc-300 dark:border-white/15 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap disabled:opacity-45"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Export CSV</span>
                </button>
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
                        const expiryMeta = getExpiryMeta(
                          student.subscriptionExpiresAt
                        );
                        const isRowBusy = updatingUserId === student.user_id;
                        const actionsDisabled =
                          isRowBusy || Boolean(updatingUserId) || refreshing;
                        return (
                          <tr
                            key={student.user_id}
                            aria-busy={isRowBusy}
                            className={`transition-colors ${
                              isRowBusy
                                ? 'bg-emerald-50/50 dark:bg-emerald-500/[0.06]'
                                : 'hover:bg-zinc-50 dark:hover:bg-white/[0.02]'
                            }`}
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
                                {expiryMeta && (
                                  <p
                                    className={`text-[10px] tabular-nums ${expiryMeta.className}`}
                                  >
                                    {expiryMeta.label}
                                  </p>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 pl-3">
                              <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                {TIER_ACTION_PRESETS.map((preset) => {
                                  const actionKey = `${student.user_id}:${preset.id}`;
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
                                      disabled={actionsDisabled}
                                      onClick={() =>
                                        void handleUpdateUserTier(
                                          student,
                                          preset
                                        )
                                      }
                                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-extrabold whitespace-nowrap transition-colors disabled:opacity-50 disabled:pointer-events-none ${btnStyle}`}
                                    >
                                      {isThisSaving && (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      )}
                                      <span>{preset.label}</span>
                                    </button>
                                  );
                                })}

                                <button
                                  type="button"
                                  disabled={actionsDisabled}
                                  onClick={() => handleOpenNotifyModal(student)}
                                  title={`Send 1-on-1 notification to ${student.fullName}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-white/15 bg-white dark:bg-white/[0.05] hover:border-emerald-500/60 hover:text-emerald-700 dark:hover:text-emerald-300 text-zinc-700 dark:text-zinc-200 text-[11px] font-extrabold whitespace-nowrap transition-colors disabled:opacity-50 disabled:pointer-events-none"
                                >
                                  <Bell className="w-3 h-3 shrink-0" />
                                  <span>Notify</span>
                                </button>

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
                    const expiryMeta = getExpiryMeta(
                      student.subscriptionExpiresAt
                    );
                    const isRowBusy = updatingUserId === student.user_id;
                    const actionsDisabled =
                      isRowBusy || Boolean(updatingUserId) || refreshing;
                    return (
                      <div
                        key={student.user_id}
                        aria-busy={isRowBusy}
                        className={`rounded-2xl border p-4 space-y-3.5 transition-colors ${
                          isRowBusy
                            ? 'bg-emerald-50/40 dark:bg-emerald-500/[0.07] border-emerald-500/40'
                            : 'bg-zinc-50 dark:bg-[#09090B]/70 border-zinc-200 dark:border-white/10'
                        }`}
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
                          <div className="text-right shrink-0 space-y-1">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                            {expiryMeta && (
                              <p
                                className={`text-[10px] tabular-nums ${expiryMeta.className}`}
                              >
                                {expiryMeta.label}
                              </p>
                            )}
                          </div>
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
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-200 dark:border-white/10">
                          {TIER_ACTION_PRESETS.map((preset) => {
                            const actionKey = `${student.user_id}:${preset.id}`;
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
                                disabled={actionsDisabled}
                                onClick={() =>
                                  void handleUpdateUserTier(student, preset)
                                }
                                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors disabled:opacity-50 disabled:pointer-events-none ${btnStyle}`}
                              >
                                {isThisSaving && (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                )}
                                <span>{preset.label}</span>
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            disabled={actionsDisabled}
                            onClick={() => handleOpenNotifyModal(student)}
                            className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-300 dark:border-white/15 bg-white dark:bg-white/[0.05] text-zinc-800 dark:text-zinc-200 hover:border-emerald-500/60 text-xs font-extrabold transition-colors disabled:opacity-50 disabled:pointer-events-none"
                          >
                            <Bell className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span>Notify Student</span>
                          </button>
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
            TAB 2: REVENUE & MONEY ANALYTICS
        ========================================================= */}
        {activeTab === 'revenue' && (
          <div className="space-y-6">
            {/* 4 Revenue KPI Cards */}
            <section
              aria-label="Revenue performance metrics"
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
            >
              <div className="rounded-2xl bg-white dark:bg-[#121216] border border-emerald-500/40 p-5 flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                    Earned Today
                  </p>
                  {loadingData && !revenueStats ? (
                    <div className="h-8 w-28 rounded-lg bg-zinc-200 dark:bg-white/10 animate-pulse" />
                  ) : (
                    <p className="text-2xl sm:text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums tracking-tight">
                      {formatNaira(revenueStats?.todayNgn ?? 0)}
                    </p>
                  )}
                  <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Today&rsquo;s verified inflows
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-5 flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                    Earned This Week
                  </p>
                  {loadingData && !revenueStats ? (
                    <div className="h-8 w-28 rounded-lg bg-zinc-200 dark:bg-white/10 animate-pulse" />
                  ) : (
                    <p className="text-2xl sm:text-3xl font-extrabold text-zinc-950 dark:text-white tabular-nums tracking-tight">
                      {formatNaira(revenueStats?.weekNgn ?? 0)}
                    </p>
                  )}
                  <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Last 7 days revenue
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-5 flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                    Earned This Month
                  </p>
                  {loadingData && !revenueStats ? (
                    <div className="h-8 w-28 rounded-lg bg-zinc-200 dark:bg-white/10 animate-pulse" />
                  ) : (
                    <p className="text-2xl sm:text-3xl font-extrabold text-zinc-950 dark:text-white tabular-nums tracking-tight">
                      {formatNaira(revenueStats?.monthNgn ?? 0)}
                    </p>
                  )}
                  <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Current calendar month
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/35 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <CreditCard className="w-5 h-5" />
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#121216] border border-amber-500/45 p-5 flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                    All-Time Revenue
                  </p>
                  {loadingData && !revenueStats ? (
                    <div className="h-8 w-28 rounded-lg bg-zinc-200 dark:bg-white/10 animate-pulse" />
                  ) : (
                    <p className="text-2xl sm:text-3xl font-extrabold text-zinc-950 dark:text-white tabular-nums tracking-tight">
                      {formatNaira(revenueStats?.allTimeNgn ?? 0)}
                    </p>
                  )}
                  <p className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 tabular-nums">
                    {(
                      revenueStats?.totalTransactions ?? payments.length
                    ).toLocaleString()}{' '}
                    total transactions
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-400/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Crown className="w-5 h-5" />
                </div>
              </div>
            </section>

            {/* "How We Make Money" Breakdown Panel */}
            <section className="rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                  How We Make Money
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Revenue split across student plans and payment channels
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Breakdown 1: By Plan */}
                <div className="rounded-2xl bg-zinc-50 dark:bg-[#09090B]/80 border border-zinc-200 dark:border-white/10 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-zinc-950 dark:text-white">
                      Revenue by Plan
                    </h3>
                    <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                      Weekly vs Monthly vs 3-Month
                    </span>
                  </div>

                  {/* Weekly Pro */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-zinc-900 dark:text-white">
                        Weekly Pro (₦1,000)
                      </span>
                      <span className="font-extrabold text-zinc-800 dark:text-zinc-200 tabular-nums">
                        {formatNaira(revenueBreakdown.proWeeklyNgn)}{' '}
                        <span className="font-semibold text-zinc-500 dark:text-zinc-400">
                          ({revenueBreakdown.proWeeklyPct}% ·{' '}
                          {revenueBreakdown.proWeeklyCount})
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-zinc-200 dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-zinc-500 dark:bg-zinc-300 transition-all duration-500"
                        style={{ width: `${revenueBreakdown.proWeeklyPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Monthly Pro */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-zinc-900 dark:text-white">
                        Monthly Pro (₦2,500)
                      </span>
                      <span className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatNaira(revenueBreakdown.proMonthlyNgn)}{' '}
                        <span className="font-semibold text-zinc-500 dark:text-zinc-400">
                          ({revenueBreakdown.proMonthlyPct}% ·{' '}
                          {revenueBreakdown.proMonthlyCount})
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-zinc-200 dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                        style={{ width: `${revenueBreakdown.proMonthlyPct}%` }}
                      />
                    </div>
                  </div>

                  {/* 3-Month Pass */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-zinc-900 dark:text-white">
                        3-Month Pass (₦6,000)
                      </span>
                      <span className="font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
                        {formatNaira(revenueBreakdown.utmeSeasonNgn)}{' '}
                        <span className="font-semibold text-zinc-500 dark:text-zinc-400">
                          ({revenueBreakdown.utmeSeasonPct}% ·{' '}
                          {revenueBreakdown.utmeSeasonCount})
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-zinc-200 dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500 transition-all duration-500"
                        style={{ width: `${revenueBreakdown.utmeSeasonPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Breakdown 2: By Channel */}
                <div className="rounded-2xl bg-zinc-50 dark:bg-[#09090B]/80 border border-zinc-200 dark:border-white/10 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-zinc-950 dark:text-white">
                      Revenue by Channel
                    </h3>
                    <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                      Automated vs Manual
                    </span>
                  </div>

                  {/* Paystack Automated */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-zinc-900 dark:text-white">
                        Paystack Automated
                      </span>
                      <span className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatNaira(revenueBreakdown.paystackNgn)}{' '}
                        <span className="font-semibold text-zinc-500 dark:text-zinc-400">
                          ({revenueBreakdown.paystackPct}% ·{' '}
                          {revenueBreakdown.paystackCount})
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-zinc-200 dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                        style={{ width: `${revenueBreakdown.paystackPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Manual WhatsApp Transfers */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-zinc-900 dark:text-white">
                        Manual WhatsApp Transfers
                      </span>
                      <span className="font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
                        {formatNaira(revenueBreakdown.whatsappNgn)}{' '}
                        <span className="font-semibold text-zinc-500 dark:text-zinc-400">
                          ({revenueBreakdown.whatsappPct}% ·{' '}
                          {revenueBreakdown.whatsappCount})
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-zinc-200 dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500 transition-all duration-500"
                        style={{ width: `${revenueBreakdown.whatsappPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Recent Transactions Table */}
            <section className="rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-5 sm:p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                    Recent Transactions
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Latest 50 verified Paystack checkouts &amp; manual WhatsApp
                    upgrades
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={paymentSearch}
                      onChange={(e) => setPaymentSearch(e.target.value)}
                      placeholder="Search student, ref, plan..."
                      className="liquid-input w-full pl-10 pr-8 py-2 rounded-xl text-xs font-medium"
                    />
                    {paymentSearch && (
                      <button
                        type="button"
                        onClick={() => setPaymentSearch('')}
                        aria-label="Clear transactions search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={payments.length === 0}
                    onClick={handleExportRevenueCsv}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border border-zinc-300 dark:border-white/15 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap disabled:opacity-45"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>Export Revenue CSV</span>
                  </button>
                </div>
              </div>

              {loadingData && payments.length === 0 ? (
                <div className="space-y-3">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="h-14 rounded-2xl bg-zinc-100 dark:bg-white/[0.04] animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredPayments.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-2 border border-dashed border-zinc-200 dark:border-white/10 rounded-2xl">
                  <Wallet className="w-7 h-7 text-zinc-400 mx-auto" />
                  <p className="text-sm font-extrabold text-zinc-950 dark:text-white">
                    {payments.length === 0
                      ? 'No payments recorded yet'
                      : 'No matching transactions found'}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {payments.length === 0
                      ? 'Paystack checkouts and manual WhatsApp upgrades recorded from Students & Subscriptions will appear here.'
                      : 'Try clearing your search filter to see all transactions.'}
                  </p>
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden lg:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-200 dark:border-white/10 text-[11px] font-extrabold text-zinc-500 dark:text-zinc-400">
                          <th className="py-3 pr-4">Student</th>
                          <th className="py-3 px-3">Plan</th>
                          <th className="py-3 px-3 text-right">Amount</th>
                          <th className="py-3 px-3">Channel</th>
                          <th className="py-3 px-3">Reference</th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 pl-3 text-right">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 dark:divide-white/10 text-xs">
                        {filteredPayments.map((tx) => {
                          const isPaystack = isPaystackChannel(tx.channel);
                          const isSuccess =
                            tx.status === 'success' || tx.status === 'completed';
                          return (
                            <tr
                              key={tx.id}
                              className="hover:bg-zinc-50 dark:hover:bg-white/[0.02] transition-colors"
                            >
                              <td className="py-3.5 pr-4">
                                <p className="font-extrabold text-zinc-950 dark:text-white">
                                  {tx.studentName}
                                </p>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                  {tx.studentEmail || 'No email'}
                                </p>
                              </td>
                              <td className="py-3.5 px-3 font-bold text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                                {formatPaymentPlanLabel(tx.plan)}
                              </td>
                              <td className="py-3.5 px-3 text-right font-extrabold text-zinc-950 dark:text-white tabular-nums whitespace-nowrap">
                                {formatNaira(tx.amountNgn)}
                              </td>
                              <td className="py-3.5 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                                    isPaystack
                                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-amber-50 dark:bg-amber-500/15 border-amber-500/45 text-amber-800 dark:text-amber-300'
                                  }`}
                                >
                                  {formatChannelLabel(tx.channel)}
                                </span>
                              </td>
                              <td className="py-3.5 px-3 font-mono text-[11px] text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                                {tx.reference}
                              </td>
                              <td className="py-3.5 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                                    isSuccess
                                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-zinc-100 dark:bg-white/[0.06] border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-300'
                                  }`}
                                >
                                  {tx.status}
                                </span>
                              </td>
                              <td className="py-3.5 pl-3 text-right text-zinc-600 dark:text-zinc-400 font-medium tabular-nums whitespace-nowrap">
                                {formatDateTimeShort(tx.createdAt)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile & Tablet Cards */}
                  <div className="lg:hidden space-y-3">
                    {filteredPayments.map((tx) => {
                      const isPaystack = isPaystackChannel(tx.channel);
                      return (
                        <div
                          key={tx.id}
                          className="rounded-2xl bg-zinc-50 dark:bg-[#09090B]/70 border border-zinc-200 dark:border-white/10 p-4 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-sm font-extrabold text-zinc-950 dark:text-white truncate">
                                {tx.studentName}
                              </p>
                              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                                {tx.studentEmail || 'No email'}
                              </p>
                            </div>
                            <p className="text-base font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                              {formatNaira(tx.amountNgn)}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold text-zinc-900 dark:text-zinc-100">
                              {formatPaymentPlanLabel(tx.plan)}
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                isPaystack
                                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-50 dark:bg-amber-500/15 border-amber-500/45 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {formatChannelLabel(tx.channel)}
                            </span>
                            <span className="text-[10px] font-extrabold uppercase text-emerald-700 dark:text-emerald-400">
                              {tx.status}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 pt-1.5 border-t border-zinc-200 dark:border-white/10">
                            <span className="font-mono truncate max-w-[160px]">
                              {tx.reference}
                            </span>
                            <span className="tabular-nums shrink-0">
                              {formatDateTimeShort(tx.createdAt)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          </div>
        )}

        {/* =========================================================
            TAB 3: FEEDBACK INBOX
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

        {/* =========================================================
            TAB 4: EXAM ACTIVITY (LIVE USAGE FEED)
        ========================================================= */}
        {activeTab === 'activity' && (
          <section className="rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                  Recent Exam Activity
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Live feed of the latest 50 student CBT practice &amp; mock
                  attempts across NaijaPass.
                </p>
              </div>
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={examSearch}
                  onChange={(e) => setExamSearch(e.target.value)}
                  placeholder="Filter by student name, subject, class, or mode..."
                  className="liquid-input w-full pl-10 pr-9 py-2.5 rounded-xl text-xs sm:text-sm font-medium"
                />
                {examSearch && (
                  <button
                    type="button"
                    onClick={() => setExamSearch('')}
                    aria-label="Clear exam filter"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setExamModeFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors whitespace-nowrap ${
                    examModeFilter === 'all'
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                      : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                  }`}
                >
                  All Modes
                </button>
                {availableExamModes.map((modeLabel) => (
                  <button
                    key={modeLabel}
                    type="button"
                    onClick={() => setExamModeFilter(modeLabel)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors whitespace-nowrap ${
                      examModeFilter === modeLabel
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                        : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    {modeLabel}
                  </button>
                ))}
              </div>
            </div>

            {loadingData && recentExams.length === 0 ? (
              <div className="space-y-3">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-14 rounded-2xl bg-zinc-100 dark:bg-white/[0.04] animate-pulse"
                  />
                ))}
              </div>
            ) : filteredRecentExams.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2 border border-dashed border-zinc-200 dark:border-white/10 rounded-2xl">
                <Activity className="w-7 h-7 text-zinc-400 mx-auto" />
                <p className="text-sm font-extrabold text-zinc-950 dark:text-white">
                  {recentExams.length === 0
                    ? 'No exam attempts recorded yet'
                    : 'No matching exam attempts found'}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {recentExams.length === 0
                    ? 'Completed student CBT exams and UTME mocks will appear here in real time.'
                    : 'Try adjusting your search query or switching the mode filter.'}
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-white/10 text-[11px] font-extrabold text-zinc-500 dark:text-zinc-400">
                        <th className="py-3 pr-4">Student</th>
                        <th className="py-3 px-3">Subject / Mode</th>
                        <th className="py-3 px-3">Class</th>
                        <th className="py-3 px-3 text-right">Score</th>
                        <th className="py-3 pl-3 text-right">Date &amp; Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-white/10 text-xs">
                      {filteredRecentExams.map((attempt) => {
                        const modeLabel = formatExamModeLabel(attempt.examMode);
                        return (
                          <tr
                            key={attempt.id}
                            className="hover:bg-zinc-50 dark:hover:bg-white/[0.02] transition-colors"
                          >
                            <td className="py-3.5 pr-4">
                              <p className="font-extrabold text-zinc-950 dark:text-white">
                                {attempt.studentName}
                              </p>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                {attempt.studentEmail || 'No email'}
                              </p>
                            </td>
                            <td className="py-3.5 px-3">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-zinc-900 dark:text-zinc-100">
                                  {attempt.subject}
                                </span>
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-zinc-100 dark:bg-white/[0.07] border border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                                  {modeLabel}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-3 font-bold text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                              {attempt.classLevel}
                            </td>
                            <td className="py-3.5 px-3 text-right whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border tabular-nums ${getScorePillClass(
                                  attempt.scorePercentage
                                )}`}
                              >
                                {attempt.scorePercentage}%
                                {attempt.correctAnswers !== null &&
                                  attempt.totalQuestions !== null &&
                                  attempt.totalQuestions > 0 && (
                                    <span className="ml-1 opacity-80 font-bold">
                                      ({attempt.correctAnswers}/
                                      {attempt.totalQuestions})
                                    </span>
                                  )}
                              </span>
                            </td>
                            <td className="py-3.5 pl-3 text-right text-zinc-600 dark:text-zinc-400 font-medium tabular-nums whitespace-nowrap">
                              {formatDateTimeShort(attempt.createdAt)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile & Tablet Cards */}
                <div className="lg:hidden space-y-3">
                  {filteredRecentExams.map((attempt) => {
                    const modeLabel = formatExamModeLabel(attempt.examMode);
                    return (
                      <div
                        key={attempt.id}
                        className="rounded-2xl bg-zinc-50 dark:bg-[#09090B]/70 border border-zinc-200 dark:border-white/10 p-4 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-zinc-950 dark:text-white truncate">
                              {attempt.studentName}
                            </p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                              {attempt.studentEmail || 'No email'}
                            </p>
                          </div>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border tabular-nums shrink-0 ${getScorePillClass(
                              attempt.scorePercentage
                            )}`}
                          >
                            {attempt.scorePercentage}%
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-zinc-900 dark:text-zinc-100">
                            {attempt.subject}
                          </span>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-zinc-200/70 dark:bg-white/[0.07] border border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-300">
                            {modeLabel}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums pt-1 border-t border-zinc-200 dark:border-white/10">
                          <span className="font-bold text-zinc-700 dark:text-zinc-300">
                            {attempt.classLevel}
                          </span>
                          <span>{formatDateTimeShort(attempt.createdAt)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        )}
      </main>

      {/* =========================================================
          MANUAL PAYMENT REVENUE CONFIRMATION MODAL (PRO 30D / SEASON 90D)
      ========================================================= */}
      {pendingTierUpgrade && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-tier-payment-heading"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/15 p-6 space-y-5 shadow-2xl animate-modal-in">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-400/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="confirm-tier-payment-heading"
                    className="text-base font-extrabold text-zinc-950 dark:text-white leading-snug"
                  >
                    Record Manual WhatsApp Payment?
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    {pendingTierUpgrade.student.fullName}
                    {pendingTierUpgrade.student.email
                      ? ` (${pendingTierUpgrade.student.email})`
                      : ''}{' '}
                    · {pendingTierUpgrade.preset.label}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={Boolean(updatingUserId)}
                onClick={() => setPendingTierUpgrade(null)}
                aria-label="Close upgrade confirmation"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-zinc-50 dark:bg-[#09090B] border border-zinc-200 dark:border-white/10 p-4 space-y-2 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
              <p>
                Upgrading{' '}
                <strong className="text-zinc-950 dark:text-white">
                  {pendingTierUpgrade.student.fullName}
                </strong>{' '}
                to{' '}
                <strong className="text-emerald-700 dark:text-emerald-400">
                  {pendingTierUpgrade.preset.label}
                </strong>{' '}
                ({pendingTierUpgrade.preset.days} days).
              </p>
              <p>
                Should this also log a{' '}
                <strong className="text-amber-700 dark:text-amber-400 tabular-nums">
                  {formatNaira(pendingTierUpgrade.preset.defaultAmountNgn ?? 0)}
                </strong>{' '}
                manual WhatsApp transfer inside your Daily / Weekly / Monthly
                Revenue dashboard?
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={Boolean(updatingUserId)}
                onClick={() =>
                  void executeTierUpdate(
                    pendingTierUpgrade.student,
                    pendingTierUpgrade.preset,
                    pendingTierUpgrade.preset.defaultAmountNgn ?? 0
                  )
                }
                className="liquid-btn-primary w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold tabular-nums disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Upgrade &amp; Record{' '}
                  {formatNaira(pendingTierUpgrade.preset.defaultAmountNgn ?? 0)}{' '}
                  Payment
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={Boolean(updatingUserId)}
                  onClick={() =>
                    void executeTierUpdate(
                      pendingTierUpgrade.student,
                      pendingTierUpgrade.preset,
                      0
                    )
                  }
                  className="liquid-btn-ghost px-3 py-2 rounded-xl text-xs font-extrabold"
                >
                  Upgrade Only (₦0 Comp)
                </button>
                <button
                  type="button"
                  disabled={Boolean(updatingUserId)}
                  onClick={() => setPendingTierUpgrade(null)}
                  className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-white/10 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white text-xs font-bold transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          1-ON-1 DIRECT NOTIFICATION MODAL
      ========================================================= */}
      {notifyTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="direct-notify-heading"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSendDirectNotification}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/15 p-6 space-y-5 shadow-2xl animate-modal-in"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-400/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="direct-notify-heading"
                    className="text-sm sm:text-base font-extrabold text-zinc-950 dark:text-white leading-snug"
                  >
                    Send Notification to {notifyTarget.fullName}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    {notifyTarget.email || 'Student Account'} ·{' '}
                    {notifyTarget.classLevel}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={sendingDirectNotify}
                onClick={() => setNotifyTarget(null)}
                aria-label="Close direct notification modal"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="direct-notify-title"
                  className="block text-xs font-extrabold text-zinc-700 dark:text-zinc-300"
                >
                  Title
                </label>
                <input
                  id="direct-notify-title"
                  type="text"
                  maxLength={120}
                  required
                  value={notifyTitle}
                  onChange={(e) => setNotifyTitle(e.target.value)}
                  placeholder="Your NaijaPass Pro Pass is Active!"
                  className="liquid-input w-full px-3.5 py-2.5 rounded-xl text-sm font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="direct-notify-message"
                  className="block text-xs font-extrabold text-zinc-700 dark:text-zinc-300"
                >
                  Message
                </label>
                <textarea
                  id="direct-notify-message"
                  rows={4}
                  maxLength={800}
                  required
                  value={notifyMessage}
                  onChange={(e) => setNotifyMessage(e.target.value)}
                  placeholder="Write a personal note that will appear right inside this student's Notification Bell..."
                  className="liquid-input w-full px-3.5 py-2.5 rounded-xl text-sm leading-relaxed resize-y"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={sendingDirectNotify}
                onClick={() => setNotifyTarget(null)}
                className="liquid-btn-ghost px-4 py-2.5 rounded-xl text-xs font-extrabold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  sendingDirectNotify ||
                  !notifyTitle.trim() ||
                  !notifyMessage.trim()
                }
                className="liquid-btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-extrabold disabled:opacity-50"
              >
                {sendingDirectNotify ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{sendingDirectNotify ? 'Sending...' : 'Send to Bell'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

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
