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
    <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
            Step 4 • Question Volume
          </span>
          <h2 className="text-xl font-extrabold text-brand-navy mt-0.5">
            Select Number of Questions
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Choose a quick preset or enter any custom value up to the available question pool.
          </p>
        </div>

        <span className="self-start sm:self-auto px-3.5 py-1.5 rounded-xl bg-brand-navy/10 text-brand-navy text-xs font-extrabold">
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
              className={`py-3 px-3 rounded-2xl border-2 text-center transition-all ${
                isSelected
                  ? 'border-brand-green bg-brand-green text-white font-extrabold shadow-2xs'
                  : exceedsPool
                  ? 'border-slate-200 bg-slate-50 text-slate-400 hover:border-amber-400'
                  : 'border-slate-200 bg-brand-bg/50 text-brand-navy font-bold hover:border-brand-navy/40'
              }`}
            >
              <span className="text-base block leading-none">{preset}</span>
              <span className="text-[10px] opacity-85 block mt-1">
                {exceedsPool ? 'Add Subject' : 'Questions'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Custom Question Count Input */}
      <div className="p-4 rounded-2xl bg-brand-bg border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-navy text-white flex items-center justify-center shrink-0">
            <Hash className="w-5 h-5" />
          </div>
          <div>
            <label
              htmlFor="custom-question-count"
              className="text-xs font-extrabold text-brand-navy block"
            >
              Custom Question Count
            </label>
            <p className="text-[11px] text-slate-500">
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
            className="w-28 px-3.5 py-2.5 rounded-xl bg-white border-2 border-slate-300 focus:border-brand-navy focus:outline-none text-sm font-extrabold text-brand-navy text-center"
          />
          <span className="text-xs font-bold text-slate-500">
            / {maxAvailableQuestions}
          </span>
        </div>
      </div>

      {/* Validation Status Feedback */}
      {validationError ? (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-brand-green/10 border border-brand-green/20 text-brand-navy text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0" />
          <span>
            Valid selection: <strong>{questionCount}</strong> question(s) allocated from{' '}
            <strong>Available Question Pool: {maxAvailableQuestions} Questions</strong>.
          </span>
        </div>
      )}
    </section>
  );
}