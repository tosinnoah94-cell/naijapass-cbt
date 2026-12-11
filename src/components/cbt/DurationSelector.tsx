import React, { useState, useEffect } from 'react';
import { Clock, Sparkles, AlertCircle } from 'lucide-react';
import { ExamMode } from '../../types';

interface DurationSelectorProps {
  durationMinutes: number;
  suggestedMinutes: number;
  mode: ExamMode;
  onChangeDuration: (minutes: number) => void;
  validationError: string | null;
}

const DURATION_PRESETS = [15, 30, 45, 60, 90];

export default function DurationSelector({
  durationMinutes,
  suggestedMinutes,
  mode,
  onChangeDuration,
  validationError,
}: DurationSelectorProps) {
  const [customDuration, setCustomDuration] = useState<string>(String(durationMinutes));

  useEffect(() => {
    setCustomDuration(String(durationMinutes));
  }, [durationMinutes]);

  const handleCustomChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setCustomDuration(raw);
    const parsed = Number(raw);
    if (!Number.isNaN(parsed)) {
      onChangeDuration(Math.floor(parsed));
    }
  };

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
            Step 4 • Time Allocation
          </span>
          <h2 className="text-xl font-extrabold text-brand-navy mt-0.5">
            Configure Examination Duration
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {mode === 'practice'
              ? 'Practice Mode is untimed, or you can set a reference target duration below.'
              : 'Select a countdown duration for your Timed Mock Examination.'}
          </p>
        </div>

        {/* Smart Recommended Duration Pill */}
        <button
          type="button"
          onClick={() => onChangeDuration(suggestedMinutes)}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-green/15 hover:bg-brand-green/25 text-brand-navy text-xs font-extrabold transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 text-brand-green" />
          <span>Suggested: {suggestedMinutes} Mins (Apply)</span>
        </button>
      </div>

      {/* Duration Presets */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
        {DURATION_PRESETS.map((mins) => {
          const isSelected = durationMinutes === mins;
          return (
            <button
              key={mins}
              type="button"
              onClick={() => onChangeDuration(mins)}
              className={`py-3 px-3 rounded-2xl border-2 text-center transition-all ${
                isSelected
                  ? 'border-brand-green bg-brand-green text-white font-extrabold shadow-2xs'
                  : 'border-slate-200 bg-brand-bg/50 text-brand-navy font-bold hover:border-brand-navy/40'
              }`}
            >
              <span className="text-base block leading-none">{mins}</span>
              <span className="text-[10px] opacity-85 block mt-1">Minutes</span>
            </button>
          );
        })}
      </div>

      {/* Custom Duration Input */}
      <div className="p-4 rounded-2xl bg-brand-bg border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-navy text-white flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <label
              htmlFor="custom-duration-input"
              className="text-xs font-extrabold text-brand-navy block"
            >
              Custom Duration (Minutes)
            </label>
            <p className="text-[11px] text-slate-500">
              Enter any duration between 1 and 240 minutes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            id="custom-duration-input"
            type="number"
            min={1}
            max={240}
            value={customDuration}
            onChange={handleCustomChange}
            className="w-28 px-3.5 py-2.5 rounded-xl bg-white border-2 border-slate-300 focus:border-brand-navy focus:outline-none text-sm font-extrabold text-brand-navy text-center"
          />
          <span className="text-xs font-bold text-slate-500">Mins</span>
        </div>
      </div>

      {validationError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}
    </section>
  );
}