import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Crown, Gift, Lock, Sparkles, X, Check } from 'lucide-react';

export interface UpgradePromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  featureTitle: string;
  description: string;
  onNavigateSubscription?: () => void;
  onNavigateInvite?: () => void;
}

const PRO_HIGHLIGHTS = [
  'Unlimited Real Past Questions & AI Practice (no 15/day cap)',
  'Full 4-Subject UTME Mock CBT Simulator (/400)',
  'Unlimited Gemini AI Teacher step-by-step explanations',
  'Study Assistant PDFs, Flashcards, Offline Packs & Adaptive Drills',
];

export default function UpgradePromptModal({
  isOpen,
  onClose,
  featureTitle,
  description,
  onNavigateSubscription,
  onNavigateInvite,
}: UpgradePromptModalProps) {
  const navigate = useNavigate();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleGoSubscription = () => {
    onClose();
    if (onNavigateSubscription) {
      onNavigateSubscription();
    } else {
      navigate('/dashboard?tab=subscription');
    }
  };

  const handleGoInvite = () => {
    onClose();
    if (onNavigateInvite) {
      onNavigateInvite();
    } else {
      navigate('/dashboard?tab=invite-earn');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-prompt-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md animate-backdrop-in"
      onClick={onClose}
    >
      <div
        className="relative w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#121216] border-t sm:border border-emerald-500/45 dark:border-emerald-500/40 p-5 sm:p-7 pb-safe-3 sm:pb-7 shadow-2xl space-y-5 animate-sheet-up sm:animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center -mt-1 pb-1">
          <div className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-white/20" />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-20 w-60 h-60 rounded-full bg-emerald-500/12 dark:bg-emerald-500/18 blur-3xl"
        />

        {/* Header */}
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-400/60 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-400/60 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold uppercase tracking-wider">
                <Crown className="w-3 h-3 shrink-0" />
                <span>NaijaPass Pro Feature</span>
              </span>
              <h2
                id="upgrade-prompt-modal-title"
                className="text-lg sm:text-xl font-extrabold text-zinc-950 dark:text-white leading-snug"
              >
                {featureTitle}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade dialog"
            className="p-1.5 rounded-xl text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body description */}
        <p className="relative z-10 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
          {description}
        </p>

        {/* Highlights Box */}
        <div className="relative z-10 rounded-2xl bg-zinc-50 dark:bg-[#09090B]/90 border border-zinc-200 dark:border-white/10 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200 dark:border-white/10">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Included in NaijaPass Pro</span>
            </span>
            <span className="text-xs font-extrabold text-zinc-950 dark:text-white tabular-nums">
              From ₦1,000 / week
            </span>
          </div>

          <ul className="space-y-2">
            {PRO_HIGHLIGHTS.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-300 leading-snug"
              >
                <span className="w-4 h-4 rounded bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-400/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
                <span className="font-medium">{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Actions */}
        <div className="relative z-10 space-y-2.5 pt-1">
          <button
            type="button"
            onClick={handleGoSubscription}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-[#02130C] text-xs sm:text-sm font-extrabold shadow-emerald-glow active:scale-[0.98] transition-all"
          >
            <Crown className="w-4 h-4 shrink-0" />
            <span>Unlock Weekly Pro (₦1,000) · View Pro Plans</span>
          </button>

          <button
            type="button"
            onClick={handleGoInvite}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/12 dark:hover:bg-amber-500/20 border border-amber-400/60 dark:border-amber-500/40 text-amber-900 dark:text-amber-300 text-xs font-extrabold active:scale-[0.98] transition-all"
          >
            <Gift className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Or Invite a Friend for +1 Hour Free Pro</span>
          </button>
        </div>
      </div>
    </div>
  );
}
