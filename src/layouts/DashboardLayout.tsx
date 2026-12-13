import React, { useState } from 'react';
import { Bell, Menu, Sparkles, CheckCircle2 } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import { DashboardNavId, StudentProfileDemo } from '../types';

interface DashboardLayoutProps {
  activeTab: DashboardNavId;
  onSelectTab: (tab: DashboardNavId) => void;
  student: StudentProfileDemo;
  mistakeCount?: number;
  children: React.ReactNode;
}

export default function DashboardLayout({
  activeTab,
  onSelectTab,
  student,
  mistakeCount = 0,
  children,
}: DashboardLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const demoNotifications = [
    {
      id: 'n1',
      title: 'Daily Study Target Reminder',
      detail: '20 Biology questions remaining to complete your daily goal.',
      time: '15m ago',
    },
    {
      id: 'n2',
      title: 'Chemistry Module Ready',
      detail: 'Resume your Organic Chemistry practice drill anytime.',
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
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2.5 rounded-xl text-slate-600 hover:text-brand-navy hover:bg-slate-100"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-6 h-6" />
            </button>

            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-bg border border-slate-200/80">
              <Sparkles className="w-3.5 h-3.5 text-brand-green" />
              <span className="text-xs font-bold text-brand-navy">
                UTME Science Combo: ENG • MTH • BIO • CHM
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotificationsOpen(!notificationsOpen)}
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
                      Study Notifications (Demo)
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
              <div className="w-10 h-10 rounded-xl bg-brand-navy text-white font-extrabold text-sm flex items-center justify-center shadow-xs">
                {student.avatarInitials}
              </div>
              <div className="hidden md:block text-left">
                <p className="text-sm font-extrabold text-brand-navy leading-none">
                  {student.displayName}
                </p>
                <p className="text-[11px] font-medium text-slate-500 mt-1">
                  {student.pathway}
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
