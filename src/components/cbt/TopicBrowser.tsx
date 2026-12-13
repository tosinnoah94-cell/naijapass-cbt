import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  ChevronRight,
  ListChecks,
  Layers,
  CheckSquare,
  Square,
  Search,
  RotateCcw,
} from 'lucide-react';
import { ClassLevelId, CBTSubjectId } from '../../types';
import { NAPPS_CURRICULUM_SYLLABUS } from '../../data/curriculumData';

interface TopicBrowserProps {
  classLevel: ClassLevelId;
  selectedSubjects: CBTSubjectId[];
  selectedTopics?: Record<CBTSubjectId, string[]>;
  onToggleTopic?: (subjectId: CBTSubjectId, topic: string) => void;
  onSelectAllTopicsForSubject?: (subjectId: CBTSubjectId) => void;
  onClearAllTopicFilters?: () => void;
}

export default function TopicBrowser({
  classLevel,
  selectedSubjects,
  selectedTopics = {},
  onToggleTopic,
  onSelectAllTopicsForSubject,
  onClearAllTopicFilters,
}: TopicBrowserProps) {
  const isInteractive = Boolean(onToggleTopic);
  const classCatalog = NAPPS_CURRICULUM_SYLLABUS[classLevel] || {};
  const availableSubjects = useMemo(
    () =>
      selectedSubjects.length > 0
        ? selectedSubjects.filter((s) => Boolean(classCatalog[s]))
        : Object.keys(classCatalog),
    [selectedSubjects, classCatalog]
  );

  const [activeSubject, setActiveSubject] = useState<CBTSubjectId>(
    availableSubjects[0] || ''
  );
  const [topicSearch, setTopicSearch] = useState<string>('');

  useEffect(() => {
    if (!availableSubjects.includes(activeSubject)) {
      setActiveSubject(availableSubjects[0] || '');
      setTopicSearch('');
    }
  }, [classLevel, availableSubjects, activeSubject]);

  useEffect(() => {
    setTopicSearch('');
  }, [classLevel, activeSubject]);

  const activeSyllabus = activeSubject ? classCatalog[activeSubject] : undefined;
  const activeSubjectSelectedTopics = activeSubject
    ? selectedTopics[activeSubject] || []
    : [];
  const isWholeSubjectMode = activeSubjectSelectedTopics.length === 0;

  const filteredTopics = useMemo(() => {
    if (!activeSyllabus) return [];
    const query = topicSearch.trim().toLowerCase();
    if (!query) return activeSyllabus.topics;
    return activeSyllabus.topics.filter((t) => t.toLowerCase().includes(query));
  }, [activeSyllabus, topicSearch]);

  const totalSelectedTopics = availableSubjects.reduce((sum, sub) => {
    const custom = selectedTopics[sub];
    if (custom && custom.length > 0) return sum + custom.length;
    return sum + (classCatalog[sub]?.topics.length || 0);
  }, 0);

  const hasAnyCustomFilter = availableSubjects.some(
    (sub) => (selectedTopics[sub]?.length || 0) > 0
  );

  return (
    <section className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-5">
      {/* Header & Hierarchy Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-white/10">
        <div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            {isInteractive && <span>Step 3 •</span>}
            <span>{classLevel}</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span>{activeSubject || 'Select Subject'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span>Syllabus Topics</span>
          </div>
          <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white mt-0.5">
            {isInteractive
              ? `Choose Whole Subject or Specific ${classLevel} Topics`
              : `${classLevel} Curriculum Topic Browser`}
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            {isInteractive
              ? `By default you are tested across the entire ${classLevel} syllabus. Click any topic below to focus your CBT on specific topics.`
              : `Inspect the official ${classLevel} NAPPS/NERDC syllabus topics covered in your selected subject(s).`}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/12 text-zinc-800 dark:text-zinc-200 text-xs font-extrabold tabular-nums">
            <ListChecks className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            {hasAnyCustomFilter
              ? `${totalSelectedTopics} Focused Topic${totalSelectedTopics === 1 ? '' : 's'}`
              : `${totalSelectedTopics} Syllabus Topics`}
          </span>

          {isInteractive && hasAnyCustomFilter && onClearAllTopicFilters && (
            <button
              type="button"
              onClick={onClearAllTopicFilters}
              className="liquid-btn-ghost inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              All Topics
            </button>
          )}
        </div>
      </div>

      {/* Subject Switcher Tabs with Topic Counts */}
      {availableSubjects.length > 0 ? (
        <>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {availableSubjects.map((subjectId) => {
              const subjectData = classCatalog[subjectId];
              const topicCount = subjectData?.topics.length || 0;
              const pickedCount = selectedTopics[subjectId]?.length || 0;
              const isCurrent = subjectId === activeSubject;

              return (
                <button
                  key={`${classLevel}-${subjectId}`}
                  type="button"
                  onClick={() => setActiveSubject(subjectId)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 transition-all flex items-center gap-2 border ${
                    isCurrent
                      ? 'bg-emerald-50 dark:bg-emerald-500/[0.16] text-emerald-800 dark:text-emerald-300 border-emerald-500/50'
                      : 'bg-zinc-50 dark:bg-white/[0.04] text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-white/10 hover:border-zinc-400 dark:hover:border-white/25 hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
                  }`}
                >
                  <span>{subjectId}</span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-extrabold tabular-nums ${
                      pickedCount > 0
                        ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C]'
                        : isCurrent
                        ? 'bg-emerald-100 dark:bg-emerald-500/25 text-emerald-800 dark:text-emerald-200'
                        : 'bg-zinc-200/80 dark:bg-white/[0.07] text-zinc-700 dark:text-zinc-300 border border-zinc-300/70 dark:border-white/10'
                    }`}
                  >
                    {pickedCount > 0
                      ? `${pickedCount}/${topicCount} Selected`
                      : `All ${topicCount}`}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Subject Topic List */}
          {activeSyllabus && (
            <div className="space-y-3.5">
              <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="px-2.5 py-1 rounded-lg bg-zinc-200/80 dark:bg-white/10 border border-zinc-300 dark:border-white/15 text-zinc-800 dark:text-zinc-200 text-xs font-mono font-extrabold shrink-0">
                    {activeSyllabus.code}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-zinc-950 dark:text-white truncate">
                      {classLevel} • {activeSubject}
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1">
                      {activeSyllabus.description}
                    </p>
                  </div>
                </div>

                {isInteractive && onSelectAllTopicsForSubject ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectAllTopicsForSubject(activeSubject)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all border ${
                        isWholeSubjectMode
                          ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] border-emerald-500 shadow-glow-emerald'
                          : 'bg-white dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-200 border-zinc-300 dark:border-white/15 hover:border-emerald-500/60'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Whole Subject (All {activeSyllabus.topics.length})
                    </button>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 text-xs font-extrabold shrink-0">
                    <Layers className="w-3.5 h-3.5" />
                    {activeSyllabus.topics.length} Syllabus Topics
                  </span>
                )}
              </div>

              {/* Topic Search Filter */}
              {activeSyllabus.topics.length > 6 && (
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={topicSearch}
                    onChange={(e) => setTopicSearch(e.target.value)}
                    placeholder={`Filter ${classLevel} ${activeSubject} syllabus topics...`}
                    className="liquid-input w-full pl-9 pr-3.5 py-2 rounded-xl text-xs font-semibold"
                  />
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                {filteredTopics.map((topic) => {
                  const unitIndex = activeSyllabus.topics.indexOf(topic);
                  const isExplicitlySelected =
                    activeSubjectSelectedTopics.includes(topic);
                  const isIncluded = isWholeSubjectMode || isExplicitlySelected;

                  if (isInteractive && onToggleTopic) {
                    return (
                      <button
                        key={`${classLevel}-${activeSubject}-topic-${unitIndex}`}
                        type="button"
                        onClick={() => onToggleTopic(activeSubject, topic)}
                        aria-pressed={isExplicitlySelected}
                        className={`p-3 rounded-xl border text-left transition-all flex items-start justify-between gap-2.5 ${
                          isExplicitlySelected
                            ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-500/[0.14] shadow-glow-emerald'
                            : isWholeSubjectMode
                            ? 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.04] hover:border-emerald-500/50 hover:bg-emerald-50/50 dark:hover:bg-emerald-500/10'
                            : 'border-zinc-200/70 dark:border-white/8 bg-zinc-50/50 dark:bg-white/[0.02] opacity-75 hover:opacity-100 hover:border-zinc-400 dark:hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-lg font-mono text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5 border ${
                              isExplicitlySelected
                                ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] border-emerald-500'
                                : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-700 dark:text-zinc-200 border-zinc-300 dark:border-white/15'
                            }`}
                          >
                            {unitIndex + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 leading-snug">
                              {topic}
                            </p>
                            <span
                              className={`text-[10px] font-semibold ${
                                isExplicitlySelected
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : isWholeSubjectMode
                                  ? 'text-zinc-500 dark:text-zinc-400'
                                  : 'text-zinc-400 dark:text-zinc-500'
                              }`}
                            >
                              {isExplicitlySelected
                                ? `Focused • ${classLevel} Unit ${unitIndex + 1}`
                                : isWholeSubjectMode
                                ? `Included in Whole Subject • Unit ${unitIndex + 1}`
                                : `Click to add • Unit ${unitIndex + 1}`}
                            </span>
                          </div>
                        </div>

                        {isExplicitlySelected ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        ) : isIncluded ? (
                          <Square className="w-4 h-4 text-zinc-400 dark:text-zinc-500 shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-zinc-300 dark:text-zinc-600 shrink-0 mt-0.5" />
                        )}
                      </button>
                    );
                  }

                  return (
                    <div
                      key={`${classLevel}-${activeSubject}-topic-${unitIndex}`}
                      className="p-3 rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 flex items-start gap-2.5"
                    >
                      <span className="w-6 h-6 rounded-lg bg-zinc-200/80 dark:bg-white/10 border border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-200 font-mono text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                        {unitIndex + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 leading-snug">
                          {topic}
                        </p>
                        <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                          {classLevel} • {activeSyllabus.code} Unit {unitIndex + 1}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {filteredTopics.length === 0 && (
                  <div className="sm:col-span-2 p-5 rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-center text-xs font-bold text-zinc-500 dark:text-zinc-400">
                    No {classLevel} {activeSubject} topics match "{topicSearch}".
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="p-6 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-center text-xs font-bold text-zinc-500 dark:text-zinc-400 flex items-center justify-center gap-2">
          <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span>
            Select at least one subject above to browse its {classLevel} syllabus topics.
          </span>
        </div>
      )}
    </section>
  );
}