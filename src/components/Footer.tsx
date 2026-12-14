import React from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, ShieldAlert } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="relative np-footer text-zinc-700 dark:text-zinc-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 pb-12 border-b border-zinc-200 dark:border-white/10">
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 dark:bg-emerald-500 flex items-center justify-center text-white dark:text-[#02130C] shadow-emerald-glow border border-emerald-400/40">
                <GraduationCap className="w-5 h-5" />
              </div>
              <span className="font-extrabold text-xl tracking-tight text-zinc-950 dark:text-white">
                NaijaPass <span className="text-emerald-600 dark:text-emerald-400">CBT</span>
              </span>
            </div>
            <p className="text-sm text-zinc-800 dark:text-zinc-200 max-w-md leading-relaxed font-semibold">
              Prepare Smarter. Practise Better. Pass with Confidence.
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-md leading-relaxed">
              Built to help Nigerian secondary school students and university applicants master Computer-Based Testing through structured, stress-free practice.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-4">
              Platform
            </h3>
            <ul className="space-y-2.5 text-sm text-zinc-600 dark:text-zinc-300">
              <li>
                <a href="#features" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
                  CBT Simulator
                </a>
              </li>
              <li>
                <a href="#subjects" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
                  Subject Categories
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
                  How It Works
                </a>
              </li>
              <li>
                <Link to="/dashboard" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
                  Student Dashboard
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-4">
              Exam Focus
            </h3>
            <ul className="space-y-2.5 text-sm text-zinc-600 dark:text-zinc-300">
              <li>
                <Link
                  to="/dashboard/practice?class=SS3&source=past_questions&board=utme"
                  className="hover:text-zinc-950 dark:hover:text-white transition-colors"
                >
                  UTME CBT Practice (Active)
                </Link>
              </li>
              <li>
                <Link
                  to="/dashboard/practice?class=SS3&source=past_questions&board=wassce"
                  className="hover:text-zinc-950 dark:hover:text-white transition-colors"
                >
                  SSCE Objective Prep — WAEC &amp; NECO (Active)
                </Link>
              </li>
              <li>
                <Link
                  to="/dashboard/practice?class=SS3&source=past_questions&board=post-utme"
                  className="hover:text-zinc-950 dark:hover:text-white transition-colors"
                >
                  University Post-UTME (Active)
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 space-y-5 text-xs text-zinc-600 dark:text-zinc-400">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-start gap-2.5 max-w-2xl">
              <ShieldAlert className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <p>
                <strong className="text-zinc-900 dark:text-zinc-200">Independent Educational Platform:</strong> NaijaPass CBT is an independent study and simulation tool and is not affiliated with, endorsed by, or officially connected to JAMB, WAEC, NECO, or any government examination body.
              </p>
            </div>
            <p className="shrink-0 text-zinc-500 dark:text-zinc-400">
              © {new Date().getFullYear()} NaijaPass CBT. All rights reserved.
            </p>
          </div>

          <div className="pt-4 border-t border-zinc-200/80 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="Legal links" className="flex flex-wrap items-center gap-x-5 gap-y-2 font-semibold">
              <Link
                to="/privacy"
                className="text-zinc-600 dark:text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
              >
                Privacy Policy
              </Link>
              <Link
                to="/terms"
                className="text-zinc-600 dark:text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
              >
                Terms of Service
              </Link>
              <Link
                to="/refund-policy"
                className="text-zinc-600 dark:text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
              >
                Refund Policy
              </Link>
            </nav>
            <a
              href="mailto:cbtnaija1795pass@gmail.com"
              className="text-zinc-500 dark:text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 font-semibold transition-colors"
            >
              cbtnaija1795pass@gmail.com
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
