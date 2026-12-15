import React, { useMemo, useState } from 'react';
import {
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
  Download,
  Loader2,
  WifiOff,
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
import BackButton from '../BackButton';
import SavedOfflinePacksSection from './SavedOfflinePacksSection';
import type { OfflineQuestionPack } from '../../services/offlinePackService';

import { FREE_DAILY_QUESTION_LIMIT } from '../../services/freeTierService';

interface ExamSetupProps {
  subjects: CBTSubjectConfig[];
  config: ExamConfiguration;
  profileCoreSubjects?: string[] | null;
  profileDepartment?: string | null;
  onUpdateConfig: (updated: ExamConfiguration) => void;
  onStartExam: () => void;
  setupError?: string | null;
  onDismissSetupError?: () => void;
  offlinePacks?: OfflineQuestionPack[];
  isSavingOfflinePack?: boolean;
  isOffline?: boolean;
  onSavePackForOffline?: () => void;
  onPracticeOfflinePack?: (pack: OfflineQuestionPack) => void;
  onDeleteOfflinePack?: (packId: string) => void;
  hasProAccess?: boolean;
  freeUsedToday?: number;
  freeRemainingToday?: number;
  onTriggerUpgrade?: (title: string, description: string) => void;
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
  offlinePacks = [],
  isSavingOfflinePack = false,
  isOffline = false,
  onSavePackForOffline,
  onPracticeOfflinePack,
  onDeleteOfflinePack,
  hasProAccess = true,
  freeUsedToday = 0,
  freeRemainingToday = FREE_DAILY_QUESTION_LIMIT,
  onTriggerUpgrade,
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackButton label="Back to Dashboard" to="/dashboard" />

        <div className="flex flex-wrap items-center gap-2.5">
          {!hasProAccess && (
            <button
              type="button"
              onClick={() =>
                onTriggerUpgrade?.(
                  freeRemainingToday <= 0
                    ? 'Daily Free Limit Reached (15 / 15)'
                    : 'Free Daily Question Allowance',
                  freeRemainingToday <= 0
                    ? "You've used your 15 free questions for today — unlock unlimited practice from ₦1,000/week or invite a friend for +1 Hour Pro."
                    : `You have used ${freeUsedToday} of ${FREE_DAILY_QUESTION_LIMIT} free questions today (${freeRemainingToday} left). Upgrade to Weekly Pro (₦1,000) for unlimited practice or invite a friend for +1 Hour Free Pro.`
                )
              }
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-extrabold tabular-nums transition-colors ${
                freeRemainingToday <= 0
                  ? 'bg-red-50 dark:bg-red-500/15 border-red-400/60 dark:border-red-500/40 text-red-700 dark:text-red-300'
                  : freeUsedToday >= 10
                  ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-400/60 dark:border-amber-500/40 text-amber-800 dark:text-amber-300'
                  : 'bg-zinc-100 dark:bg-white/[0.06] border-zinc-300 dark:border-white/15 text-zinc-800 dark:text-zinc-200 hover:border-emerald-500/50'
              }`}
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                Free Daily Limit: {freeUsedToday} / {FREE_DAILY_QUESTION_LIMIT}{' '}
                Questions Used
              </span>
            </button>
          )}

          <div className="liquid-pill inline-flex items-center gap-2 text-xs font-extrabold text-zinc-800 dark:text-zinc-200 tabular-nums">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-glow-emerald" />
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
      </div>

      {/* 3-Tab CBT Mode Switcher: Full UTME Mock, Real Past Questions, AI Infinite Practice */}
      <div
        role="tablist"
        aria-label="CBT Examination Mode"
        className="liquid-glass rounded-3xl p-2.5 grid md:grid-cols-3 gap-2.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={isUtmeMockMode}
          onClick={() => {
            if (!hasProAccess) {
              onTriggerUpgrade?.(
                'Full 4-Subject UTME Mock (/400)',
                'Simulate the real JAMB CBT hall with Use of English + 3 electives, scientific calculator, and /400 aggregate scoring. Unlock with Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
              );
              return;
            }
            handleEnterUtmeMockMode();
          }}
          className={`p-4 rounded-2xl text-left transition-all flex items-start gap-3 border ${
            isUtmeMockMode
              ? 'bg-emerald-50 dark:bg-emerald-500/16 text-zinc-950 dark:text-white border-emerald-300 dark:border-emerald-500/60 shadow-glow-emerald'
              : 'bg-zinc-50 dark:bg-white/[0.03] text-zinc-700 dark:text-zinc-300 border-transparent hover:border-zinc-300 dark:hover:border-white/15 hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
              isUtmeMockMode
                ? 'bg-amber-500 text-white dark:text-[#181002] border-amber-500 dark:border-amber-400 shadow-glow-gold'
                : 'bg-amber-50 dark:bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-300 dark:border-amber-500/30'
            }`}
          >
            {!hasProAccess ? (
              <Lock className="w-5 h-5" />
            ) : (
              <Trophy className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-extrabold leading-tight text-zinc-950 dark:text-white">
                Full UTME Mock
              </span>
              {!hasProAccess && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-400/60 dark:border-amber-500/40">
                  <Lock className="w-2.5 h-2.5" />
                  <span>PRO</span>
                </span>
              )}
              <span
                className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-500/35"
              >
                4 Subjects • /400
              </span>
            </div>
            <p
              className={`text-[11px] mt-1 leading-relaxed ${
                isUtmeMockMode ? 'text-zinc-700 dark:text-zinc-300' : 'text-zinc-500 dark:text-zinc-400'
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
          className={`p-4 rounded-2xl text-left transition-all flex items-start gap-3 border ${
            isPastQuestionsMode
              ? 'bg-emerald-50 dark:bg-emerald-500/16 text-zinc-950 dark:text-white border-emerald-300 dark:border-emerald-500/60 shadow-glow-emerald'
              : 'bg-zinc-50 dark:bg-white/[0.03] text-zinc-700 dark:text-zinc-300 border-transparent hover:border-zinc-300 dark:hover:border-white/15 hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
              isPastQuestionsMode
                ? 'bg-emerald-500 text-white border-emerald-300 dark:border-emerald-500/60 shadow-glow-emerald'
                : 'bg-zinc-50 dark:bg-white/[0.06] text-emerald-700 dark:text-emerald-400 border-zinc-200 dark:border-white/12'
            }`}
          >
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-extrabold leading-tight text-zinc-950 dark:text-white">
                Real Past Questions
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                  isPastQuestionsMode
                    ? 'bg-emerald-50 dark:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/35'
                    : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/25'
                }`}
              >
                Verified Archive
              </span>
            </div>
            <p
              className={`text-[11px] mt-1 leading-relaxed ${
                isPastQuestionsMode ? 'text-zinc-700 dark:text-zinc-300' : 'text-zinc-500 dark:text-zinc-400'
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
          className={`p-4 rounded-2xl text-left transition-all flex items-start gap-3 border ${
            isAiInfiniteMode
              ? 'bg-emerald-50 dark:bg-emerald-500/16 text-zinc-950 dark:text-white border-emerald-300 dark:border-emerald-500/60 shadow-glow-emerald'
              : 'bg-zinc-50 dark:bg-white/[0.03] text-zinc-700 dark:text-zinc-300 border-transparent hover:border-zinc-300 dark:hover:border-white/15 hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
              isAiInfiniteMode
                ? 'bg-emerald-500 text-white border-emerald-300 dark:border-emerald-500/60 shadow-glow-emerald'
                : 'bg-zinc-50 dark:bg-white/[0.06] text-emerald-700 dark:text-emerald-300 border-zinc-200 dark:border-white/12'
            }`}
          >
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-extrabold leading-tight text-zinc-950 dark:text-white">
                AI Infinite Practice
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                  isAiInfiniteMode
                    ? 'bg-emerald-50 dark:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/35'
                    : 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-500/30'
                }`}
              >
                JSS1–SS3
              </span>
            </div>
            <p
              className={`text-[11px] mt-1 leading-relaxed ${
                isAiInfiniteMode ? 'text-zinc-700 dark:text-zinc-300' : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              Fresh exam-grade questions generated dynamically by Gemini across every NAPPS/NERDC class and topic.
            </p>
          </div>
        </button>
      </div>

      {/* Saved Offline Packs Library */}
      {onPracticeOfflinePack && onDeleteOfflinePack && (
        <SavedOfflinePacksSection
          packs={offlinePacks}
          isOffline={isOffline}
          onPracticePack={onPracticeOfflinePack}
          onDeletePack={onDeleteOfflinePack}
        />
      )}

      {/* Inline Setup Error Banner */}
      {setupError && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-500/15 border border-red-300 dark:border-red-500/35 backdrop-blur-md rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-red-700 dark:text-red-400">
                Could Not Load Past Questions Paper
              </h3>
              <p className="text-xs text-red-700 dark:text-red-300 leading-relaxed">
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
                className="liquid-btn-cobalt inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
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
                className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-white/10 border border-red-300 dark:border-red-500/30 text-xs font-bold text-red-700 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-500/25 transition-colors"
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
              <section className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-white/10">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Step 1 • Official 4-Subject JAMB Combination
                    </span>
                    <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white mt-0.5">
                      Confirm Your 4 UTME Subjects
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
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
                        className="px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-white/[0.06] hover:bg-emerald-50 dark:hover:bg-emerald-500/20 text-zinc-800 dark:text-zinc-200 hover:text-emerald-700 dark:hover:text-emerald-300 border border-zinc-200 dark:border-white/12 hover:border-emerald-400 dark:hover:border-emerald-500/40 text-[11px] font-extrabold transition-all"
                      >
                        {track}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3.5">
                  {/* Locked Compulsory Use of English */}
                  <div className="p-4 rounded-2xl border border-emerald-300 dark:border-emerald-500/50 bg-emerald-50 dark:bg-emerald-500/12 shadow-glow-emerald space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        <Lock className="w-3.5 h-3.5" />
                        Subject 1 • Compulsory
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500 text-white text-[10px] font-mono font-extrabold tabular-nums">
                        {activeUtmePreset.englishCount} Qs • /100
                      </span>
                    </div>
                    <p className="text-base font-extrabold text-zinc-950 dark:text-white">
                      {UTME_COMPULSORY_SUBJECT}
                    </p>
                    <p className="text-[11px] text-zinc-700 dark:text-zinc-300 font-medium">
                      Required for all JAMB UTME candidates
                    </p>
                  </div>

                  {/* 3 Swappable Elective Slots */}
                  {([0, 1, 2] as const).map((slotIdx) => {
                    const currentVal = utmeElectives[slotIdx];
                    return (
                      <div
                        key={`utme-elective-${slotIdx}`}
                        className="p-4 rounded-2xl border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-white/[0.04] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`utme-elective-select-${slotIdx}`}
                            className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                          >
                            Subject {slotIdx + 2} • Elective {slotIdx + 1}
                          </label>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 text-[10px] font-mono font-extrabold tabular-nums">
                            {activeUtmePreset.electiveCount} Qs • /100
                          </span>
                        </div>

                        <select
                          id={`utme-elective-select-${slotIdx}`}
                          value={currentVal}
                          onChange={(e) =>
                            handleUtmeElectiveSwap(slotIdx, e.target.value)
                          }
                          className="liquid-input w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold"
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
              <section className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-4">
                <div className="pb-3 border-b border-zinc-200 dark:border-white/10">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Step 2 • Mock Question Source
                  </span>
                  <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white mt-0.5">
                    Choose Question Bank Engine
                  </h2>
                </div>

                <div className="grid sm:grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    aria-pressed={practiceSource === 'past_questions'}
                    onClick={() => handleUtmeSourceChange('past_questions')}
                    className={`p-4 rounded-2xl border text-left transition-all space-y-1.5 ${
                      practiceSource === 'past_questions'
                        ? 'border-emerald-300 dark:border-emerald-500/70 bg-emerald-50 dark:bg-emerald-500/15 shadow-glow-emerald'
                        : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] hover:border-zinc-300 dark:hover:border-white/25 hover:bg-zinc-100 dark:hover:bg-white/[0.07]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-extrabold text-zinc-950 dark:text-white">
                        <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        Real Past Questions (ALOC)
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 text-[10px] font-extrabold">
                        UTME Archive
                      </span>
                    </div>
                    <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      Authentic verified JAMB UTME past questions batched cleanly across all 4 subjects.
                    </p>
                  </button>

                  <button
                    type="button"
                    aria-pressed={practiceSource === 'ai_infinite'}
                    onClick={() => handleUtmeSourceChange('ai_infinite')}
                    className={`p-4 rounded-2xl border text-left transition-all space-y-1.5 ${
                      practiceSource === 'ai_infinite'
                        ? 'border-emerald-300 dark:border-emerald-500/70 bg-emerald-50 dark:bg-emerald-500/15 shadow-glow-emerald'
                        : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] hover:border-zinc-300 dark:hover:border-white/25 hover:bg-zinc-100 dark:hover:bg-white/[0.07]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-extrabold text-zinc-950 dark:text-white">
                        <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        AI Infinite Practice (Gemini)
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500 text-white text-[10px] font-extrabold">
                        100% Fresh
                      </span>
                    </div>
                    <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      Brand-new UTME-standard questions generated per subject in safe batches with zero repeats.
                    </p>
                  </button>
                </div>

                {practiceSource === 'past_questions' && (
                  <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div>
                        <label
                          htmlFor="utme-mock-year-select"
                          className="text-xs font-extrabold text-zinc-950 dark:text-white block"
                        >
                          UTME Past Paper Year
                        </label>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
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
                      className="liquid-input px-4 py-2.5 rounded-xl text-xs font-extrabold min-w-[180px]"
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
              <section className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-4">
                <div className="pb-3 border-b border-zinc-200 dark:border-white/10">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Step 3 • Mock Length &amp; Timing Preset
                  </span>
                  <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white mt-0.5">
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
                        className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2.5 ${
                          isSelected
                            ? 'border-emerald-300 dark:border-emerald-500/70 bg-emerald-50 dark:bg-emerald-500/15 shadow-glow-emerald'
                            : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] hover:border-zinc-300 dark:hover:border-white/25 hover:bg-zinc-100 dark:hover:bg-white/[0.07]'
                        }`}
                      >
                        <div className="space-y-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                              isSelected
                                ? 'bg-emerald-500 text-white'
                                : 'bg-emerald-50 dark:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-500/30'
                            }`}
                          >
                            {preset.badge}
                          </span>
                          <h3 className="text-sm sm:text-base font-extrabold text-zinc-950 dark:text-white">
                            {preset.label}
                          </h3>
                        </div>
                        <p className="text-[11px] text-zinc-700 dark:text-zinc-300 leading-relaxed">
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
              <section className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-white/10">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Step 1 • Official Examination Board &amp; Year
                    </span>
                    <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white mt-0.5">
                      Choose Exam Body &amp; Paper Year
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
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
                        className={`p-4 rounded-2xl border text-left transition-all ${
                          isSelected
                            ? 'border-emerald-300 dark:border-emerald-500/70 bg-emerald-50 dark:bg-emerald-500/15 shadow-glow-emerald'
                            : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] hover:border-zinc-300 dark:hover:border-white/25 hover:bg-zinc-100 dark:hover:bg-white/[0.07]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-zinc-950 dark:text-white">
                            {board.label}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                              isSelected
                                ? 'bg-emerald-500 text-white'
                                : 'bg-emerald-50 dark:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-500/30'
                            }`}
                          >
                            {board.shortLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                          {board.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Year Selector */}
                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div>
                      <label
                        htmlFor="past-exam-year-select"
                        className="text-xs font-extrabold text-zinc-950 dark:text-white block"
                      >
                        Examination Year (1998 – 2025)
                      </label>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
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
                    className="liquid-input px-4 py-2.5 rounded-xl text-xs font-extrabold min-w-[180px]"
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
              <section className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-white/10">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Step 2 • Verified Archive Subjects ({ALOC_ARCHIVE_SUBJECTS.length} Supported)
                    </span>
                    <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white mt-0.5">
                      Select Subject for {activeBoardMeta.label}
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Looking for JSS1–JSS3 or specialized subjects like Further Maths or Data Processing? Switch to{' '}
                      <button
                        type="button"
                        onClick={() => handleSwitchPracticeSource('ai_infinite')}
                        className="font-extrabold text-emerald-600 dark:text-emerald-400 hover:underline"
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
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 transition-all border ${
                            alocCategory === cat
                              ? 'bg-emerald-50 dark:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-500/40'
                              : 'bg-zinc-50 dark:bg-white/[0.04] text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-white/10 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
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
                    <Search className="w-4 h-4 text-zinc-500 dark:text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={alocSearch}
                      onChange={(e) => setAlocSearch(e.target.value)}
                      placeholder="Search archive subjects..."
                      className="liquid-input w-full pl-9 pr-3.5 py-2 rounded-xl text-xs font-semibold"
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
                        className={`p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2 ${
                          isSelected
                            ? 'border-emerald-300 dark:border-emerald-500/70 bg-emerald-50 dark:bg-emerald-500/15 shadow-glow-emerald'
                            : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] hover:border-zinc-300 dark:hover:border-white/25 hover:bg-zinc-100 dark:hover:bg-white/[0.07]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-extrabold ${
                              isSelected
                                ? 'bg-emerald-500 text-white'
                                : 'bg-emerald-50 dark:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-500/30'
                            }`}
                          >
                            {sub.code}
                          </span>
                          <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
                            {sub.category}
                          </span>
                        </div>
                        <span className="text-xs sm:text-sm font-extrabold text-zinc-950 dark:text-white leading-snug">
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
                hasProAccess={hasProAccess}
                freeRemainingToday={freeRemainingToday}
                onTriggerUpgrade={onTriggerUpgrade}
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
          <div className="liquid-glass-elevated text-zinc-950 dark:text-white rounded-3xl p-6 sm:p-7 space-y-6 relative overflow-hidden">
            <div className="absolute -top-24 -right-24 w-56 h-56 rounded-full bg-emerald-50 dark:bg-emerald-500/12 blur-3xl pointer-events-none" />
            <div className="pb-4 border-b border-zinc-200 dark:border-white/10 relative z-10">
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                {isUtmeMockMode
                  ? 'JAMB UTME 4-Subject Mock'
                  : isPastQuestionsMode
                  ? 'Verified Past Paper Mode'
                  : 'AI Infinite Practice Mode'}
              </span>
              <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white mt-1">
                {isUtmeMockMode ? 'UTME Mock Summary' : 'Configuration Summary'}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                {isUtmeMockMode
                  ? `${activeUtmePreset.label} • Aggregate Score out of 400`
                  : isPastQuestionsMode
                  ? `${activeBoardMeta.label} • ${
                      pastExamYear === 'any' ? 'Any Year (Mixed)' : pastExamYear
                    }`
                  : `Available Question Pool: ${maxAvailableQuestions} Questions`}
              </p>
            </div>

            <div className="space-y-3 text-xs relative z-10">
              {isUtmeMockMode ? (
                <>
                  {/* 4 UTME Subjects Breakdown */}
                  <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/10 space-y-2">
                    <div className="flex items-center justify-between text-zinc-700 dark:text-zinc-300 font-bold">
                      <span className="flex items-center gap-1.5">
                        <Trophy className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        4 UTME Subjects
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-300 font-extrabold">
                        100 pts each
                      </span>
                    </div>
                    <div className="space-y-1.5 pt-1">
                      {[UTME_COMPULSORY_SUBJECT, ...utmeElectives].map(
                        (sub, idx) => (
                          <div
                            key={`${sub}-${idx}`}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/8 text-[11px]"
                          >
                            <span className="font-extrabold text-zinc-950 dark:text-white truncate">
                              {idx + 1}. {sub}
                            </span>
                            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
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
                  <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/10 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 font-bold">
                      <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      Question Source
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-extrabold text-[11px]">
                      {practiceSource === 'past_questions'
                        ? 'Real Past Qs (ALOC)'
                        : 'AI Infinite (Gemini)'}
                    </span>
                  </div>

                  {/* Scoring Scale */}
                  <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/10 flex items-center justify-between">
                    <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 font-bold">
                      <GraduationCap className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      Scoring Scale
                    </span>
                    <span className="text-sm font-mono font-extrabold text-zinc-950 dark:text-white">
                      Aggregate / 400
                    </span>
                  </div>
                </>
              ) : isPastQuestionsMode ? (
                <>
                  {/* Exam Board & Year */}
                  <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/10 flex items-center justify-between">
                    <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 font-bold">
                      <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      Exam Board
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-extrabold">
                      {activeBoardMeta.label}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/10 flex items-center justify-between">
                    <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 font-bold">
                      <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      Paper Year
                    </span>
                    <span className="text-sm font-extrabold text-zinc-950 dark:text-white">
                      {pastExamYear === 'any' ? 'Any Year (Mixed)' : pastExamYear}
                    </span>
                  </div>

                  {/* Selected Subject */}
                  <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/10 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300 font-bold">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Subject
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-white/[0.08] border border-zinc-200 dark:border-white/12 text-zinc-950 dark:text-white font-extrabold text-[11px]">
                      {selectedPastSubject}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  {/* Class Level */}
                  <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/10 flex items-center justify-between">
                    <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 font-bold">
                      <GraduationCap className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      Class Level
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-extrabold">
                      {config.classLevel}
                    </span>
                  </div>

                  {/* Selected Subjects */}
                  <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/10 space-y-2">
                    <div className="flex items-center justify-between text-zinc-700 dark:text-zinc-300 font-bold">
                      <span className="flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Selected Subject(s)
                      </span>
                      <span className="text-zinc-950 dark:text-white font-mono font-extrabold tabular-nums">
                        {config.selectedSubjects.length}
                      </span>
                    </div>
                    {config.selectedSubjects.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1 max-h-28 overflow-y-auto">
                        {config.selectedSubjects.map((sub) => (
                          <span
                            key={sub}
                            className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-white/[0.08] border border-zinc-200 dark:border-white/12 text-zinc-950 dark:text-white font-extrabold text-[11px]"
                          >
                            {sub}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-red-700 dark:text-red-400 font-bold">
                        No subject selected
                      </p>
                    )}
                  </div>

                  {/* Syllabus Topic Scope */}
                  <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/10 space-y-2">
                    <div className="flex items-center justify-between text-zinc-700 dark:text-zinc-300 font-bold">
                      <span className="flex items-center gap-1.5">
                        <ListChecks className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Syllabus Scope
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-300 font-extrabold">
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
                              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                {subject}
                              </p>
                            )}
                            <div className="flex flex-wrap gap-1">
                              {topics.map((topic) => (
                                <span
                                  key={`${subject}-${topic}`}
                                  className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-semibold text-[10px] leading-snug"
                                >
                                  {topic}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Testing across all official {config.classLevel} syllabus topics
                      </p>
                    )}
                  </div>
                </>
              )}

              {/* Number of Questions */}
              <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/10 flex items-center justify-between">
                <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 font-bold">
                  <Hash className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Number of Questions
                </span>
                <span className="text-sm font-mono font-extrabold text-zinc-950 dark:text-white tabular-nums">
                  {isUtmeMockMode
                    ? `${activeUtmePreset.totalQuestions} Questions`
                    : `${config.questionCount} / ${maxAvailableQuestions}`}
                </span>
              </div>

              {/* Examination Mode */}
              <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/10 flex items-center justify-between">
                <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 font-bold">
                  <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Examination Mode
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 font-extrabold">
                  {isUtmeMockMode
                    ? 'Timed JAMB CBT Hall'
                    : config.mode === 'practice'
                    ? 'Practice Mode'
                    : 'Timed Mock CBT'}
                </span>
              </div>

              {/* Duration */}
              <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/10 flex items-center justify-between">
                <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 font-bold">
                  <Timer className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Allocated Duration
                </span>
                <span className="text-sm font-mono font-extrabold text-zinc-950 dark:text-white tabular-nums">
                  {isUtmeMockMode
                    ? `${activeUtmePreset.durationMinutes} Minutes`
                    : config.mode === 'practice'
                    ? `${config.durationMinutes} Mins (Untimed Pace)`
                    : `${config.durationMinutes} Minutes`}
                </span>
              </div>
            </div>

            {!isConfigValid ? (
              <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-500/18 border border-red-300 dark:border-red-500/35 text-xs text-red-700 dark:text-red-400 font-semibold space-y-1 relative z-10">
                <p className="font-extrabold text-red-700 dark:text-red-400">Action Required:</p>
                {subjectError && <p>• {subjectError}</p>}
                {questionError && <p>• {questionError}</p>}
                {durationError && <p>• {durationError}</p>}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 relative z-10">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>All configuration parameters validated.</span>
              </div>
            )}

            <div className="space-y-2.5 relative z-10">
              {!hasProAccess && freeRemainingToday <= 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    onTriggerUpgrade?.(
                      'Daily Free Limit Reached (15 / 15)',
                      "You've used your 15 free questions for today — unlock unlimited practice from ₦1,000/week or invite a friend for +1 Hour Pro."
                    )
                  }
                  className="w-full py-4 px-6 rounded-2xl text-sm font-extrabold bg-amber-500 hover:bg-amber-400 text-zinc-950 flex items-center justify-center gap-2 transition-colors"
                >
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Daily Limit Reached (15/15) — Unlock Pro</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!isConfigValid || isSavingOfflinePack}
                  onClick={() => {
                    if (!hasProAccess && config.questionCount > freeRemainingToday) {
                      onTriggerUpgrade?.(
                        'Unlock Unlimited Practice Questions',
                        `You have ${freeRemainingToday} free questions left today. Choose ${freeRemainingToday} or fewer questions, or upgrade to Weekly Pro (₦1,000) for unlimited practice.`
                      );
                      return;
                    }
                    onStartExam();
                  }}
                  className="liquid-btn-primary w-full py-4 px-6 rounded-2xl text-sm font-extrabold disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-2"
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
              )}

              {!isUtmeMockMode && onSavePackForOffline && (
                <button
                  type="button"
                  disabled={
                    hasProAccess &&
                    (!isConfigValid || isSavingOfflinePack || isOffline)
                  }
                  onClick={() => {
                    if (!hasProAccess) {
                      onTriggerUpgrade?.(
                        'Offline / Low-Data Practice Mode',
                        'Download question packs while online and take timed CBT exams with zero internet, then auto-sync scores later. Unlock with Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
                      );
                      return;
                    }
                    onSavePackForOffline();
                  }}
                  title={
                    !hasProAccess
                      ? 'Pro feature — unlock Offline Practice Mode'
                      : isOffline
                      ? 'Reconnect to the internet to download new offline packs'
                      : 'Download this question set to your device for zero-data CBT practice'
                  }
                  className={`liquid-btn-ghost w-full py-3.5 px-5 rounded-2xl text-xs sm:text-sm font-extrabold disabled:opacity-45 disabled:pointer-events-none flex items-center justify-center gap-2 border ${
                    !hasProAccess
                      ? 'border-amber-400/50 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-500/12'
                      : 'border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/15'
                  }`}
                >
                  {!hasProAccess ? (
                    <>
                      <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>Save Pack for Offline</span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/60 text-[10px] font-extrabold uppercase">
                        PRO
                      </span>
                    </>
                  ) : isSavingOfflinePack ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-600 dark:text-emerald-400" />
                      <span>Downloading Offline Pack...</span>
                    </>
                  ) : isOffline ? (
                    <>
                      <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>Offline — Connect to Save New Pack</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Save Pack for Offline</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="liquid-glass rounded-2xl p-4 flex items-start gap-2.5 text-[11px] text-zinc-700 dark:text-zinc-300">
            <ShieldAlert className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              {isUtmeMockMode ? (
                <>
                  <strong className="text-zinc-950 dark:text-white">Real JAMB CBT Hall Experience:</strong> Switch freely between all 4 subject tabs, use the built-in scientific calculator, and recover your exam automatically if you refresh mid-test.
                </>
              ) : isPastQuestionsMode ? (
                <>
                  <strong className="text-zinc-950 dark:text-white">Official Past Questions Archive:</strong> Verified{' '}
                  {activeBoardMeta.label} questions are cached for 24 hours with
                  shuffled A–D options and on-demand Gemini Teacher explanations.
                </>
              ) : (
                <>
                  <strong className="text-zinc-950 dark:text-white">Unified NAPPS/NERDC Curriculum:</strong>{' '}
                  {config.classLevel} provides{' '}
                  <strong className="text-zinc-950 dark:text-white">{subjects.length} syllabus subjects</strong> with fresh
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