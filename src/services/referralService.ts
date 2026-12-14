import {
  executeWithJwtRetry,
  isSupabaseConfigured,
  supabase,
} from './supabase';

export const PENDING_REF_STORAGE_KEY = 'naijapass_pending_ref';
export const PENDING_REF_UPDATED_EVENT = 'naijapass:pending-ref-updated';
export const NAIJAPASS_PUBLIC_URL = 'https://naijapass-cbt.vercel.app';

export interface ReferralLeaderboardEntry {
  rank: number;
  userId: string;
  studentName: string;
  classLevel: string;
  department: string;
  referralCount: number;
  isCurrentUser: boolean;
}

export interface ClaimReferralResult {
  attempted: boolean;
  claimed: boolean;
  code: string | null;
  statusMessage?: string | null;
  error: string | null;
}

export function normalizeReferralCode(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  if (cleaned.length < 3 || cleaned.length > 32) return null;
  return cleaned;
}

function notifyPendingRefChanged(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(PENDING_REF_UPDATED_EVENT));
  } catch {
    // Ignore CustomEvent dispatch issues
  }
}

export function getPendingReferralCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return normalizeReferralCode(window.localStorage.getItem(PENDING_REF_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function savePendingReferralCode(code: string): string | null {
  const normalized = normalizeReferralCode(code);
  if (!normalized || typeof window === 'undefined') return null;
  try {
    window.localStorage.setItem(PENDING_REF_STORAGE_KEY, normalized);
    notifyPendingRefChanged();
    return normalized;
  } catch {
    return normalized;
  }
}

export function clearPendingReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PENDING_REF_STORAGE_KEY);
    notifyPendingRefChanged();
  } catch {
    // Ignore storage errors
  }
}

/**
 * Inspects URL query string for `?ref=CODE`, normalizes it to uppercase,
 * and saves it to localStorage under `naijapass_pending_ref`.
 */
export function captureReferralCodeFromUrl(search?: string): string | null {
  if (typeof window === 'undefined') return null;
  const query = typeof search === 'string' ? search : window.location.search;
  if (!query || !query.includes('ref=')) {
    return getPendingReferralCode();
  }

  try {
    const params = new URLSearchParams(query);
    const refParam = params.get('ref');
    const normalized = normalizeReferralCode(refParam);
    if (normalized) {
      return savePendingReferralCode(normalized);
    }
  } catch {
    // Ignore malformed query string
  }

  return getPendingReferralCode();
}

export function buildReferralLink(code: string): string {
  const normalized = normalizeReferralCode(code) || code.trim().toUpperCase();
  return `${NAIJAPASS_PUBLIC_URL}/?ref=${encodeURIComponent(normalized)}`;
}

export function buildWhatsAppInviteUrl(
  code: string,
  studentName?: string | null
): string {
  const link = buildReferralLink(code);
  const intro = studentName?.trim()
    ? `Hey! ${studentName.trim()} invited you to NaijaPass CBT`
    : `Hey! Join me on NaijaPass CBT`;
  const message = `${intro} — practise real JAMB, WAEC, NECO & Post-UTME past questions, take timed 4-subject UTME mocks (/400), study offline & get instant AI Teacher explanations.\n\nSign up free with my invite link:\n${link}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

function isOfflineOrNetworkError(errorMessage: string | null | undefined): boolean {
  if (!errorMessage) return false;
  const lower = errorMessage.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('offline') ||
    lower.includes('load failed')
  );
}

/**
 * Claims any pending `?ref=CODE` saved in localStorage right after sign-in.
 * Removes `naijapass_pending_ref` once the RPC resolves (claimed, already claimed, or self-referral).
 * Preserves the pending code if the user is currently offline so it retries when reconnected.
 */
export async function claimPendingReferralCode(): Promise<ClaimReferralResult> {
  const pendingCode = getPendingReferralCode();
  if (!pendingCode) {
    return {
      attempted: false,
      claimed: false,
      code: null,
      error: null,
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      attempted: false,
      claimed: false,
      code: pendingCode,
      error: null,
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      attempted: false,
      claimed: false,
      code: pendingCode,
      error: null,
    };
  }

  try {
    const { response, sessionExpired, offline } = await executeWithJwtRetry(
      () => supabase.rpc('claim_referral_code', { p_code: pendingCode })
    );

    if (offline || sessionExpired || !response) {
      return {
        attempted: false,
        claimed: false,
        code: pendingCode,
        error: null,
      };
    }

    const { data, error } = response;

    if (error) {
      if (!isOfflineOrNetworkError(error.message)) {
        clearPendingReferralCode();
      }
      return {
        attempted: true,
        claimed: false,
        code: pendingCode,
        error: error.message || 'Could not claim referral code.',
      };
    }

    // RPC resolved cleanly (claimed, already_claimed, self_referral, or invalid_code)
    clearPendingReferralCode();

    let claimed = false;
    let statusMessage: string | null = null;

    if (typeof data === 'boolean') {
      claimed = data;
    } else if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      claimed = Boolean(
        record.claimed === true ||
          record.success === true ||
          record.ok === true ||
          String(record.status ?? '').toLowerCase() === 'claimed'
      );
      if (typeof record.message === 'string') {
        statusMessage = record.message;
      } else if (typeof record.status === 'string') {
        statusMessage = record.status;
      }
    } else if (typeof data === 'string') {
      const lower = data.toLowerCase();
      claimed = lower === 'claimed' || lower === 'ok' || lower === 'success';
      statusMessage = data;
    }

    return {
      attempted: true,
      claimed,
      code: pendingCode,
      statusMessage,
      error: null,
    };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Unexpected referral claim error.';
    if (!isOfflineOrNetworkError(msg)) {
      clearPendingReferralCode();
    }
    return {
      attempted: true,
      claimed: false,
      code: pendingCode,
      error: msg,
    };
  }
}

export async function fetchReferralLeaderboard(
  currentUserId?: string | null
): Promise<{ entries: ReferralLeaderboardEntry[]; error: string | null }> {
  if (!isSupabaseConfigured || !supabase) {
    return { entries: [], error: null };
  }

  try {
    const { response, offline } = await executeWithJwtRetry(
      () => supabase.rpc('get_referral_leaderboard'),
      { skipPreCheck: true }
    );

    if (offline || !response) {
      return {
        entries: [],
        error: 'You appear to be offline. Reconnect to view the Top Inviters board.',
      };
    }

    const { data, error } = response;

    if (error) {
      return {
        entries: [],
        error: error.message || 'Could not load Top Inviters leaderboard.',
      };
    }

    const rows = Array.isArray(data) ? data : [];
    const parsed: ReferralLeaderboardEntry[] = rows
      .map((raw, idx) => {
        const row = (raw ?? {}) as Record<string, unknown>;
        const userId = String(
          row.user_id ?? row.id ?? row.profile_id ?? `inviter-${idx}`
        );
        const rawName = String(
          row.full_name ??
            row.student_name ??
            row.display_name ??
            row.name ??
            'NaijaPass Scholar'
        ).trim();
        const referralCount = Number(
          row.referral_count ??
            row.invites_count ??
            row.total_referrals ??
            row.count ??
            0
        );
        const rank = Number(row.rank ?? idx + 1);

        return {
          rank: Number.isFinite(rank) && rank > 0 ? rank : idx + 1,
          userId,
          studentName: rawName || 'NaijaPass Scholar',
          classLevel: String(row.class_level ?? 'SS3'),
          department: String(row.department ?? ''),
          referralCount:
            Number.isFinite(referralCount) && referralCount >= 0
              ? referralCount
              : 0,
          isCurrentUser: Boolean(currentUserId && userId === currentUserId),
        };
      })
      .filter((entry) => entry.referralCount > 0)
      .sort((a, b) => a.rank - b.rank || b.referralCount - a.referralCount)
      .map((entry, idx) => ({
        ...entry,
        rank: idx + 1,
      }));

    return { entries: parsed, error: null };
  } catch (err) {
    return {
      entries: [],
      error:
        err instanceof Error
          ? err.message
          : 'Could not load Top Inviters leaderboard.',
    };
  }
}
