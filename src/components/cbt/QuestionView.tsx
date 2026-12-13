import React, { useState, useEffect } from 'react';
import {
  Flag,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Send,
  BookOpen,
  FileCheck2,
} from 'lucide-react';
import { CBTQuestion, CBTOptionKey, ClassLevelId } from '../../types';
import MathText from '../MathText';

interface QuestionViewProps {
  question: CBTQuestion;
  classLevel?: ClassLevelId;
  questionIndex: number;
  totalQuestions: number;
  selectedOption: CBTOptionKey | undefined;
  isFlagged: boolean;
  showTopicLabel?: boolean;
  onSelectOption: (option: CBTOptionKey) => void;
  onClearOption: () => void;
  onToggleFlag: () => void;
  onPrev: () => void;
  onNext: () => void;
  onRequestSubmit: () => void;
}

const OPTION_KEYS: CBTOptionKey[] = ['A', 'B', 'C', 'D'];

export default function QuestionView({
  question,
  classLevel,
  questionIndex,
  totalQuestions,
  selectedOption,
  isFlagged,
  showTopicLabel = false,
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

  useEffect(() => {
    setImageFailed(false);
  }, [question.id, question.imageUrl]);

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs flex flex-col justify-between space-y-7">
      {/* Top Question Header: Class/Archive Badge, Subject, Question Number, and Review Flag */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-xl bg-brand-navy text-white text-xs font-extrabold">
              Question {questionIndex + 1} of {totalQuestions}
            </span>
            {question.isRealPastQuestion && question.sourceBadge ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-extrabold border border-emerald-200">
                <FileCheck2 className="w-3.5 h-3.5 text-brand-green shrink-0" />
                <span>{question.sourceBadge}</span>
              </span>
            ) : (
              activeClass && (
                <span className="px-2.5 py-1 rounded-xl bg-slate-100 text-brand-navy text-xs font-extrabold border border-slate-200">
                  {activeClass}
                </span>
              )
            )}
            <span className="px-3 py-1 rounded-xl bg-brand-green/10 text-brand-green text-xs font-extrabold">
              {question.subject}
            </span>
            {showTopicLabel && !question.isRealPastQuestion && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-brand-bg text-slate-700 text-xs font-bold border border-slate-200/80">
                <BookOpen className="w-3.5 h-3.5 text-brand-navy shrink-0" />
                <span className="line-clamp-1">Topic: {question.topic}</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleFlag}
            aria-pressed={isFlagged}
            title="Shortcut: Press R to Mark for Review"
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold border transition-all ${
              isFlagged
                ? 'bg-amber-500 text-white border-amber-500 shadow-2xs'
                : 'bg-amber-50/70 text-amber-800 border-amber-200 hover:bg-amber-100'
            }`}
          >
            <Flag
              className={`w-3.5 h-3.5 ${isFlagged ? 'fill-white' : ''}`}
            />
            <span>{isFlagged ? 'Marked for Review' : 'Mark for Review (R)'}</span>
          </button>
        </div>

        {/* Question Text */}
        <div className="py-2 space-y-4">
          <p className="text-base sm:text-lg font-bold text-slate-900 leading-relaxed whitespace-pre-line">
            <MathText text={question.questionText} />
          </p>

          {question.imageUrl && !imageFailed && (
            <div className="rounded-2xl border border-slate-200 bg-brand-bg/50 p-3 flex justify-center">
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
          className="space-y-3 pt-2"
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
                className={`w-full p-4 rounded-2xl border-2 text-left transition-all flex items-start gap-3.5 ${
                  isSelected
                    ? 'border-brand-green bg-brand-green/10 text-brand-navy shadow-2xs'
                    : 'border-slate-200/90 bg-brand-bg/30 hover:border-brand-navy/40 hover:bg-brand-bg/70 text-slate-800'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-xl font-mono text-xs font-extrabold flex items-center justify-center shrink-0 transition-colors ${
                    isSelected
                      ? 'bg-brand-green text-white'
                      : 'bg-white text-brand-navy border border-slate-300'
                  }`}
                >
                  {key}
                </span>
                <span className="text-sm sm:text-base font-semibold leading-snug pt-1">
                  <MathText text={question.options[key]} />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Action & Navigation Bar */}
      <div className="pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isFirst}
            onClick={onPrev}
            title="Shortcut: Press P or Left Arrow"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold text-brand-navy bg-brand-bg hover:bg-slate-200/70 disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous (P)</span>
          </button>

          {selectedOption && (
            <button
              type="button"
              onClick={onClearOption}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:text-rose-600 hover:bg-rose-50 transition-colors"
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
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-extrabold text-white bg-brand-navy hover:bg-slate-800 transition-colors shadow-2xs"
            >
              <span>Next (N)</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequestSubmit}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-extrabold text-white bg-brand-green hover:bg-brand-greenDark transition-colors shadow-2xs"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Finish &amp; Submit</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}