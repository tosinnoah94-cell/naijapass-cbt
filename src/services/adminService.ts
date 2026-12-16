import {
  executeWithJwtRetry,
  isSupabaseConfigured,
  supabase,
} from './supabase';
import { normalizeSubscriptionTier } from './storageService';
import type { SubscriptionTier } from '../types';

export interface AdminOverviewStats {
  totalUsers: number;
  examsToday: number;
  totalExams: number;
  openFeedback: number;
  proUsers: number;
  freeUsers: number;
}

export interface AdminUserRecord {
  id: string;
  user_id: string;
  fullName: string;
  email: string;
  classLevel: string;
  department: string;
  examsCount: number;
  subscriptionTier: SubscriptionTier;
  subscriptionPlan: string | null;
  subscriptionExpiresAt: string | null;
  createdAt: string | null;
}

export interface AdminFeedbackRecord {
  id: string;
  userId: string | null;
  studentName: string;
  studentEmail: string;
  category: string;
  status: string;
  message: string;
  adminReply: string | null;
  repliedAt: string | null;
  pageUrl: string | null;
  createdAt: string;
}

function toSafeNumber(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function toSafeString(val: unknown, fallback = ''): string {
  return typeof val === 'string' && val.trim() ? val.trim() : fallback;
}

function toNullableString(val: unknown): string | null {
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
  }
  if (err instanceof Error && err.message.trim()) return err.message.trim();
  return fallback;
}

/**
 * Verifies whether the currently authenticated user is a NaijaPass administrator
 * via the server-authoritative Supabase RPC `is_naijapass_admin`.
 */
export async function checkIsNaijapassAdmin(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    const { response, sessionExpired, offline } = await executeWithJwtRetry(() =>
      supabase.rpc('is_naijapass_admin')
    );
    if (sessionExpired || offline || !response || response.error) {
      return false;
    }
    return response.data === true;
  } catch {
    return false;
  }
}

export async function fetchAdminOverview(): Promise<{
  data: AdminOverviewStats | null;
  error: string | null;
}> {
  if (!isSupabaseConfigured) {
    return { data: null, error: 'Supabase is not configured.' };
  }

  try {
    const { response, sessionExpired, offline } = await executeWithJwtRetry(() =>
      supabase.rpc('admin_get_overview')
    );

    if (sessionExpired) {
      return { data: null, error: 'Session expired. Please sign in again.' };
    }
    if (offline || !response) {
      return {
        data: null,
        error: 'Unable to reach Supabase while offline.',
      };
    }
    if (response.error) {
      return {
        data: null,
        error: extractErrorMessage(
          response.error,
          'Could not load overview metrics.'
        ),
      };
    }

    const raw = Array.isArray(response.data)
      ? (response.data[0] as Record<string, unknown> | undefined)
      : (response.data as Record<string, unknown> | null);

    if (!raw || typeof raw !== 'object') {
      return {
        data: {
          totalUsers: 0,
          examsToday: 0,
          totalExams: 0,
          openFeedback: 0,
          proUsers: 0,
          freeUsers: 0,
        },
        error: null,
      };
    }

    const totalUsers = toSafeNumber(
      raw.total_users ?? raw.total_students ?? raw.users_count
    );
    const proUsers = toSafeNumber(raw.pro_users ?? raw.pro_count);
    const rawFreeUsers = toSafeNumber(raw.free_users ?? raw.free_count);
    const legacyNonProUsers = toSafeNumber(
      raw.beta_users ?? raw.beta_count ?? raw.founding_beta_users
    );
    const freeUsers =
      rawFreeUsers + legacyNonProUsers || Math.max(0, totalUsers - proUsers);

    return {
      data: {
        totalUsers,
        examsToday: toSafeNumber(raw.exams_today ?? raw.today_exams),
        totalExams: toSafeNumber(raw.total_exams ?? raw.exams_total),
        openFeedback: toSafeNumber(
          raw.open_feedback ?? raw.open_feedback_count ?? raw.pending_feedback
        ),
        proUsers,
        freeUsers,
      },
      error: null,
    };
  } catch (err) {
    return {
      data: null,
      error: extractErrorMessage(err, 'Could not load overview metrics.'),
    };
  }
}

export async function fetchAdminUsers(): Promise<{
  items: AdminUserRecord[];
  error: string | null;
}> {
  if (!isSupabaseConfigured) {
    return { items: [], error: 'Supabase is not configured.' };
  }

  try {
    const { response, sessionExpired, offline } = await executeWithJwtRetry(() =>
      supabase.rpc('admin_list_users')
    );

    if (sessionExpired) {
      return { items: [], error: 'Session expired. Please sign in again.' };
    }
    if (offline || !response) {
      return {
        items: [],
        error: 'Unable to load students while offline.',
      };
    }
    if (response.error) {
      return {
        items: [],
        error: extractErrorMessage(
          response.error,
          'Could not load student directory.'
        ),
      };
    }

    const rows = Array.isArray(response.data) ? response.data : [];
    const items: AdminUserRecord[] = rows
      .map((rawRow) => {
        const r = (rawRow || {}) as Record<string, unknown>;
        const resolvedUserId = toSafeString(r.user_id ?? r.id);
        return {
          id: resolvedUserId,
          user_id: resolvedUserId,
          fullName: toSafeString(r.full_name ?? r.name, 'Student'),
          email: toSafeString(r.email),
          classLevel: toSafeString(r.class_level, '—'),
          department: toSafeString(r.department),
          examsCount: toSafeNumber(
            r.exams_count ?? r.total_exams ?? r.exam_count
          ),
          subscriptionTier: normalizeSubscriptionTier(r.subscription_tier),
          subscriptionPlan: toNullableString(r.subscription_plan),
          subscriptionExpiresAt: toNullableString(r.subscription_expires_at),
          createdAt: toNullableString(r.created_at ?? r.joined_at),
        };
      })
      .filter((item) => item.user_id.length > 0);

    return { items, error: null };
  } catch (err) {
    return {
      items: [],
      error: extractErrorMessage(err, 'Could not load student directory.'),
    };
  }
}

export async function updateAdminUserTier(params: {
  userId: string;
  tier: SubscriptionTier;
  plan: string;
  days: number;
  amountNgn?: number;
}): Promise<{ ok: boolean; error: string | null }> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const cleanUserId = params.userId.trim();
  if (!cleanUserId) {
    return { ok: false, error: 'Missing target student user ID.' };
  }

  try {
    const isFree = params.tier === 'free';
    const safeDays = isFree
      ? 0
      : Math.max(0, Math.round(Number.isFinite(params.days) ? params.days : 0));
    const safeAmountNgn = isFree
      ? 0
      : typeof params.amountNgn === 'number' &&
        Number.isFinite(params.amountNgn) &&
        params.amountNgn > 0
      ? Math.round(params.amountNgn)
      : 0;

    const rpcPayload = {
      p_user_id: cleanUserId,
      p_tier: params.tier,
      p_plan: isFree ? 'free' : params.plan,
      p_days: safeDays,
      p_amount_ngn: safeAmountNgn,
    };

    const { response, sessionExpired, offline } = await executeWithJwtRetry(() =>
      supabase.rpc('admin_update_user_tier', rpcPayload)
    );

    if (sessionExpired) {
      return { ok: false, error: 'Session expired. Please sign in again.' };
    }
    if (offline || !response) {
      return {
        ok: false,
        error: 'Could not update subscription while offline.',
      };
    }
    if (response.error) {
      return {
        ok: false,
        error: extractErrorMessage(
          response.error,
          'Failed to update student subscription.'
        ),
      };
    }

    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: extractErrorMessage(err, 'Failed to update student subscription.'),
    };
  }
}

export async function fetchAdminFeedback(): Promise<{
  items: AdminFeedbackRecord[];
  error: string | null;
}> {
  if (!isSupabaseConfigured) {
    return { items: [], error: 'Supabase is not configured.' };
  }

  try {
    const { response, sessionExpired, offline } = await executeWithJwtRetry(() =>
      supabase.rpc('admin_list_feedback')
    );

    if (sessionExpired) {
      return { items: [], error: 'Session expired. Please sign in again.' };
    }
    if (offline || !response) {
      return {
        items: [],
        error: 'Unable to load feedback inbox while offline.',
      };
    }
    if (response.error) {
      return {
        items: [],
        error: extractErrorMessage(
          response.error,
          'Could not load feedback inbox.'
        ),
      };
    }

    const rows = Array.isArray(response.data) ? response.data : [];
    const items: AdminFeedbackRecord[] = rows.map((rawRow) => {
      const r = (rawRow || {}) as Record<string, unknown>;
      const adminReply = toNullableString(r.admin_reply ?? r.reply);
      const rawStatus = toSafeString(r.status).toLowerCase();
      const resolvedStatus =
        rawStatus || (adminReply ? 'replied' : 'open');

      return {
        id: toSafeString(r.id ?? r.feedback_id),
        userId: toNullableString(r.user_id),
        studentName: toSafeString(
          r.student_name ?? r.full_name ?? r.name,
          'Guest Student'
        ),
        studentEmail: toSafeString(r.student_email ?? r.email),
        category: toSafeString(r.category, 'general').toLowerCase(),
        status: resolvedStatus,
        message: toSafeString(r.message),
        adminReply,
        repliedAt: toNullableString(r.replied_at ?? r.updated_at),
        pageUrl: toNullableString(r.page_url),
        createdAt: toSafeString(r.created_at),
      };
    });

    items.sort((a, b) => {
      const aOpen = a.status === 'open' ? 0 : 1;
      const bOpen = b.status === 'open' ? 0 : 1;
      if (aOpen !== bOpen) return aOpen - bOpen;
      const aTime = Date.parse(a.createdAt) || 0;
      const bTime = Date.parse(b.createdAt) || 0;
      return bTime - aTime;
    });

    return { items, error: null };
  } catch (err) {
    return {
      items: [],
      error: extractErrorMessage(err, 'Could not load feedback inbox.'),
    };
  }
}

export async function replyToAdminFeedback(params: {
  feedbackId: string;
  replyText: string;
}): Promise<{ ok: boolean; error: string | null }> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const trimmed = params.replyText.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please write a reply before sending.' };
  }

  try {
    const { response, sessionExpired, offline } = await executeWithJwtRetry(() =>
      supabase.rpc('admin_reply_feedback', {
        p_feedback_id: params.feedbackId,
        p_reply: trimmed,
      })
    );

    if (sessionExpired) {
      return { ok: false, error: 'Session expired. Please sign in again.' };
    }
    if (offline || !response) {
      return {
        ok: false,
        error: 'Could not send reply while offline.',
      };
    }
    if (response.error) {
      return {
        ok: false,
        error: extractErrorMessage(
          response.error,
          'Could not send reply to student.'
        ),
      };
    }

    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: extractErrorMessage(err, 'Could not send reply to student.'),
    };
  }
}

export async function broadcastAdminAnnouncement(params: {
  title: string;
  message: string;
}): Promise<{
  ok: boolean;
  recipientCount: number | null;
  error: string | null;
}> {
  if (!isSupabaseConfigured) {
    return {
      ok: false,
      recipientCount: null,
      error: 'Supabase is not configured.',
    };
  }

  const cleanTitle = params.title.trim();
  const cleanMessage = params.message.trim();
  if (!cleanTitle || !cleanMessage) {
    return {
      ok: false,
      recipientCount: null,
      error: 'Both announcement title and message are required.',
    };
  }

  try {
    const { response, sessionExpired, offline } = await executeWithJwtRetry(() =>
      supabase.rpc('admin_broadcast_announcement', {
        p_title: cleanTitle,
        p_message: cleanMessage,
      })
    );

    if (sessionExpired) {
      return {
        ok: false,
        recipientCount: null,
        error: 'Session expired. Please sign in again.',
      };
    }
    if (offline || !response) {
      return {
        ok: false,
        recipientCount: null,
        error: 'Could not send announcement while offline.',
      };
    }
    if (response.error) {
      return {
        ok: false,
        recipientCount: null,
        error: extractErrorMessage(
          response.error,
          'Failed to broadcast announcement.'
        ),
      };
    }

    let recipientCount: number | null = null;
    const raw = response.data;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      recipientCount = raw;
    } else if (typeof raw === 'string' && raw.trim() !== '') {
      const n = Number(raw);
      if (Number.isFinite(n)) recipientCount = n;
    } else if (raw && typeof raw === 'object') {
      const obj = (
        Array.isArray(raw) ? raw[0] : raw
      ) as Record<string, unknown> | undefined;
      if (obj) {
        const candidate =
          obj.sent_count ??
          obj.recipients ??
          obj.recipient_count ??
          obj.count ??
          obj.notified_count;
        if (candidate !== undefined && candidate !== null) {
          recipientCount = toSafeNumber(candidate);
        }
      }
    }

    return { ok: true, recipientCount, error: null };
  } catch (err) {
    return {
      ok: false,
      recipientCount: null,
      error: extractErrorMessage(err, 'Failed to broadcast announcement.'),
    };
  }
}

export interface AdminRecentExamRecord {
  id: string;
  userId: string | null;
  studentName: string;
  studentEmail: string;
  subject: string;
  examMode: string;
  classLevel: string;
  scorePercentage: number;
  correctAnswers: number | null;
  totalQuestions: number | null;
  createdAt: string;
}

export async function sendDirectAdminNotification(params: {
  userId: string;
  title: string;
  message: string;
}): Promise<{ ok: boolean; error: string | null }> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const cleanTitle = params.title.trim();
  const cleanMessage = params.message.trim();
  if (!params.userId || !cleanTitle || !cleanMessage) {
    return {
      ok: false,
      error: 'Student, title, and message are all required.',
    };
  }

  try {
    const { response, sessionExpired, offline } = await executeWithJwtRetry(() =>
      supabase.rpc('admin_send_direct_notification', {
        p_user_id: params.userId,
        p_title: cleanTitle,
        p_message: cleanMessage,
      })
    );

    if (sessionExpired) {
      return { ok: false, error: 'Session expired. Please sign in again.' };
    }
    if (offline || !response) {
      return {
        ok: false,
        error: 'Could not send notification while offline.',
      };
    }
    if (response.error) {
      return {
        ok: false,
        error: extractErrorMessage(
          response.error,
          'Could not send notification to student.'
        ),
      };
    }

    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: extractErrorMessage(err, 'Could not send notification to student.'),
    };
  }
}

export async function fetchAdminRecentExams(limit = 50): Promise<{
  items: AdminRecentExamRecord[];
  error: string | null;
}> {
  if (!isSupabaseConfigured) {
    return { items: [], error: 'Supabase is not configured.' };
  }

  try {
    const { response, sessionExpired, offline } = await executeWithJwtRetry(() =>
      supabase.rpc('admin_list_recent_exams', {
        p_limit: limit,
      })
    );

    if (sessionExpired) {
      return { items: [], error: 'Session expired. Please sign in again.' };
    }
    if (offline || !response) {
      return {
        items: [],
        error: 'Unable to load exam activity while offline.',
      };
    }
    if (response.error) {
      return {
        items: [],
        error: extractErrorMessage(
          response.error,
          'Could not load recent exam activity.'
        ),
      };
    }

    const rows = Array.isArray(response.data) ? response.data : [];
    const items: AdminRecentExamRecord[] = rows.map((rawRow, idx) => {
      const r = (rawRow || {}) as Record<string, unknown>;
      const rawScore = toSafeNumber(r.score_percentage ?? r.score);
      const correctRaw = r.correct_answers ?? r.correct_count;
      const totalRaw = r.total_questions ?? r.question_count;

      return {
        id: toSafeString(r.id ?? r.attempt_id ?? r.exam_id, `exam-${idx}`),
        userId: toNullableString(r.user_id),
        studentName: toSafeString(
          r.student_name ?? r.full_name ?? r.name,
          'Student'
        ),
        studentEmail: toSafeString(r.student_email ?? r.email),
        subject: toSafeString(
          r.primary_subject ?? r.subject ?? r.subjects,
          'General CBT'
        ),
        examMode: toSafeString(r.exam_mode ?? r.mode, 'practice'),
        classLevel: toSafeString(r.class_level, '—'),
        scorePercentage: Math.round(rawScore),
        correctAnswers:
          correctRaw !== undefined && correctRaw !== null
            ? toSafeNumber(correctRaw)
            : null,
        totalQuestions:
          totalRaw !== undefined && totalRaw !== null
            ? toSafeNumber(totalRaw)
            : null,
        createdAt: toSafeString(r.created_at ?? r.completed_at),
      };
    });

    return { items, error: null };
  } catch (err) {
    return {
      items: [],
      error: extractErrorMessage(err, 'Could not load recent exam activity.'),
    };
  }
}

export interface AdminRevenueStats {
  todayNgn: number;
  weekNgn: number;
  monthNgn: number;
  allTimeNgn: number;
  totalTransactions: number;
  proWeeklyNgn: number;
  proWeeklyCount: number;
  proMonthlyNgn: number;
  proMonthlyCount: number;
  utmeSeasonNgn: number;
  utmeSeasonCount: number;
  paystackNgn: number;
  paystackCount: number;
  whatsappNgn: number;
  whatsappCount: number;
}

export interface AdminPaymentRecord {
  id: string;
  reference: string;
  userId: string | null;
  studentName: string;
  studentEmail: string;
  plan: string;
  amountNgn: number;
  channel: string;
  status: string;
  createdAt: string;
}

export async function fetchAdminRevenueStats(): Promise<{
  data: AdminRevenueStats | null;
  error: string | null;
}> {
  if (!isSupabaseConfigured) {
    return { data: null, error: 'Supabase is not configured.' };
  }

  try {
    const { response, sessionExpired, offline } = await executeWithJwtRetry(() =>
      supabase.rpc('admin_get_revenue_stats')
    );

    if (sessionExpired) {
      return { data: null, error: 'Session expired. Please sign in again.' };
    }
    if (offline || !response) {
      return {
        data: null,
        error: 'Unable to load revenue stats while offline.',
      };
    }
    if (response.error) {
      return {
        data: null,
        error: extractErrorMessage(
          response.error,
          'Could not load revenue metrics.'
        ),
      };
    }

    const raw = Array.isArray(response.data)
      ? (response.data[0] as Record<string, unknown> | undefined)
      : (response.data as Record<string, unknown> | null);

    if (!raw || typeof raw !== 'object') {
      return {
        data: {
          todayNgn: 0,
          weekNgn: 0,
          monthNgn: 0,
          allTimeNgn: 0,
          totalTransactions: 0,
          proWeeklyNgn: 0,
          proWeeklyCount: 0,
          proMonthlyNgn: 0,
          proMonthlyCount: 0,
          utmeSeasonNgn: 0,
          utmeSeasonCount: 0,
          paystackNgn: 0,
          paystackCount: 0,
          whatsappNgn: 0,
          whatsappCount: 0,
        },
        error: null,
      };
    }

    return {
      data: {
        todayNgn: toSafeNumber(raw.today_ngn ?? raw.earned_today_ngn),
        weekNgn: toSafeNumber(raw.week_ngn ?? raw.earned_week_ngn),
        monthNgn: toSafeNumber(raw.month_ngn ?? raw.earned_month_ngn),
        allTimeNgn: toSafeNumber(
          raw.all_time_ngn ?? raw.total_ngn ?? raw.total_revenue_ngn
        ),
        totalTransactions: toSafeNumber(
          raw.total_transactions ??
            raw.transactions_count ??
            raw.payments_count ??
            raw.total_payments
        ),
        proWeeklyNgn: toSafeNumber(
          raw.pro_weekly_ngn ?? raw.weekly_plan_ngn
        ),
        proWeeklyCount: toSafeNumber(
          raw.pro_weekly_count ?? raw.weekly_plan_count
        ),
        proMonthlyNgn: toSafeNumber(
          raw.pro_monthly_ngn ?? raw.monthly_plan_ngn
        ),
        proMonthlyCount: toSafeNumber(
          raw.pro_monthly_count ?? raw.monthly_plan_count
        ),
        utmeSeasonNgn: toSafeNumber(
          raw.utme_season_ngn ?? raw.season_plan_ngn
        ),
        utmeSeasonCount: toSafeNumber(
          raw.utme_season_count ?? raw.season_plan_count
        ),
        paystackNgn: toSafeNumber(raw.paystack_ngn ?? raw.channel_paystack_ngn),
        paystackCount: toSafeNumber(
          raw.paystack_count ?? raw.channel_paystack_count
        ),
        whatsappNgn: toSafeNumber(
          raw.whatsapp_ngn ??
            raw.manual_whatsapp_ngn ??
            raw.manual_ngn ??
            raw.channel_whatsapp_ngn
        ),
        whatsappCount: toSafeNumber(
          raw.whatsapp_count ??
            raw.manual_whatsapp_count ??
            raw.manual_count ??
            raw.channel_whatsapp_count
        ),
      },
      error: null,
    };
  } catch (err) {
    return {
      data: null,
      error: extractErrorMessage(err, 'Could not load revenue metrics.'),
    };
  }
}

export async function fetchAdminPayments(limit = 50): Promise<{
  items: AdminPaymentRecord[];
  error: string | null;
}> {
  if (!isSupabaseConfigured) {
    return { items: [], error: 'Supabase is not configured.' };
  }

  try {
    const { response, sessionExpired, offline } = await executeWithJwtRetry(() =>
      supabase.rpc('admin_list_payments', {
        p_limit: limit,
      })
    );

    if (sessionExpired) {
      return { items: [], error: 'Session expired. Please sign in again.' };
    }
    if (offline || !response) {
      return {
        items: [],
        error: 'Unable to load payment transactions while offline.',
      };
    }
    if (response.error) {
      return {
        items: [],
        error: extractErrorMessage(
          response.error,
          'Could not load recent payments.'
        ),
      };
    }

    const rows = Array.isArray(response.data) ? response.data : [];
    const items: AdminPaymentRecord[] = rows.map((rawRow, idx) => {
      const r = (rawRow || {}) as Record<string, unknown>;
      return {
        id: toSafeString(r.id ?? r.payment_id ?? r.reference, `pay-${idx}`),
        reference: toSafeString(r.reference, '—'),
        userId: toNullableString(r.user_id),
        studentName: toSafeString(
          r.student_name ?? r.full_name ?? r.name,
          'Student'
        ),
        studentEmail: toSafeString(r.student_email ?? r.email),
        plan: toSafeString(r.plan, 'pro_monthly'),
        amountNgn: toSafeNumber(r.amount_ngn ?? r.amount),
        channel: toSafeString(r.channel, 'paystack').toLowerCase(),
        status: toSafeString(r.status, 'success').toLowerCase(),
        createdAt: toSafeString(r.created_at ?? r.paid_at),
      };
    });

    return { items, error: null };
  } catch (err) {
    return {
      items: [],
      error: extractErrorMessage(err, 'Could not load recent payments.'),
    };
  }
}


