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
        className="relative p-2.5 rounded-xl bg-brand-bg hover:bg-slate-200/70 text-brand-navy transition-colors"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold tabular-nums flex items-center justify-center border-2 border-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          {/* Mobile subtle backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/25 z-40 sm:hidden"
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />

          <div
            role="dialog"
            aria-label="Notifications"
            className="animate-modal-in fixed inset-x-3 top-16 sm:inset-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 flex flex-col max-h-[75vh] overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-white shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Bell className="w-4 h-4 text-brand-navy shrink-0" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                  Notifications
                </span>
                {unreadCount > 0 && (
                  <span className="text-[11px] font-extrabold text-rose-600 tabular-nums">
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-brand-navy hover:text-white text-[11px] font-extrabold text-brand-navy transition-colors disabled:opacity-60"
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
                  className="p-1 rounded-lg text-slate-400 hover:text-brand-navy hover:bg-slate-100 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* List Body */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {loading && items.length === 0 ? (
                <div className="p-4 space-y-3" aria-busy="true">
                  {[0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-3 animate-pulse"
                    >
                      <span className="w-2 h-2 rounded-full bg-slate-200 mt-1.5 shrink-0" />
                      <div className="flex-1 space-y-1.5">
                        <div className="h-3.5 w-36 bg-slate-200 rounded" />
                        <div className="h-3 w-full bg-slate-100 rounded" />
                        <div className="h-3 w-2/3 bg-slate-100 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : error ? (
                <div className="p-5 text-center space-y-2.5">
                  <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
                  <p className="text-xs font-semibold text-slate-600">{error}</p>
                  <button
                    type="button"
                    onClick={() => void loadNotifications()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-navy text-white text-xs font-extrabold hover:bg-brand-green transition-colors"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Retry</span>
                  </button>
                </div>
              ) : items.length === 0 ? (
                <div className="py-10 px-5 text-center space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
                    <Inbox className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-extrabold text-brand-navy">
                    No notifications yet
                  </p>
                  <p className="text-xs text-slate-500 leading-relaxed">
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
                        ? 'bg-white hover:bg-slate-50/80'
                        : 'bg-blue-50/60 hover:bg-blue-50'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                        item.isRead ? 'bg-slate-200' : 'bg-rose-600'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-xs leading-snug ${
                            item.isRead
                              ? 'font-bold text-slate-700'
                              : 'font-extrabold text-brand-navy'
                          }`}
                        >
                          {item.title}
                        </p>
                        <span className="text-[10px] font-semibold text-slate-400 tabular-nums shrink-0">
                          {formatRelativeNotificationTime(item.createdAt)}
                        </span>
                      </div>
                      {item.message && (
                        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line break-words">
                          {item.message}
                        </p>
                      )}
                      {!item.isRead && (
                        <span className="inline-block text-[10px] font-bold text-brand-green">
                          Tap to mark as read
                        </span>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onOpenFeedback();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-brand-navy hover:text-brand-green transition-colors"
              >
                <MessageSquarePlus className="w-3.5 h-3.5 text-brand-green" />
                <span>Send New Feedback</span>
              </button>

              <button
                type="button"
                disabled={refreshing}
                onClick={() => void loadNotifications({ silent: true })}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-brand-navy transition-colors disabled:opacity-60"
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
