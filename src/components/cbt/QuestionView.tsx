import React, { useState, useEffect, useMemo } from 'react';
import {
  Flag,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Send,
  BookOpen,
  FileCheck2,
  Lightbulb,
  Sparkles,
} from 'lucide-react';
import { CBTQuestion, CBTOptionKey, ClassLevelId } from '../../types';
import MathText from '../MathText';

export interface AdaptiveDrillBadgeInfo {
  label: string;
  tone: 'amber' | 'emerald' | 'gold';
}

interface QuestionViewProps {
  question: CBTQuestion;
  classLevel?: ClassLevelId;
  questionIndex: number;
  totalQuestions: number;
  selectedOption: CBTOptionKey | undefined;
  isFlagged: boolean;
  showTopicLabel?: boolean;
  allowHints?: boolean;
  adaptiveDrillBadge?: AdaptiveDrillBadgeInfo | null;
  onSelectOption: (option: CBTOptionKey) => void;
  onClearOption: () => void;
  onToggleFlag: () => void;
  onPrev: () => void;
  onNext: () => void;
  onRequestSubmit: () => void;
}

const OPTION_KEYS: CBTOptionKey[] = ['A', 'B', 'C', 'D'];

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractNonSpoilerHint(question: CBTQuestion): string {
  const raw = (question.explanation || '').replace(/\s+/g, ' ').trim();
  const correctText = (question.options[question.correctOption] || '').trim();
  const shortTopic = question.topic.split(':')[0].split(',')[0].trim();

  if (!raw) {
    return `Focus on the core definition, rule, or formula governing "${shortTopic}" in ${question.subject}, then eliminate options that contradict the principle.`;
  }

  // Split explanation into sentences and prefer a conceptual rule/formula sentence that doesn't directly reveal the letter or final answer
  const sentences = raw
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const sanitizeSentence = (sentence: string): string => {
    let cleaned = sentence
      .replace(
        /\b(?:therefore,?\s*)?(?:the\s+)?(?:correct\s+)?(?:answer|option|choice)\s+(?:is|must\s+be)\s+(?:option\s+)?[A-D]\b[^.!?]*/gi,
        ''
      )
      .replace(/\boption\s+[A-D]\b/gi, 'the right choice')
      .replace(/\([A-D]\)/g, '')
      .trim();

    if (correctText.length >= 4) {
      const exactRe = new RegExp(escapeRegex(correctText), 'gi');
      if (exactRe.test(cleaned)) {
        cleaned = cleaned.replace(exactRe, 'the target value');
      }
    }

    return cleaned.replace(/\s{2,}/g, ' ').replace(/^[,;:\-–\s]+/, '').trim();
  };

  for (const sentence of sentences) {
    const candidate = sanitizeSentence(sentence);
    if (
      candidate.length >= 24 &&
      !/^the right choice\b/i.test(candidate) &&
      !/^the target value\b/i.test(candidate)
    ) {
      return candidate.length > 220
        ? `${candidate.slice(0, 217).trim()}…`
        : candidate;
    }
  }

  return `Apply the foundational principle of "${shortTopic}" in ${question.subject}. Break the question into its key terms and eliminate the distractors that break the rule.`;
}

const QuestionView = React.memo(function QuestionView({
  question,
  classLevel,
  questionIndex,
  totalQuestions,
  selectedOption,
  isFlagged,
  showTopicLabel = false,
  allowHints = false,
  adaptiveDrillBadge = null,
  onSelectOption,
  onClearOption,
  onToggleFlag,
  onPrev,
  onNext,
  onRequestSubmit,
}: QuestionViewProps) {
  const isFirst = questionIndex === 0;
  const isLast = questionIndex === totalQuestions - 1;
  const activeClass = classLevel || question.classLevel;
  const [imageFailed, setImageFailed] = useState<boolean>(false);
  const [showHint, setShowHint] = useState<boolean>(false);

  useEffect(() => {
    setImageFailed(false);
    setShowHint(false);
  }, [question.id, question.imageUrl]);

  const hintText = useMemo(
    () => (allowHints ? extractNonSpoilerHint(question) : ''),
    [allowHints, question]
  );

  const drillBadgeClass =
    adaptiveDrillBadge?.tone === 'gold'
      ? 'bg-amber-50 dark:bg-amber-500/18 text-amber-800 dark:text-amber-300 border-amber-400/70 dark:border-amber-500/45'
      : adaptiveDrillBadge?.tone === 'amber'
      ? 'bg-amber-50 dark:bg-amber-500/14 text-amber-800 dark:text-amber-300 border-amber-400/60 dark:border-amber-500/35'
      : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/60 dark:border-emerald-500/40';

  return (
    <section className="liquid-glass-matte rounded-2xl sm:rounded-3xl p-4 sm:p-8 flex flex-col justify-between space-y-6 sm:space-y-7 min-w-0">
      {/* Top Question Header */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-xl bg-zinc-100 dark:bg-white/[0.07] border border-zinc-200 dark:border-white/12 text-zinc-900 dark:text-white text-xs font-extrabold tabular-nums">
              Question {questionIndex + 1} of {totalQuestions}
            </span>
            {adaptiveDrillBadge && (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-extrabold border ${drillBadgeClass}`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{adaptiveDrillBadge.label}</span>
              </span>
            )}
            {question.isRealPastQuestion && question.sourceBadge ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] text-emerald-700 dark:text-emerald-300 text-xs font-extrabold border border-emerald-500/40">
                <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{question.sourceBadge}</span>
              </span>
            ) : (
              activeClass && (
                <span className="px-2.5 py-1 rounded-xl bg-zinc-100 dark:bg-white/[0.06] text-zinc-800 dark:text-zinc-200 text-xs font-extrabold border border-zinc-200 dark:border-white/10">
                  {activeClass}
                </span>
              )
            )}
            <span className="px-3 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
              {question.subject}
            </span>
            {showTopicLabel && !question.isRealPastQuestion && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-zinc-100 dark:bg-white/[0.05] text-zinc-700 dark:text-zinc-300 text-xs font-bold border border-zinc-200 dark:border-white/10">
                <BookOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="line-clamp-1">Topic: {question.topic}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {allowHints && (
              <button
                type="button"
                onClick={() => setShowHint((prev) => !prev)}
                aria-expanded={showHint}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold border transition-all ${
                  showHint
                    ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-500/60'
                    : 'bg-amber-50 dark:bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-400/50 dark:border-amber-500/35 hover:bg-amber-100 dark:hover:bg-amber-500/20'
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                <span>{showHint ? 'Hide Hint' : 'Show Hint'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleFlag}
              aria-pressed={isFlagged}
              title="Shortcut: Press R to Mark for Review"
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold border transition-all ${
                isFlagged
                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500 shadow-[0_0_16px_rgba(245,158,11,0.28)]'
                  : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/20'
              }`}
            >
              <Flag
                className={`w-3.5 h-3.5 ${
                  isFlagged ? 'fill-amber-500 text-amber-500 dark:fill-amber-400 dark:text-amber-400' : ''
                }`}
              />
              <span>{isFlagged ? 'Marked for Review' : 'Mark for Review (R)'}</span>
            </button>
          </div>
        </div>

        {/* Optional Foundation Builder Hint Callout (Non-Spoiler Rule/Formula) */}
        {allowHints && showHint && (
          <div
            role="note"
            className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/35 space-y-1.5"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-400">
              <Lightbulb className="w-3.5 h-3.5 shrink-0" />
              <span>Concept Hint • Core Rule / Formula</span>
            </div>
            <p className="text-xs sm:text-sm font-medium text-zinc-900 dark:text-zinc-100 leading-relaxed">
              <MathText text={hintText} />
            </p>
          </div>
        )}

        {/* Question Text — Pure #FFFFFF in Dark, Jet Black #09090B in Light */}
        <div className="py-1 sm:py-2 space-y-4 min-w-0">
          <div className="max-w-full overflow-x-auto no-scrollbar">
            <p className="text-[15px] sm:text-lg font-bold text-zinc-950 dark:text-white leading-relaxed whitespace-pre-line break-words">
              <MathText text={question.questionText} />
            </p>
          </div>

          {question.imageUrl && !imageFailed && (
            <div className="rounded-2xl border border-zinc-200 dark:border-white/15 bg-white p-3 flex justify-center shadow-inner">
              <img
                src={question.imageUrl}
                alt={`${question.subject} diagram for question ${questionIndex + 1}`}
                loading="lazy"
                onError={() => setImageFailed(true)}
                className="max-h-72 w-auto rounded-xl object-contain"
              />
            </div>
          )}
        </div>

        {/* Options List (A - D) */}
        <div
          className="space-y-2.5 sm:space-y-3 pt-1 sm:pt-2"
          role="radiogroup"
          aria-label="Question options"
        >
          {OPTION_KEYS.map((key) => {
            const isSelected = selectedOption === key;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onSelectOption(key)}
                className={`w-full min-h-[52px] p-3.5 sm:p-4 rounded-2xl border text-left transition-all active:scale-[0.98] flex items-start gap-3 sm:gap-3.5 ${
                  isSelected
                    ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-500/[0.14] text-zinc-950 dark:text-white shadow-emerald-glow'
                    : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] hover:border-zinc-300 dark:hover:border-white/25 hover:bg-zinc-100 dark:hover:bg-white/[0.06] text-zinc-800 dark:text-zinc-200'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-xl font-mono text-xs font-extrabold flex items-center justify-center shrink-0 transition-all ${
                    isSelected
                      ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] shadow-emerald-glow'
                      : 'bg-white dark:bg-white/[0.07] text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-white/12'
                  }`}
                >
                  {key}
                </span>
                <span className="min-w-0 flex-1 overflow-x-auto no-scrollbar text-sm sm:text-base font-semibold leading-snug pt-0.5 break-words">
                  <MathText text={question.options[key]} />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Inline Bottom Action & Navigation Bar (mobile uses docked thumb bar) */}
      <div className="hidden md:flex pt-5 border-t border-zinc-200 dark:border-white/10 flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isFirst}
            onClick={onPrev}
            title="Shortcut: Press P or Left Arrow"
            className="liquid-btn-ghost inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold disabled:opacity-40 disabled:pointer-events-none"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous (P)</span>
          </button>

          {selectedOption && (
            <button
              type="button"
              onClick={onClearOption}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Selection</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {!isLast ? (
            <button
              type="button"
              onClick={onNext}
              title="Shortcut: Press N or Right Arrow"
              className="liquid-btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-extrabold"
            >
              <span>Next (N)</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequestSubmit}
              className="liquid-btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-extrabold"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Finish &amp; Submit</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
});

export default QuestionView;