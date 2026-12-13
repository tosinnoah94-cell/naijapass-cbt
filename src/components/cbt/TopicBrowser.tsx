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
    <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-5">
      {/* Header & Hierarchy Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-green">
            {isInteractive && <span>Step 3 •</span>}
            <span>{classLevel}</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span>{activeSubject || 'Select Subject'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span>Syllabus Topics</span>
          </div>
          <h2 className="text-xl font-extrabold text-brand-navy mt-0.5">
            {isInteractive
              ? `Choose Whole Subject or Specific ${classLevel} Topics`
              : `${classLevel} Curriculum Topic Browser`}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isInteractive
              ? `By default you are tested across the entire ${classLevel} syllabus. Click any topic below to focus your CBT on specific topics.`
              : `Inspect the official ${classLevel} NAPPS/NERDC syllabus topics covered in your selected subject(s).`}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand-navy/10 text-brand-navy text-xs font-extrabold">
            <ListChecks className="w-4 h-4 text-brand-green" />
            {hasAnyCustomFilter
              ? `${totalSelectedTopics} Focused Topic${totalSelectedTopics === 1 ? '' : 's'}`
              : `${totalSelectedTopics} Syllabus Topics`}
          </span>

          {isInteractive && hasAnyCustomFilter && onClearAllTopicFilters && (
            <button
              type="button"
              onClick={onClearAllTopicFilters}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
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
                      ? 'bg-brand-navy text-white border-brand-navy shadow-2xs'
                      : 'bg-brand-bg text-slate-700 border-slate-200 hover:border-brand-navy/40'
                  }`}
                >
                  <span>{subjectId}</span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                      pickedCount > 0
                        ? 'bg-brand-green text-white'
                        : isCurrent
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-brand-navy border border-slate-200'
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
              <div className="p-3.5 rounded-2xl bg-brand-bg border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="px-2.5 py-1 rounded-lg bg-brand-navy text-white text-xs font-extrabold shrink-0">
                    {activeSyllabus.code}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-brand-navy truncate">
                      {classLevel} • {activeSubject}
                    </h3>
                    <p className="text-[11px] text-slate-500 line-clamp-1">
                      {activeSyllabus.description}
                    </p>
                  </div>
                </div>

                {isInteractive && onSelectAllTopicsForSubject ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectAllTopicsForSubject(activeSubject)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors border ${
                        isWholeSubjectMode
                          ? 'bg-brand-green text-white border-brand-green shadow-2xs'
                          : 'bg-white text-brand-navy border-slate-200 hover:border-brand-green'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Whole Subject (All {activeSyllabus.topics.length})
                    </button>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-brand-green/15 text-brand-navy text-xs font-extrabold shrink-0">
                    <Layers className="w-3.5 h-3.5 text-brand-green" />
                    {activeSyllabus.topics.length} Syllabus Topics
                  </span>
                )}
              </div>

              {/* Topic Search Filter */}
              {activeSyllabus.topics.length > 6 && (
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={topicSearch}
                    onChange={(e) => setTopicSearch(e.target.value)}
                    placeholder={`Filter ${classLevel} ${activeSubject} syllabus topics...`}
                    className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-brand-bg border border-slate-200 text-xs font-semibold text-brand-navy focus:outline-none focus:border-brand-navy"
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
                        className={`p-3 rounded-xl border-2 text-left transition-all flex items-start justify-between gap-2.5 ${
                          isExplicitlySelected
                            ? 'border-brand-green bg-brand-green/10 shadow-2xs'
                            : isWholeSubjectMode
                            ? 'border-slate-200/80 bg-brand-bg/50 hover:border-brand-green/60 hover:bg-brand-green/5'
                            : 'border-slate-200/70 bg-white opacity-75 hover:opacity-100 hover:border-brand-navy/40'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-lg font-mono text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5 ${
                              isExplicitlySelected
                                ? 'bg-brand-green text-white'
                                : 'bg-brand-navy text-white'
                            }`}
                          >
                            {unitIndex + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 leading-snug">
                              {topic}
                            </p>
                            <span
                              className={`text-[10px] font-semibold ${
                                isExplicitlySelected
                                  ? 'text-brand-green'
                                  : isWholeSubjectMode
                                  ? 'text-slate-500'
                                  : 'text-slate-400'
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
                          <CheckSquare className="w-4 h-4 text-brand-green shrink-0 mt-0.5" />
                        ) : isIncluded ? (
                          <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                        )}
                      </button>
                    );
                  }

                  return (
                    <div
                      key={`${classLevel}-${activeSubject}-topic-${unitIndex}`}
                      className="p-3 rounded-xl bg-brand-bg/50 border border-slate-200/80 flex items-start gap-2.5"
                    >
                      <span className="w-6 h-6 rounded-lg bg-brand-navy text-white font-mono text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                        {unitIndex + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 leading-snug">
                          {topic}
                        </p>
                        <span className="text-[10px] font-semibold text-brand-green">
                          {classLevel} • {activeSyllabus.code} Unit {unitIndex + 1}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {filteredTopics.length === 0 && (
                  <div className="sm:col-span-2 p-5 rounded-xl bg-brand-bg text-center text-xs font-bold text-slate-500">
                    No {classLevel} {activeSubject} topics match "{topicSearch}".
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="p-6 rounded-2xl bg-brand-bg text-center text-xs font-bold text-slate-500 flex items-center justify-center gap-2">
          <BookOpen className="w-4 h-4 text-brand-navy" />
          <span>
            Select at least one subject above to browse its {classLevel} syllabus topics.
          </span>
        </div>
      )}
    </section>
  );
}