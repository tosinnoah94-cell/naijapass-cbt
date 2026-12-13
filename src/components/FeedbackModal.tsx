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
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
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
  onSubmitted,
}: FeedbackModalProps) {
  const { user } = useAuth();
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

  const support = getSupportContacts();
  const whatsappUrl = support.buildWhatsAppUrl(
    initialContext?.subject
      ? `Hello NaijaPass CBT Support, I'm reporting an issue with ${initialContext.subject}${
          initialContext.topic ? ` (${initialContext.topic})` : ''
        }.`
      : 'Hello NaijaPass CBT Support, I would like to share feedback or get help.'
  );
  const emailUrl = support.buildMailtoUrl(
    initialContext?.subject
      ? `NaijaPass CBT Support — ${initialContext.subject} Issue`
      : 'NaijaPass CBT Support Request'
  );

  if (!isOpen) return null;

  const isQuestionContext = Boolean(
    initialContext?.subject ||
      initialContext?.topic ||
      initialContext?.questionPreview
  );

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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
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

      <div className="relative z-10 w-full max-w-lg bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-brand-navy text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-green/20 text-brand-green flex items-center justify-center shrink-0">
              {isQuestionContext ? (
                <Flag className="w-4 h-4" />
              ) : (
                <MessageSquare className="w-4 h-4" />
              )}
            </div>
            <div>
              <h2
                id="feedback-modal-title"
                className="text-base font-extrabold leading-tight"
              >
                {isQuestionContext
                  ? 'Report a Question Issue'
                  : 'Feedback & Bug Report'}
              </h2>
              <p className="text-[11px] text-slate-300">
                Help us make NaijaPass CBT sharper for every student
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close feedback modal"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {submittedSuccess ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-brand-green/15 text-brand-green mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold text-brand-navy">
              Report Received
            </h3>
            <p className="text-sm text-slate-600">
              Thank you! Our team has logged your feedback.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {/* Attached Question Snippet when launched from Exam Review */}
            {isQuestionContext && (
              <div className="rounded-2xl bg-amber-50/80 border border-amber-200 p-3.5 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold text-amber-900">
                  <Flag className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>{initialContext?.subject || 'CBT Question'}</span>
                  {initialContext?.topic && (
                    <>
                      <span>·</span>
                      <span className="font-bold text-amber-800">
                        {initialContext.topic}
                      </span>
                    </>
                  )}
                </div>
                {initialContext?.questionPreview && (
                  <p className="text-xs text-slate-700 line-clamp-3 leading-relaxed">
                    “{initialContext.questionPreview}”
                  </p>
                )}
              </div>
            )}

            {/* Category Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Category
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
                          ? 'bg-brand-navy/5 border-brand-navy ring-1 ring-brand-navy/20'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          selected ? 'text-brand-green' : 'text-slate-400'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-brand-navy leading-snug">
                          {opt.label}
                        </p>
                        <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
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
                  className="text-xs font-extrabold uppercase tracking-wider text-slate-500"
                >
                  Details
                </label>
                <span className="text-[11px] font-medium text-slate-400 tabular-nums">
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
                className="w-full rounded-2xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/15 resize-none"
                autoFocus
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-800"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-slate-500">
                {user
                  ? 'Linked to your account'
                  : 'Submitting anonymously (Guest)'}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !message.trim()}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-green hover:bg-brand-greenDark disabled:opacity-60 text-white text-xs font-extrabold transition-colors"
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

        {/* Direct Support Strip (WhatsApp + Email) */}
        {support.hasAnyContact && (
          <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-[11px] font-bold text-slate-600">
              Need direct help?
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Chat on WhatsApp</span>
                </a>
              )}
              {emailUrl && (
                <a
                  href={emailUrl}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-brand-navy text-xs font-extrabold transition-colors"
                >
                  <Mail className="w-3.5 h-3.5 text-brand-green shrink-0" />
                  <span>Email Support</span>
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
