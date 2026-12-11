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
    <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
            Step 1 • Academic Class Level
          </span>
          <h2 className="text-xl font-extrabold text-brand-navy mt-0.5">
            Select Your Class Level (JSS 1 – SS 3)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Subjects and syllabus topics automatically adapt to your selected class level.
          </p>
        </div>

        <span className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand-navy text-white text-xs font-extrabold">
          <GraduationCap className="w-4 h-4 text-brand-green" />
          Active Class: {selectedClassLevel}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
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
              className={`p-4 rounded-2xl border-2 text-left transition-all flex flex-col justify-between space-y-3 ${
                isSelected
                  ? 'border-brand-green bg-brand-green/10 shadow-2xs'
                  : 'border-slate-200 bg-brand-bg/40 hover:border-brand-navy/40'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span
                    className={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold uppercase ${
                      item.id.startsWith('JSS')
                        ? 'bg-brand-navy text-white'
                        : 'bg-brand-green text-white'
                    }`}
                  >
                    {item.id.startsWith('JSS') ? 'Junior' : 'Senior'}
                  </span>
                  {isSelected && (
                    <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0" />
                  )}
                </div>

                <h3 className="text-lg font-extrabold text-brand-navy">
                  {item.label}
                </h3>
              </div>

              <div className="pt-2 border-t border-slate-200/70 space-y-0.5 text-[11px] font-bold text-slate-600">
                <p className="flex items-center gap-1 text-brand-navy">
                  <BookOpen className="w-3 h-3 text-brand-green shrink-0" />
                  <span>{subjectCount} Subjects</span>
                </p>
                <p className="text-[10px] text-slate-500">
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