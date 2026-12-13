import React, { useState } from 'react';
import {
  AlertCircle,
  Bell,
  Menu,
  Sparkles,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  LogIn,
  LogOut,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Share,
  X,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import FeedbackModal from '../components/FeedbackModal';
import { useAuth } from '../context/AuthContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { DashboardNavId, StudentProfileDemo } from '../types';

interface DashboardLayoutProps {
  activeTab: DashboardNavId;
  onSelectTab: (tab: DashboardNavId) => void;
  student: StudentProfileDemo;
  subjectComboLabel?: string;
  mistakeCount?: number;
  onOpenAuthModal?: (tab?: 'login' | 'signup') => void;
  children: React.ReactNode;
}

export default function DashboardLayout({
  activeTab,
  onSelectTab,
  student,
  subjectComboLabel,
  mistakeCount = 0,
  onOpenAuthModal,
  children,
}: DashboardLayoutProps) {
  const {
    user,
    loading: authLoading,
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
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [syncPopoverOpen, setSyncPopoverOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  const handleFeedbackSubmitted = (msg: string) => {
    setFeedbackToast(msg);
    window.setTimeout(() => {
      setFeedbackToast((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setSyncPopoverOpen(false);
    await signOut();
    setSigningOut(false);
  };

  const handleRetrySync = async () => {
    await retrySync();
  };

  const demoNotifications = [
    {
      id: 'n1',
      title: 'Daily Study Target Reminder',
      detail: 'Complete a timed CBT practice drill today to keep your study streak going.',
      time: '15m ago',
    },
    {
      id: 'n2',
      title: 'UTME 4-Subject Mock Ready',
      detail: 'Test your 4-subject combination with built-in CBT calculator and /400 scoring.',
      time: '2h ago',
    },
  ];

  return (
    <div className="min-h-screen bg-brand-bg text-slate-900 flex">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={onSelectTab}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        mistakeCount={mistakeCount}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-20 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2.5 rounded-xl text-slate-600 hover:text-brand-navy hover:bg-slate-100 shrink-0"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-6 h-6" />
            </button>

            {subjectComboLabel && (
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-bg border border-slate-200/80 min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-brand-green shrink-0" />
                <span className="text-xs font-bold text-brand-navy truncate max-w-[360px]">
                  {subjectComboLabel}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
            {canPromptInstall && (
              <div className="inline-flex items-center rounded-xl bg-brand-navy/8 border border-brand-navy/15 overflow-hidden shrink-0">
                <button
                  type="button"
                  disabled={installing}
                  onClick={promptInstall}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold text-brand-navy hover:bg-brand-navy hover:text-white transition-colors"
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
                  className="px-2 py-2 text-slate-500 hover:text-brand-navy hover:bg-slate-200/70 border-l border-brand-navy/10 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setNotificationsOpen(false);
                setSyncPopoverOpen(false);
                setFeedbackOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-bg hover:bg-slate-200/70 border border-slate-200/80 text-xs font-extrabold text-brand-navy transition-colors shrink-0"
              title="Send feedback or report a bug"
            >
              <MessageSquarePlus className="w-4 h-4 text-brand-green shrink-0" />
              <span className="hidden xl:inline">Feedback / Report Bug</span>
              <span className="hidden sm:inline xl:hidden">Feedback</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen(!notificationsOpen);
                  setSyncPopoverOpen(false);
                }}
                className="relative p-2.5 rounded-xl bg-brand-bg hover:bg-slate-200/70 text-brand-navy transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {student.unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-brand-green text-white text-[10px] font-extrabold flex items-center justify-center border-2 border-white">
                    {student.unreadNotifications}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-slate-200 p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                      Study Notifications
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-xs font-semibold text-brand-green hover:underline"
                    >
                      Close
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {demoNotifications.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl bg-brand-bg/70 border border-slate-200/60 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between font-bold text-brand-navy">
                          <span className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-brand-green shrink-0" />
                            {item.title}
                          </span>
                          <span className="text-[10px] text-slate-400">{item.time}</span>
                        </div>
                        <p className="text-slate-600 leading-relaxed">{item.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 pl-3 border-l border-slate-200">
              <div className="w-10 h-10 rounded-xl bg-brand-navy text-white font-extrabold text-sm flex items-center justify-center shadow-xs shrink-0">
                {student.avatarInitials}
              </div>
              <div className="hidden md:block text-left min-w-0 relative">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-extrabold text-brand-navy leading-none truncate max-w-[160px]">
                    {student.displayName}
                  </p>
                  {syncStatus === 'syncing' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-extrabold shrink-0">
                      <Loader2 className="w-2.5 h-2.5 animate-spin" />
                      <span>Syncing...</span>
                    </span>
                  ) : user && syncStatus === 'offline' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSyncPopoverOpen((prev) => !prev);
                        setNotificationsOpen(false);
                      }}
                      title={
                        lastSyncError ||
                        'Cloud sync paused. Click to inspect reason and Retry Sync.'
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 text-[10px] font-extrabold shrink-0 transition-colors cursor-pointer"
                    >
                      <CloudOff className="w-2.5 h-2.5" />
                      <span>Offline Cache</span>
                    </button>
                  ) : user ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-green/15 border border-brand-green/30 text-brand-green text-[10px] font-extrabold shrink-0">
                      <Cloud className="w-2.5 h-2.5" />
                      <span>Cloud Synced</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-extrabold shrink-0">
                      <span>Guest (Local Only)</span>
                    </span>
                  )}
                </div>

                {user && syncStatus === 'offline' && syncPopoverOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-amber-200 p-4 z-50 space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-800">
                        <CloudOff className="w-3.5 h-3.5" />
                        Cloud Sync Attention Needed
                      </span>
                      <button
                        type="button"
                        onClick={() => setSyncPopoverOpen(false)}
                        className="text-[11px] font-bold text-slate-400 hover:text-brand-navy"
                      >
                        Close
                      </button>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed break-words">
                      {lastSyncError ||
                        'Could not complete cloud sync right now. Your progress is safely cached on this device.'}
                    </p>
                    <button
                      type="button"
                      onClick={handleRetrySync}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-navy hover:bg-brand-green text-white text-xs font-extrabold transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Retry Sync Now</span>
                    </button>
                  </div>
                )}

                <p className="text-[11px] font-medium text-slate-500 mt-1 truncate max-w-[230px]">
                  {student.planLabel}
                </p>
              </div>

              {!authLoading &&
                (user ? (
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-bg hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 border border-slate-200 text-xs font-extrabold text-brand-navy transition-colors shrink-0"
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
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-green hover:bg-brand-greenDark text-white text-xs font-extrabold shadow-xs transition-colors shrink-0"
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
            className="bg-brand-navy text-white px-4 sm:px-6 lg:px-8 py-2 border-b border-brand-navy/80"
          >
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
              <p className="text-xs font-semibold flex items-center gap-2 min-w-0 truncate">
                <Share className="w-3.5 h-3.5 text-brand-green shrink-0" />
                <span className="truncate">
                  Install NaijaPass on iPhone/iPad: tap <strong>Share</strong> →{' '}
                  <strong>Add to Home Screen</strong>
                </span>
              </p>
              <button
                type="button"
                onClick={dismissInstall}
                aria-label="Dismiss iOS install instructions"
                className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {!user && sessionExpiredNotice && (
          <div
            role="status"
            className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 lg:px-8 py-2.5"
          >
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{sessionExpiredNotice}</span>
              </div>
              <div className="flex items-center gap-2">
                {onOpenAuthModal && (
                  <button
                    type="button"
                    onClick={() => onOpenAuthModal('login')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-navy hover:bg-brand-green text-white text-xs font-extrabold transition-colors"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={dismissSessionExpiredNotice}
                  aria-label="Dismiss session notice"
                  className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-100 transition-colors"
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
        onSubmitted={handleFeedbackSubmitted}
      />

      {feedbackToast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-brand-navy text-white px-4 py-3 rounded-2xl shadow-xl border border-white/15 flex items-center gap-2.5 text-xs font-bold"
        >
          <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0" />
          <span>{feedbackToast}</span>
          <button
            type="button"
            onClick={() => setFeedbackToast(null)}
            aria-label="Dismiss toast"
            className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
