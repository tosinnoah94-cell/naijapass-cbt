import React, { useMemo, useState } from 'react';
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
  Sparkles,
  FileCheck2,
  Calendar,
  Search,
  AlertCircle,
} from 'lucide-react';
import {
  CBTPracticeSource,
  CBTSubjectConfig,
  CBTSubjectId,
  ClassLevelId,
  ExamConfiguration,
  ExamMode,
  PastQuestionExamBoard,
} from '../../types';
import { NAPPS_CURRICULUM_SYLLABUS } from '../../data/curriculumData';
import {
  getAvailablePoolCount,
  getSubjectsForClass,
} from '../../data/cbtQuestions';
import {
  ALOC_ARCHIVE_SUBJECTS,
  PAST_EXAM_BOARDS,
  PAST_EXAM_YEARS,
} from '../../services/cbtGeminiClient';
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
  setupError?: string | null;
  onDismissSetupError?: () => void;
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
  setupError,
  onDismissSetupError,
}: ExamSetupProps) {
  const practiceSource: CBTPracticeSource =
    config.practiceSource || 'ai_infinite';
  const isPastQuestionsMode = practiceSource === 'past_questions';
  const pastExamBoard: PastQuestionExamBoard = config.pastExamBoard || 'utme';
  const pastExamYear = config.pastExamYear || 'any';
  const activeSelectedTopics = config.selectedTopics || {};

  const [alocSearch, setAlocSearch] = useState<string>('');
  const [alocCategory, setAlocCategory] = useState<string>('ALL');

  const alocSubjectIds = useMemo(
    () => new Set(ALOC_ARCHIVE_SUBJECTS.map((s) => s.id)),
    []
  );

  const selectedPastSubject = useMemo(() => {
    const firstValid = config.selectedSubjects.find((id) =>
      alocSubjectIds.has(id)
    );
    return firstValid || ALOC_ARCHIVE_SUBJECTS[0].id;
  }, [config.selectedSubjects, alocSubjectIds]);

  const filteredAlocSubjects = useMemo(() => {
    return ALOC_ARCHIVE_SUBJECTS.filter((sub) => {
      const matchCat = alocCategory === 'ALL' || sub.category === alocCategory;
      const q = alocSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        sub.id.toLowerCase().includes(q) ||
        sub.code.toLowerCase().includes(q) ||
        sub.category.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [alocCategory, alocSearch]);

  const maxAvailableQuestions = useMemo(() => {
    if (isPastQuestionsMode) return 40;
    return getAvailablePoolCount(
      config.classLevel,
      config.selectedSubjects,
      config.selectedTopics
    );
  }, [
    isPastQuestionsMode,
    config.classLevel,
    config.selectedSubjects,
    config.selectedTopics,
  ]);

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
  const subjectError = isPastQuestionsMode
    ? !selectedPastSubject
      ? 'Please select an ALOC-supported subject to continue.'
      : null
    : config.selectedSubjects.length === 0
    ? 'Please select at least one subject to continue.'
    : null;

  const questionError = subjectError
    ? 'Select a subject first.'
    : config.questionCount <= 0
    ? 'Question count must be a positive number (at least 1).'
    : config.questionCount > maxAvailableQuestions
    ? `Requested ${config.questionCount} questions exceeds the available limit (${maxAvailableQuestions} Questions). Reduce the count to continue.`
    : null;

  const durationError =
    config.durationMinutes <= 0 || config.durationMinutes > 240
      ? 'Duration must be a positive number between 1 and 240 minutes.'
      : null;

  const isConfigValid = !subjectError && !questionError && !durationError;

  const handleSwitchPracticeSource = (nextSource: CBTPracticeSource) => {
    if (onDismissSetupError) onDismissSetupError();

    if (nextSource === 'past_questions') {
      const validAlocSub =
        config.selectedSubjects.find((id) => alocSubjectIds.has(id)) ||
        'Use of English';
      const nextCount = Math.min(config.questionCount, 40);
      onUpdateConfig({
        ...config,
        practiceSource: 'past_questions',
        pastExamBoard: config.pastExamBoard || 'utme',
        pastExamYear: config.pastExamYear || 'any',
        selectedSubjects: [validAlocSub],
        selectedTopics: {},
        questionCount: nextCount,
        durationMinutes: calculateSuggestedDuration(nextCount),
      });
    } else {
      const classSubjects = getSubjectsForClass(config.classLevel);
      const validIds = new Set(classSubjects.map((s) => s.id));
      const preserved = config.selectedSubjects.filter((id) =>
        validIds.has(id)
      );
      const nextSubjects =
        preserved.length > 0
          ? preserved
          : [
              classSubjects[0]?.id ||
                (config.classLevel.startsWith('JSS')
                  ? 'English Studies'
                  : 'Use of English'),
            ];
      onUpdateConfig({
        ...config,
        practiceSource: 'ai_infinite',
        selectedSubjects: nextSubjects,
      });
    }
  };

  // Handle Class Level Switch (AI Infinite Practice Mode)
  const handleSelectClassLevel = (nextClassLevel: ClassLevelId) => {
    const nextClassSubjects = getSubjectsForClass(nextClassLevel);
    const validNextIds = new Set(nextClassSubjects.map((s) => s.id));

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
      nextForSubject = [topic];
    } else if (currentForSubject.includes(topic)) {
      nextForSubject = currentForSubject.filter((t) => t !== topic);
    } else {
      nextForSubject = [...currentForSubject, topic];
    }

    const nextSelectedTopics: Record<CBTSubjectId, string[]> = {
      ...activeSelectedTopics,
    };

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

  const activeBoardMeta =
    PAST_EXAM_BOARDS.find((b) => b.id === pastExamBoard) || PAST_EXAM_BOARDS[0];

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
            {isPastQuestionsMode
              ? `${activeBoardMeta.label} • ${
                  pastExamYear === 'any' ? 'Mixed Years' : pastExamYear
                }`
              : `${config.classLevel} • Available Question Pool: ${maxAvailableQuestions} Questions`}
          </span>
        </div>
      </div>

      {/* 2-Tab CBT Mode Switcher: Real Past Questions vs AI Infinite Practice */}
      <div
        role="tablist"
        aria-label="CBT Question Source Mode"
        className="bg-white rounded-3xl border border-slate-200/90 p-2.5 shadow-xs grid sm:grid-cols-2 gap-2.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={isPastQuestionsMode}
          onClick={() => handleSwitchPracticeSource('past_questions')}
          className={`p-4 rounded-2xl text-left transition-all flex items-start gap-3.5 border-2 ${
            isPastQuestionsMode
              ? 'bg-brand-navy text-white border-brand-navy shadow-sm'
              : 'bg-brand-bg/50 text-brand-navy border-transparent hover:border-slate-200'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isPastQuestionsMode
                ? 'bg-brand-green text-white'
                : 'bg-white text-brand-navy border border-slate-200'
            }`}
          >
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm sm:text-base font-extrabold">
                Real Past Questions
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                  isPastQuestionsMode
                    ? 'bg-brand-green/25 text-emerald-200'
                    : 'bg-brand-green/15 text-brand-green'
                }`}
              >
                Verified Archive
              </span>
            </div>
            <p
              className={`text-xs mt-0.5 leading-relaxed ${
                isPastQuestionsMode ? 'text-slate-300' : 'text-slate-500'
              }`}
            >
              Authentic JAMB (UTME), WAEC (WASSCE), NECO &amp; Post-UTME past papers (1998–2025) with on-demand Gemini Teacher explanations.
            </p>
          </div>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={!isPastQuestionsMode}
          onClick={() => handleSwitchPracticeSource('ai_infinite')}
          className={`p-4 rounded-2xl text-left transition-all flex items-start gap-3.5 border-2 ${
            !isPastQuestionsMode
              ? 'bg-brand-navy text-white border-brand-navy shadow-sm'
              : 'bg-brand-bg/50 text-brand-navy border-transparent hover:border-slate-200'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              !isPastQuestionsMode
                ? 'bg-brand-green text-white'
                : 'bg-white text-brand-navy border border-slate-200'
            }`}
          >
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm sm:text-base font-extrabold">
                AI Infinite Practice
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                  !isPastQuestionsMode
                    ? 'bg-brand-green/25 text-emerald-200'
                    : 'bg-brand-navy/10 text-brand-navy'
                }`}
              >
                JSS1–SS3
              </span>
            </div>
            <p
              className={`text-xs mt-0.5 leading-relaxed ${
                !isPastQuestionsMode ? 'text-slate-300' : 'text-slate-500'
              }`}
            >
              Fresh, unique exam-grade questions generated dynamically by Gemini across every NAPPS/NERDC class level, subject, and topic.
            </p>
          </div>
        </button>
      </div>

      {/* Inline Setup Error Banner (e.g., ALOC token missing / empty year / unsupported subject) */}
      {setupError && (
        <div
          role="alert"
          className="bg-rose-50 border-2 border-rose-200 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-rose-900">
                Could Not Load Past Questions Paper
              </h3>
              <p className="text-xs text-rose-800 leading-relaxed">
                {setupError}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isPastQuestionsMode && (
              <button
                type="button"
                onClick={() => handleSwitchPracticeSource('ai_infinite')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-navy hover:bg-slate-800 text-white text-xs font-extrabold transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-brand-green" />
                <span>Switch to AI Infinite Practice</span>
              </button>
            )}
            {onDismissSetupError && (
              <button
                type="button"
                onClick={onDismissSetupError}
                className="px-3 py-2 rounded-xl bg-white border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-100 transition-colors"
              >
                Dismiss
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Responsive Grid */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {isPastQuestionsMode ? (
            <>
              {/* PAST QUESTIONS STEP 1: Exam Board & Year Selector */}
              <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                      Step 1 • Official Examination Board &amp; Year
                    </span>
                    <h2 className="text-xl font-extrabold text-brand-navy mt-0.5">
                      Choose Exam Body &amp; Paper Year
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Select an official Nigerian exam board and pick a specific year or mix questions across all years.
                    </p>
                  </div>
                </div>

                {/* Board Cards */}
                <div className="grid sm:grid-cols-2 gap-3">
                  {PAST_EXAM_BOARDS.map((board) => {
                    const isSelected = pastExamBoard === board.id;
                    return (
                      <button
                        key={board.id}
                        type="button"
                        onClick={() => {
                          if (onDismissSetupError) onDismissSetupError();
                          onUpdateConfig({
                            ...config,
                            practiceSource: 'past_questions',
                            pastExamBoard: board.id,
                          });
                        }}
                        aria-pressed={isSelected}
                        className={`p-4 rounded-2xl border-2 text-left transition-all ${
                          isSelected
                            ? 'border-brand-green bg-brand-green/10 shadow-2xs'
                            : 'border-slate-200 bg-brand-bg/40 hover:border-brand-navy/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-brand-navy">
                            {board.label}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                              isSelected
                                ? 'bg-brand-green text-white'
                                : 'bg-brand-navy text-white'
                            }`}
                          >
                            {board.shortLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {board.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Year Selector */}
                <div className="p-4 rounded-2xl bg-brand-bg border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-brand-navy text-white flex items-center justify-center shrink-0">
                      <Calendar className="w-4 h-4 text-brand-green" />
                    </div>
                    <div>
                      <label
                        htmlFor="past-exam-year-select"
                        className="text-xs font-extrabold text-brand-navy block"
                      >
                        Examination Year (1998 – 2025)
                      </label>
                      <p className="text-[11px] text-slate-500">
                        Choose &ldquo;Any Year (Mixed)&rdquo; for the broadest archive coverage.
                      </p>
                    </div>
                  </div>

                  <select
                    id="past-exam-year-select"
                    value={pastExamYear}
                    onChange={(e) => {
                      if (onDismissSetupError) onDismissSetupError();
                      onUpdateConfig({
                        ...config,
                        practiceSource: 'past_questions',
                        pastExamYear: e.target.value,
                      });
                    }}
                    className="px-4 py-2.5 rounded-xl bg-white border-2 border-slate-200 text-xs font-extrabold text-brand-navy focus:outline-none focus:border-brand-green min-w-[180px]"
                  >
                    {PAST_EXAM_YEARS.map((yr) => (
                      <option key={yr.value} value={yr.value}>
                        {yr.label}
                      </option>
                    ))}
                  </select>
                </div>
              </section>

              {/* PAST QUESTIONS STEP 2: ALOC-Supported Subject Selector */}
              <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                      Step 2 • Verified Archive Subjects ({ALOC_ARCHIVE_SUBJECTS.length} Supported)
                    </span>
                    <h2 className="text-xl font-extrabold text-brand-navy mt-0.5">
                      Select Subject for {activeBoardMeta.label}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Looking for JSS1–JSS3 or specialized subjects like Further Maths or Data Processing? Switch to{' '}
                      <button
                        type="button"
                        onClick={() => handleSwitchPracticeSource('ai_infinite')}
                        className="font-extrabold text-brand-green hover:underline"
                      >
                        AI Infinite Practice
                      </button>
                      .
                    </p>
                  </div>
                </div>

                {/* Category & Search */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    {['ALL', 'Compulsory', 'Sciences', 'Commercial', 'Arts', 'General'].map(
                      (cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setAlocCategory(cat)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 transition-colors ${
                            alocCategory === cat
                              ? 'bg-brand-navy text-white'
                              : 'bg-brand-bg text-slate-600 hover:text-brand-navy'
                          }`}
                        >
                          {cat === 'ALL'
                            ? `All (${ALOC_ARCHIVE_SUBJECTS.length})`
                            : cat}
                        </button>
                      )
                    )}
                  </div>

                  <div className="relative w-full md:w-56 shrink-0">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={alocSearch}
                      onChange={(e) => setAlocSearch(e.target.value)}
                      placeholder="Search archive subjects..."
                      className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-brand-bg border border-slate-200 text-xs font-semibold text-brand-navy focus:outline-none focus:border-brand-navy"
                    />
                  </div>
                </div>

                {/* Subject Grid */}
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredAlocSubjects.map((sub) => {
                    const isSelected = selectedPastSubject === sub.id;
                    return (
                      <button
                        key={sub.slug}
                        type="button"
                        onClick={() => {
                          if (onDismissSetupError) onDismissSetupError();
                          onUpdateConfig({
                            ...config,
                            practiceSource: 'past_questions',
                            selectedSubjects: [sub.id],
                            selectedTopics: {},
                          });
                        }}
                        aria-pressed={isSelected}
                        className={`p-3.5 rounded-2xl border-2 text-left transition-all flex flex-col justify-between gap-2 ${
                          isSelected
                            ? 'border-brand-green bg-brand-green/10 shadow-2xs'
                            : 'border-slate-200 bg-brand-bg/40 hover:border-brand-navy/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                              isSelected
                                ? 'bg-brand-green text-white'
                                : 'bg-brand-navy text-white'
                            }`}
                          >
                            {sub.code}
                          </span>
                          <span className="text-[10px] font-bold text-slate-500">
                            {sub.category}
                          </span>
                        </div>
                        <span className="text-xs sm:text-sm font-extrabold text-brand-navy leading-snug">
                          {sub.id}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          ) : (
            <>
              {/* AI INFINITE PRACTICE STEP 1: Class Level Selector (JSS1 - SS3) */}
              <ClassLevelSelector
                selectedClassLevel={config.classLevel}
                onSelectClassLevel={handleSelectClassLevel}
              />

              {/* AI INFINITE PRACTICE STEP 2: Dynamic Multi-Subject Selection */}
              <SubjectSelector
                classLevel={config.classLevel}
                subjects={subjects}
                selectedSubjects={config.selectedSubjects}
                onToggleSubject={handleToggleSubject}
                onSelectAll={handleSelectAllSubjects}
                onClearAll={handleResetSubjects}
              />

              {/* AI INFINITE PRACTICE STEP 3: Interactive Class-Level Syllabus Topic Scope */}
              <TopicBrowser
                classLevel={config.classLevel}
                selectedSubjects={config.selectedSubjects}
                selectedTopics={activeSelectedTopics}
                onToggleTopic={handleToggleTopic}
                onSelectAllTopicsForSubject={handleSelectAllTopicsForSubject}
                onClearAllTopicFilters={handleClearAllTopicFilters}
              />
            </>
          )}

          {/* Question Volume */}
          <QuestionCountSelector
            questionCount={config.questionCount}
            maxAvailableQuestions={maxAvailableQuestions}
            onChangeQuestionCount={handleChangeQuestionCount}
            validationError={questionError}
          />

          {/* Examination Modes */}
          <ExamModeSelector
            selectedMode={config.mode}
            onSelectMode={handleChangeMode}
          />

          {/* Duration Configuration */}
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
                {isPastQuestionsMode
                  ? 'Verified Past Paper Mode'
                  : 'AI Infinite Practice Mode'}
              </span>
              <h2 className="text-xl font-extrabold mt-1">
                Configuration Summary
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                {isPastQuestionsMode
                  ? `${activeBoardMeta.label} • ${
                      pastExamYear === 'any' ? 'Any Year (Mixed)' : pastExamYear
                    }`
                  : `Available Question Pool: ${maxAvailableQuestions} Questions`}
              </p>
            </div>

            <div className="space-y-3.5 text-xs">
              {isPastQuestionsMode ? (
                <>
                  {/* Exam Board & Year */}
                  <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-300 font-bold">
                      <FileCheck2 className="w-4 h-4 text-brand-green" />
                      Exam Board
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-brand-green text-white font-extrabold">
                      {activeBoardMeta.label}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-300 font-bold">
                      <Calendar className="w-4 h-4 text-brand-green" />
                      Paper Year
                    </span>
                    <span className="text-sm font-extrabold text-white">
                      {pastExamYear === 'any' ? 'Any Year (Mixed)' : pastExamYear}
                    </span>
                  </div>

                  {/* Selected Subject */}
                  <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-slate-300 font-bold">
                      <BookOpen className="w-3.5 h-3.5 text-brand-green" />
                      Subject
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-white/15 text-white font-extrabold text-[11px]">
                      {selectedPastSubject}
                    </span>
                  </div>
                </>
              ) : (
                <>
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
                      <p className="text-rose-300 font-bold">
                        No subject selected
                      </p>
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
                </>
              )}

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
              <span>
                {isPastQuestionsMode
                  ? `Start ${activeBoardMeta.shortLabel} Past Questions`
                  : `Start ${config.classLevel} AI Examination`}
              </span>
            </button>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200/90 flex items-start gap-2.5 text-[11px] text-slate-600">
            <ShieldAlert className="w-4 h-4 text-brand-green shrink-0 mt-0.5" />
            <p>
              {isPastQuestionsMode ? (
                <>
                  <strong>Official Past Questions Archive:</strong> Verified{' '}
                  {activeBoardMeta.label} questions are cached for 24 hours with
                  shuffled A–D options and on-demand Gemini Teacher explanations.
                </>
              ) : (
                <>
                  <strong>Unified NAPPS/NERDC Curriculum:</strong>{' '}
                  {config.classLevel} provides{' '}
                  <strong>{subjects.length} syllabus subjects</strong> with fresh
                  AI-generated questions and shuffled offline fallback.
                </>
              )}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}