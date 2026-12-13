import {
  ensureFreshSession,
  executeWithJwtRetry,
  isSupabaseConfigured,
  supabase,
} from './supabase';

export type FeedbackCategory =
  | 'bug'
  | 'question_issue'
  | 'feature'
  | 'general';

export interface FeedbackReportInput {
  userId: string | null;
  category: FeedbackCategory;
  message: string;
  subject?: string | null;
  topic?: string | null;
  questionPreview?: string | null;
  pageUrl?: string | null;
}

export interface SubmitFeedbackResult {
  ok: boolean;
  error: string | null;
}

function trimOrNull(value: string | null | undefined, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim();
  if (!cleaned) return null;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

export async function submitFeedbackReport(
  input: FeedbackReportInput
): Promise<SubmitFeedbackResult> {
  const cleanedMessage = input.message.trim();
  if (!cleanedMessage) {
    return { ok: false, error: 'Please enter a short description before submitting.' };
  }

  if (cleanedMessage.length > 2000) {
    return {
      ok: false,
      error: 'Feedback message is too long. Please keep it under 2,000 characters.',
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      error:
        'Cloud reporting is unavailable right now because Supabase is not configured.',
    };
  }

  const pageUrl =
    input.pageUrl ??
    (typeof window !== 'undefined'
      ? `${window.location.pathname}${window.location.search}`
      : null);

  const rowPayload = {
    user_id: input.userId || null,
    category: input.category,
    message: cleanedMessage,
    subject: trimOrNull(input.subject, 120),
    topic: trimOrNull(input.topic, 180),
    question_preview: trimOrNull(input.questionPreview, 320),
    page_url: trimOrNull(pageUrl, 240),
  };

  try {
    if (input.userId) {
      const fresh = await ensureFreshSession();
      if (fresh.offline) {
        return {
          ok: false,
          error:
            'You appear to be offline. Please reconnect to submit your report.',
        };
      }

      if (fresh.session) {
        const result = await executeWithJwtRetry(() =>
          supabase.from('feedback_reports').insert(rowPayload)
        );
        if (result.offline) {
          return {
            ok: false,
            error:
              'You appear to be offline. Please reconnect to submit your report.',
          };
        }
        if (result.response && !result.response.error) {
          return { ok: true, error: null };
        }
        if (result.response?.error) {
          return {
            ok: false,
            error:
              result.response.error.message ||
              'Could not submit your feedback right now. Please try again.',
          };
        }
      }
    }

    // Guest submission (or fallback if session expired) with user_id: null
    const guestPayload = input.userId ? { ...rowPayload, user_id: null } : rowPayload;
    const { error } = await supabase
      .from('feedback_reports')
      .insert(guestPayload);

    if (error) {
      return {
        ok: false,
        error:
          error.message ||
          'Could not submit your feedback right now. Please try again.',
      };
    }

    return { ok: true, error: null };
  } catch (err) {
    const msg =
      err instanceof Error && err.message
        ? err.message
        : 'Network error while sending report. Please try again.';
    return { ok: false, error: msg };
  }
}
