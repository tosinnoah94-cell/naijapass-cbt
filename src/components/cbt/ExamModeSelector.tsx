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
    <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-5">
      <div className="pb-4 border-b border-slate-100">
        <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
          Step 5 • Examination Mode
        </span>
        <h2 className="text-xl font-extrabold text-brand-navy mt-0.5">
          Choose Your Study Mode
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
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
              className={`p-5 rounded-2xl border-2 text-left transition-all flex flex-col justify-between space-y-4 ${
                isSelected
                  ? 'border-brand-green bg-brand-green/5 shadow-sm'
                  : 'border-slate-200 bg-brand-bg/30 hover:border-brand-navy/40'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                      isSelected
                        ? 'bg-brand-green text-white'
                        : 'bg-brand-navy text-white'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-extrabold ${
                      isSelected
                        ? 'bg-brand-green text-white'
                        : 'bg-brand-navy/10 text-brand-navy'
                    }`}
                  >
                    {m.badge}
                  </span>
                </div>

                <div>
                  <h3 className="text-lg font-extrabold text-brand-navy">{m.title}</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {m.description}
                  </p>
                </div>
              </div>

              <ul className="pt-3 border-t border-slate-200/70 space-y-1.5">
                {m.highlights.map((item) => (
                  <li
                    key={item}
                    className="flex items-center gap-2 text-xs font-semibold text-slate-700"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-brand-green shrink-0" />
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