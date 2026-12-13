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
  Settings,
  GraduationCap,
  LogOut,
  MessageCircle,
  Trophy,
  X,
} from 'lucide-react';
import { DashboardNavId } from '../types';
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
    <div className="flex flex-col justify-between h-full bg-brand-navy text-white w-64 select-none">
      <div>
        <div className="h-20 px-6 flex items-center justify-between border-b border-white/10">
          <Link to="/" className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-green flex items-center justify-center text-white shadow-sm">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <span className="font-extrabold text-lg tracking-tight block leading-none">
                NaijaPass <span className="text-brand-green">CBT</span>
              </span>
              <span className="text-[10px] text-slate-300 font-medium tracking-wide">
                Student Portal
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
            aria-label="Close Sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="p-4 space-y-1.5" aria-label="Student Dashboard Navigation">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-150 ${
                  isActive
                    ? 'bg-brand-green text-white shadow-sm'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'mistake-bank' ? (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                      isActive
                        ? 'bg-white text-brand-navy'
                        : mistakeCount > 0
                        ? 'bg-rose-500 text-white'
                        : 'bg-brand-green/20 text-brand-green'
                    }`}
                  >
                    {mistakeCount > 0 ? mistakeCount : 'Clear'}
                  </span>
                ) : (
                  item.badge && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isActive
                          ? 'bg-white text-brand-navy'
                          : 'bg-brand-green/20 text-brand-green'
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

      <div className="p-4 border-t border-white/10 space-y-2.5">
        <a
          href={whatsappHelpUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#19A66A]/15 hover:bg-[#19A66A] text-emerald-100 hover:text-white border border-[#19A66A]/35 text-xs font-extrabold transition-colors"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">Help / WhatsApp</span>
          </span>
          <span className="text-[10px] font-bold opacity-80 shrink-0">
            Fast reply
          </span>
        </a>

        <Link
          to="/"
          className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Back to Homepage</span>
        </Link>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}