import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCheck,
  Inbox,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  fetchUserNotifications,
  formatRelativeNotificationTime,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  type UserNotification,
} from '../services/notificationsService';

interface NotificationCenterProps {
  userId: string;
  refreshTrigger?: number;
  onOpenFeedback: () => void;
  onPopoverToggle?: (isOpen: boolean) => void;
}

export default function NotificationCenter({
  userId,
  refreshTrigger = 0,
  onOpenFeedback,
  onPopoverToggle,
}: NotificationCenterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<UserNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastFetchedAtRef = useRef<number>(0);

  const loadNotifications = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = Boolean(options?.silent);
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const result = await fetchUserNotifications(userId);
      setItems(result.items);
      setError(result.error);
      lastFetchedAtRef.current = Date.now();
      setLoading(false);
      setRefreshing(false);
    },
    [userId]
  );

  // Initial load & refresh when refreshTrigger increments (e.g. after feedback submit)
  useEffect(() => {
    void loadNotifications({ silent: lastFetchedAtRef.current > 0 });
  }, [loadNotifications, refreshTrigger]);

  // Refresh when student returns to the tab (throttled to avoid rapid duplicate fetches)
  useEffect(() => {
    const maybeRefreshOnReturn = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') {
        return;
      }
      if (Date.now() - lastFetchedAtRef.current > 15_000) {
        void loadNotifications({ silent: true });
      }
    };

    document.addEventListener('visibilitychange', maybeRefreshOnReturn);
    window.addEventListener('focus', maybeRefreshOnReturn);
    return () => {
      document.removeEventListener('visibilitychange', maybeRefreshOnReturn);
      window.removeEventListener('focus', maybeRefreshOnReturn);
    };
  }, [loadNotifications]);

  // Close popover on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const unreadCount = useMemo(
    () => items.filter((item) => !item.isRead).length,
    [items]
  );

  const handleToggleOpen = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    onPopoverToggle?.(nextOpen);
    if (nextOpen) {
      void loadNotifications({ silent: items.length > 0 });
    }
  };

  const handleNotificationClick = async (item: UserNotification) => {
    if (item.isRead) return;

    // Optimistic update
    setItems((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
    );

    const res = await markNotificationAsRead(userId, item.id);
    if (!res.ok) {
      // Reload from server if update failed
      void loadNotifications({ silent: true });
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);

    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    const res = await markAllNotificationsAsRead(userId);
    setMarkingAll(false);

    if (!res.ok) {
      void loadNotifications({ silent: true });
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications'
        }
        aria-expanded={isOpen}
        className="relative p-2.5 rounded-xl bg-zinc-100 dark:bg-white/[0.06] hover:bg-zinc-200/80 dark:hover:bg-white/[0.12] border border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white transition-colors"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-[10px] font-extrabold tabular-nums flex items-center justify-center border-2 border-white dark:border-[#09090B] shadow-[0_0_10px_rgba(239,68,68,0.55)]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          {/* Mobile subtle backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 sm:hidden"
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />

          <div
            role="dialog"
            aria-label="Notifications"
            className="liquid-glass-elevated animate-modal-in fixed inset-x-3 top-16 sm:inset-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 sm:w-96 rounded-2xl border border-zinc-200 dark:border-white/15 z-50 flex flex-col max-h-[75vh] overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-white/10 flex items-center justify-between gap-2 bg-zinc-50 dark:bg-white/[0.03] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-950 dark:text-white">
                  Notifications
                </span>
                {unreadCount > 0 && (
                  <span className="text-[11px] font-extrabold text-red-600 dark:text-red-400 tabular-nums">
                    · {unreadCount} unread
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    disabled={markingAll}
                    onClick={() => void handleMarkAllRead()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-200/80 dark:bg-white/10 hover:bg-emerald-600 dark:hover:bg-emerald-500 text-[11px] font-extrabold text-zinc-800 dark:text-zinc-100 hover:text-white dark:hover:text-[#02130C] transition-colors disabled:opacity-60"
                  >
                    {markingAll ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <CheckCheck className="w-3 h-3" />
                    )}
                    <span>Mark all as read</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close notifications"
                  className="p-1 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* List Body */}
            <div className="flex-1 overflow-y-auto divide-y divide-zinc-200 dark:divide-white/10">
              {loading && items.length === 0 ? (
                <div className="p-4 space-y-3" aria-busy="true">
                  {[0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-3 animate-pulse"
                    >
                      <span className="w-2 h-2 rounded-full bg-zinc-300 dark:bg-white/15 mt-1.5 shrink-0" />
                      <div className="flex-1 space-y-1.5">
                        <div className="h-3.5 w-36 bg-zinc-200 dark:bg-white/15 rounded" />
                        <div className="h-3 w-full bg-zinc-200 dark:bg-white/10 rounded" />
                        <div className="h-3 w-2/3 bg-zinc-200 dark:bg-white/10 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : error ? (
                <div className="p-5 text-center space-y-2.5">
                  <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400 mx-auto" />
                  <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">{error}</p>
                  <button
                    type="button"
                    onClick={() => void loadNotifications()}
                    className="liquid-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Retry</span>
                  </button>
                </div>
              ) : items.length === 0 ? (
                <div className="py-10 px-5 text-center space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/10 text-zinc-500 dark:text-zinc-400 mx-auto flex items-center justify-center">
                    <Inbox className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-extrabold text-zinc-950 dark:text-white">
                    No notifications yet
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    No notifications yet — replies to your feedback will appear
                    here.
                  </p>
                </div>
              ) : (
                items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleNotificationClick(item)}
                    className={`w-full text-left px-4 py-3.5 transition-colors flex items-start gap-3 ${
                      item.isRead
                        ? 'bg-transparent hover:bg-zinc-50 dark:hover:bg-white/[0.04]'
                        : 'bg-emerald-50/70 dark:bg-emerald-500/[0.10] hover:bg-emerald-50 dark:hover:bg-emerald-500/[0.16]'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                        item.isRead
                          ? 'bg-zinc-300 dark:bg-zinc-600'
                          : 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.65)]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-xs leading-snug ${
                            item.isRead
                              ? 'font-bold text-zinc-600 dark:text-zinc-300'
                              : 'font-extrabold text-zinc-950 dark:text-white'
                          }`}
                        >
                          {item.title}
                        </p>
                        <span className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                          {formatRelativeNotificationTime(item.createdAt)}
                        </span>
                      </div>
                      {item.message && (
                        <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed whitespace-pre-line break-words">
                          {item.message}
                        </p>
                      )}
                      {!item.isRead && (
                        <span className="inline-block text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                          Tap to mark as read
                        </span>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-3 border-t border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onOpenFeedback();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-300 transition-colors"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>Send New Feedback</span>
              </button>

              <button
                type="button"
                disabled={refreshing}
                onClick={() => void loadNotifications({ silent: true })}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
