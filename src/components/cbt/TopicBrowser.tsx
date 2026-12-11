import React, { useState, useEffect } from 'react';
import { BookOpen, ChevronRight, ListChecks, Layers } from 'lucide-react';
import { ClassLevelId, CBTSubjectId } from '../../types';
import { NAPPS_CURRICULUM_SYLLABUS } from '../../data/curriculumData';

interface TopicBrowserProps {
  classLevel: ClassLevelId;
  selectedSubjects: CBTSubjectId[];
}

export default function TopicBrowser({
  classLevel,
  selectedSubjects,
}: TopicBrowserProps) {
  const classCatalog = NAPPS_CURRICULUM_SYLLABUS[classLevel] || {};
  const availableSubjects =
    selectedSubjects.length > 0
      ? selectedSubjects.filter((s) => Boolean(classCatalog[s]))
      : Object.keys(classCatalog);

  const [activeSubject, setActiveSubject] = useState<CBTSubjectId>(
    availableSubjects[0] || ''
  );

  useEffect(() => {
    if (!availableSubjects.includes(activeSubject)) {
      setActiveSubject(availableSubjects[0] || '');
    }
  }, [classLevel, availableSubjects, activeSubject]);

  const activeSyllabus = activeSubject ? classCatalog[activeSubject] : undefined;
  const totalSelectedTopics = availableSubjects.reduce(
    (sum, sub) => sum + (classCatalog[sub]?.topics.length || 0),
    0
  );

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-5">
      {/* Header & Hierarchy Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-green">
            <span>{classLevel}</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span>{activeSubject || 'Select Subject'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span>Topics</span>
          </div>
          <h2 className="text-xl font-extrabold text-brand-navy mt-0.5">
            Curriculum Topic Browser
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Inspect the official {classLevel} syllabus topics covered in your selected subject(s).
          </p>
        </div>

        <span className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand-navy/10 text-brand-navy text-xs font-extrabold">
          <ListChecks className="w-4 h-4 text-brand-green" />
          {totalSelectedTopics} Total Topics in Selection
        </span>
      </div>

      {/* Subject Switcher Tabs with Topic Counts */}
      {availableSubjects.length > 0 ? (
        <>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {availableSubjects.map((subjectId) => {
              const subjectData = classCatalog[subjectId];
              const topicCount = subjectData?.topics.length || 0;
              const isCurrent = subjectId === activeSubject;

              return (
                <button
                  key={`${classLevel}-${subjectId}`}
                  type="button"
                  onClick={() => setActiveSubject(subjectId)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 transition-all flex items-center gap-2 border ${
                    isCurrent
                      ? 'bg-brand-navy text-white border-brand-navy shadow-2xs'
                      : 'bg-brand-bg text-slate-700 border-slate-200 hover:border-brand-navy/40'
                  }`}
                >
                  <span>{subjectId}</span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                      isCurrent
                        ? 'bg-brand-green text-white'
                        : 'bg-white text-brand-navy border border-slate-200'
                    }`}
                  >
                    {topicCount} Topics
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Subject Topic List */}
          {activeSyllabus && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-brand-bg border border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="px-2.5 py-1 rounded-lg bg-brand-navy text-white text-xs font-extrabold">
                    {activeSyllabus.code}
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-brand-navy">
                      {classLevel} • {activeSubject}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {activeSyllabus.description}
                    </p>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-brand-green/15 text-brand-navy text-xs font-extrabold">
                  <Layers className="w-3.5 h-3.5 text-brand-green" />
                  {activeSyllabus.topics.length} Syllabus Topics
                </span>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                {activeSyllabus.topics.map((topic, index) => (
                  <div
                    key={`${activeSubject}-topic-${index}`}
                    className="p-3 rounded-xl bg-brand-bg/50 border border-slate-200/80 flex items-start gap-2.5"
                  >
                    <span className="w-6 h-6 rounded-lg bg-brand-navy text-white font-mono text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 leading-snug">
                        {topic}
                      </p>
                      <span className="text-[10px] font-semibold text-brand-green">
                        {classLevel} • {activeSyllabus.code} Unit {index + 1}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="p-6 rounded-2xl bg-brand-bg text-center text-xs font-bold text-slate-500 flex items-center justify-center gap-2">
          <BookOpen className="w-4 h-4 text-brand-navy" />
          <span>Select at least one subject above to browse its {classLevel} syllabus topics.</span>
        </div>
      )}
    </section>
  );
}