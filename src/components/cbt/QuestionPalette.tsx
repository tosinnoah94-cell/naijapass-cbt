import React, { useState, useEffect, useRef } from 'react';
import { Flag, Filter } from 'lucide-react';
import { CBTQuestion, CBTOptionKey } from '../../types';

interface QuestionPaletteProps {
  questions: CBTQuestion[];
  currentIndex: number;
  answers: Record<string, CBTOptionKey>;
  flaggedIds: string[];
  onSelectQuestion: (index: number) => void;
}

type PaletteFilter = 'all' | 'unanswered' | 'flagged';

export default function QuestionPalette({
  questions,
  currentIndex,
  answers,
  flaggedIds,
  onSelectQuestion,
}: QuestionPaletteProps) {
  const [filter, setFilter] = useState<PaletteFilter>('all');
  const activeTileRef = useRef<HTMLButtonElement | null>(null);

  // Auto-scroll the active question button into view inside the palette container
  useEffect(() => {
    if (activeTileRef.current) {
      activeTileRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [currentIndex, filter]);

  const answeredCount = Object.keys(answers).length;
  const flaggedCount = flaggedIds.length;
  const unansweredCount = questions.length - answeredCount;

  const indexedQuestions = questions.map((q, idx) => ({
    question: q,
    index: idx,
    isAnswered: Boolean(answers[q.id]),
    isFlagged: flaggedIds.includes(q.id),
  }));

  const visibleItems = indexedQuestions.filter((item) => {
    if (filter === 'unanswered') return !item.isAnswered;
    if (filter === 'flagged') return item.isFlagged;
    return true;
  });

  const flaggedItems = indexedQuestions.filter((item) => item.isFlagged);

  return (
    <aside className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-brand-navy uppercase tracking-wider">
            Question Palette
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Viewing Q{currentIndex + 1} of {questions.length}
          </p>
        </div>
        <Filter className="w-4 h-4 text-brand-green shrink-0" />
      </div>

      {/* Quick Filter Pills */}
      <div className="grid grid-cols-3 gap-1.5 bg-brand-bg p-1 rounded-xl border border-slate-200/70 text-[11px] font-extrabold">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`py-1.5 rounded-lg transition-colors ${
            filter === 'all'
              ? 'bg-brand-navy text-white'
              : 'text-slate-600 hover:text-brand-navy'
          }`}
        >
          All ({questions.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('unanswered')}
          className={`py-1.5 rounded-lg transition-colors ${
            filter === 'unanswered'
              ? 'bg-brand-navy text-white'
              : 'text-slate-600 hover:text-brand-navy'
          }`}
        >
          Unanswered ({unansweredCount})
        </button>
        <button
          type="button"
          onClick={() => setFilter('flagged')}
          className={`py-1.5 rounded-lg transition-colors ${
            filter === 'flagged'
              ? 'bg-amber-500 text-white'
              : 'text-slate-600 hover:text-amber-700'
          }`}
        >
          Flagged ({flaggedCount})
        </button>
      </div>

      {/* Auto-Scrolling Question Number Grid */}
      {visibleItems.length > 0 ? (
        <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2 max-h-72 overflow-y-auto p-1.5">
          {visibleItems.map(({ question, index, isAnswered, isFlagged }) => {
            const isCurrent = index === currentIndex;

            let buttonStyle =
              'bg-brand-bg text-slate-700 border border-slate-200 hover:border-brand-navy';

            if (isFlagged && isAnswered) {
              buttonStyle =
                'bg-amber-500 text-white border-2 border-brand-green';
            } else if (isFlagged) {
              buttonStyle = 'bg-amber-500 text-white border-amber-500';
            } else if (isAnswered) {
              buttonStyle = 'bg-brand-green text-white border-brand-green';
            }

            if (isCurrent) {
              buttonStyle += ' ring-2 ring-offset-2 ring-brand-navy font-extrabold';
            }

            return (
              <button
                key={question.id}
                ref={isCurrent ? activeTileRef : null}
                type="button"
                onClick={() => onSelectQuestion(index)}
                aria-label={`Go to question ${index + 1}`}
                title={`${question.subject} • Question ${index + 1}${
                  isFlagged ? ' (Flagged for Review)' : ''
                }`}
                className={`relative h-10 rounded-xl text-xs font-bold flex items-center justify-center transition-all ${buttonStyle}`}
              >
                <span>{index + 1}</span>
                {isFlagged && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-300 border border-brand-navy" />
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-brand-bg text-center text-xs font-semibold text-slate-500">
          No {filter} questions right now.
        </div>
      )}

      {/* Revisit Flagged Questions Quick Bar */}
      {flaggedItems.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
          <div className="flex items-center justify-between text-xs font-extrabold text-amber-900">
            <span className="flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5 fill-amber-500 text-amber-600" />
              Marked for Review ({flaggedItems.length})
            </span>
            <button
              type="button"
              onClick={() => {
                const nextFlagged =
                  flaggedItems.find((item) => item.index > currentIndex) ||
                  flaggedItems[0];
                if (nextFlagged) onSelectQuestion(nextFlagged.index);
              }}
              className="text-brand-navy hover:underline"
            >
              Next Flagged →
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {flaggedItems.map((item) => (
              <button
                key={item.question.id}
                type="button"
                onClick={() => onSelectQuestion(item.index)}
                className="px-2 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-extrabold hover:bg-amber-600 transition-colors"
              >
                Q{item.index + 1}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Status Summary Breakdown */}
      <div className="pt-4 border-t border-slate-100 space-y-2 text-xs font-semibold">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-slate-600">
            <span className="w-3.5 h-3.5 rounded bg-brand-green inline-block" />
            Answered
          </span>
          <span className="font-extrabold text-brand-navy">{answeredCount}</span>
        </div>

        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-slate-600">
            <span className="w-3.5 h-3.5 rounded bg-white border border-slate-300 inline-block" />
            Unanswered
          </span>
          <span className="font-extrabold text-brand-navy">{unansweredCount}</span>
        </div>

        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-slate-600">
            <span className="w-3.5 h-3.5 rounded bg-amber-500 inline-block" />
            Marked for Review
          </span>
          <span className="font-extrabold text-brand-navy">{flaggedCount}</span>
        </div>
      </div>
    </aside>
  );
}