import {
  executeWithJwtRetry,
  isSupabaseConfigured,
  supabase,
} from './supabase';

export const PENDING_REF_STORAGE_KEY = 'naijapass_pending_ref';
export const PENDING_SIGNUP_REF_STORAGE_KEY = 'naijapass_pending_signup_ref';
export const PENDING_REF_UPDATED_EVENT = 'naijapass:pending-ref-updated';
export const NAIJAPASS_PUBLIC_URL = 'https://naijapass-cbt.vercel.app';
export const MAX_REFERRAL_INVITES = 10;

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

export function normalizeReferralCode(
  raw: string | null | undefined
): string | null {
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
    return normalizeReferralCode(
      window.localStorage.getItem(PENDING_REF_STORAGE_KEY)
    );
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
    window.localStorage.removeItem(PENDING_SIGNUP_REF_STORAGE_KEY);
    notifyPendingRefChanged();
  } catch {
    // Ignore storage errors
  }
}

/**
 * Persists a referral code submitted during registration when email confirmation
 * is required so it can be claimed once the newly registered account confirms.
 */
export function savePendingSignupReferral(email: string, code: string): void {
  const normalized = normalizeReferralCode(code);
  const cleanEmail = email.trim().toLowerCase();
  if (!normalized || !cleanEmail || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      PENDING_SIGNUP_REF_STORAGE_KEY,
      JSON.stringify({ email: cleanEmail, code: normalized })
    );
  } catch {
    // Ignore storage errors
  }
}

export function getPendingSignupReferralForEmail(
  email: string | null | undefined
): string | null {
  if (!email || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PENDING_SIGNUP_REF_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { email?: unknown; code?: unknown };
    if (
      typeof parsed.email === 'string' &&
      parsed.email.trim().toLowerCase() === email.trim().toLowerCase()
    ) {
      return normalizeReferralCode(
        typeof parsed.code === 'string' ? parsed.code : null
      );
    }
    return null;
  } catch {
    return null;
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
  const normalized = normalizeReferralCode(code) || code.trim().toUpperCase();
  const link = buildReferralLink(normalized);
  const intro = studentName?.trim()
    ? `Hey! ${studentName.trim()} invited you to NaijaPass CBT`
    : `Hey! Join me on NaijaPass CBT`;
  const message = `${intro} — practise real JAMB, WAEC, NECO & Post-UTME past questions, take timed 4-subject UTME mocks (/400), study offline & get instant AI Teacher explanations.\n\nRegister a new free account with my invite link or code (${normalized}):\n${link}`;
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
 * Claims a referral code right after a new student registration completes.
 * Clears `naijapass_pending_ref` once the RPC settles (claimed, already claimed,
 * self-referral, cap reached, or invalid code).
 */
export async function claimReferralCode(
  explicitCode?: string | null
): Promise<ClaimReferralResult> {
  const targetCode =
    normalizeReferralCode(explicitCode) || getPendingReferralCode();
  if (!targetCode) {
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
      code: targetCode,
      error: null,
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      attempted: false,
      claimed: false,
      code: targetCode,
      error: null,
    };
  }

  try {
    const { response, sessionExpired, offline } = await executeWithJwtRetry(
      () => supabase.rpc('claim_referral_code', { p_code: targetCode })
    );

    if (offline || sessionExpired || !response) {
      return {
        attempted: false,
        claimed: false,
        code: targetCode,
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
        code: targetCode,
        error: error.message || 'Could not claim referral code.',
      };
    }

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
      code: targetCode,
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
      code: targetCode,
      error: msg,
    };
  }
}

export async function claimPendingReferralCode(): Promise<ClaimReferralResult> {
  return claimReferralCode();
}

export function calculateReferralBonusHours(referralCount: number): number {
  const capped = Math.max(0, Math.min(MAX_REFERRAL_INVITES, Math.floor(referralCount)));
  if (capped >= MAX_REFERRAL_INVITES) {
    // Invites 1..9 = 9 hours + 10th invite bonus = +5 hours -> 14 total hours
    return 9 + 5;
  }
  return capped;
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
        error:
          'You appear to be offline. Reconnect to view the Top Inviters board.',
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
