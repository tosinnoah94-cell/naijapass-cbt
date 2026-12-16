import React from 'react';
import { AlertTriangle, X, CheckCircle2 } from 'lucide-react';

interface SubmitModalProps {
  isOpen: boolean;
  totalQuestions: number;
  answeredCount: number;
  flaggedCount: number;
  isSubmitting: boolean;
  onCancel: () => void;
  onConfirmSubmit: () => void;
}

export default function SubmitModal({
  isOpen,
  totalQuestions,
  answeredCount,
  flaggedCount,
  isSubmitting,
  onCancel,
  onConfirmSubmit,
}: SubmitModalProps) {
  if (!isOpen) return null;

  const unansweredCount = totalQuestions - answeredCount;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md animate-backdrop-in"
      onClick={() => {
        if (!isSubmitting) onCancel();
      }}
    >
      <div
        className="liquid-glass-elevated animate-sheet-up sm:animate-modal-in rounded-t-3xl sm:rounded-3xl sm:max-w-md w-full max-h-[90vh] overflow-y-auto p-5 sm:p-7 pb-safe-3 sm:pb-7 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center -mt-1 pb-1">
          <div className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-white/20" />
        </div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                Submit Examination?
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Please verify your attempt summary before final submission.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary Counts */}
        <div className="p-4 rounded-2xl bg-zinc-100 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 space-y-2.5 text-xs font-bold tabular-nums">
          <div className="flex justify-between">
            <span className="text-zinc-600 dark:text-zinc-400">Total Questions:</span>
            <span className="text-zinc-950 dark:text-white font-mono">{totalQuestions}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-emerald-700 dark:text-emerald-400">Answered Questions:</span>
            <span className="text-emerald-700 dark:text-emerald-400 font-mono">{answeredCount}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-red-600 dark:text-red-400">Unanswered Questions:</span>
            <span className="text-red-600 dark:text-red-400 font-mono">{unansweredCount}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-amber-700 dark:text-amber-400">Marked for Review:</span>
            <span className="text-amber-700 dark:text-amber-400 font-mono">{flaggedCount}</span>
          </div>
        </div>

        {unansweredCount > 0 && (
          <p className="text-xs font-semibold text-red-700 dark:text-red-300 bg-red-500/12 border border-red-500/35 rounded-xl p-3">
            You still have {unansweredCount} unanswered question(s). Once submitted, you cannot change your answers.
          </p>
        )}

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="liquid-btn-ghost min-h-[46px] px-5 py-2.5 rounded-xl text-xs font-bold disabled:opacity-50"
          >
            Return to Exam
          </button>
          <button
            type="button"
            onClick={onConfirmSubmit}
            disabled={isSubmitting}
            className="liquid-btn-primary min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-xs font-extrabold disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isSubmitting ? 'Submitting...' : 'Confirm & Submit'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}