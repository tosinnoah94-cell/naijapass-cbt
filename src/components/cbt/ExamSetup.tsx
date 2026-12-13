import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Play,
  BookOpen,
  Hash,
  Timer,
  Layers,
  ShieldAlert,
  CheckCircle2,
  GraduationCap,
  ListChecks,
} from 'lucide-react';
import {
  CBTSubjectConfig,
  CBTSubjectId,
  ClassLevelId,
  ExamConfiguration,
  ExamMode,
} from '../../types';
import { NAPPS_CURRICULUM_SYLLABUS } from '../../data/curriculumData';
import {
  getAvailablePoolCount,
  getSubjectsForClass,
} from '../../data/cbtQuestions';
import ClassLevelSelector from './ClassLevelSelector';
import SubjectSelector from './SubjectSelector';
import TopicBrowser from './TopicBrowser';
import QuestionCountSelector from './QuestionCountSelector';
import ExamModeSelector from './ExamModeSelector';
import DurationSelector from './DurationSelector';

interface ExamSetupProps {
  subjects: CBTSubjectConfig[];
  config: ExamConfiguration;
  onUpdateConfig: (updated: ExamConfiguration) => void;
  onStartExam: () => void;
}

export function calculateSuggestedDuration(questionCount: number): number {
  const rawMinutes = Math.ceil((questionCount * 0.75) / 5) * 5;
  return Math.max(15, Math.min(240, rawMinutes));
}

export default function ExamSetup({
  subjects,
  config,
  onUpdateConfig,
  onStartExam,
}: ExamSetupProps) {
  const activeSelectedTopics = config.selectedTopics || {};

  const maxAvailableQuestions = useMemo(
    () =>
      getAvailablePoolCount(
        config.classLevel,
        config.selectedSubjects,
        config.selectedTopics
      ),
    [config.classLevel, config.selectedSubjects, config.selectedTopics]
  );

  const focusedTopicsSummary = useMemo(() => {
    const entries: { subject: CBTSubjectId; topics: string[] }[] = [];
    config.selectedSubjects.forEach((subject) => {
      const picked = activeSelectedTopics[subject];
      if (picked && picked.length > 0) {
        entries.push({ subject, topics: picked });
      }
    });
    return entries;
  }, [config.selectedSubjects, activeSelectedTopics]);

  const totalFocusedTopicCount = useMemo(
    () =>
      focusedTopicsSummary.reduce((sum, entry) => sum + entry.topics.length, 0),
    [focusedTopicsSummary]
  );

  const suggestedMinutes = useMemo(
    () => calculateSuggestedDuration(config.questionCount),
    [config.questionCount]
  );

  // Input Validations
  const subjectError =
    config.selectedSubjects.length === 0
      ? 'Please select at least one subject to continue.'
      : null;

  const questionError =
    config.selectedSubjects.length === 0
      ? 'Select at least one subject first.'
      : config.questionCount <= 0
      ? 'Question count must be a positive number (at least 1).'
      : config.questionCount > maxAvailableQuestions
      ? `Requested ${config.questionCount} questions exceeds the Available Question Pool (${maxAvailableQuestions} Questions). Select additional topics/subjects or reduce the count.`
      : null;

  const durationError =
    config.durationMinutes <= 0 || config.durationMinutes > 240
      ? 'Duration must be a positive number between 1 and 240 minutes.'
      : null;

  const isConfigValid = !subjectError && !questionError && !durationError;

  // Handle Class Level Switch (Dynamically loads subjects & topics for the newly selected class)
  const handleSelectClassLevel = (nextClassLevel: ClassLevelId) => {
    const nextClassSubjects = getSubjectsForClass(nextClassLevel);
    const validNextIds = new Set(nextClassSubjects.map((s) => s.id));

    // Preserve any currently selected subjects that also exist in the new class (e.g. Mathematics)
    const preserved = config.selectedSubjects.filter((id) =>
      validNextIds.has(id)
    );

    const defaultFirstSubject =
      nextClassSubjects[0]?.id ||
      (nextClassLevel.startsWith('JSS') ? 'English Studies' : 'Use of English');

    const nextSelectedSubjects =
      preserved.length > 0 ? preserved : [defaultFirstSubject];

    const nextPool = getAvailablePoolCount(nextClassLevel, nextSelectedSubjects);
    const nextCount = Math.min(config.questionCount, Math.max(10, nextPool));

    onUpdateConfig({
      ...config,
      classLevel: nextClassLevel,
      selectedSubjects: nextSelectedSubjects,
      selectedTopics: {},
      questionCount: nextCount,
      durationMinutes: calculateSuggestedDuration(nextCount),
    });
  };

  const handleToggleSubject = (subjectId: CBTSubjectId) => {
    const exists = config.selectedSubjects.includes(subjectId);
    const nextSubjects = exists
      ? config.selectedSubjects.filter((id) => id !== subjectId)
      : [...config.selectedSubjects, subjectId];

    // Prune topic filters for removed subjects
    const nextSelectedTopics: Record<CBTSubjectId, string[]> = {};
    nextSubjects.forEach((sub) => {
      if (activeSelectedTopics[sub] && activeSelectedTopics[sub].length > 0) {
        nextSelectedTopics[sub] = activeSelectedTopics[sub];
      }
    });

    const nextPoolCount = getAvailablePoolCount(
      config.classLevel,
      nextSubjects,
      nextSelectedTopics
    );

    const nextQuestionCount =
      nextPoolCount > 0 && config.questionCount > nextPoolCount
        ? nextPoolCount
        : config.questionCount;

    onUpdateConfig({
      ...config,
      selectedSubjects: nextSubjects,
      selectedTopics: nextSelectedTopics,
      questionCount: nextQuestionCount,
      durationMinutes: calculateSuggestedDuration(nextQuestionCount),
    });
  };

  const handleSelectAllSubjects = () => {
    onUpdateConfig({
      ...config,
      selectedSubjects: subjects.map((s) => s.id),
      selectedTopics: {},
    });
  };

  const handleResetSubjects = () => {
    const defaultSub =
      subjects[0]?.id ||
      (config.classLevel.startsWith('JSS')
        ? 'English Studies'
        : 'Use of English');
    onUpdateConfig({
      ...config,
      selectedSubjects: [defaultSub],
      selectedTopics: {},
      questionCount: 20,
      durationMinutes: 15,
    });
  };

  const handleToggleTopic = (subjectId: CBTSubjectId, topic: string) => {
    const allTopicsForSubject =
      NAPPS_CURRICULUM_SYLLABUS[config.classLevel]?.[subjectId]?.topics || [];
    const currentForSubject = activeSelectedTopics[subjectId] || [];

    let nextForSubject: string[];
    if (currentForSubject.length === 0) {
      // Narrow from "Whole Subject" down to this specific topic
      nextForSubject = [topic];
    } else if (currentForSubject.includes(topic)) {
      nextForSubject = currentForSubject.filter((t) => t !== topic);
    } else {
      nextForSubject = [...currentForSubject, topic];
    }

    const nextSelectedTopics: Record<CBTSubjectId, string[]> = {
      ...activeSelectedTopics,
    };

    // If none left or all topics selected, collapse cleanly back to Whole Subject
    if (
      nextForSubject.length === 0 ||
      (allTopicsForSubject.length > 0 &&
        nextForSubject.length >= allTopicsForSubject.length)
    ) {
      delete nextSelectedTopics[subjectId];
    } else {
      nextSelectedTopics[subjectId] = nextForSubject;
    }

    const nextPool = getAvailablePoolCount(
      config.classLevel,
      config.selectedSubjects,
      nextSelectedTopics
    );
    const nextQuestionCount =
      nextPool > 0 && config.questionCount > nextPool
        ? nextPool
        : config.questionCount;

    onUpdateConfig({
      ...config,
      selectedTopics: nextSelectedTopics,
      questionCount: nextQuestionCount,
      durationMinutes: calculateSuggestedDuration(nextQuestionCount),
    });
  };

  const handleSelectAllTopicsForSubject = (subjectId: CBTSubjectId) => {
    if (!activeSelectedTopics[subjectId]) return;
    const nextSelectedTopics = { ...activeSelectedTopics };
    delete nextSelectedTopics[subjectId];

    onUpdateConfig({
      ...config,
      selectedTopics: nextSelectedTopics,
    });
  };

  const handleClearAllTopicFilters = () => {
    onUpdateConfig({
      ...config,
      selectedTopics: {},
    });
  };

  const handleChangeQuestionCount = (count: number) => {
    const suggested = calculateSuggestedDuration(count);
    onUpdateConfig({
      ...config,
      questionCount: count,
      durationMinutes: suggested,
    });
  };

  const handleChangeMode = (mode: ExamMode) => {
    onUpdateConfig({
      ...config,
      mode,
    });
  };

  const handleChangeDuration = (durationMinutes: number) => {
    onUpdateConfig({
      ...config,
      durationMinutes,
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-brand-navy bg-white border border-slate-200 hover:bg-slate-50 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Student Dashboard
        </Link>

        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-navy text-white text-xs font-extrabold">
          <span>
            {config.classLevel} • Available Question Pool: {maxAvailableQuestions}{' '}
            Questions
          </span>
        </div>
      </div>

      {/* Main Responsive Grid */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* Step 1: Class Level Selector (JSS1 - SS3) */}
          <ClassLevelSelector
            selectedClassLevel={config.classLevel}
            onSelectClassLevel={handleSelectClassLevel}
          />

          {/* Step 2: Dynamic Multi-Subject Selection */}
          <SubjectSelector
            classLevel={config.classLevel}
            subjects={subjects}
            selectedSubjects={config.selectedSubjects}
            onToggleSubject={handleToggleSubject}
            onSelectAll={handleSelectAllSubjects}
            onClearAll={handleResetSubjects}
          />

          {/* Step 3: Interactive Class-Level Syllabus Topic Scope */}
          <TopicBrowser
            classLevel={config.classLevel}
            selectedSubjects={config.selectedSubjects}
            selectedTopics={activeSelectedTopics}
            onToggleTopic={handleToggleTopic}
            onSelectAllTopicsForSubject={handleSelectAllTopicsForSubject}
            onClearAllTopicFilters={handleClearAllTopicFilters}
          />

          {/* Step 4: Configurable Question Count */}
          <QuestionCountSelector
            questionCount={config.questionCount}
            maxAvailableQuestions={maxAvailableQuestions}
            onChangeQuestionCount={handleChangeQuestionCount}
            validationError={questionError}
          />

          {/* Step 5: Examination Modes */}
          <ExamModeSelector
            selectedMode={config.mode}
            onSelectMode={handleChangeMode}
          />

          {/* Step 6: Duration Configuration */}
          <DurationSelector
            durationMinutes={config.durationMinutes}
            suggestedMinutes={suggestedMinutes}
            mode={config.mode}
            onChangeDuration={handleChangeDuration}
            validationError={durationError}
          />
        </div>

        {/* Sticky Configuration Summary Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 space-y-4">
          <div className="bg-brand-navy text-white rounded-3xl p-6 sm:p-7 shadow-lg space-y-6">
            <div className="pb-4 border-b border-white/15">
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-brand-green">
                Ready to Practise
              </span>
              <h2 className="text-xl font-extrabold mt-1">
                Configuration Summary
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Available Question Pool:{' '}
                <strong>{maxAvailableQuestions} Questions</strong>
              </p>
            </div>

            <div className="space-y-3.5 text-xs">
              {/* Class Level */}
              <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-300 font-bold">
                  <GraduationCap className="w-4 h-4 text-brand-green" />
                  Class Level
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-brand-green text-white font-extrabold">
                  {config.classLevel}
                </span>
              </div>

              {/* Selected Subjects */}
              <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-slate-300 font-bold">
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-brand-green" />
                    Selected Subject(s)
                  </span>
                  <span className="text-white font-extrabold">
                    {config.selectedSubjects.length}
                  </span>
                </div>
                {config.selectedSubjects.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-1 max-h-28 overflow-y-auto">
                    {config.selectedSubjects.map((sub) => (
                      <span
                        key={sub}
                        className="px-2.5 py-1 rounded-lg bg-white/15 text-white font-extrabold text-[11px]"
                      >
                        {sub}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-rose-300 font-bold">No subject selected</p>
                )}
              </div>

              {/* Syllabus Topic Scope */}
              <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-slate-300 font-bold">
                  <span className="flex items-center gap-1.5">
                    <ListChecks className="w-3.5 h-3.5 text-brand-green" />
                    Syllabus Scope
                  </span>
                  <span className="text-brand-green font-extrabold">
                    {totalFocusedTopicCount > 0
                      ? `${totalFocusedTopicCount} Focused Topic${
                          totalFocusedTopicCount === 1 ? '' : 's'
                        }`
                      : 'Whole Subject'}
                  </span>
                </div>

                {focusedTopicsSummary.length > 0 ? (
                  <div className="space-y-1.5 pt-1 max-h-28 overflow-y-auto">
                    {focusedTopicsSummary.map(({ subject, topics }) => (
                      <div key={subject} className="space-y-1">
                        {config.selectedSubjects.length > 1 && (
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                            {subject}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-1">
                          {topics.map((topic) => (
                            <span
                              key={`${subject}-${topic}`}
                              className="px-2 py-0.5 rounded-md bg-brand-green/25 text-emerald-100 font-semibold text-[10px] leading-snug"
                            >
                              {topic}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-300">
                    Testing across all official {config.classLevel} syllabus topics
                  </p>
                )}
              </div>

              {/* Number of Questions */}
              <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-300 font-bold">
                  <Hash className="w-4 h-4 text-brand-green" />
                  Number of Questions
                </span>
                <span className="text-sm font-extrabold text-white">
                  {config.questionCount} / {maxAvailableQuestions}
                </span>
              </div>

              {/* Examination Mode */}
              <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-300 font-bold">
                  <Layers className="w-4 h-4 text-brand-green" />
                  Examination Mode
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white/15 text-brand-green font-extrabold">
                  {config.mode === 'practice'
                    ? 'Practice Mode'
                    : 'Timed Mock CBT'}
                </span>
              </div>

              {/* Duration */}
              <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-300 font-bold">
                  <Timer className="w-4 h-4 text-brand-green" />
                  Allocated Duration
                </span>
                <span className="text-sm font-extrabold text-white">
                  {config.mode === 'practice'
                    ? `${config.durationMinutes} Mins (Untimed Pace)`
                    : `${config.durationMinutes} Minutes`}
                </span>
              </div>
            </div>

            {!isConfigValid ? (
              <div className="p-3.5 rounded-2xl bg-rose-500/20 border border-rose-400/40 text-xs text-rose-100 font-semibold space-y-1">
                <p className="font-extrabold text-white">Action Required:</p>
                {subjectError && <p>• {subjectError}</p>}
                {questionError && <p>• {questionError}</p>}
                {durationError && <p>• {durationError}</p>}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs font-bold text-brand-green">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>All configuration parameters validated.</span>
              </div>
            )}

            <button
              type="button"
              disabled={!isConfigValid}
              onClick={onStartExam}
              className="w-full py-4 px-6 rounded-2xl text-sm font-extrabold text-white bg-brand-green hover:bg-brand-greenDark disabled:opacity-40 disabled:pointer-events-none shadow-md transition-all flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start {config.classLevel} Examination</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200/90 flex items-start gap-2.5 text-[11px] text-slate-600">
            <ShieldAlert className="w-4 h-4 text-brand-green shrink-0 mt-0.5" />
            <p>
              <strong>Unified NAPPS/NERDC Curriculum:</strong> {config.classLevel}{' '}
              provides <strong>{subjects.length} syllabus subjects</strong> and an{' '}
              <strong>
                Available Question Pool of {maxAvailableQuestions} Questions
              </strong>{' '}
              for your current selection.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}