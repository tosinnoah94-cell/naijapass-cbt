import React from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, ShieldAlert } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="bg-brand-navy text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 pb-12 border-b border-white/15">
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-brand-green flex items-center justify-center text-white">
                <GraduationCap className="w-5 h-5" />
              </div>
              <span className="font-extrabold text-xl tracking-tight">
                NaijaPass <span className="text-brand-green">CBT</span>
              </span>
            </div>
            <p className="text-sm text-slate-200 max-w-md leading-relaxed font-medium">
              Prepare Smarter. Practise Better. Pass with Confidence.
            </p>
            <p className="text-xs text-slate-300 max-w-md leading-relaxed">
              Built to help Nigerian secondary school students and university applicants master Computer-Based Testing through structured, stress-free practice.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-brand-green mb-4">
              Platform
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-200">
              <li><a href="#features" className="hover:text-white transition-colors">CBT Simulator</a></li>
              <li><a href="#subjects" className="hover:text-white transition-colors">Subject Categories</a></li>
              <li><a href="#how-it-works" className="hover:text-white transition-colors">How It Works</a></li>
              <li><Link to="/dashboard" className="hover:text-white transition-colors">Student Dashboard</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-brand-green mb-4">
              Exam Focus
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-200">
              <li>
                <Link
                  to="/dashboard/practice?class=SS3&source=past_questions&board=utme"
                  className="hover:text-white transition-colors"
                >
                  UTME CBT Practice (Active)
                </Link>
              </li>
              <li>
                <Link
                  to="/dashboard/practice?class=SS3&source=past_questions&board=wassce"
                  className="hover:text-white transition-colors"
                >
                  SSCE Objective Prep — WAEC &amp; NECO (Active)
                </Link>
              </li>
              <li>
                <Link
                  to="/dashboard/practice?class=SS3&source=past_questions&board=post-utme"
                  className="hover:text-white transition-colors"
                >
                  University Post-UTME (Active)
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-slate-300">
          <div className="flex items-start gap-2.5 max-w-2xl">
            <ShieldAlert className="w-4 h-4 text-brand-green shrink-0 mt-0.5" />
            <p>
              <strong>Independent Educational Platform:</strong> NaijaPass CBT is an independent study and simulation tool and is not affiliated with, endorsed by, or officially connected to JAMB, WAEC, NECO, or any government examination body.
            </p>
          </div>
          <p className="shrink-0">
            © {new Date().getFullYear()} NaijaPass CBT. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
