import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bug,
  CheckCircle2,
  Flag,
  Lightbulb,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquare,
  Send,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { storageService } from '../services/storageService';
import {
  submitFeedbackReport,
  type FeedbackCategory,
} from '../services/feedbackService';
import { getSupportContacts } from '../utils/supportConfig';

export interface FeedbackPrefillContext {
  category?: FeedbackCategory;
  subject?: string;
  topic?: string;
  questionPreview?: string;
}

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialContext?: FeedbackPrefillContext | null;
  activeSection?: string;
  onSubmitted?: (message: string) => void;
}

const CATEGORY_OPTIONS: {
  id: FeedbackCategory;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'bug',
    label: 'Bug Report',
    shortDesc: 'Crash, layout glitch, or broken button',
    icon: Bug,
  },
  {
    id: 'question_issue',
    label: 'Wrong Answer / Formula Issue',
    shortDesc: 'Bad answer key, typo, or clipped math',
    icon: Flag,
  },
  {
    id: 'feature',
    label: 'Feature Idea',
    shortDesc: 'Suggest an improvement for NaijaPass',
    icon: Lightbulb,
  },
  {
    id: 'general',
    label: 'General',
    shortDesc: 'Anything else on your mind',
    icon: MessageSquare,
  },
];

export default function FeedbackModal({
  isOpen,
  onClose,
  initialContext,
  activeSection,
  onSubmitted,
}: FeedbackModalProps) {
  const { user, profile } = useAuth();
  const [category, setCategory] = useState<FeedbackCategory>('bug');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCategory(initialContext?.category || 'bug');
    setMessage('');
    setError(null);
    setSubmittedSuccess(false);
  }, [isOpen, initialContext]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const localProfile = storageService.getStudentProfile();
  const resolvedName =
    (profile?.full_name || '').trim() ||
    localProfile.studentName ||
    'NaijaPass Student';
  const resolvedClass = profile?.class_level || localProfile.classLevel || 'SS3';

  const support = getSupportContacts();
  const isQuestionContext = Boolean(
    initialContext?.subject ||
      initialContext?.topic ||
      initialContext?.questionPreview
  );

  const supportSection = isQuestionContext
    ? initialContext?.subject || 'Exam Review'
    : activeSection || 'Dashboard';

  const whatsappUrl = support.buildStudentWhatsAppUrl({
    studentName: resolvedName,
    classLevel: resolvedClass,
    section: supportSection,
    extraDetail: initialContext?.topic || null,
  });

  const emailUrl = support.buildStudentEmailUrl({
    studentName: resolvedName,
    classLevel: resolvedClass,
    section: supportSection,
    extraDetail: initialContext?.topic || null,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const trimmed = message.trim();
    if (!trimmed) {
      setError('Please describe the issue or suggestion before submitting.');
      return;
    }

    setSubmitting(true);
    setError(null);

    const result = await submitFeedbackReport({
      userId: user?.id ?? null,
      studentName: resolvedName,
      email: user?.email ?? null,
      category,
      message: trimmed,
      subject: initialContext?.subject ?? null,
      topic: initialContext?.topic ?? null,
      questionPreview: initialContext?.questionPreview ?? null,
    });

    setSubmitting(false);

    if (!result.ok) {
      setError(result.error || 'Could not submit report. Please try again.');
      return;
    }

    setSubmittedSuccess(true);
    const toastMsg =
      category === 'question_issue'
        ? 'Question report sent. Thank you for helping improve NaijaPass!'
        : 'Feedback sent. Thank you for helping improve NaijaPass!';
    onSubmitted?.(toastMsg);

    window.setTimeout(() => {
      onClose();
    }, 900);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
    >
      <div
        className="fixed inset-0"
        onClick={() => {
          if (!submitting) onClose();
        }}
        aria-hidden="true"
      />

      <div className="liquid-glass-elevated animate-sheet-up sm:animate-modal-in relative z-10 w-full sm:max-w-lg max-h-[90vh] sm:max-h-[92vh] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden pb-safe">
        <div className="sm:hidden pt-3 pb-1 flex justify-center bg-zinc-50 dark:bg-[#121216] shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-white/20" />
        </div>
        {/* Header */}
        <div className="px-5 sm:px-6 py-3.5 sm:py-4 bg-zinc-50 dark:bg-[#121216] border-b border-zinc-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.15] border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              {isQuestionContext ? (
                <Flag className="w-4 h-4" />
              ) : (
                <MessageSquare className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="feedback-modal-title"
                className="text-base font-extrabold leading-tight truncate text-zinc-950 dark:text-white"
              >
                {isQuestionContext
                  ? 'Report a Question Issue'
                  : 'Support & Feedback'}
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                Chat directly or log a report for the NaijaPass team
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close feedback modal"
            className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Fast Reply Strip at Top */}
        {!submittedSuccess && (
          <div className="px-5 sm:px-6 py-3.5 bg-zinc-50/70 dark:bg-white/[0.03] border-b border-zinc-200 dark:border-white/10 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-zinc-950 dark:text-white">
                <Zap className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Need a Fast Reply?</span>
              </span>
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Direct human support
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="liquid-btn-primary inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-extrabold"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Chat on WhatsApp</span>
              </a>
              <a
                href={emailUrl}
                className="liquid-btn-ghost inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-extrabold"
              >
                <Mail className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Email Support</span>
              </a>
            </div>
          </div>
        )}

        {/* Scrollable Body */}
        <div className="overflow-y-auto flex-1">
          {submittedSuccess ? (
            <div className="p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-500/35 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                Report Received
              </h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-300">
                Thank you! Our team has logged your feedback and will follow up
                shortly.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
              {/* Attached Question Snippet when launched from Exam Review */}
              {isQuestionContext && (
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 p-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold text-amber-800 dark:text-amber-300">
                    <Flag className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>{initialContext?.subject || 'CBT Question'}</span>
                    {initialContext?.topic && (
                      <>
                        <span>·</span>
                        <span className="font-bold text-amber-700 dark:text-amber-400">
                          {initialContext.topic}
                        </span>
                      </>
                    )}
                  </div>
                  {initialContext?.questionPreview && (
                    <p className="text-xs text-zinc-700 dark:text-zinc-200 line-clamp-3 leading-relaxed">
                      “{initialContext.questionPreview}”
                    </p>
                  )}
                </div>
              )}

              {/* Category Selector */}
              <div className="space-y-2">
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Or Send an In-App Report
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CATEGORY_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const selected = category === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCategory(opt.id)}
                        className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                          selected
                            ? 'bg-emerald-50 dark:bg-emerald-500/[0.14] border-emerald-500 dark:border-emerald-500/60 ring-1 ring-emerald-500/20'
                            : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 hover:border-zinc-400 dark:hover:border-white/25 hover:bg-zinc-100/70 dark:hover:bg-white/[0.07]'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            selected
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <p
                            className={`text-xs font-extrabold leading-snug ${
                              selected
                                ? 'text-zinc-950 dark:text-white'
                                : 'text-zinc-800 dark:text-zinc-200'
                            }`}
                          >
                            {opt.label}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-tight mt-0.5">
                            {opt.shortDesc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Message Input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="feedback-message-input"
                    className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                  >
                    Details
                  </label>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {message.length} / 2000
                  </span>
                </div>
                <textarea
                  id="feedback-message-input"
                  rows={4}
                  maxLength={2000}
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={
                    category === 'question_issue'
                      ? 'e.g., Correct answer should be C (not B), or the math fraction formula is cut off...'
                      : category === 'bug'
                      ? 'Tell us what happened and which button or screen you were using...'
                      : 'Share your suggestion or feedback...'
                  }
                  className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm resize-none"
                  autoFocus
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-500/12 border border-red-300 dark:border-red-500/35 p-3 text-xs font-semibold text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {user
                    ? 'Linked to your student account'
                    : 'Student account required'}
                </span>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={onClose}
                    className="liquid-btn-ghost px-4 py-2.5 rounded-xl text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !message.trim()}
                    className="liquid-btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl disabled:opacity-55 text-xs font-extrabold"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Sending...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit Report</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
