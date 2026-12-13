import {
  executeWithJwtRetry,
  isSupabaseConfigured,
  supabase,
} from './supabase';

export interface UserNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface FetchNotificationsResult {
  items: UserNotification[];
  error: string | null;
}

interface RawNotificationRow {
  id?: string | number | null;
  user_id?: string | null;
  title?: string | null;
  message?: string | null;
  is_read?: boolean | null;
  created_at?: string | null;
}

function normalizeNotificationRow(row: RawNotificationRow): UserNotification {
  return {
    id: String(row.id ?? ''),
    userId: typeof row.user_id === 'string' ? row.user_id : '',
    title:
      typeof row.title === 'string' && row.title.trim()
        ? row.title.trim()
        : 'NaijaPass Support',
    message: typeof row.message === 'string' ? row.message.trim() : '',
    isRead: Boolean(row.is_read),
    createdAt:
      typeof row.created_at === 'string' && row.created_at
        ? row.created_at
        : new Date().toISOString(),
  };
}

export async function fetchUserNotifications(
  userId: string
): Promise<FetchNotificationsResult> {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return { items: [], error: null };
  }

  try {
    const { response, sessionExpired, offline } = await executeWithJwtRetry(
      () =>
        supabase
          .from('notifications')
          .select('id, user_id, title, message, is_read, created_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(30)
    );

    if (sessionExpired) {
      return { items: [], error: null };
    }

    if (offline || !response) {
      return {
        items: [],
        error: 'Offline — reconnect to check for new support replies.',
      };
    }

    if (response.error) {
      return {
        items: [],
        error:
          response.error.message ||
          'Could not load notifications right now. Please try again.',
      };
    }

    const rows = Array.isArray(response.data)
      ? (response.data as RawNotificationRow[])
      : [];

    return {
      items: rows
        .map(normalizeNotificationRow)
        .filter((item) => item.id.length > 0),
      error: null,
    };
  } catch (err) {
    const msg =
      err instanceof Error && err.message
        ? err.message
        : 'Could not load notifications right now.';
    return { items: [], error: msg };
  }
}

export async function markNotificationAsRead(
  userId: string,
  notificationId: string
): Promise<{ ok: boolean; error: string | null }> {
  if (!isSupabaseConfigured || !supabase || !userId || !notificationId) {
    return { ok: false, error: null };
  }

  try {
    const { response, sessionExpired, offline } = await executeWithJwtRetry(
      () =>
        supabase
          .from('notifications')
          .update({ is_read: true })
          .eq('id', notificationId)
          .eq('user_id', userId)
    );

    if (sessionExpired || offline || !response) {
      return { ok: false, error: null };
    }

    if (response.error) {
      return { ok: false, error: response.error.message };
    }

    return { ok: true, error: null };
  } catch {
    return { ok: false, error: null };
  }
}

export async function markAllNotificationsAsRead(
  userId: string
): Promise<{ ok: boolean; error: string | null }> {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return { ok: false, error: null };
  }

  try {
    const { response, sessionExpired, offline } = await executeWithJwtRetry(
      () =>
        supabase
          .from('notifications')
          .update({ is_read: true })
          .eq('user_id', userId)
          .eq('is_read', false)
    );

    if (sessionExpired || offline || !response) {
      return { ok: false, error: null };
    }

    if (response.error) {
      return { ok: false, error: response.error.message };
    }

    return { ok: true, error: null };
  } catch {
    return { ok: false, error: null };
  }
}

export function formatRelativeNotificationTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 45) return 'Just now';

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
  });
}
