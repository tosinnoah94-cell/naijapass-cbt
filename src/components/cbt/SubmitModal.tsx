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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-3xl border border-slate-200 max-w-md w-full p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-brand-navy">
                Submit Examination?
              </h3>
              <p className="text-xs text-slate-500">
                Please verify your attempt summary before final submission.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary Counts */}
        <div className="p-4 rounded-2xl bg-brand-bg border border-slate-200/80 space-y-2.5 text-xs font-bold">
          <div className="flex justify-between">
            <span className="text-slate-600">Total Questions:</span>
            <span className="text-brand-navy">{totalQuestions}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-brand-green">Answered Questions:</span>
            <span className="text-brand-green">{answeredCount}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-rose-600">Unanswered Questions:</span>
            <span className="text-rose-600">{unansweredCount}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-amber-600">Marked for Review:</span>
            <span className="text-amber-600">{flaggedCount}</span>
          </div>
        </div>

        {unansweredCount > 0 && (
          <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl p-3">
            You still have {unansweredCount} unanswered question(s). Once submitted, you cannot change your answers.
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="px-5 py-2.5 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 disabled:opacity-50"
          >
            Return to Exam
          </button>
          <button
            type="button"
            onClick={onConfirmSubmit}
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-extrabold text-white bg-brand-green hover:bg-brand-greenDark disabled:opacity-50 transition-all"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isSubmitting ? 'Submitting...' : 'Confirm & Submit'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}