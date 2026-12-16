import React, { useState, useEffect, useRef, useMemo } from 'react';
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

const QuestionPalette = React.memo(function QuestionPalette({
  questions,
  currentIndex,
  answers,
  flaggedIds,
  onSelectQuestion,
}: QuestionPaletteProps) {
  const [filter, setFilter] = useState<PaletteFilter>('all');
  const activeTileRef = useRef<HTMLButtonElement | null>(null);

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

  const flaggedSet = useMemo(() => new Set(flaggedIds), [flaggedIds]);

  const indexedQuestions = useMemo(
    () =>
      questions.map((q, idx) => ({
        question: q,
        index: idx,
        isAnswered: Boolean(answers[q.id]),
        isFlagged: flaggedSet.has(q.id),
      })),
    [questions, answers, flaggedSet]
  );

  const visibleItems = useMemo(
    () =>
      indexedQuestions.filter((item) => {
        if (filter === 'unanswered') return !item.isAnswered;
        if (filter === 'flagged') return item.isFlagged;
        return true;
      }),
    [indexedQuestions, filter]
  );

  const flaggedItems = useMemo(
    () => indexedQuestions.filter((item) => item.isFlagged),
    [indexedQuestions]
  );

  return (
    <aside className="liquid-glass rounded-3xl p-6 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-zinc-950 dark:text-white uppercase tracking-wider">
            Question Palette
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
            Viewing Q{currentIndex + 1} of {questions.length}
          </p>
        </div>
        <Filter className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
      </div>

      {/* Quick Filter Pills */}
      <div className="grid grid-cols-3 gap-1.5 bg-zinc-100 dark:bg-[#09090B] p-1 rounded-xl border border-zinc-200 dark:border-white/10 text-[11px] font-extrabold">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`py-1.5 rounded-lg transition-all tabular-nums border ${
            filter === 'all'
              ? 'bg-emerald-50 dark:bg-emerald-500/[0.14] text-emerald-700 dark:text-emerald-300 border-emerald-600/40 dark:border-emerald-500'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white border-transparent'
          }`}
        >
          All ({questions.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('unanswered')}
          className={`py-1.5 rounded-lg transition-all tabular-nums border ${
            filter === 'unanswered'
              ? 'bg-emerald-50 dark:bg-emerald-500/[0.14] text-emerald-700 dark:text-emerald-300 border-emerald-600/40 dark:border-emerald-500'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white border-transparent'
          }`}
        >
          Unanswered ({unansweredCount})
        </button>
        <button
          type="button"
          onClick={() => setFilter('flagged')}
          className={`py-1.5 rounded-lg transition-all tabular-nums border ${
            filter === 'flagged'
              ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-amber-600 dark:hover:text-amber-300 border-transparent'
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
              'bg-zinc-100 dark:bg-white/[0.04] text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-white/12 hover:border-zinc-400 dark:hover:border-white/30 hover:bg-zinc-200 dark:hover:bg-white/[0.09]';

            if (isFlagged && isAnswered) {
              buttonStyle =
                'bg-amber-500 text-zinc-950 border-2 border-emerald-500 shadow-[0_0_12px_rgba(245,158,11,0.3)]';
            } else if (isFlagged) {
              buttonStyle =
                'bg-amber-500 text-zinc-950 border border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.3)]';
            } else if (isAnswered) {
              buttonStyle =
                'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] border border-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.28)]';
            }

            if (isCurrent) {
              buttonStyle +=
                ' ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#121216] ring-zinc-950 dark:ring-white font-extrabold scale-[1.04]';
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
                className={`relative h-10 rounded-xl text-xs font-mono font-bold tabular-nums flex items-center justify-center transition-all ${buttonStyle}`}
              >
                <span>{index + 1}</span>
                {isFlagged && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-300 border border-white dark:border-[#121216]" />
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-zinc-100 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-center text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          No {filter} questions right now.
        </div>
      )}

      {/* Revisit Flagged Questions Quick Bar */}
      {flaggedItems.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-500/35 space-y-2">
          <div className="flex items-center justify-between text-xs font-extrabold text-amber-800 dark:text-amber-300">
            <span className="flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5 fill-amber-500 text-amber-500 dark:fill-amber-400 dark:text-amber-400" />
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
              className="text-amber-700 dark:text-amber-300 hover:underline"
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
                className="px-2 py-1 rounded-lg bg-amber-500 text-zinc-950 text-[11px] font-mono font-extrabold hover:bg-amber-400 transition-colors"
              >
                Q{item.index + 1}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Status Summary Breakdown */}
      <div className="pt-4 border-t border-zinc-200 dark:border-white/10 space-y-2 text-xs font-semibold tabular-nums">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
            <span className="w-3.5 h-3.5 rounded bg-emerald-600 dark:bg-emerald-500 inline-block" />
            Answered
          </span>
          <span className="font-extrabold text-zinc-950 dark:text-white">{answeredCount}</span>
        </div>

        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
            <span className="w-3.5 h-3.5 rounded bg-zinc-200 dark:bg-white/10 border border-zinc-300 dark:border-white/25 inline-block" />
            Unanswered
          </span>
          <span className="font-extrabold text-zinc-950 dark:text-white">{unansweredCount}</span>
        </div>

        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
            <span className="w-3.5 h-3.5 rounded bg-amber-500 inline-block" />
            Marked for Review
          </span>
          <span className="font-extrabold text-zinc-950 dark:text-white">{flaggedCount}</span>
        </div>
      </div>
    </aside>
  );
});

export default QuestionPalette;