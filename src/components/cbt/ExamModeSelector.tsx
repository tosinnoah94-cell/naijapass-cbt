import React from 'react';
import { BookOpenCheck, Timer, CheckCircle2 } from 'lucide-react';
import { ExamMode } from '../../types';

interface ExamModeSelectorProps {
  selectedMode: ExamMode;
  onSelectMode: (mode: ExamMode) => void;
}

export default function ExamModeSelector({
  selectedMode,
  onSelectMode,
}: ExamModeSelectorProps) {
  const modes: {
    id: ExamMode;
    title: string;
    badge: string;
    description: string;
    highlights: string[];
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'practice',
      title: 'Practice Mode',
      badge: 'Self-Paced Learning',
      description:
        'Practise at your own pace with immediate step-by-step explanations shown right after you answer each question.',
      highlights: [
        'Instant answer verification & explanation',
        'No countdown pressure — study at your own pace',
        'Ideal for mastering new or difficult topics',
      ],
      icon: BookOpenCheck,
    },
    {
      id: 'timed_mock',
      title: 'Timed Mock Examination',
      badge: 'Real CBT Simulation',
      description:
        'Simulate examination hall conditions with a live countdown timer, question palette, and post-submission scoring.',
      highlights: [
        'Live countdown timer with auto-submit',
        'Question navigation palette & Mark for Review',
        'Full score breakdown & corrections after submission',
      ],
      icon: Timer,
    },
  ];

  return (
    <section className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-5">
      <div className="pb-4 border-b border-zinc-200 dark:border-white/10">
        <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
          Step 5 • Examination Mode
        </span>
        <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white mt-0.5">
          Choose Your Study Mode
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
          Switch between self-paced topic mastery or a strict timed CBT simulation.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {modes.map((m) => {
          const Icon = m.icon;
          const isSelected = selectedMode === m.id;

          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMode(m.id)}
              aria-pressed={isSelected}
              className={`p-5 rounded-2xl border text-left transition-all flex flex-col justify-between space-y-4 ${
                isSelected
                  ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-500/[0.14] shadow-glow-emerald'
                  : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] hover:border-zinc-400 dark:hover:border-white/25 hover:bg-zinc-100/70 dark:hover:bg-white/[0.07]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center border ${
                      isSelected
                        ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] border-emerald-500 shadow-glow-emerald'
                        : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-700 dark:text-zinc-200 border-zinc-300 dark:border-white/15'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-extrabold border ${
                      isSelected
                        ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40'
                        : 'bg-white dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-white/12'
                    }`}
                  >
                    {m.badge}
                  </span>
                </div>

                <div>
                  <h3 className="text-lg font-extrabold text-zinc-950 dark:text-white">{m.title}</h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1 leading-relaxed">
                    {m.description}
                  </p>
                </div>
              </div>

              <ul className="pt-3 border-t border-zinc-200 dark:border-white/10 space-y-1.5">
                {m.highlights.map((item) => (
                  <li
                    key={item}
                    className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>
    </section>
  );
}