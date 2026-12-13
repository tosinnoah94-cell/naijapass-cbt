import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Info,
  Eye,
  EyeOff,
  AlertTriangle,
  RotateCcw,
  Play,
  Trash2,
  Clock,
  WifiOff,
  X,
  Sparkles,
  Loader2,
} from 'lucide-react';
import {
  ActiveExamSessionDraft,
  CBTQuestion,
  CBTSubjectId,
  CBTOptionKey,
  ClassLevelId,
  ExamStage,
  ExamConfiguration,
  PastQuestionExamBoard,
  CBTPracticeSource,
} from '../types';
import {
  isValidClassLevel,
  getDefaultSubjectForClass,
} from '../data/curriculumData';
import {
  getSubjectsForClass,
  getAvailablePoolCount,
  runCurriculumArchitectureAudit,
} from '../data/cbtQuestions';
import { useExamTimer } from '../hooks/useExamTimer';
import { recordCompletedExamSession } from '../services/progressStorage';
import { storageService } from '../services/storageService';
import {
  explainQuestionWithGeminiTeacher,
  fetchRealPastQuestions,
  generateDynamicCBTExam,
  generateUtmeMockExam,
  getDefaultUtmeElectivesForProfile,
  GeminiQuestionExplanation,
  PAST_EXAM_BOARDS,
  UTME_COMPULSORY_SUBJECT,
  UTME_MOCK_PRESETS,
} from '../services/cbtGeminiClient';
import { useAuth } from '../context/AuthContext';
import ExamSetup from '../components/cbt/ExamSetup';
import ExamHeader from '../components/cbt/ExamHeader';
import CBTCalculator from '../components/cbt/CBTCalculator';
import QuestionView from '../components/cbt/QuestionView';
import QuestionPalette from '../components/cbt/QuestionPalette';
import SubmitModal from '../components/cbt/SubmitModal';
import ExamResults from '../components/cbt/ExamResults';
import SkeletonLoader from '../components/SkeletonLoader';
import MathText from '../components/MathText';

export default function ExamEngine() {
  useEffect(() => {
    runCurriculumArchitectureAudit();
  }, []);

  const [searchParams, setSearchParams] = useSearchParams();
  const { profile: authProfile } = useAuth();
  const initialClassParam = searchParams.get('class');
  const initialSubjectParam = searchParams.get('subject');
  const initialTopicParam = searchParams.get('topic');
  const initialSourceParam = searchParams.get('source');
  const initialBoardParam = searchParams.get('board');
  const initialModeParam = searchParams.get('mode');

  const isInitialUtmeMock =
    initialModeParam === 'utme-mock' ||
    initialSubjectParam === 'Full 4-Subject UTME Mock';

  const initialPracticeSource: CBTPracticeSource =
    initialSourceParam === 'past_questions'
      ? 'past_questions'
      : isInitialUtmeMock
      ? 'past_questions'
      : 'ai_infinite';

  const initialPastExamBoard: PastQuestionExamBoard =
    initialBoardParam === 'wassce' ||
    initialBoardParam === 'neco' ||
    initialBoardParam === 'post-utme' ||
    initialBoardParam === 'utme'
      ? initialBoardParam
      : 'utme';

  // Read saved student profile for default class level and core subjects
  const savedStudentProfile = useMemo(
    () => storageService.getStudentProfile(),
    []
  );

  const effectiveCoreSubjects = useMemo(
    () =>
      authProfile?.core_subjects && authProfile.core_subjects.length > 0
        ? authProfile.core_subjects
        : savedStudentProfile.targetSubjects,
    [authProfile?.core_subjects, savedStudentProfile.targetSubjects]
  );

  const effectiveDepartment =
    authProfile?.department || savedStudentProfile.department;

  const initialClassLevel: ClassLevelId = isInitialUtmeMock
    ? 'SS3'
    : isValidClassLevel(initialClassParam)
    ? initialClassParam
    : authProfile?.class_level || savedStudentProfile.classLevel || 'SS1';

  const initialClassSubjects = useMemo(
    () => getSubjectsForClass(initialClassLevel),
    [initialClassLevel]
  );

  const initialSelectedSubjects = useMemo<CBTSubjectId[]>(() => {
    if (isInitialUtmeMock) {
      const electives = getDefaultUtmeElectivesForProfile({
        profileSubjects: effectiveCoreSubjects,
        department: effectiveDepartment,
        source: initialPracticeSource,
      });
      return [UTME_COMPULSORY_SUBJECT, ...electives];
    }

    const validIds = new Set(initialClassSubjects.map((s) => s.id));
    if (initialSubjectParam) {
      const requested = initialSubjectParam
        .split(',')
        .map((s: string) => s.trim())
        .filter((s: string) => validIds.has(s));
      if (requested.length > 0) return requested;
    }

    // Default Exam Settings: Pre-select the student's core subjects from their profile
    const profileCoreSubjects = effectiveCoreSubjects
      .filter((s: string) => validIds.has(s))
      .slice(0, 4);
    if (profileCoreSubjects.length > 0) {
      return profileCoreSubjects;
    }

    return [getDefaultSubjectForClass(initialClassLevel)];
  }, [
    isInitialUtmeMock,
    effectiveCoreSubjects,
    effectiveDepartment,
    initialPracticeSource,
    initialSubjectParam,
    initialClassSubjects,
    initialClassLevel,
  ]);

  const initialSelectedTopics = useMemo<Record<CBTSubjectId, string[]>>(() => {
    if (!initialTopicParam || initialSelectedSubjects.length !== 1) return {};
    const primarySubject = initialSelectedSubjects[0];
    const subjectMeta = initialClassSubjects.find(
      (s) => s.id === primarySubject
    );
    if (!subjectMeta) return {};

    const matchedTopics = subjectMeta.topics.filter(
      (t) =>
        t.toLowerCase() === initialTopicParam.toLowerCase() ||
        t.toLowerCase().includes(initialTopicParam.toLowerCase())
    );

    return matchedTopics.length > 0 ? { [primarySubject]: matchedTopics } : {};
  }, [initialTopicParam, initialSelectedSubjects, initialClassSubjects]);

  const initialPoolSize = useMemo(
    () =>
      getAvailablePoolCount(
        initialClassLevel,
        initialSelectedSubjects,
        initialSelectedTopics
      ),
    [initialClassLevel, initialSelectedSubjects, initialSelectedTopics]
  );

  const [stage, setStage] = useState<ExamStage>('setup');
  const [isPreparingPaper, setIsPreparingPaper] = useState<boolean>(false);
  const [preparingMessage, setPreparingMessage] = useState<string>(
    'Generating your unique exam paper from the NAPPS/WAEC syllabus...'
  );
  const [offlineFallbackNotice, setOfflineFallbackNotice] = useState<
    string | null
  >(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [practiceAiExplanations, setPracticeAiExplanations] = useState<
    Record<string, GeminiQuestionExplanation>
  >({});
  const [explainingQuestionId, setExplainingQuestionId] = useState<
    string | null
  >(null);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [showTopicInExam, setShowTopicInExam] = useState<boolean>(false);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState<boolean>(false);
  const [config, setConfig] = useState<ExamConfiguration>({
    classLevel: initialClassLevel,
    selectedSubjects: initialSelectedSubjects,
    selectedTopics: initialSelectedTopics,
    questionCount: isInitialUtmeMock
      ? UTME_MOCK_PRESETS.quick_40.totalQuestions
      : Math.min(
          Math.max(1, initialPoolSize),
          initialSelectedSubjects.length > 1 ? 40 : 20
        ),
    mode: 'timed_mock',
    durationMinutes: isInitialUtmeMock
      ? UTME_MOCK_PRESETS.quick_40.durationMinutes
      : initialSelectedSubjects.length > 1
      ? 30
      : 15,
    practiceSource: initialPracticeSource,
    pastExamBoard: initialPastExamBoard,
    pastExamYear: 'any',
    isUtmeMock: isInitialUtmeMock,
    utmeMockPreset: 'quick_40',
  });

  const [pendingRecoveryDraft, setPendingRecoveryDraft] =
    useState<ActiveExamSessionDraft | null>(() =>
      storageService.getActiveExamSession()
    );
  const [resumedQuestions, setResumedQuestions] = useState<
    CBTQuestion[] | null
  >(null);

  const availableSubjectsForClass = useMemo(
    () => getSubjectsForClass(config.classLevel),
    [config.classLevel]
  );

  const handleUpdateConfig = useCallback(
    (updated: ExamConfiguration) => {
      setConfig(updated);
      const nextQuery: Record<string, string> = {
        class: updated.classLevel,
      };
      if (updated.selectedSubjects.length > 0) {
        nextQuery.subject = updated.selectedSubjects.join(',');
      }
      if (
        updated.selectedSubjects.length === 1 &&
        updated.selectedTopics?.[updated.selectedSubjects[0]]?.length === 1
      ) {
        nextQuery.topic = updated.selectedTopics[updated.selectedSubjects[0]][0];
      }
      setSearchParams(nextQuery, { replace: true });
    },
    [setSearchParams]
  );

  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, CBTOptionKey>>({});
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState<boolean>(false);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [elapsedPracticeSeconds, setElapsedPracticeSeconds] =
    useState<number>(0);

  const hasRecordedSessionRef = useRef<boolean>(false);
  const generationRunIdRef = useRef<number>(0);
  const [activeGeneratedQuestions, setActiveGeneratedQuestions] = useState<
    CBTQuestion[]
  >([]);

  const sessionQuestions = resumedQuestions || activeGeneratedQuestions;

  const currentQuestion = sessionQuestions[currentIndex] || sessionQuestions[0];
  const totalExamSeconds = config.durationMinutes * 60;

  const subjectRanges = useMemo(() => {
    return config.selectedSubjects
      .map((subject: string) => {
        let startIndex = -1;
        let endIndex = -1;
        let answeredInSubject = 0;
        let totalInSubject = 0;

        sessionQuestions.forEach((q, idx) => {
          if (q.subject === subject) {
            if (startIndex === -1) startIndex = idx;
            endIndex = idx;
            totalInSubject += 1;
            if (answers[q.id]) answeredInSubject += 1;
          }
        });

        return {
          subject,
          startIndex,
          endIndex,
          answeredInSubject,
          totalInSubject,
        };
      })
      .filter((r) => r.totalInSubject > 0);
  }, [config.selectedSubjects, sessionQuestions, answers]);

  const handleTimeUp = useCallback(() => {
    storageService.clearActiveExamSession();
    setPendingRecoveryDraft(null);
    setIsCalculatorOpen(false);
    setIsSubmitted(true);
    setIsSubmitModalOpen(false);
    setStage('results');
  }, []);

  const { remainingSeconds, formattedTime, isLowTime, resetTimer } =
    useExamTimer({
      initialSeconds: totalExamSeconds,
      isActive:
        stage === 'active' && config.mode === 'timed_mock' && !isSubmitted,
      onTimeUp: handleTimeUp,
    });

  const timeSpentSeconds =
    config.mode === 'timed_mock'
      ? Math.max(0, totalExamSeconds - remainingSeconds)
      : elapsedPracticeSeconds;

  const remainingSecondsRef = useRef<number>(remainingSeconds);
  const elapsedPracticeSecondsRef = useRef<number>(elapsedPracticeSeconds);
  const lastTimerPersistAtRef = useRef<number>(0);

  useEffect(() => {
    remainingSecondsRef.current = remainingSeconds;
  }, [remainingSeconds]);

  useEffect(() => {
    elapsedPracticeSecondsRef.current = elapsedPracticeSeconds;
  }, [elapsedPracticeSeconds]);

  const persistCurrentActiveSnapshot = useCallback(() => {
    if (
      stage !== 'active' ||
      isSubmitted ||
      isPreparingPaper ||
      sessionQuestions.length === 0
    ) {
      return;
    }

    storageService.saveActiveExamSession({
      savedAtIso: new Date().toISOString(),
      config,
      questions: sessionQuestions,
      answers,
      flaggedIds,
      currentIndex,
      remainingSeconds: remainingSecondsRef.current,
      elapsedPracticeSeconds: elapsedPracticeSecondsRef.current,
    });
    lastTimerPersistAtRef.current = Date.now();
  }, [
    stage,
    isSubmitted,
    isPreparingPaper,
    config,
    sessionQuestions,
    answers,
    flaggedIds,
    currentIndex,
  ]);

  // Save immediately whenever answers, flags, question index, or question paper change
  useEffect(() => {
    persistCurrentActiveSnapshot();
  }, [persistCurrentActiveSnapshot]);

  // Throttle timer-only writes to every 5 seconds to avoid excessive localStorage churn
  useEffect(() => {
    if (
      stage !== 'active' ||
      isSubmitted ||
      isPreparingPaper ||
      sessionQuestions.length === 0
    ) {
      return;
    }

    if (Date.now() - lastTimerPersistAtRef.current >= 5000) {
      persistCurrentActiveSnapshot();
    }
  }, [
    remainingSeconds,
    elapsedPracticeSeconds,
    stage,
    isSubmitted,
    isPreparingPaper,
    sessionQuestions.length,
    persistCurrentActiveSnapshot,
  ]);

  // Flush exact remaining time right before a page refresh or tab close
  useEffect(() => {
    if (
      stage !== 'active' ||
      isSubmitted ||
      isPreparingPaper ||
      sessionQuestions.length === 0
    ) {
      return;
    }

    const handlePageFlush = () => {
      persistCurrentActiveSnapshot();
    };

    window.addEventListener('beforeunload', handlePageFlush);
    window.addEventListener('pagehide', handlePageFlush);
    return () => {
      window.removeEventListener('beforeunload', handlePageFlush);
      window.removeEventListener('pagehide', handlePageFlush);
    };
  }, [
    stage,
    isSubmitted,
    isPreparingPaper,
    sessionQuestions.length,
    persistCurrentActiveSnapshot,
  ]);

  const submitExam = useCallback(() => {
    storageService.clearActiveExamSession();
    setPendingRecoveryDraft(null);
    setIsCalculatorOpen(false);

    if (!hasRecordedSessionRef.current && sessionQuestions.length > 0) {
      hasRecordedSessionRef.current = true;
      recordCompletedExamSession({
        classLevel: config.classLevel,
        selectedSubjects: config.selectedSubjects,
        mode: config.mode,
        questions: sessionQuestions,
        answers,
        timeSpentSeconds,
        isUtmeMock: Boolean(config.isUtmeMock),
      });
    }
    setIsSubmitted(true);
    setIsSubmitModalOpen(false);
    setStage('results');
  }, [
    config.classLevel,
    config.selectedSubjects,
    config.mode,
    config.isUtmeMock,
    sessionQuestions,
    answers,
    timeSpentSeconds,
  ]);

  useEffect(() => {
    if (
      stage === 'results' &&
      !hasRecordedSessionRef.current &&
      sessionQuestions.length > 0
    ) {
      storageService.clearActiveExamSession();
      setPendingRecoveryDraft(null);
      setIsCalculatorOpen(false);
      hasRecordedSessionRef.current = true;
      recordCompletedExamSession({
        classLevel: config.classLevel,
        selectedSubjects: config.selectedSubjects,
        mode: config.mode,
        questions: sessionQuestions,
        answers,
        timeSpentSeconds,
        isUtmeMock: Boolean(config.isUtmeMock),
      });
    }
  }, [
    stage,
    config.classLevel,
    config.selectedSubjects,
    config.mode,
    config.isUtmeMock,
    sessionQuestions,
    answers,
    timeSpentSeconds,
  ]);

  useEffect(() => {
    if (stage !== 'active' || config.mode !== 'practice' || isSubmitted) return;
    const timer = window.setInterval(() => {
      setElapsedPracticeSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stage, config.mode, isSubmitted]);

  const startExamSession = async () => {
    const runId = generationRunIdRef.current + 1;
    generationRunIdRef.current = runId;

    storageService.clearActiveExamSession();
    setPendingRecoveryDraft(null);
    setResumedQuestions(null);
    setOfflineFallbackNotice(null);
    setSetupError(null);
    setPracticeAiExplanations({});
    setExplainingQuestionId(null);
    setExplainError(null);
    setIsCalculatorOpen(false);

    const isUtmeMock = Boolean(config.isUtmeMock);
    const isPastQuestions = config.practiceSource === 'past_questions';
    const activeBoard = config.pastExamBoard || 'utme';
    const activeYear = config.pastExamYear || 'any';
    const boardLabel =
      PAST_EXAM_BOARDS.find((b) => b.id === activeBoard)?.label || 'UTME';

    setPreparingMessage(
      isUtmeMock
        ? `Preparing your 4-Subject JAMB UTME Mock (${config.questionCount} questions across 4 subjects)...`
        : isPastQuestions
        ? `Loading verified ${boardLabel}${
            activeYear !== 'any' ? ` ${activeYear}` : ''
          } past questions from the archive...`
        : 'Generating your unique exam paper from the NAPPS/WAEC syllabus...'
    );
    setIsPreparingPaper(true);
    hasRecordedSessionRef.current = false;
    setIsSubmitted(false);
    setCurrentIndex(0);
    setAnswers({});
    setFlaggedIds([]);
    setElapsedPracticeSeconds(0);
    setIsSubmitModalOpen(false);
    resetTimer(config.durationMinutes * 60);

    if (isUtmeMock) {
      try {
        const utmeResult = await generateUtmeMockExam({
          subjects: config.selectedSubjects,
          presetId: config.utmeMockPreset || 'quick_40',
          source: config.practiceSource || 'past_questions',
          pastExamYear: activeYear,
          onProgress: (msg) => {
            if (generationRunIdRef.current === runId) {
              setPreparingMessage(msg);
            }
          },
        });

        if (generationRunIdRef.current !== runId) {
          return;
        }

        setActiveGeneratedQuestions(utmeResult.questions);
        setOfflineFallbackNotice(utmeResult.notice || null);
        resetTimer(config.durationMinutes * 60);
        setIsPreparingPaper(false);
        setStage('active');
      } catch (err: unknown) {
        if (generationRunIdRef.current !== runId) {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Could not prepare the 4-subject UTME mock paper. Please retry or switch question source.';
        setSetupError(message);
        setIsPreparingPaper(false);
        setStage('setup');
      }
      return;
    }

    if (isPastQuestions) {
      try {
        const subjectToFetch = config.selectedSubjects[0] || 'Use of English';
        const pastResult = await fetchRealPastQuestions({
          subject: subjectToFetch,
          examType: activeBoard,
          year: activeYear,
          questionCount: config.questionCount,
          classLevel: config.classLevel,
        });

        if (generationRunIdRef.current !== runId) {
          return;
        }

        setActiveGeneratedQuestions(pastResult.questions);
        resetTimer(config.durationMinutes * 60);
        setIsPreparingPaper(false);
        setStage('active');
      } catch (err: unknown) {
        if (generationRunIdRef.current !== runId) {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Could not load real past questions from the ALOC archive.';
        setSetupError(message);
        setIsPreparingPaper(false);
        setStage('setup');
      }
      return;
    }

    const result = await generateDynamicCBTExam({
      classLevel: config.classLevel,
      selectedSubjects: config.selectedSubjects,
      selectedTopics: config.selectedTopics,
      questionCount: config.questionCount,
      onProgress: (msg) => {
        if (generationRunIdRef.current === runId) {
          setPreparingMessage(msg);
        }
      },
    });

    if (generationRunIdRef.current !== runId) {
      return;
    }

    setActiveGeneratedQuestions(result.questions);

    if (result.source === 'offline_fallback') {
      setOfflineFallbackNotice(
        'Offline fallback mode active — live AI question generation was temporarily unavailable, so a shuffled paper was prepared from your local syllabus bank.'
      );
    } else if (result.source === 'hybrid') {
      setOfflineFallbackNotice(
        'Hybrid paper mode — fresh AI questions were supplemented with shuffled local syllabus questions to complete your requested count.'
      );
    } else {
      setOfflineFallbackNotice(null);
    }

    resetTimer(config.durationMinutes * 60);
    setIsPreparingPaper(false);
    setStage('active');
  };

  const handleExplainPracticeQuestion = async (
    question: CBTQuestion,
    selectedOpt?: CBTOptionKey
  ) => {
    if (explainingQuestionId === question.id) return;
    setExplainingQuestionId(question.id);
    setExplainError(null);
    try {
      const result = await explainQuestionWithGeminiTeacher({
        subject: question.subject,
        question: question.questionText,
        options: question.options,
        correctOption: question.correctOption,
        studentSelectedOption: selectedOpt || null,
        sourceBadge: question.sourceBadge,
      });
      setPracticeAiExplanations((prev) => ({
        ...prev,
        [question.id]: result,
      }));
    } catch (err: unknown) {
      setExplainError(
        err instanceof Error
          ? err.message
          : 'Unable to load Gemini Teacher explanation right now.'
      );
    } finally {
      setExplainingQuestionId(null);
    }
  };

  const handleResumePreviousSession = () => {
    if (!pendingRecoveryDraft) return;

    const draft = pendingRecoveryDraft;
    hasRecordedSessionRef.current = false;
    setConfig(draft.config);
    setResumedQuestions(draft.questions);
    setAnswers(draft.answers || {});
    setFlaggedIds(draft.flaggedIds || []);
    setCurrentIndex(
      Math.min(
        Math.max(0, draft.currentIndex || 0),
        Math.max(0, draft.questions.length - 1)
      )
    );
    setElapsedPracticeSeconds(draft.elapsedPracticeSeconds || 0);
    resetTimer(
      draft.remainingSeconds > 0
        ? draft.remainingSeconds
        : draft.config.durationMinutes * 60
    );
    setIsSubmitted(false);
    setIsSubmitModalOpen(false);
    setPendingRecoveryDraft(null);
    setStage('active');
  };

  const handleDiscardPreviousSession = () => {
    storageService.clearActiveExamSession();
    setPendingRecoveryDraft(null);
    setResumedQuestions(null);
  };

  const handleResetToDefaultConfiguration = () => {
    storageService.clearActiveExamSession();
    setPendingRecoveryDraft(null);
    setResumedQuestions(null);
    const profile = storageService.getStudentProfile();
    const defaultSub =
      profile.targetSubjects[0] ||
      getDefaultSubjectForClass(profile.classLevel);
    handleUpdateConfig({
      classLevel: profile.classLevel,
      selectedSubjects: [defaultSub],
      selectedTopics: {},
      questionCount: 20,
      mode: 'timed_mock',
      durationMinutes: 15,
    });
    setStage('setup');
  };

  const handleSelectOption = useCallback(
    (option: CBTOptionKey) => {
      if (stage !== 'active' || isSubmitted || !currentQuestion) return;
      setAnswers((prev) => ({
        ...prev,
        [currentQuestion.id]: option,
      }));
    },
    [stage, isSubmitted, currentQuestion]
  );

  const handleClearOption = useCallback(() => {
    if (stage !== 'active' || isSubmitted || !currentQuestion) return;
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
  }, [stage, isSubmitted, currentQuestion]);

  const handleToggleFlag = useCallback(() => {
    if (stage !== 'active' || isSubmitted || !currentQuestion) return;
    setFlaggedIds((prev) =>
      prev.includes(currentQuestion.id)
        ? prev.filter((id) => id !== currentQuestion.id)
        : [...prev, currentQuestion.id]
    );
  }, [stage, isSubmitted, currentQuestion]);

  const handlePrev = useCallback(() => {
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : prev));
  }, []);

  const handleNext = useCallback(() => {
    setCurrentIndex((prev) =>
      prev < sessionQuestions.length - 1 ? prev + 1 : prev
    );
  }, [sessionQuestions.length]);

  useEffect(() => {
    if (
      stage !== 'active' ||
      isSubmitModalOpen ||
      isSubmitted ||
      isCalculatorOpen
    ) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      const key = e.key.toUpperCase();
      if (key === 'A' || key === 'B' || key === 'C' || key === 'D') {
        handleSelectOption(key as CBTOptionKey);
      } else if (key === 'N' || e.key === 'ArrowRight') {
        handleNext();
      } else if (key === 'P' || e.key === 'ArrowLeft') {
        handlePrev();
      } else if (key === 'R') {
        handleToggleFlag();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    stage,
    isSubmitModalOpen,
    isSubmitted,
    isCalculatorOpen,
    handleSelectOption,
    handleNext,
    handlePrev,
    handleToggleFlag,
  ]);

  const answeredCount = Object.keys(answers).length;

  const currentSubjectLabel: CBTSubjectId =
    currentQuestion?.subject ||
    config.selectedSubjects[0] ||
    getDefaultSubjectForClass(config.classLevel);
  const currentAnswer = currentQuestion
    ? answers[currentQuestion.id]
    : undefined;

  const practiceFormattedTime = `${String(
    Math.floor(elapsedPracticeSeconds / 60)
  ).padStart(2, '0')}:${String(elapsedPracticeSeconds % 60).padStart(2, '0')}`;

  return (
    <div className="min-h-screen bg-brand-bg text-slate-900 flex flex-col">
      {stage === 'active' && !isPreparingPaper && (
        <ExamHeader
          currentSubject={
            config.isUtmeMock
              ? currentSubjectLabel
              : `${config.classLevel} • ${currentSubjectLabel}`
          }
          activeSubjectId={currentSubjectLabel}
          subjectRanges={subjectRanges}
          mode={config.mode}
          isUtmeMock={Boolean(config.isUtmeMock)}
          formattedTime={
            config.mode === 'practice'
              ? `Elapsed ${practiceFormattedTime}`
              : formattedTime
          }
          isLowTime={config.mode === 'timed_mock' && isLowTime}
          answeredCount={answeredCount}
          totalQuestions={sessionQuestions.length}
          isCalculatorOpen={isCalculatorOpen}
          onToggleCalculator={() => setIsCalculatorOpen((prev) => !prev)}
          onJumpToSubject={(idx) => setCurrentIndex(idx)}
          onRequestSubmit={() => setIsSubmitModalOpen(true)}
        />
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8">
        {isPreparingPaper && (
          <SkeletonLoader
            type="question"
            message={preparingMessage}
          />
        )}

        {!isPreparingPaper && stage === 'setup' && pendingRecoveryDraft && (
          <div
            role="region"
            aria-label="Resume Unfinished Exam"
            className="max-w-4xl mx-auto mb-6 bg-brand-navy text-white rounded-3xl p-6 sm:p-7 shadow-lg border-2 border-brand-green/60 flex flex-col md:flex-row md:items-center justify-between gap-6"
          >
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-green/20 text-brand-green text-xs font-extrabold">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Unfinished Exam Saved</span>
                </span>
                {pendingRecoveryDraft.config.isUtmeMock && (
                  <span className="px-2.5 py-1 rounded-full bg-amber-400/20 text-amber-200 text-xs font-extrabold">
                    4-Subject UTME Mock (/400)
                  </span>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold">
                Resume Unfinished Exam
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                <strong>
                  {pendingRecoveryDraft.config.isUtmeMock
                    ? pendingRecoveryDraft.config.selectedSubjects.join(' • ')
                    : `${pendingRecoveryDraft.config.classLevel} • ${pendingRecoveryDraft.config.selectedSubjects.join(', ')}`}
                </strong>{' '}
                (
                {pendingRecoveryDraft.config.isUtmeMock
                  ? 'JAMB UTME Timed Mock'
                  : pendingRecoveryDraft.config.mode === 'timed_mock'
                  ? 'Timed Mock CBT'
                  : 'Practice Mode'}
                ) —{' '}
                <span className="text-brand-green font-bold">
                  {Object.keys(pendingRecoveryDraft.answers || {}).length} of{' '}
                  {pendingRecoveryDraft.questions.length} Saved Answers
                </span>{' '}
                • Question {(pendingRecoveryDraft.currentIndex || 0) + 1} •{' '}
                {pendingRecoveryDraft.config.mode === 'timed_mock'
                  ? `${Math.floor(
                      pendingRecoveryDraft.remainingSeconds / 60
                    )}m ${
                      pendingRecoveryDraft.remainingSeconds % 60
                    }s remaining`
                  : `${Math.floor(
                      (pendingRecoveryDraft.elapsedPracticeSeconds || 0) / 60
                    )}m ${
                      (pendingRecoveryDraft.elapsedPracticeSeconds || 0) % 60
                    }s elapsed`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleResumePreviousSession}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-brand-green hover:bg-brand-greenDark text-white text-xs sm:text-sm font-extrabold shadow-sm transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume Exam</span>
              </button>

              <button
                type="button"
                onClick={handleDiscardPreviousSession}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-rose-600/90 text-white border border-white/15 text-xs sm:text-sm font-extrabold transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Discard</span>
              </button>
            </div>
          </div>
        )}

        {!isPreparingPaper && stage === 'setup' && (
          <ExamSetup
            subjects={availableSubjectsForClass}
            config={config}
            profileCoreSubjects={effectiveCoreSubjects}
            profileDepartment={effectiveDepartment}
            onUpdateConfig={handleUpdateConfig}
            onStartExam={startExamSession}
            setupError={setupError}
            onDismissSetupError={() => setSetupError(null)}
          />
        )}

        {!isPreparingPaper &&
          stage === 'active' &&
          sessionQuestions.length === 0 && (
            <div className="max-w-xl mx-auto bg-white rounded-3xl border border-rose-200 p-8 text-center space-y-4 shadow-xs">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-extrabold text-brand-navy">
                Unable to Generate Question Paper
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                No syllabus questions matched the current subject or topic
                filter. Reset your configuration to load the verified{' '}
                {config.classLevel} curriculum pool.
              </p>
              <button
                type="button"
                onClick={handleResetToDefaultConfiguration}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-brand-navy text-white text-xs font-extrabold hover:bg-brand-green transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restore Default Exam Configuration</span>
              </button>
            </div>
          )}

        {!isPreparingPaper && stage === 'active' && currentQuestion && (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-4">
              {offlineFallbackNotice && (
                <div
                  role="status"
                  className="flex items-start justify-between gap-3 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200/90 text-xs text-amber-900"
                >
                  <div className="flex items-start gap-2.5">
                    <WifiOff className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <p className="font-semibold leading-relaxed">
                      {offlineFallbackNotice}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOfflineFallbackNotice(null)}
                    aria-label="Dismiss offline mode notice"
                    className="p-1 rounded-lg text-amber-700 hover:bg-amber-100 transition-colors shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {config.mode === 'practice' && (
                <div className="flex items-center justify-between gap-2 bg-white px-4 py-2.5 rounded-2xl border border-slate-200/80 text-xs">
                  <span className="font-bold text-slate-500">
                    Keyboard Shortcuts:{' '}
                    <strong className="text-brand-navy">A–D</strong> Select •{' '}
                    <strong className="text-brand-navy">N / P</strong> Navigate
                    • <strong className="text-brand-navy">R</strong> Flag
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTopicInExam((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-brand-bg border border-slate-200 text-xs font-bold text-slate-700 hover:text-brand-navy transition-colors shrink-0"
                  >
                    {showTopicInExam ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-brand-navy" />
                        <span>Hide Topic</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5 text-brand-green" />
                        <span>Show Topic</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <QuestionView
                question={currentQuestion}
                classLevel={config.classLevel}
                questionIndex={currentIndex}
                totalQuestions={sessionQuestions.length}
                selectedOption={currentAnswer}
                isFlagged={flaggedIds.includes(currentQuestion.id)}
                showTopicLabel={
                  config.mode === 'practice' && showTopicInExam
                }
                onSelectOption={handleSelectOption}
                onClearOption={handleClearOption}
                onToggleFlag={handleToggleFlag}
                onPrev={handlePrev}
                onNext={handleNext}
                onRequestSubmit={() => setIsSubmitModalOpen(true)}
              />

              {config.mode === 'practice' && currentAnswer && (
                <div
                  className={`p-5 rounded-3xl border-2 space-y-2 ${
                    currentAnswer === currentQuestion.correctOption
                      ? 'bg-brand-green/10 border-brand-green/40 text-brand-navy'
                      : 'bg-amber-50 border-amber-300 text-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
                    {currentAnswer === currentQuestion.correctOption ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-brand-green" />
                        <span className="text-brand-green">
                          Correct Answer ({currentQuestion.correctOption})
                        </span>
                      </>
                    ) : (
                      <>
                        <Info className="w-4 h-4 text-amber-600" />
                        <span className="text-amber-800">
                          Correct Option is {currentQuestion.correctOption} (You
                          selected {currentAnswer})
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm leading-relaxed">
                    <strong>Explanation: </strong>
                    <MathText text={currentQuestion.explanation} />
                  </p>

                  {currentQuestion.isRealPastQuestion && (
                    <div className="pt-2 space-y-2.5">
                      {!practiceAiExplanations[currentQuestion.id] ? (
                        <button
                          type="button"
                          disabled={explainingQuestionId === currentQuestion.id}
                          onClick={() =>
                            handleExplainPracticeQuestion(
                              currentQuestion,
                              currentAnswer
                            )
                          }
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-navy hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-extrabold transition-colors"
                        >
                          {explainingQuestionId === currentQuestion.id ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-green" />
                              <span>Asking Gemini Teacher...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3.5 h-3.5 text-brand-green" />
                              <span>Explain with Gemini Teacher</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <div className="p-4 rounded-2xl bg-white border border-brand-green/30 space-y-2 text-xs sm:text-sm text-slate-800">
                          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-brand-green">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Gemini Teacher Breakdown</span>
                          </div>
                          <p className="leading-relaxed whitespace-pre-line">
                            <MathText
                              text={
                                practiceAiExplanations[currentQuestion.id]
                                  .explanation
                              }
                            />
                          </p>
                          {practiceAiExplanations[currentQuestion.id]
                            .commonTrap && (
                            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-2.5 leading-relaxed">
                              <strong>Exam Trap: </strong>
                              <MathText
                                text={
                                  practiceAiExplanations[currentQuestion.id]
                                    .commonTrap
                                }
                              />
                            </p>
                          )}
                        </div>
                      )}

                      {explainError && (
                        <p className="text-xs font-semibold text-rose-700">
                          {explainError}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="lg:col-span-4">
              <QuestionPalette
                questions={sessionQuestions}
                currentIndex={currentIndex}
                answers={answers}
                flaggedIds={flaggedIds}
                onSelectQuestion={setCurrentIndex}
              />
            </div>
          </div>
        )}

        {!isPreparingPaper && stage === 'results' && (
          <ExamResults
            selectedSubjects={config.selectedSubjects}
            questions={sessionQuestions}
            answers={answers}
            flaggedIds={flaggedIds}
            timeSpentSeconds={timeSpentSeconds}
            isUtmeMock={Boolean(config.isUtmeMock)}
            onRetake={startExamSession}
            onReconfigure={() => {
              storageService.clearActiveExamSession();
              setPendingRecoveryDraft(null);
              setResumedQuestions(null);
              setIsSubmitted(false);
              setIsCalculatorOpen(false);
              setStage('setup');
            }}
          />
        )}
      </main>

      {stage === 'active' && !isPreparingPaper && (
        <CBTCalculator
          isOpen={isCalculatorOpen}
          onClose={() => setIsCalculatorOpen(false)}
        />
      )}

      <SubmitModal
        isOpen={isSubmitModalOpen}
        totalQuestions={sessionQuestions.length}
        answeredCount={answeredCount}
        flaggedCount={flaggedIds.length}
        isSubmitting={isSubmitted}
        onCancel={() => setIsSubmitModalOpen(false)}
        onConfirmSubmit={submitExam}
      />
    </div>
  );
}