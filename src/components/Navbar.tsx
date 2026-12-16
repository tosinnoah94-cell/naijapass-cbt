import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, Menu, X, ArrowRight, LogIn } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import { useAuth } from '../context/AuthContext';
import type { AuthModalTab } from './AuthModal';

interface NavbarProps {
  onOpenAuth?: (tab: AuthModalTab, redirectTo?: string) => void;
}

export default function Navbar({ onOpenAuth }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user } = useAuth();

  const navLinks = [
    { name: 'Features', href: '#features' },
    { name: 'Subjects', href: '#subjects' },
    { name: 'Pricing', href: '#pricing' },
    { name: 'How It Works', href: '#how-it-works' },
  ];

  const handleAuthAction = (tab: AuthModalTab) => {
    setMobileMenuOpen(false);
    if (onOpenAuth) {
      onOpenAuth(tab, '/dashboard');
    }
  };

  return (
    <header className="sticky top-0 z-50 px-3 sm:px-6 pt-3">
      <div className="max-w-7xl mx-auto liquid-glass-elevated rounded-2xl px-4 sm:px-6 h-16 sm:h-[72px] flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-3 group shrink-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 dark:bg-emerald-500 flex items-center justify-center text-white dark:text-[#02130C] shadow-emerald-glow border border-emerald-400/40 group-hover:scale-105 transition-transform duration-200">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="flex flex-col">
            <span className="font-extrabold text-lg sm:text-xl tracking-tight text-zinc-950 dark:text-white leading-none whitespace-nowrap">
              NaijaPass <span className="text-emerald-600 dark:text-emerald-400">CBT</span>
            </span>
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mt-0.5 whitespace-nowrap">
              UTME &amp; SSCE Practice Platform
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-7">
          {navLinks.map((link) => (
            <a
              key={link.name}
              href={link.href}
              className="text-sm font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {link.name}
            </a>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <ThemeToggle compact />
          {user ? (
            <Link
              to="/dashboard"
              className="liquid-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold rounded-xl whitespace-nowrap shrink-0"
            >
              Student Dashboard <ArrowRight className="w-4 h-4" />
            </Link>
          ) : onOpenAuth ? (
            <>
              <button
                type="button"
                onClick={() => handleAuthAction('login')}
                className="liquid-btn-ghost inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-xl whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4" />
                <span>Log In</span>
              </button>
              <button
                type="button"
                onClick={() => handleAuthAction('signup')}
                className="liquid-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold rounded-xl whitespace-nowrap shrink-0"
              >
                Start Practising <ArrowRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <Link
                to="/dashboard?auth=login"
                className="liquid-btn-ghost px-4 py-2.5 text-sm font-semibold rounded-xl whitespace-nowrap shrink-0"
              >
                Log In
              </Link>
              <Link
                to="/dashboard"
                className="liquid-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold rounded-xl whitespace-nowrap shrink-0"
              >
                Start Practising <ArrowRight className="w-4 h-4" />
              </Link>
            </>
          )}
        </div>

        <div className="md:hidden flex items-center gap-2">
          <ThemeToggle compact />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2.5 rounded-xl text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-white/10 transition-colors"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden max-w-7xl mx-auto mt-2 liquid-glass-elevated rounded-2xl px-4 pt-3 pb-5 space-y-2 animate-modal-in">
          {navLinks.map((link) => (
            <a
              key={link.name}
              href={link.href}
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/10 hover:text-zinc-950 dark:hover:text-white transition-colors"
            >
              {link.name}
            </a>
          ))}
          <div className="pt-3 border-t border-zinc-200 dark:border-white/10 flex flex-col gap-2.5">
            {user ? (
              <Link
                to="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="liquid-btn-primary w-full py-3 text-center text-sm font-extrabold rounded-xl"
              >
                Open Student Dashboard
              </Link>
            ) : onOpenAuth ? (
              <>
                <button
                  type="button"
                  onClick={() => handleAuthAction('login')}
                  className="liquid-btn-ghost w-full py-3 text-center text-sm font-bold rounded-xl"
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => handleAuthAction('signup')}
                  className="liquid-btn-primary w-full py-3 text-center text-sm font-extrabold rounded-xl"
                >
                  Create Free Account
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/dashboard?auth=login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="liquid-btn-ghost w-full py-3 text-center text-sm font-bold rounded-xl"
                >
                  Log In
                </Link>
                <Link
                  to="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="liquid-btn-primary w-full py-3 text-center text-sm font-extrabold rounded-xl"
                >
                  Create Free Account
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
