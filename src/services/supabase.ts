import { createClient, type Session } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured: boolean = Boolean(
  rawUrl &&
    rawAnonKey &&
    !rawUrl.includes('placeholder.supabase.co') &&
    rawAnonKey !== 'placeholder-key' &&
    /^https?:\/\//i.test(rawUrl)
);

const supabaseUrl = isSupabaseConfigured
  ? rawUrl
  : 'https://placeholder.supabase.co';
const supabaseAnonKey = isSupabaseConfigured ? rawAnonKey : 'placeholder-key';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

export const SESSION_EXPIRED_MESSAGE =
  'Session expired — please sign in again';

export interface FreshSessionResult {
  session: Session | null;
  refreshed: boolean;
  expired: boolean;
  offline: boolean;
}

interface SupabaseErrorShape {
  code?: string;
  message?: string;
  details?: string | null;
  status?: number;
}

const SESSION_REFRESH_BUFFER_SECONDS = 60;
const sessionExpiredListeners = new Set<(message: string) => void>();
let inFlightRefreshPromise: Promise<FreshSessionResult> | null = null;
let lastExpiredNotificationAt = 0;

export function onSessionExpired(
  listener: (message: string) => void
): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

function notifySessionExpired(message: string = SESSION_EXPIRED_MESSAGE): void {
  const now = Date.now();
  // Deduplicate rapid back-to-back notifications from concurrent requests
  if (now - lastExpiredNotificationAt < 1500) {
    return;
  }
  lastExpiredNotificationAt = now;

  sessionExpiredListeners.forEach((listener) => {
    try {
      listener(message);
    } catch {
      // Ignore listener errors
    }
  });
}

function isBrowserOfflineNow(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function isNetworkError(err: unknown): boolean {
  if (isBrowserOfflineNow()) return true;
  if (!err || typeof err !== 'object') return false;
  const msg =
    'message' in err && typeof (err as { message?: unknown }).message === 'string'
      ? (err as { message: string }).message.toLowerCase()
      : '';
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('err_internet_disconnected')
  );
}

export function isJwtExpiredError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as SupabaseErrorShape;
  const code = typeof e.code === 'string' ? e.code.trim().toUpperCase() : '';
  if (code === 'PGRST303') return true;

  const message =
    typeof e.message === 'string' ? e.message.toLowerCase() : '';
  const details =
    typeof e.details === 'string' ? e.details.toLowerCase() : '';

  return (
    message.includes('jwt expired') ||
    message.includes('token is expired') ||
    details.includes('jwt expired')
  );
}

export async function clearExpiredLocalSession(): Promise<void> {
  if (isSupabaseConfigured) {
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // Best-effort local session cleanup
    }
  }
  notifySessionExpired(SESSION_EXPIRED_MESSAGE);
}

/**
 * Checks the current Supabase session and proactively refreshes the access token
 * if `expires_at` is already past or within 60 seconds of expiring (or when `forceRefresh` is true).
 *
 * Concurrent calls share a single in-flight refresh request.
 * If refreshing fails because the refresh token is invalid/revoked, clears the local session
 * and emits a friendly session-expired notice instead of looping PGRST303 errors.
 */
export async function ensureFreshSession(options?: {
  forceRefresh?: boolean;
}): Promise<FreshSessionResult> {
  if (!isSupabaseConfigured) {
    return { session: null, refreshed: false, expired: false, offline: false };
  }

  const forceRefresh = Boolean(options?.forceRefresh);

  if (!forceRefresh) {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) {
        return {
          session: null,
          refreshed: false,
          expired: false,
          offline: false,
        };
      }

      const nowSec = Math.floor(Date.now() / 1000);
      const expiresAt =
        typeof data.session.expires_at === 'number'
          ? data.session.expires_at
          : 0;

      if (expiresAt > nowSec + SESSION_REFRESH_BUFFER_SECONDS) {
        return {
          session: data.session,
          refreshed: false,
          expired: false,
          offline: false,
        };
      }
    } catch (err) {
      if (isNetworkError(err)) {
        return {
          session: null,
          refreshed: false,
          expired: false,
          offline: true,
        };
      }
      return {
        session: null,
        refreshed: false,
        expired: false,
        offline: false,
      };
    }
  }

  if (isBrowserOfflineNow()) {
    return { session: null, refreshed: false, expired: false, offline: true };
  }

  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  const refreshTask = (async (): Promise<FreshSessionResult> => {
    try {
      const { data: refreshed, error: refreshError } =
        await supabase.auth.refreshSession();

      if (!refreshError && refreshed.session) {
        return {
          session: refreshed.session,
          refreshed: true,
          expired: false,
          offline: false,
        };
      }

      if (refreshError && isNetworkError(refreshError)) {
        return {
          session: null,
          refreshed: false,
          expired: false,
          offline: true,
        };
      }

      // Refresh token is invalid, expired, or revoked — clean up local auth state gracefully
      await clearExpiredLocalSession();
      return {
        session: null,
        refreshed: false,
        expired: true,
        offline: false,
      };
    } catch (err) {
      if (isNetworkError(err)) {
        return {
          session: null,
          refreshed: false,
          expired: false,
          offline: true,
        };
      }

      await clearExpiredLocalSession();
      return {
        session: null,
        refreshed: false,
        expired: true,
        offline: false,
      };
    }
  })();

  inFlightRefreshPromise = refreshTask;
  try {
    return await refreshTask;
  } finally {
    if (inFlightRefreshPromise === refreshTask) {
      inFlightRefreshPromise = null;
    }
  }
}

/**
 * Executes a Supabase operation with automatic pre-flight session freshness check
 * and a single automatic refresh + retry if the server returns PGRST303 / JWT expired.
 */
export async function executeWithJwtRetry<T extends { error: unknown }>(
  operation: () => PromiseLike<T> | Promise<T>,
  options?: { skipPreCheck?: boolean }
): Promise<{
  response: T | null;
  sessionExpired: boolean;
  offline: boolean;
}> {
  if (!options?.skipPreCheck) {
    const fresh = await ensureFreshSession();
    if (fresh.expired) {
      return { response: null, sessionExpired: true, offline: false };
    }
    if (fresh.offline) {
      return { response: null, sessionExpired: false, offline: true };
    }
    if (!fresh.session) {
      return { response: null, sessionExpired: false, offline: false };
    }
  }

  let response = await operation();

  if (response.error && isJwtExpiredError(response.error)) {
    const refreshed = await ensureFreshSession({ forceRefresh: true });
    if (refreshed.offline) {
      return { response: null, sessionExpired: false, offline: true };
    }
    if (!refreshed.session) {
      return { response: null, sessionExpired: true, offline: false };
    }

    response = await operation();

    if (response.error && isJwtExpiredError(response.error)) {
      await clearExpiredLocalSession();
      return { response: null, sessionExpired: true, offline: false };
    }
  }

  return { response, sessionExpired: false, offline: false };
}

