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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs"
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

      <div className="animate-modal-in relative z-10 w-full max-w-lg max-h-[92vh] bg-white rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-[#123D83] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#19A66A]/20 text-[#34D399] flex items-center justify-center shrink-0">
              {isQuestionContext ? (
                <Flag className="w-4 h-4" />
              ) : (
                <MessageSquare className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="feedback-modal-title"
                className="text-base font-extrabold leading-tight truncate"
              >
                {isQuestionContext
                  ? 'Report a Question Issue'
                  : 'Support & Feedback'}
              </h2>
              <p className="text-[11px] text-slate-200 truncate">
                Chat directly or log a report for the NaijaPass team
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close feedback modal"
            className="p-1.5 rounded-lg text-slate-200 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Fast Reply Strip at Top */}
        {!submittedSuccess && (
          <div className="px-5 sm:px-6 py-3.5 bg-slate-50 border-b border-slate-200/80 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#123D83]">
                <Zap className="w-3.5 h-3.5 text-[#19A66A] shrink-0" />
                <span>Need a Fast Reply?</span>
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                Direct human support
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#19A66A] hover:bg-[#148857] text-white text-xs font-extrabold shadow-2xs transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Chat on WhatsApp</span>
              </a>
              <a
                href={emailUrl}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#123D83]/5 border border-[#123D83]/25 text-[#123D83] text-xs font-extrabold transition-colors"
              >
                <Mail className="w-4 h-4 text-[#123D83] shrink-0" />
                <span>Email Support</span>
              </a>
            </div>
          </div>
        )}

        {/* Scrollable Body */}
        <div className="overflow-y-auto flex-1">
          {submittedSuccess ? (
            <div className="p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#19A66A]/15 text-[#19A66A] mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold text-[#123D83]">
                Report Received
              </h3>
              <p className="text-sm text-slate-600">
                Thank you! Our team has logged your feedback and will follow up
                shortly.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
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
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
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
                            ? 'bg-[#123D83]/5 border-[#123D83] ring-1 ring-[#123D83]/20'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            selected ? 'text-[#19A66A]' : 'text-slate-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#123D83] leading-snug">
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
                    className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500"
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
                  className="w-full rounded-2xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#123D83] focus:ring-2 focus:ring-[#123D83]/15 resize-none"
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
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-slate-500">
                  {user
                    ? 'Linked to your account'
                    : 'Submitting anonymously (Guest)'}
                </span>

                <div className="flex items-center gap-2 ml-auto">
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
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#123D83] hover:bg-[#19A66A] disabled:opacity-60 text-white text-xs font-extrabold transition-colors"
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
