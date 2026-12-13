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
    <section className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-white/10">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            Step 6 • Time Allocation
          </span>
          <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white mt-0.5">
            Configure Examination Duration
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            {mode === 'practice'
              ? 'Practice Mode is untimed, or you can set a reference target duration below.'
              : 'Select a countdown duration for your Timed Mock Examination.'}
          </p>
        </div>

        {/* Smart Recommended Duration Pill */}
        <button
          type="button"
          onClick={() => onChangeDuration(suggestedMinutes)}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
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
              className={`py-3 px-3 rounded-2xl border text-center transition-all tabular-nums ${
                isSelected
                  ? 'border-emerald-600 dark:border-emerald-400 bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] font-extrabold shadow-glow-emerald'
                  : 'border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-white/[0.04] text-zinc-800 dark:text-zinc-100 font-bold hover:border-zinc-400 dark:hover:border-white/30 hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
              }`}
            >
              <span className="text-base font-mono block leading-none">{mins}</span>
              <span className="text-[10px] opacity-85 block mt-1">Minutes</span>
            </button>
          );
        })}
      </div>

      {/* Custom Duration Input */}
      <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <label
              htmlFor="custom-duration-input"
              className="text-xs font-extrabold text-zinc-950 dark:text-zinc-100 block"
            >
              Custom Duration (Minutes)
            </label>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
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
            className="liquid-input w-28 px-3.5 py-2.5 rounded-xl text-sm font-mono font-extrabold text-center tabular-nums"
          />
          <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">Mins</span>
        </div>
      </div>

      {validationError && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-300 dark:border-red-500/35 text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}
    </section>
  );
}