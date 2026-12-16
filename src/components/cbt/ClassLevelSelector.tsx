import React from 'react';
import { GraduationCap, CheckCircle2, BookOpen } from 'lucide-react';
import { ClassLevelId } from '../../types';
import {
  CLASS_LEVEL_METADATA,
  NAPPS_CURRICULUM_SYLLABUS,
} from '../../data/curriculumData';

interface ClassLevelSelectorProps {
  selectedClassLevel: ClassLevelId;
  onSelectClassLevel: (classLevel: ClassLevelId) => void;
}

export default function ClassLevelSelector({
  selectedClassLevel,
  onSelectClassLevel,
}: ClassLevelSelectorProps) {
  return (
    <section className="liquid-glass rounded-3xl p-4 sm:p-7 space-y-5 min-w-0 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-zinc-200 dark:border-white/10">
        <div className="min-w-0">
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            Step 1 • Academic Class Level
          </span>
          <h2 className="text-lg sm:text-xl font-extrabold text-zinc-950 dark:text-white mt-0.5 leading-snug">
            Select Your Class Level (JSS 1 – SS 3)
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Subjects and syllabus topics automatically adapt to your selected class level.
          </p>
        </div>

        <span className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold shrink-0">
          <GraduationCap className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Active Class: {selectedClassLevel}</span>
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-4 w-full min-w-0">
        {CLASS_LEVEL_METADATA.map((item) => {
          const isSelected = item.id === selectedClassLevel;
          const subjectMap = NAPPS_CURRICULUM_SYLLABUS[item.id] || {};
          const subjectCount = Object.keys(subjectMap).length;
          const topicCount = Object.values(subjectMap).reduce(
            (sum, s) => sum + s.topics.length,
            0
          );

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectClassLevel(item.id)}
              aria-pressed={isSelected}
              className={`min-w-0 w-full p-3 sm:p-4 rounded-2xl border text-left transition-all active:scale-[0.98] flex flex-col justify-between space-y-2.5 sm:space-y-3 ${
                isSelected
                  ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-500/[0.14] shadow-glow-emerald'
                  : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] hover:border-zinc-400 dark:hover:border-white/25 hover:bg-zinc-100/70 dark:hover:bg-white/[0.07]'
              }`}
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase border truncate ${
                      item.id.startsWith('JSS')
                        ? 'bg-zinc-200/80 dark:bg-white/10 text-zinc-700 dark:text-zinc-200 border-zinc-300 dark:border-white/15'
                        : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/35'
                    }`}
                  >
                    {item.id.startsWith('JSS') ? 'Junior' : 'Senior'}
                  </span>
                  {isSelected && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                </div>

                <h3 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white leading-tight break-words">
                  {item.label}
                </h3>
              </div>

              <div className="pt-2 border-t border-zinc-200 dark:border-white/10 space-y-0.5 text-[11px] font-bold text-zinc-600 dark:text-zinc-300 tabular-nums min-w-0">
                <p className="flex items-center gap-1 text-zinc-800 dark:text-zinc-200 min-w-0">
                  <BookOpen className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">{subjectCount} Subjects</span>
                </p>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-tight break-words">
                  {topicCount} Syllabus Topics
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}