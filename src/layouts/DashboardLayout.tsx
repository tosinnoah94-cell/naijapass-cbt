import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  GraduationCap,
  Menu,
  Sparkles,
  CheckCircle2,
  Cloud,
  CloudOff,
  Crown,
  Download,
  LogIn,
  LogOut,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Share,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import FeedbackModal from '../components/FeedbackModal';
import NotificationCenter from '../components/NotificationCenter';
import ThemeToggle from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { DashboardNavId, StudentProfileDemo } from '../types';
import {
  FlushOfflineSyncResult,
  flushOfflineSyncQueue,
  getOfflineSyncQueue,
  subscribeOfflineSyncQueue,
} from '../services/offlinePackService';

interface DashboardLayoutProps {
  activeTab: DashboardNavId;
  onSelectTab: (tab: DashboardNavId) => void;
  student: StudentProfileDemo;
  subjectComboLabel?: string;
  mistakeCount?: number;
  onOpenAuthModal?: (tab?: 'login' | 'signup') => void;
  onOfflineSyncComplete?: (result: FlushOfflineSyncResult) => void;
  children: React.ReactNode;
}

export default function DashboardLayout({
  activeTab,
  onSelectTab,
  student,
  subjectComboLabel,
  mistakeCount = 0,
  onOpenAuthModal,
  onOfflineSyncComplete,
  children,
}: DashboardLayoutProps) {
  const {
    user,
    loading: authLoading,
    isAdmin,
    hasProAccess,
    proTimeRemainingLabel,
    proExpiredNotice,
    dismissProExpiredNotice,
    syncStatus,
    lastSyncError,
    sessionExpiredNotice,
    dismissSessionExpiredNotice,
    retrySync,
    signOut,
  } = useAuth();
  const {
    canPromptInstall,
    showIosInstallHint,
    installing,
    promptInstall,
    dismissInstall,
  } = usePWAInstall();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [syncPopoverOpen, setSyncPopoverOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const [notificationRefreshKey, setNotificationRefreshKey] = useState(0);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );
  const [pendingOfflineExamCount, setPendingOfflineExamCount] = useState<number>(
    () => getOfflineSyncQueue().pendingExams.length
  );
  const [pendingOfflineMistakeCount, setPendingOfflineMistakeCount] =
    useState<number>(() => getOfflineSyncQueue().pendingMistakes.length);
  const [isFlushingOfflineQueue, setIsFlushingOfflineQueue] =
    useState<boolean>(false);

  const showStatusToast = useCallback((msg: string) => {
    setFeedbackToast(msg);
    window.setTimeout(() => {
      setFeedbackToast((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const triggerOfflineQueueFlush = useCallback(async () => {
    if (!user?.id) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const currentQueue = getOfflineSyncQueue();
    if (
      currentQueue.pendingExams.length === 0 &&
      currentQueue.pendingMistakes.length === 0
    ) {
      return;
    }

    setIsFlushingOfflineQueue(true);
    try {
      const result = await flushOfflineSyncQueue(user.id);
      if (result.syncedCount > 0) {
        onOfflineSyncComplete?.(result);
        const toastMsg =
          result.syncedExamsCount > 0
            ? `Synced ${result.syncedExamsCount} offline exam${
                result.syncedExamsCount === 1 ? '' : 's'
              } to Cloud`
            : `Synced ${result.syncedMistakesCount} offline mistake update${
                result.syncedMistakesCount === 1 ? '' : 's'
              } to Cloud`;
        showStatusToast(toastMsg);
      }
    } finally {
      setIsFlushingOfflineQueue(false);
    }
  }, [user?.id, onOfflineSyncComplete, showStatusToast]);

  useEffect(() => {
    const unsubQueue = subscribeOfflineSyncQueue((queue) => {
      setPendingOfflineExamCount(queue.pendingExams.length);
      setPendingOfflineMistakeCount(queue.pendingMistakes.length);
    });

    const handleOnline = () => {
      setIsOffline(false);
      void triggerOfflineQueueFlush();
    };
    const handleOffline = () => {
      setIsOffline(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unsubQueue();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [triggerOfflineQueueFlush]);

  // Flush any queued offline exams/mistakes on Dashboard mount or sign-in when online
  useEffect(() => {
    if (!user?.id || isOffline) return;
    if (pendingOfflineExamCount > 0 || pendingOfflineMistakeCount > 0) {
      void triggerOfflineQueueFlush();
    }
  }, [
    user?.id,
    isOffline,
    pendingOfflineExamCount,
    pendingOfflineMistakeCount,
    triggerOfflineQueueFlush,
  ]);

  const handleFeedbackSubmitted = (msg: string) => {
    setNotificationRefreshKey((prev) => prev + 1);
    showStatusToast(msg);
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setSyncPopoverOpen(false);
    await signOut();
    setSigningOut(false);
  };

  const handleRetrySync = async () => {
    await triggerOfflineQueueFlush();
    await retrySync();
  };

  const subscriptionTier = student.subscriptionTier || 'beta';

  return (
    <div className="min-h-screen liquid-canvas text-zinc-950 dark:text-white flex">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={onSelectTab}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        mistakeCount={mistakeCount}
        studentName={student.displayName}
        subscriptionTier={subscriptionTier}
        isAdmin={isAdmin}
        hasProAccess={hasProAccess}
        proTimeRemainingLabel={proTimeRemainingLabel}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 sm:h-20 np-header px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-white/10 shrink-0 transition-colors"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>

            {activeTab !== 'dashboard' ? (
              <button
                type="button"
                onClick={() => onSelectTab('dashboard')}
                className="lg:hidden flex items-center gap-2 min-w-0 group text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                title="Back to Dashboard Overview"
              >
                <div className="w-8 h-8 rounded-lg bg-emerald-600 dark:bg-emerald-500 flex items-center justify-center text-white dark:text-[#02130C] border border-emerald-400/40 shrink-0">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <span className="font-extrabold text-sm sm:text-base tracking-tight text-zinc-950 dark:text-white whitespace-nowrap truncate">
                  NaijaPass <span className="text-emerald-600 dark:text-emerald-400">CBT</span>
                </span>
              </button>
            ) : (
              <Link
                to="/"
                className="lg:hidden flex items-center gap-2 min-w-0 group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                title="Go to NaijaPass Homepage"
              >
                <div className="w-8 h-8 rounded-lg bg-emerald-600 dark:bg-emerald-500 flex items-center justify-center text-white dark:text-[#02130C] border border-emerald-400/40 shrink-0">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <span className="font-extrabold text-sm sm:text-base tracking-tight text-zinc-950 dark:text-white whitespace-nowrap truncate">
                  NaijaPass <span className="text-emerald-600 dark:text-emerald-400">CBT</span>
                </span>
              </Link>
            )}

            {subjectComboLabel && (
              <div className="hidden xl:flex items-center gap-2 px-3.5 py-1.5 rounded-full liquid-pill min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="text-xs font-bold text-zinc-700 dark:text-zinc-200 truncate max-w-[320px]">
                  {subjectComboLabel}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {isOffline ? (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-400/70 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 text-[11px] font-extrabold shrink-0"
                title="Offline Mode — You can practice saved offline packs; results will auto-sync when online."
              >
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
                <span>Offline Mode</span>
                {pendingOfflineExamCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-[10px] tabular-nums">
                    {pendingOfflineExamCount} queued
                  </span>
                )}
              </span>
            ) : isFlushingOfflineQueue ? (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-400/60 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold shrink-0 tabular-nums"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>
                  {pendingOfflineExamCount > 0
                    ? `Syncing ${pendingOfflineExamCount} Offline Exam${
                        pendingOfflineExamCount === 1 ? '' : 's'
                      }...`
                    : 'Syncing Offline Progress...'}
                </span>
              </span>
            ) : user && (pendingOfflineExamCount > 0 || pendingOfflineMistakeCount > 0) ? (
              <button
                type="button"
                onClick={() => void triggerOfflineQueueFlush()}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-400/70 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 text-[11px] font-extrabold shrink-0 transition-colors tabular-nums"
              >
                <RefreshCw className="w-3 h-3 shrink-0" />
                <span>
                  Sync {Math.max(1, pendingOfflineExamCount)} Offline Exam
                  {pendingOfflineExamCount === 1 ? '' : 's'}
                </span>
              </button>
            ) : null}

            {canPromptInstall && (
              <div className="inline-flex items-center rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-500/40 overflow-hidden shrink-0">
                <button
                  type="button"
                  disabled={installing}
                  onClick={promptInstall}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-900 dark:hover:text-white transition-colors"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">
                    {installing ? 'Installing...' : 'Install App'}
                  </span>
                  <span className="sm:hidden">Install</span>
                </button>
                <button
                  type="button"
                  onClick={dismissInstall}
                  aria-label="Dismiss install prompt"
                  className="px-2 py-2 text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 border-l border-emerald-500/30 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setSyncPopoverOpen(false);
                setFeedbackOpen(true);
              }}
              className="liquid-btn-ghost inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-extrabold shrink-0"
              title="Support, Feedback or Report Bug"
              aria-label="Support and Feedback"
            >
              <MessageSquarePlus className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="hidden lg:inline">Support / Feedback</span>
              <span className="hidden sm:inline lg:hidden">Support</span>
            </button>

            <ThemeToggle compact />

            {user && (
              <NotificationCenter
                userId={user.id}
                refreshTrigger={notificationRefreshKey}
                onOpenFeedback={() => setFeedbackOpen(true)}
                onPopoverToggle={(open) => {
                  if (open) setSyncPopoverOpen(false);
                }}
              />
            )}

            <div className="flex items-center gap-2 sm:gap-3 pl-2 sm:pl-3 border-l border-zinc-200 dark:border-white/10">
              <div className="relative shrink-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-zinc-900 dark:bg-[#1C1C22] border border-zinc-700 dark:border-white/15 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center shadow-sm">
                  {student.avatarInitials}
                </div>
                {user && (
                  <span
                    className={`md:hidden absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-[#09090B] ${
                      syncStatus === 'offline'
                        ? 'bg-amber-500'
                        : syncStatus === 'syncing'
                        ? 'bg-zinc-400'
                        : 'bg-emerald-500'
                    }`}
                    title={
                      syncStatus === 'offline'
                        ? 'Offline Cache'
                        : syncStatus === 'syncing'
                        ? 'Syncing...'
                        : 'Cloud Synced'
                    }
                  />
                )}
              </div>

              <div className="hidden md:block text-left min-w-0 relative">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-extrabold text-zinc-950 dark:text-white leading-none truncate max-w-[140px]">
                    {student.displayName}
                  </p>
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => onSelectTab('subscription')}
                      title="Admin — Unlimited Pro Plus Access Active"
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 border bg-amber-50 dark:bg-amber-500/15 border-amber-500/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Crown className="w-2.5 h-2.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>Admin — Unlimited Pro Plus</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectTab('subscription')}
                      title="View Subscription Plan"
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 border transition-colors cursor-pointer whitespace-nowrap ${
                        subscriptionTier === 'pro'
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25'
                          : subscriptionTier === 'beta'
                          ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-500/45 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25'
                          : 'bg-zinc-100 dark:bg-white/[0.07] border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-white/15'
                      }`}
                    >
                      {subscriptionTier === 'pro' ? (
                        <>
                          <Zap className="w-2.5 h-2.5 shrink-0" />
                          <span>Pro</span>
                        </>
                      ) : subscriptionTier === 'beta' ? (
                        <>
                          <Crown className="w-2.5 h-2.5 shrink-0" />
                          <span>Founding Beta</span>
                        </>
                      ) : (
                        <span>Free</span>
                      )}
                    </button>
                  )}
                  {!isAdmin &&
                    subscriptionTier === 'pro' &&
                    proTimeRemainingLabel && (
                      <button
                        type="button"
                        onClick={() => onSelectTab('subscription')}
                        title="Time remaining on your active Pro pass"
                        className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors tabular-nums whitespace-nowrap shrink-0"
                      >
                        {proTimeRemainingLabel}
                      </button>
                    )}
                  {syncStatus === 'syncing' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-white/10 border border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-200 text-[10px] font-extrabold shrink-0">
                      <Loader2 className="w-2.5 h-2.5 animate-spin text-emerald-500" />
                      <span>Syncing...</span>
                    </span>
                  ) : user && syncStatus === 'offline' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSyncPopoverOpen((prev) => !prev);
                      }}
                      title={
                        lastSyncError ||
                        'Cloud sync paused. Click to inspect reason and Retry Sync.'
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-[10px] font-extrabold shrink-0 transition-colors cursor-pointer"
                    >
                      <CloudOff className="w-2.5 h-2.5" />
                      <span>Offline Cache</span>
                    </button>
                  ) : user ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-600/40 dark:border-emerald-500 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold shrink-0">
                      <Cloud className="w-2.5 h-2.5" />
                      <span>Cloud Synced</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-white/[0.07] border border-zinc-300 dark:border-white/15 text-zinc-600 dark:text-zinc-300 text-[10px] font-extrabold shrink-0">
                      <span>Guest (Local Only)</span>
                    </span>
                  )}
                </div>

                {user && syncStatus === 'offline' && syncPopoverOpen && (
                  <div className="absolute right-0 mt-2 w-80 liquid-glass-elevated rounded-2xl border-amber-500/40 p-4 z-50 space-y-3 animate-modal-in">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200 dark:border-white/10">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-600 dark:text-amber-400">
                        <CloudOff className="w-3.5 h-3.5" />
                        Cloud Sync Attention Needed
                      </span>
                      <button
                        type="button"
                        onClick={() => setSyncPopoverOpen(false)}
                        className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                      >
                        Close
                      </button>
                    </div>
                    <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed break-words">
                      {lastSyncError ||
                        'Could not complete cloud sync right now. Your progress is safely cached on this device.'}
                    </p>
                    <button
                      type="button"
                      onClick={handleRetrySync}
                      className="liquid-btn-primary w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Retry Sync Now</span>
                    </button>
                  </div>
                )}

                <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mt-1 truncate max-w-[225px]">
                  {student.planLabel}
                </p>
              </div>

              {!authLoading &&
                (user ? (
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={handleSignOut}
                    className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-300 hover:border-red-500/40 text-xs font-extrabold shrink-0"
                  >
                    {signingOut ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <LogOut className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">Sign Out</span>
                  </button>
                ) : (
                  onOpenAuthModal && (
                    <button
                      type="button"
                      onClick={() => onOpenAuthModal('login')}
                      className="liquid-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">
                        Sign In / Save Progress
                      </span>
                      <span className="sm:hidden">Sign In</span>
                    </button>
                  )
                ))}
            </div>
          </div>
        </header>

        {showIosInstallHint && (
          <div
            role="status"
            className="bg-zinc-100 dark:bg-[#121216] text-zinc-800 dark:text-zinc-200 px-4 sm:px-6 lg:px-8 py-2 border-b border-zinc-200 dark:border-white/10"
          >
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
              <p className="text-xs font-semibold flex items-center gap-2 min-w-0 truncate">
                <Share className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate">
                  Install NaijaPass on iPhone/iPad: tap <strong className="text-zinc-950 dark:text-white">Share</strong> →{' '}
                  <strong className="text-zinc-950 dark:text-white">Add to Home Screen</strong>
                </span>
              </p>
              <button
                type="button"
                onClick={dismissInstall}
                aria-label="Dismiss iOS install instructions"
                className="p-1 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {!user && sessionExpiredNotice && (
          <div
            role="status"
            className="bg-amber-500/15 backdrop-blur-md border-b border-amber-500/35 px-4 sm:px-6 lg:px-8 py-2.5"
          >
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>{sessionExpiredNotice}</span>
              </div>
              <div className="flex items-center gap-2">
                {onOpenAuthModal && (
                  <button
                    type="button"
                    onClick={() => onOpenAuthModal('login')}
                    className="liquid-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={dismissSessionExpiredNotice}
                  aria-label="Dismiss session notice"
                  className="p-1.5 rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {proExpiredNotice && !hasProAccess && (
          <div
            role="status"
            className="bg-amber-50/95 dark:bg-amber-500/15 backdrop-blur-md border-b border-amber-400/60 dark:border-amber-500/40 px-4 sm:px-6 lg:px-8 py-2.5"
          >
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  Your Pro pass has expired. Renew Weekly (₦1,000), Monthly
                  (₦2,500), or 3-Month (₦6,000) to unlock unlimited access.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {activeTab !== 'subscription' && (
                  <button
                    type="button"
                    onClick={() => onSelectTab('subscription')}
                    className="liquid-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-extrabold"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Renew Pro</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={dismissProExpiredNotice}
                  aria-label="Dismiss Pro expiry notice"
                  className="p-1.5 rounded-lg text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      <FeedbackModal
        isOpen={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        activeSection={activeTab}
        onSubmitted={handleFeedbackSubmitted}
      />

      {feedbackToast && (
        <div
          role="status"
          className="animate-toast-in fixed bottom-5 right-4 sm:right-5 z-50 max-w-sm liquid-glass-elevated border-emerald-500/45 text-zinc-900 dark:text-zinc-100 px-4 py-3 rounded-2xl flex items-center gap-2.5 text-xs font-bold"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{feedbackToast}</span>
          <button
            type="button"
            onClick={() => setFeedbackToast(null)}
            aria-label="Dismiss toast"
            className="p-1 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
