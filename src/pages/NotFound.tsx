import React from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-brand-bg flex flex-col items-center justify-center p-6 text-center">
      <div className="w-14 h-14 rounded-2xl bg-brand-navy text-white flex items-center justify-center mb-6 shadow-md">
        <GraduationCap className="w-8 h-8" />
      </div>
      <h1 className="text-3xl font-extrabold text-brand-navy">Page Not Found</h1>
      <p className="text-sm text-slate-600 max-w-md mt-2 mb-6">
        The page you are looking for does not exist or has been moved. Return to the NaijaPass CBT homepage or your student dashboard.
      </p>
      <div className="flex items-center gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-brand-navy bg-white border border-slate-200 hover:bg-slate-50"
        >
          <ArrowLeft className="w-4 h-4" /> Homepage
        </Link>
        <Link
          to="/dashboard"
          className="px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-brand-green hover:bg-brand-greenDark"
        >
          Go to Dashboard
        </Link>
      </div>
    </div>
  );
}
