import React from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  MonitorPlay,
  AlertTriangle,
  Sparkles,
  BookOpen,
  BarChart3,
  Bookmark,
  CreditCard,
  Gift,
  Settings,
  GraduationCap,
  LogOut,
  MessageCircle,
  ShieldCheck,
  Trophy,
  X,
  Lock,
} from 'lucide-react';
import { DashboardNavId, SubscriptionTier } from '../types';
import { getSupportContacts } from '../utils/supportConfig';
import { storageService } from '../services/storageService';

interface SidebarProps {
  activeTab: DashboardNavId;
  onSelectTab: (tab: DashboardNavId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  mistakeCount?: number;
  studentName?: string;
  classLevel?: string;
  subscriptionTier?: SubscriptionTier;
  isAdmin?: boolean;
  hasProAccess?: boolean;
  proTimeRemainingLabel?: string | null;
}

interface NavItemConfig {
  id: DashboardNavId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const SIDEBAR_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  {
    id: 'practice-cbt',
    label: 'Practice CBT',
    icon: MonitorPlay,
    badge: 'Simulator',
  },
  {
    id: 'compete',
    label: 'Compete',
    icon: Trophy,
  },
  {
    id: 'invite-earn',
    label: 'Invite & Earn',
    icon: Gift,
    badge: 'Pro',
  },
  {
    id: 'mistake-bank',
    label: 'Clear My Mistakes',
    icon: AlertTriangle,
    badge: 'Review',
  },
  {
    id: 'study-assistant',
    label: 'Study Assistant',
    icon: Sparkles,
    badge: 'Study Hub',
  },
  { id: 'subjects', label: 'Subjects', icon: BookOpen },
  { id: 'my-results', label: 'My Results', icon: BarChart3 },
  { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
  { id: 'subscription', label: 'Subscription', icon: CreditCard },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  mistakeCount = 0,
  studentName,
  classLevel,
  subscriptionTier = 'free',
  isAdmin = false,
  hasProAccess = false,
  proTimeRemainingLabel = null,
}: SidebarProps) {
  const handleNavClick = (id: DashboardNavId) => {
    onSelectTab(id);
    onCloseMobile();
  };

  const localProfile = storageService.getStudentProfile();
  const support = getSupportContacts();
  const whatsappHelpUrl = support.buildStudentWhatsAppUrl({
    studentName: studentName || localProfile.studentName,
    classLevel: classLevel || localProfile.classLevel,
    section: activeTab,
  });

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full np-sidebar text-zinc-900 dark:text-zinc-100 w-64 select-none shadow-2xl">
      <div className="flex-1 overflow-y-auto no-scrollbar">
        <div className="h-20 px-5 flex items-center justify-between border-b border-zinc-200 dark:border-white/10">
          {activeTab !== 'dashboard' ? (
            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              className="flex items-center gap-3 group text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
              title="Back to Dashboard Overview"
            >
              <div className="w-9 h-9 rounded-xl bg-emerald-600 dark:bg-emerald-500 flex items-center justify-center text-white dark:text-[#02130C] shadow-emerald-glow border border-emerald-400/40 group-hover:scale-105 transition-transform">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <span className="font-extrabold text-lg tracking-tight text-zinc-950 dark:text-white block leading-none">
                  NaijaPass <span className="text-emerald-600 dark:text-emerald-400">CBT</span>
                </span>
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-semibold tracking-wide">
                  Student Portal
                </span>
              </div>
            </button>
          ) : (
            <Link
              to="/"
              onClick={onCloseMobile}
              className="flex items-center gap-3 group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
              title="Go to NaijaPass Homepage"
            >
              <div className="w-9 h-9 rounded-xl bg-emerald-600 dark:bg-emerald-500 flex items-center justify-center text-white dark:text-[#02130C] shadow-emerald-glow border border-emerald-400/40 group-hover:scale-105 transition-transform">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <span className="font-extrabold text-lg tracking-tight text-zinc-950 dark:text-white block leading-none">
                  NaijaPass <span className="text-emerald-600 dark:text-emerald-400">CBT</span>
                </span>
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-semibold tracking-wide">
                  Student Portal
                </span>
              </div>
            </Link>
          )}

          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors"
            aria-label="Close Sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="p-3.5 space-y-1" aria-label="Student Dashboard Navigation">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`liquid-switch w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm border ${
                  isActive
                    ? 'liquid-glass-pill liquid-switch-active text-emerald-700 dark:text-emerald-300 font-extrabold'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100/80 dark:hover:bg-white/[0.06] hover:text-zinc-950 dark:hover:text-white border-transparent font-semibold'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'mistake-bank' ? (
                  <span
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full tabular-nums shrink-0 border ${
                      isActive
                        ? 'bg-emerald-600/15 dark:bg-emerald-500/20 border-emerald-600/30 dark:border-emerald-400/40 text-emerald-700 dark:text-emerald-200'
                        : mistakeCount > 0
                        ? 'bg-red-500/15 border-red-500/40 text-red-600 dark:text-red-300'
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {mistakeCount > 0 ? mistakeCount : 'Clear'}
                  </span>
                ) : item.id === 'subscription' ? (
                  <span className="inline-flex items-center gap-1 shrink-0">
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 border ${
                        isAdmin
                          ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-500/50 text-amber-800 dark:text-amber-300'
                          : subscriptionTier === 'pro'
                          ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                          : subscriptionTier === 'beta'
                          ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-500/40 text-amber-800 dark:text-amber-300'
                          : 'bg-zinc-100 dark:bg-white/[0.06] border-zinc-200 dark:border-white/10 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {isAdmin
                        ? 'Pro+'
                        : subscriptionTier === 'pro'
                        ? 'Pro'
                        : subscriptionTier === 'beta'
                        ? 'Beta'
                        : 'Free'}
                    </span>
                    {!isAdmin &&
                      subscriptionTier === 'pro' &&
                      proTimeRemainingLabel && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 tabular-nums whitespace-nowrap">
                          {proTimeRemainingLabel}
                        </span>
                      )}
                  </span>
                ) : item.id === 'study-assistant' && !hasProAccess ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 border bg-amber-50 dark:bg-amber-500/15 border-amber-400/60 dark:border-amber-500/40 text-amber-800 dark:text-amber-300">
                    <Lock className="w-2.5 h-2.5 shrink-0" />
                    <span>PRO</span>
                  </span>
                ) : (
                  item.badge && (
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 border ${
                        isActive
                          ? 'bg-emerald-600/15 dark:bg-emerald-500/20 border-emerald-600/30 dark:border-emerald-400/40 text-emerald-700 dark:text-emerald-200'
                          : 'bg-zinc-100 dark:bg-white/[0.06] border-zinc-200 dark:border-white/10 text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-3.5 border-t border-zinc-200 dark:border-white/10 space-y-2">
        <a
          href={whatsappHelpUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-white border border-emerald-500/35 text-xs font-extrabold transition-all"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="truncate">Help / WhatsApp</span>
          </span>
          <span className="text-[10px] font-bold text-emerald-600/80 dark:text-emerald-300/80 shrink-0">
            Fast reply
          </span>
        </a>

        {isAdmin && (
          <Link
            to="/admin"
            onClick={onCloseMobile}
            className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/[0.12] hover:bg-amber-100 dark:hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 hover:text-amber-950 dark:hover:text-amber-200 border border-amber-400/50 dark:border-amber-500/40 text-xs font-extrabold transition-all"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate">Admin Console</span>
            </span>
            <span className="text-[10px] font-bold text-amber-700/80 dark:text-amber-300/80 shrink-0">
              Private
            </span>
          </Link>
        )}

        <Link
          to="/"
          className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Back to Homepage</span>
        </Link>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-md"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full animate-modal-in">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}