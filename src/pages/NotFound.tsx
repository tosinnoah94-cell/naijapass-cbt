import React from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';
import BackButton from '../components/BackButton';

export default function NotFound() {
  return (
    <div className="min-h-screen liquid-canvas flex flex-col items-center justify-center p-6 text-center">
      <div className="liquid-glass-elevated rounded-3xl p-8 sm:p-10 max-w-md w-full flex flex-col items-center">
        <div className="w-14 h-14 rounded-2xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] flex items-center justify-center mb-6 shadow-emerald-glow border border-emerald-400/40">
          <GraduationCap className="w-8 h-8" />
        </div>
        <h1 className="text-3xl font-extrabold text-zinc-950 dark:text-white">
          Page Not Found
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2 mb-7 leading-relaxed">
          The page you are looking for does not exist or has been moved. Return to the NaijaPass CBT homepage or your student dashboard.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 w-full">
          <BackButton label="Go Back" fallbackTo="/dashboard" />
          <Link
            to="/dashboard"
            className="liquid-btn-primary px-5 py-2.5 rounded-xl text-sm font-extrabold"
          >
            Go to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
