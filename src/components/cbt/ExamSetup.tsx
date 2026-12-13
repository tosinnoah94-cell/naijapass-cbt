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
  Trophy,
  Lock,
} from 'lucide-react';
import {
  CBTPracticeSource,
  CBTSubjectConfig,
  CBTSubjectId,
  ClassLevelId,
  ExamConfiguration,
  ExamMode,
  PastQuestionExamBoard,
  UtmeMockPresetId,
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
  UTME_COMPULSORY_SUBJECT,
  UTME_MOCK_PRESETS,
  UTME_MOCK_PRESET_LIST,
  getDefaultUtmeElectivesForProfile,
  getUtmeElectiveSubjects,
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
  profileCoreSubjects?: string[] | null;
  profileDepartment?: string | null;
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
  profileCoreSubjects,
  profileDepartment,
  onUpdateConfig,
  onStartExam,
  setupError,
  onDismissSetupError,
}: ExamSetupProps) {
  const isUtmeMockMode = Boolean(config.isUtmeMock);
  const practiceSource: CBTPracticeSource =
    config.practiceSource || 'ai_infinite';
  const isPastQuestionsMode = !isUtmeMockMode && practiceSource === 'past_questions';
  const isAiInfiniteMode = !isUtmeMockMode && practiceSource === 'ai_infinite';
  const pastExamBoard: PastQuestionExamBoard = config.pastExamBoard || 'utme';
  const pastExamYear = config.pastExamYear || 'any';
  const activeSelectedTopics = config.selectedTopics || {};
  const utmePresetId: UtmeMockPresetId = config.utmeMockPreset || 'quick_40';
  const activeUtmePreset =
    UTME_MOCK_PRESETS[utmePresetId] || UTME_MOCK_PRESETS.quick_40;

  const [alocSearch, setAlocSearch] = useState<string>('');
  const [alocCategory, setAlocCategory] = useState<string>('ALL');

  const alocSubjectIds = useMemo(
    () => new Set(ALOC_ARCHIVE_SUBJECTS.map((s) => s.id)),
    []
  );

  const utmeElectiveOptions = useMemo(
    () => getUtmeElectiveSubjects(practiceSource),
    [practiceSource]
  );

  const utmeElectives = useMemo<[CBTSubjectId, CBTSubjectId, CBTSubjectId]>(() => {
    const allowedSet = new Set(utmeElectiveOptions.map((s) => s.id));
    const fromConfig = config.selectedSubjects
      .filter((s) => s !== UTME_COMPULSORY_SUBJECT && allowedSet.has(s))
      .slice(0, 3);
    if (fromConfig.length === 3) {
      return [fromConfig[0], fromConfig[1], fromConfig[2]];
    }
    const defaults = getDefaultUtmeElectivesForProfile({
      profileSubjects: [...fromConfig, ...(profileCoreSubjects || [])],
      department: profileDepartment,
      source: practiceSource,
    });
    return defaults;
  }, [
    config.selectedSubjects,
    utmeElectiveOptions,
    profileCoreSubjects,
    profileDepartment,
    practiceSource,
  ]);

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
    if (isUtmeMockMode) return activeUtmePreset.totalQuestions;
    if (isPastQuestionsMode) return 40;
    return getAvailablePoolCount(
      config.classLevel,
      config.selectedSubjects,
      config.selectedTopics
    );
  }, [
    isUtmeMockMode,
    activeUtmePreset.totalQuestions,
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
  const subjectError = isUtmeMockMode
    ? new Set([UTME_COMPULSORY_SUBJECT, ...utmeElectives]).size < 4
      ? 'Please choose 3 distinct elective subjects alongside Use of English.'
      : null
    : isPastQuestionsMode
    ? !selectedPastSubject
      ? 'Please select an ALOC-supported subject to continue.'
      : null
    : config.selectedSubjects.length === 0
    ? 'Please select at least one subject to continue.'
    : null;

  const questionError = isUtmeMockMode
    ? null
    : subjectError
    ? 'Select a subject first.'
    : config.questionCount <= 0
    ? 'Question count must be a positive number (at least 1).'
    : config.questionCount > maxAvailableQuestions
    ? `Requested ${config.questionCount} questions exceeds the available limit (${maxAvailableQuestions} Questions). Reduce the count to continue.`
    : null;

  const durationError = isUtmeMockMode
    ? null
    : config.durationMinutes <= 0 || config.durationMinutes > 240
    ? 'Duration must be a positive number between 1 and 240 minutes.'
    : null;

  const isConfigValid = !subjectError && !questionError && !durationError;

  const handleEnterUtmeMockMode = () => {
    if (onDismissSetupError) onDismissSetupError();
    const nextSource: CBTPracticeSource =
      config.practiceSource || 'past_questions';
    const nextPresetId: UtmeMockPresetId = config.utmeMockPreset || 'quick_40';
    const nextPreset = UTME_MOCK_PRESETS[nextPresetId];
    const electives = getDefaultUtmeElectivesForProfile({
      profileSubjects: profileCoreSubjects,
      department: profileDepartment,
      source: nextSource,
    });
    onUpdateConfig({
      ...config,
      classLevel: 'SS3',
      isUtmeMock: true,
      utmeMockPreset: nextPresetId,
      practiceSource: nextSource,
      pastExamBoard: 'utme',
      pastExamYear: config.pastExamYear || 'any',
      selectedSubjects: [UTME_COMPULSORY_SUBJECT, ...electives],
      selectedTopics: {},
      mode: 'timed_mock',
      questionCount: nextPreset.totalQuestions,
      durationMinutes: nextPreset.durationMinutes,
    });
  };

  const handleUtmeSourceChange = (nextSource: CBTPracticeSource) => {
    if (onDismissSetupError) onDismissSetupError();
    const electives = getDefaultUtmeElectivesForProfile({
      profileSubjects: [...utmeElectives, ...(profileCoreSubjects || [])],
      department: profileDepartment,
      source: nextSource,
    });
    onUpdateConfig({
      ...config,
      isUtmeMock: true,
      classLevel: 'SS3',
      practiceSource: nextSource,
      pastExamBoard: 'utme',
      selectedSubjects: [UTME_COMPULSORY_SUBJECT, ...electives],
    });
  };

  const handleUtmeElectiveSwap = (slotIdx: 0 | 1 | 2, newSubject: CBTSubjectId) => {
    if (onDismissSetupError) onDismissSetupError();
    const nextElectives: [CBTSubjectId, CBTSubjectId, CBTSubjectId] = [
      ...utmeElectives,
    ] as [CBTSubjectId, CBTSubjectId, CBTSubjectId];

    // If student picks a subject already in another slot, swap cleanly so all 3 stay distinct
    const existingIdx = nextElectives.indexOf(newSubject);
    if (existingIdx !== -1 && existingIdx !== slotIdx) {
      nextElectives[existingIdx] = nextElectives[slotIdx];
    }
    nextElectives[slotIdx] = newSubject;

    onUpdateConfig({
      ...config,
      isUtmeMock: true,
      classLevel: 'SS3',
      selectedSubjects: [UTME_COMPULSORY_SUBJECT, ...nextElectives],
    });
  };

  const handleUtmeQuickTrack = (track: 'Science' | 'Commercial' | 'Arts') => {
    if (onDismissSetupError) onDismissSetupError();
    const electives = getDefaultUtmeElectivesForProfile({
      profileSubjects: [],
      department: track,
      source: practiceSource,
    });
    onUpdateConfig({
      ...config,
      isUtmeMock: true,
      classLevel: 'SS3',
      selectedSubjects: [UTME_COMPULSORY_SUBJECT, ...electives],
    });
  };

  const handleUtmePresetChange = (nextPresetId: UtmeMockPresetId) => {
    if (onDismissSetupError) onDismissSetupError();
    const nextPreset = UTME_MOCK_PRESETS[nextPresetId];
    onUpdateConfig({
      ...config,
      isUtmeMock: true,
      utmeMockPreset: nextPresetId,
      mode: 'timed_mock',
      questionCount: nextPreset.totalQuestions,
      durationMinutes: nextPreset.durationMinutes,
    });
  };

  const handleSwitchPracticeSource = (nextSource: CBTPracticeSource) => {
    if (onDismissSetupError) onDismissSetupError();

    if (nextSource === 'past_questions') {
      const validAlocSub =
        config.selectedSubjects.find((id) => alocSubjectIds.has(id)) ||
        'Use of English';
      const nextCount = Math.min(Math.max(10, config.questionCount), 40);
      onUpdateConfig({
        ...config,
        isUtmeMock: false,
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
      const nextPool = getAvailablePoolCount(config.classLevel, nextSubjects);
      const nextCount = Math.min(Math.max(10, config.questionCount), Math.max(10, Math.min(40, nextPool)));
      onUpdateConfig({
        ...config,
        isUtmeMock: false,
        practiceSource: 'ai_infinite',
        selectedSubjects: nextSubjects,
        questionCount: nextCount,
        durationMinutes: calculateSuggestedDuration(nextCount),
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
            {isUtmeMockMode
              ? `JAMB UTME Mock • 4 Subjects • ${activeUtmePreset.totalQuestions} Questions • /400`
              : isPastQuestionsMode
              ? `${activeBoardMeta.label} • ${
                  pastExamYear === 'any' ? 'Mixed Years' : pastExamYear
                }`
              : `${config.classLevel} • Available Question Pool: ${maxAvailableQuestions} Questions`}
          </span>
        </div>
      </div>

      {/* 3-Tab CBT Mode Switcher: Full UTME Mock, Real Past Questions, AI Infinite Practice */}
      <div
        role="tablist"
        aria-label="CBT Examination Mode"
        className="bg-white rounded-3xl border border-slate-200/90 p-2.5 shadow-xs grid md:grid-cols-3 gap-2.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={isUtmeMockMode}
          onClick={handleEnterUtmeMockMode}
          className={`p-4 rounded-2xl text-left transition-all flex items-start gap-3 border-2 ${
            isUtmeMockMode
              ? 'bg-brand-navy text-white border-brand-navy shadow-sm'
              : 'bg-brand-bg/50 text-brand-navy border-transparent hover:border-slate-200'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isUtmeMockMode
                ? 'bg-brand-green text-white'
                : 'bg-white text-brand-navy border border-slate-200'
            }`}
          >
            <Trophy className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-extrabold leading-tight">
                Full UTME Mock
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                  isUtmeMockMode
                    ? 'bg-brand-green/25 text-emerald-200'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                4 Subjects • /400
              </span>
            </div>
            <p
              className={`text-[11px] mt-1 leading-relaxed ${
                isUtmeMockMode ? 'text-slate-300' : 'text-slate-500'
              }`}
            >
              Timed JAMB hall simulation with Use of English + 3 electives, CBT calculator &amp; /400 score.
            </p>
          </div>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={isPastQuestionsMode}
          onClick={() => handleSwitchPracticeSource('past_questions')}
          className={`p-4 rounded-2xl text-left transition-all flex items-start gap-3 border-2 ${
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
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-extrabold leading-tight">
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
              className={`text-[11px] mt-1 leading-relaxed ${
                isPastQuestionsMode ? 'text-slate-300' : 'text-slate-500'
              }`}
            >
              Single-subject JAMB, WAEC, NECO &amp; Post-UTME past papers (1998–2025) with Gemini Teacher explanations.
            </p>
          </div>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={isAiInfiniteMode}
          onClick={() => handleSwitchPracticeSource('ai_infinite')}
          className={`p-4 rounded-2xl text-left transition-all flex items-start gap-3 border-2 ${
            isAiInfiniteMode
              ? 'bg-brand-navy text-white border-brand-navy shadow-sm'
              : 'bg-brand-bg/50 text-brand-navy border-transparent hover:border-slate-200'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isAiInfiniteMode
                ? 'bg-brand-green text-white'
                : 'bg-white text-brand-navy border border-slate-200'
            }`}
          >
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-extrabold leading-tight">
                AI Infinite Practice
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                  isAiInfiniteMode
                    ? 'bg-brand-green/25 text-emerald-200'
                    : 'bg-brand-navy/10 text-brand-navy'
                }`}
              >
                JSS1–SS3
              </span>
            </div>
            <p
              className={`text-[11px] mt-1 leading-relaxed ${
                isAiInfiniteMode ? 'text-slate-300' : 'text-slate-500'
              }`}
            >
              Fresh exam-grade questions generated dynamically by Gemini across every NAPPS/NERDC class and topic.
            </p>
          </div>
        </button>
      </div>

      {/* Inline Setup Error Banner */}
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
            {(isPastQuestionsMode || (isUtmeMockMode && practiceSource === 'past_questions')) && (
              <button
                type="button"
                onClick={() =>
                  isUtmeMockMode
                    ? handleUtmeSourceChange('ai_infinite')
                    : handleSwitchPracticeSource('ai_infinite')
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-navy hover:bg-slate-800 text-white text-xs font-extrabold transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-brand-green" />
                <span>
                  {isUtmeMockMode
                    ? 'Use AI Infinite for Mock'
                    : 'Switch to AI Infinite Practice'}
                </span>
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
          {isUtmeMockMode ? (
            <>
              {/* UTME MOCK STEP 1: 4-Subject Combination */}
              <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                      Step 1 • Official 4-Subject JAMB Combination
                    </span>
                    <h2 className="text-xl font-extrabold text-brand-navy mt-0.5">
                      Confirm Your 4 UTME Subjects
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Use of English is compulsory. Your 3 electives are pre-filled from your profile — swap any elective before starting.
                    </p>
                  </div>

                  {/* Quick Pathway Presets */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(['Science', 'Commercial', 'Arts'] as const).map((track) => (
                      <button
                        key={track}
                        type="button"
                        onClick={() => handleUtmeQuickTrack(track)}
                        className="px-3 py-1.5 rounded-xl bg-brand-bg hover:bg-brand-navy hover:text-white text-brand-navy border border-slate-200 text-[11px] font-extrabold transition-colors"
                      >
                        {track}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3.5">
                  {/* Locked Compulsory Use of English */}
                  <div className="p-4 rounded-2xl border-2 border-brand-green bg-brand-green/10 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-brand-green">
                        <Lock className="w-3.5 h-3.5" />
                        Subject 1 • Compulsory
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-brand-green text-white text-[10px] font-extrabold">
                        {activeUtmePreset.englishCount} Qs • /100
                      </span>
                    </div>
                    <p className="text-base font-extrabold text-brand-navy">
                      {UTME_COMPULSORY_SUBJECT}
                    </p>
                    <p className="text-[11px] text-slate-600 font-medium">
                      Required for all JAMB UTME candidates
                    </p>
                  </div>

                  {/* 3 Swappable Elective Slots */}
                  {([0, 1, 2] as const).map((slotIdx) => {
                    const currentVal = utmeElectives[slotIdx];
                    return (
                      <div
                        key={`utme-elective-${slotIdx}`}
                        className="p-4 rounded-2xl border-2 border-slate-200 bg-brand-bg/50 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`utme-elective-select-${slotIdx}`}
                            className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500"
                          >
                            Subject {slotIdx + 2} • Elective {slotIdx + 1}
                          </label>
                          <span className="px-2 py-0.5 rounded-md bg-brand-navy text-white text-[10px] font-extrabold">
                            {activeUtmePreset.electiveCount} Qs • /100
                          </span>
                        </div>

                        <select
                          id={`utme-elective-select-${slotIdx}`}
                          value={currentVal}
                          onChange={(e) =>
                            handleUtmeElectiveSwap(slotIdx, e.target.value)
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-slate-200 text-xs sm:text-sm font-extrabold text-brand-navy focus:outline-none focus:border-brand-green"
                        >
                          {utmeElectiveOptions.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.id} ({opt.category})
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* UTME MOCK STEP 2: Question Source (ALOC vs Gemini) */}
              <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-4">
                <div className="pb-3 border-b border-slate-100">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                    Step 2 • Mock Question Source
                  </span>
                  <h2 className="text-xl font-extrabold text-brand-navy mt-0.5">
                    Choose Question Bank Engine
                  </h2>
                </div>

                <div className="grid sm:grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    aria-pressed={practiceSource === 'past_questions'}
                    onClick={() => handleUtmeSourceChange('past_questions')}
                    className={`p-4 rounded-2xl border-2 text-left transition-all space-y-1.5 ${
                      practiceSource === 'past_questions'
                        ? 'border-brand-green bg-brand-green/10 shadow-2xs'
                        : 'border-slate-200 bg-brand-bg/40 hover:border-brand-navy/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-extrabold text-brand-navy">
                        <FileCheck2 className="w-4 h-4 text-brand-green" />
                        Real Past Questions (ALOC)
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-brand-navy text-white text-[10px] font-extrabold">
                        UTME Archive
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Authentic verified JAMB UTME past questions batched cleanly across all 4 subjects.
                    </p>
                  </button>

                  <button
                    type="button"
                    aria-pressed={practiceSource === 'ai_infinite'}
                    onClick={() => handleUtmeSourceChange('ai_infinite')}
                    className={`p-4 rounded-2xl border-2 text-left transition-all space-y-1.5 ${
                      practiceSource === 'ai_infinite'
                        ? 'border-brand-green bg-brand-green/10 shadow-2xs'
                        : 'border-slate-200 bg-brand-bg/40 hover:border-brand-navy/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-extrabold text-brand-navy">
                        <Sparkles className="w-4 h-4 text-brand-green" />
                        AI Infinite Practice (Gemini)
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-brand-green text-white text-[10px] font-extrabold">
                        100% Fresh
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Brand-new UTME-standard questions generated per subject in safe batches with zero repeats.
                    </p>
                  </button>
                </div>

                {practiceSource === 'past_questions' && (
                  <div className="p-4 rounded-2xl bg-brand-bg border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-brand-navy text-white flex items-center justify-center shrink-0">
                        <Calendar className="w-4 h-4 text-brand-green" />
                      </div>
                      <div>
                        <label
                          htmlFor="utme-mock-year-select"
                          className="text-xs font-extrabold text-brand-navy block"
                        >
                          UTME Past Paper Year
                        </label>
                        <p className="text-[11px] text-slate-500">
                          Recommended: &ldquo;Any Year (Mixed)&rdquo; for full 4-subject mock coverage.
                        </p>
                      </div>
                    </div>

                    <select
                      id="utme-mock-year-select"
                      value={pastExamYear}
                      onChange={(e) =>
                        onUpdateConfig({
                          ...config,
                          pastExamYear: e.target.value,
                        })
                      }
                      className="px-4 py-2.5 rounded-xl bg-white border-2 border-slate-200 text-xs font-extrabold text-brand-navy focus:outline-none focus:border-brand-green min-w-[180px]"
                    >
                      {PAST_EXAM_YEARS.map((yr) => (
                        <option key={yr.value} value={yr.value}>
                          {yr.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </section>

              {/* UTME MOCK STEP 3: Mock Length Preset */}
              <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-4">
                <div className="pb-3 border-b border-slate-100">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                    Step 3 • Mock Length &amp; Timing Preset
                  </span>
                  <h2 className="text-xl font-extrabold text-brand-navy mt-0.5">
                    Select UTME Mock Duration
                  </h2>
                </div>

                <div className="grid sm:grid-cols-3 gap-3.5">
                  {UTME_MOCK_PRESET_LIST.map((preset) => {
                    const isSelected = utmePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleUtmePresetChange(preset.id)}
                        className={`p-4 rounded-2xl border-2 text-left transition-all flex flex-col justify-between gap-2.5 ${
                          isSelected
                            ? 'border-brand-green bg-brand-green/10 shadow-2xs'
                            : 'border-slate-200 bg-brand-bg/40 hover:border-brand-navy/40'
                        }`}
                      >
                        <div className="space-y-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                              isSelected
                                ? 'bg-brand-green text-white'
                                : 'bg-brand-navy text-white'
                            }`}
                          >
                            {preset.badge}
                          </span>
                          <h3 className="text-sm sm:text-base font-extrabold text-brand-navy">
                            {preset.label}
                          </h3>
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          {preset.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          ) : isPastQuestionsMode ? (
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

          {/* Question Volume, Exam Mode & Duration (Shown for single/multi-subject modes; UTME Mock uses presets) */}
          {!isUtmeMockMode && (
            <>
              <QuestionCountSelector
                questionCount={config.questionCount}
                maxAvailableQuestions={maxAvailableQuestions}
                onChangeQuestionCount={handleChangeQuestionCount}
                validationError={questionError}
              />

              <ExamModeSelector
                selectedMode={config.mode}
                onSelectMode={handleChangeMode}
              />

              <DurationSelector
                durationMinutes={config.durationMinutes}
                suggestedMinutes={suggestedMinutes}
                mode={config.mode}
                onChangeDuration={handleChangeDuration}
                validationError={durationError}
              />
            </>
          )}
        </div>

        {/* Sticky Configuration Summary Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 space-y-4">
          <div className="bg-brand-navy text-white rounded-3xl p-6 sm:p-7 shadow-lg space-y-6">
            <div className="pb-4 border-b border-white/15">
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-brand-green">
                {isUtmeMockMode
                  ? 'JAMB UTME 4-Subject Mock'
                  : isPastQuestionsMode
                  ? 'Verified Past Paper Mode'
                  : 'AI Infinite Practice Mode'}
              </span>
              <h2 className="text-xl font-extrabold mt-1">
                {isUtmeMockMode ? 'UTME Mock Summary' : 'Configuration Summary'}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                {isUtmeMockMode
                  ? `${activeUtmePreset.label} • Aggregate Score out of 400`
                  : isPastQuestionsMode
                  ? `${activeBoardMeta.label} • ${
                      pastExamYear === 'any' ? 'Any Year (Mixed)' : pastExamYear
                    }`
                  : `Available Question Pool: ${maxAvailableQuestions} Questions`}
              </p>
            </div>

            <div className="space-y-3.5 text-xs">
              {isUtmeMockMode ? (
                <>
                  {/* 4 UTME Subjects Breakdown */}
                  <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10 space-y-2">
                    <div className="flex items-center justify-between text-slate-300 font-bold">
                      <span className="flex items-center gap-1.5">
                        <Trophy className="w-3.5 h-3.5 text-brand-green" />
                        4 UTME Subjects
                      </span>
                      <span className="text-brand-green font-extrabold">
                        100 pts each
                      </span>
                    </div>
                    <div className="space-y-1.5 pt-1">
                      {[UTME_COMPULSORY_SUBJECT, ...utmeElectives].map(
                        (sub, idx) => (
                          <div
                            key={`${sub}-${idx}`}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/10 text-[11px]"
                          >
                            <span className="font-extrabold text-white truncate">
                              {idx + 1}. {sub}
                            </span>
                            <span className="font-mono font-bold text-brand-green shrink-0">
                              {idx === 0
                                ? `${activeUtmePreset.englishCount} Qs`
                                : `${activeUtmePreset.electiveCount} Qs`}
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  {/* Mock Source */}
                  <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-slate-300 font-bold">
                      <FileCheck2 className="w-4 h-4 text-brand-green" />
                      Question Source
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-brand-green text-white font-extrabold text-[11px]">
                      {practiceSource === 'past_questions'
                        ? 'Real Past Qs (ALOC)'
                        : 'AI Infinite (Gemini)'}
                    </span>
                  </div>

                  {/* Scoring Scale */}
                  <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-300 font-bold">
                      <GraduationCap className="w-4 h-4 text-brand-green" />
                      Scoring Scale
                    </span>
                    <span className="text-sm font-extrabold text-white">
                      Aggregate / 400
                    </span>
                  </div>
                </>
              ) : isPastQuestionsMode ? (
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
                  {isUtmeMockMode
                    ? `${activeUtmePreset.totalQuestions} Questions`
                    : `${config.questionCount} / ${maxAvailableQuestions}`}
                </span>
              </div>

              {/* Examination Mode */}
              <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-300 font-bold">
                  <Layers className="w-4 h-4 text-brand-green" />
                  Examination Mode
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white/15 text-brand-green font-extrabold">
                  {isUtmeMockMode
                    ? 'Timed JAMB CBT Hall'
                    : config.mode === 'practice'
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
                  {isUtmeMockMode
                    ? `${activeUtmePreset.durationMinutes} Minutes`
                    : config.mode === 'practice'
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
                {isUtmeMockMode
                  ? `Start 4-Subject UTME Mock (${activeUtmePreset.totalQuestions} Qs)`
                  : isPastQuestionsMode
                  ? `Start ${activeBoardMeta.shortLabel} Past Questions`
                  : `Start ${config.classLevel} AI Examination`}
              </span>
            </button>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200/90 flex items-start gap-2.5 text-[11px] text-slate-600">
            <ShieldAlert className="w-4 h-4 text-brand-green shrink-0 mt-0.5" />
            <p>
              {isUtmeMockMode ? (
                <>
                  <strong>Real JAMB CBT Hall Experience:</strong> Switch freely between all 4 subject tabs, use the built-in scientific calculator, and recover your exam automatically if you refresh mid-test.
                </>
              ) : isPastQuestionsMode ? (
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