import React, { useState, useEffect } from 'react';
import { Hash, AlertCircle, CheckCircle2 } from 'lucide-react';

interface QuestionCountSelectorProps {
  questionCount: number;
  maxAvailableQuestions: number;
  onChangeQuestionCount: (count: number) => void;
  validationError: string | null;
}

const QUESTION_PRESETS = [20, 50, 75, 100, 150, 200];

export default function QuestionCountSelector({
  questionCount,
  maxAvailableQuestions,
  onChangeQuestionCount,
  validationError,
}: QuestionCountSelectorProps) {
  const [customInput, setCustomInput] = useState<string>(String(questionCount));

  useEffect(() => {
    setCustomInput(String(questionCount));
  }, [questionCount]);

  const handleCustomInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setCustomInput(raw);
    const parsed = Number(raw);
    if (!Number.isNaN(parsed)) {
      onChangeQuestionCount(Math.floor(parsed));
    }
  };

  return (
    <section className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-zinc-200 dark:border-white/10">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            Step 4 • Question Volume
          </span>
          <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white mt-0.5">
            Select Number of Questions
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Choose a quick preset or enter any custom value up to the available question pool.
          </p>
        </div>

        <span className="self-start sm:self-auto px-3.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/12 text-zinc-800 dark:text-zinc-200 text-xs font-extrabold tabular-nums">
          Available Question Pool: {maxAvailableQuestions} Questions
        </span>
      </div>

      {/* Preset Buttons */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
        {(maxAvailableQuestions <= 40
          ? [10, 15, 20, 25, 30, 40]
          : QUESTION_PRESETS
        ).map((preset) => {
          const isSelected = questionCount === preset;
          const exceedsPool = preset > maxAvailableQuestions;

          return (
            <button
              key={preset}
              type="button"
              onClick={() => onChangeQuestionCount(preset)}
              className={`py-3 px-3 rounded-2xl border text-center transition-all tabular-nums ${
                isSelected
                  ? 'border-emerald-600 dark:border-emerald-400 bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] font-extrabold shadow-glow-emerald'
                  : exceedsPool
                  ? 'border-zinc-200/70 dark:border-white/8 bg-zinc-100/50 dark:bg-white/[0.02] text-zinc-400 dark:text-zinc-500 hover:border-amber-500/50'
                  : 'border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-white/[0.04] text-zinc-800 dark:text-zinc-100 font-bold hover:border-zinc-400 dark:hover:border-white/30 hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
              }`}
            >
              <span className="text-base font-mono block leading-none">{preset}</span>
              <span className="text-[10px] opacity-85 block mt-1">
                {exceedsPool ? 'Add Subject' : 'Questions'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Custom Question Count Input */}
      <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Hash className="w-5 h-5" />
          </div>
          <div>
            <label
              htmlFor="custom-question-count"
              className="text-xs font-extrabold text-zinc-950 dark:text-zinc-100 block"
            >
              Custom Question Count
            </label>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Enter any number between 1 and {Math.max(1, maxAvailableQuestions)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            id="custom-question-count"
            type="number"
            min={1}
            max={Math.max(1, maxAvailableQuestions)}
            value={customInput}
            onChange={handleCustomInputChange}
            className="liquid-input w-28 px-3.5 py-2.5 rounded-xl text-sm font-mono font-extrabold text-center tabular-nums"
          />
          <span className="text-xs font-mono font-bold text-zinc-500 dark:text-zinc-400 tabular-nums">
            / {maxAvailableQuestions}
          </span>
        </div>
      </div>

      {/* Validation Status Feedback */}
      {validationError ? (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-300 dark:border-red-500/35 text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
          <span>{validationError}</span>
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/12 border border-emerald-200 dark:border-emerald-500/30 text-zinc-700 dark:text-zinc-200 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>
            Valid selection: <strong className="text-zinc-950 dark:text-white font-mono">{questionCount}</strong> question(s) allocated from{' '}
            <strong className="text-emerald-700 dark:text-emerald-400">Available Question Pool: {maxAvailableQuestions} Questions</strong>.
          </span>
        </div>
      )}
    </section>
  );
}