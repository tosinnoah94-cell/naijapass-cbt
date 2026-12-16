import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Bookmark,
  BookOpen,
  ChevronRight,
  CreditCard,
  Crown,
  Download,
  Gift,
  Home,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  MessageSquarePlus,
  MonitorPlay,
  Settings,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
  Zap,
  ExternalLink,
} from 'lucide-react';
import { DashboardNavId, SubscriptionTier } from '../types';
import { getSupportContacts } from '../utils/supportConfig';
import { storageService } from '../services/storageService';

interface MobileBottomNavProps {
  activeTab: DashboardNavId;
  onSelectTab: (tab: DashboardNavId) => void;
  mistakeCount?: number;
  studentName: string;
  avatarInitials: string;
  planLabel: string;
  subscriptionTier: SubscriptionTier;
  isAdmin: boolean;
  hasProAccess: boolean;
  proTimeRemainingLabel?: string | null;
  canPromptInstall: boolean;
  installing: boolean;
  onPromptInstall: () => void;
  onOpenFeedback: () => void;
  isSignedIn: boolean;
  signingOut: boolean;
  onSignOut: () => void;
}

const PRIMARY_TABS: {
  id: DashboardNavId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'practice-cbt', label: 'Practice', icon: MonitorPlay },
  { id: 'study-assistant', label: 'Study AI', icon: Sparkles },
  { id: 'mistake-bank', label: 'Mistakes', icon: AlertTriangle },
];

const MORE_DESTINATIONS: {
  id: DashboardNavId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'compete',
    label: 'Compete',
    subtitle: 'Leaderboards & ranks',
    icon: Trophy,
  },
  {
    id: 'subjects',
    label: 'Subjects',
    subtitle: 'Curriculum & syllabus',
    icon: BookOpen,
  },
  {
    id: 'my-results',
    label: 'My Results',
    subtitle: 'Score history & trends',
    icon: BarChart3,
  },
  {
    id: 'bookmarks',
    label: 'Bookmarks',
    subtitle: 'Saved past questions',
    icon: Bookmark,
  },
  {
    id: 'invite-earn',
    label: 'Invite & Earn',
    subtitle: '+1 hr Free Pro / invite',
    icon: Gift,
  },
  {
    id: 'subscription',
    label: 'Subscription',
    subtitle: 'Manage Pro plan',
    icon: CreditCard,
  },
  {
    id: 'settings',
    label: 'Settings',
    subtitle: 'Profile & class level',
    icon: Settings,
  },
];

const MORE_TAB_IDS = new Set<DashboardNavId>(
  MORE_DESTINATIONS.map((item) => item.id)
);

export default function MobileBottomNav({
  activeTab,
  onSelectTab,
  mistakeCount = 0,
  studentName,
  avatarInitials,
  planLabel,
  subscriptionTier,
  isAdmin,
  hasProAccess,
  proTimeRemainingLabel,
  canPromptInstall,
  installing,
  onPromptInstall,
  onOpenFeedback,
  isSignedIn,
  signingOut,
  onSignOut,
}: MobileBottomNavProps) {
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!moreOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreOpen]);

  // Close bottom sheet cleanly when tab changes externally
  useEffect(() => {
    setMoreOpen(false);
  }, [activeTab]);

  const activePrimaryIndex = PRIMARY_TABS.findIndex((t) => t.id === activeTab);
  const isMoreActive = moreOpen || MORE_TAB_IDS.has(activeTab);
  const activeSlotIndex =
    activePrimaryIndex >= 0 && !moreOpen ? activePrimaryIndex : 4;

  const localProfile = storageService.getStudentProfile();
  const support = getSupportContacts();
  const whatsappHelpUrl = support.buildStudentWhatsAppUrl({
    studentName: studentName || localProfile.studentName,
    classLevel: localProfile.classLevel,
    section: activeTab,
  });

  const handleSelectMoreDestination = (id: DashboardNavId) => {
    setMoreOpen(false);
    onSelectTab(id);
  };

  return (
    <>
      {/* Fixed Liquid Glass Bottom Tab Bar (Mobile Only < md) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 np-bottom-nav"
      >
        <div className="relative grid grid-cols-5 items-center h-[62px] px-1.5 max-w-lg mx-auto">
          {/* Smooth sliding glass active indicator pill */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 w-[calc((100%-0.75rem)/5)] px-1 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transform: `translate3d(${activeSlotIndex * 100}%, 0, 0)`,
            }}
          >
            <div className="w-full h-full rounded-2xl bg-emerald-500/14 dark:bg-emerald-500/[0.16] border border-emerald-500/35 dark:border-emerald-400/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]" />
          </div>

          {PRIMARY_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = !moreOpen && activeTab === tab.id;
            const isMistakes = tab.id === 'mistake-bank';
            const isStudyAi = tab.id === 'study-assistant';

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onSelectTab(tab.id);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`relative z-10 flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-2xl transition-all duration-200 active:scale-95 ${
                  isActive
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <span className="relative inline-flex items-center justify-center">
                  <Icon
                    className={`w-[20px] h-[20px] transition-transform duration-200 ${
                      isActive ? 'scale-105 stroke-[2.4]' : 'stroke-[2]'
                    }`}
                  />
                  {isMistakes && mistakeCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-red-500 text-white text-[9px] font-extrabold leading-none flex items-center justify-center tabular-nums shadow-sm ring-2 ring-white dark:ring-[#0C0C10]">
                      {mistakeCount > 99 ? '99+' : mistakeCount}
                    </span>
                  )}
                  {isStudyAi && !hasProAccess && (
                    <span className="absolute -top-1 -right-2 w-3.5 h-3.5 rounded-full bg-amber-500 text-[#09090B] flex items-center justify-center ring-2 ring-white dark:ring-[#0C0C10]">
                      <Lock className="w-2 h-2 stroke-[3]" />
                    </span>
                  )}
                </span>
                <span
                  className={`text-[10px] leading-tight tracking-tight truncate max-w-full px-0.5 ${
                    isActive ? 'font-extrabold' : 'font-semibold'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}

          {/* 5th Tab: More (opens slide-up Bottom Sheet) */}
          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            aria-expanded={moreOpen}
            aria-haspopup="dialog"
            className={`relative z-10 flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-2xl transition-all duration-200 active:scale-95 ${
              isMoreActive
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <span className="relative inline-flex items-center justify-center">
              <LayoutGrid
                className={`w-[20px] h-[20px] transition-transform duration-200 ${
                  isMoreActive ? 'scale-105 stroke-[2.4]' : 'stroke-[2]'
                }`}
              />
              {isAdmin && (
                <span className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-[#0C0C10]" />
              )}
            </span>
            <span
              className={`text-[10px] leading-tight tracking-tight ${
                isMoreActive ? 'font-extrabold' : 'font-semibold'
              }`}
            >
              More
            </span>
          </button>
        </div>
      </nav>

      {/* Slide-Up "More" Bottom Sheet (Mobile Only < md) */}
      {moreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-more-sheet-title"
          className="md:hidden fixed inset-0 z-50 flex items-end justify-center"
        >
          {/* Backdrop Scrim */}
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm animate-backdrop-in"
            onClick={() => setMoreOpen(false)}
            aria-hidden="true"
          />

          {/* Bottom Sheet Panel */}
          <div className="relative z-10 w-full max-w-lg np-sheet-surface rounded-t-3xl max-h-[85dvh] flex flex-col overflow-hidden animate-sheet-up">
            {/* Drag Handle */}
            <div className="pt-3 pb-1.5 flex justify-center shrink-0">
              <div className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-white/20" />
            </div>

            {/* Student Mini-Profile Header */}
            <div className="px-4 pb-3.5 border-b border-zinc-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-zinc-900 dark:bg-[#1C1C22] border border-zinc-700 dark:border-white/15 text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                  {avatarInitials}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2
                      id="mobile-more-sheet-title"
                      className="text-sm font-extrabold text-zinc-950 dark:text-white truncate"
                    >
                      {studentName}
                    </h2>
                    {isAdmin ? (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/20 border border-amber-500/50 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold shrink-0">
                        <Crown className="w-2.5 h-2.5" />
                        <span>Pro+</span>
                      </span>
                    ) : subscriptionTier === 'pro' ? (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold shrink-0">
                        <Zap className="w-2.5 h-2.5" />
                        <span>Pro</span>
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-white/10 border border-zinc-200 dark:border-white/15 text-zinc-600 dark:text-zinc-300 text-[10px] font-extrabold shrink-0">
                        Free
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                    {planLabel}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10 active:scale-95 transition-all shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Sheet Content */}
            <div className="overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch] px-4 pt-4 pb-safe-3 space-y-4">
              {/* Navigation Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                {MORE_DESTINATIONS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectMoreDestination(item.id)}
                      className={`p-3.5 rounded-2xl border text-left flex items-start gap-3 min-h-[64px] active:scale-[0.98] transition-all ${
                        isActive
                          ? 'bg-emerald-50 dark:bg-emerald-500/[0.15] border-emerald-500/60 text-emerald-900 dark:text-white'
                          : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                          isActive
                            ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] border-emerald-400/40'
                            : 'bg-white dark:bg-white/[0.06] text-emerald-600 dark:text-emerald-400 border-zinc-200 dark:border-white/10'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-extrabold truncate">
                            {item.label}
                          </span>
                          {item.id === 'subscription' &&
                            !isAdmin &&
                            subscriptionTier === 'pro' &&
                            proTimeRemainingLabel && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
                                {proTimeRemainingLabel}
                              </span>
                            )}
                        </div>
                        <p className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                          {item.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Support, Admin & Account Actions */}
              <div className="space-y-2 pt-1 border-t border-zinc-200 dark:border-white/10">
                {isAdmin && (
                  <Link
                    to="/admin"
                    onClick={() => setMoreOpen(false)}
                    className="w-full min-h-[50px] px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-500/[0.14] border border-amber-400/60 dark:border-amber-500/40 text-amber-900 dark:text-amber-300 flex items-center justify-between gap-3 active:scale-[0.98] transition-all"
                  >
                    <span className="flex items-center gap-3 text-xs font-extrabold">
                      <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>Admin Console</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold opacity-80">
                      <span>Private</span>
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  </Link>
                )}

                {canPromptInstall && (
                  <button
                    type="button"
                    disabled={installing}
                    onClick={() => {
                      setMoreOpen(false);
                      onPromptInstall();
                    }}
                    className="w-full min-h-[50px] px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-500/40 text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-3 active:scale-[0.98] transition-all"
                  >
                    <span className="flex items-center gap-3 text-xs font-extrabold">
                      <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>
                        {installing
                          ? 'Installing NaijaPass App...'
                          : 'Install NaijaPass App'}
                      </span>
                    </span>
                    <ChevronRight className="w-4 h-4 opacity-70" />
                  </button>
                )}

                <a
                  href={whatsappHelpUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMoreOpen(false)}
                  className="w-full min-h-[50px] px-4 py-3 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-zinc-900 dark:text-zinc-100 flex items-center justify-between gap-3 active:scale-[0.98] transition-all"
                >
                  <span className="flex items-center gap-3 text-xs font-extrabold">
                    <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Help / WhatsApp Support</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenFeedback();
                  }}
                  className="w-full min-h-[50px] px-4 py-3 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-zinc-900 dark:text-zinc-100 flex items-center justify-between gap-3 active:scale-[0.98] transition-all"
                >
                  <span className="flex items-center gap-3 text-xs font-extrabold">
                    <MessageSquarePlus className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Support &amp; Feedback</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                </button>

                {isSignedIn && (
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => {
                      setMoreOpen(false);
                      onSignOut();
                    }}
                    className="w-full min-h-[50px] px-4 py-3 rounded-2xl bg-red-50 dark:bg-red-500/12 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 flex items-center justify-between gap-3 active:scale-[0.98] transition-all disabled:opacity-60"
                  >
                    <span className="flex items-center gap-3 text-xs font-extrabold">
                      {signingOut ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <LogOut className="w-4 h-4 shrink-0" />
                      )}
                      <span>{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 opacity-60 shrink-0" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
