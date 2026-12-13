import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export interface BackButtonProps {
  /** Visible button label (e.g., "Back", "Back to Dashboard", "Exit Exam") */
  label?: string;
  /** Optional explicit destination path (bypasses browser history) */
  to?: string;
  /** Safe fallback route when browser history is empty (defaults to /dashboard or /) */
  fallbackTo?: string;
  /** Optional custom click handler for nested views or confirmation dialogs */
  onClick?: () => void;
  /** Visual density: default for page headers, compact for dense toolbars */
  variant?: 'default' | 'compact';
  /** Optional extra utility classes */
  className?: string;
  /** Optional accessible label override */
  ariaLabel?: string;
}

export default function BackButton({
  label = 'Back',
  to,
  fallbackTo,
  onClick,
  variant = 'default',
  className = '',
  ariaLabel,
}: BackButtonProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const handlePress = () => {
    if (onClick) {
      onClick();
      return;
    }

    if (to) {
      navigate(to);
      return;
    }

    const resolvedFallback =
      fallbackTo || (location.pathname === '/dashboard' ? '/' : '/dashboard');

    if (typeof window !== 'undefined' && window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(resolvedFallback);
    }
  };

  const sizeClasses =
    variant === 'compact'
      ? 'px-3 py-2 min-h-[38px] text-xs gap-1.5 rounded-xl'
      : 'px-4 py-2.5 min-h-[42px] text-xs sm:text-sm gap-2 rounded-2xl';

  return (
    <button
      type="button"
      onClick={handlePress}
      aria-label={ariaLabel || label}
      className={`group liquid-pill inline-flex items-center justify-center font-extrabold whitespace-nowrap shrink-0 text-zinc-950 dark:text-white hover:border-emerald-600/50 dark:hover:border-emerald-500/60 hover:bg-emerald-50 dark:hover:bg-emerald-500/[0.14] hover:text-emerald-700 dark:hover:text-emerald-300 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 transition-all duration-150 ${sizeClasses} ${className}`}
    >
      <ArrowLeft
        className={`shrink-0 text-emerald-600 dark:text-emerald-400 group-hover:text-emerald-700 dark:group-hover:text-emerald-300 group-hover:-translate-x-0.5 transition-transform duration-150 ${
          variant === 'compact' ? 'w-3.5 h-3.5' : 'w-4 h-4'
        }`}
      />
      <span>{label}</span>
    </button>
  );
}
