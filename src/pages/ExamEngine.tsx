import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
  Crown,
  Lock,
  ChevronLeft,
  ChevronRight,
  Send,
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
import ExamSetup, {
  calculateSuggestedDuration,
} from '../components/cbt/ExamSetup';
import ExamHeader from '../components/cbt/ExamHeader';
import CBTCalculator from '../components/cbt/CBTCalculator';
import QuestionView from '../components/cbt/QuestionView';
import QuestionPalette from '../components/cbt/QuestionPalette';
import SubmitModal from '../components/cbt/SubmitModal';
import ExamResults, {
  type AdaptiveDrillLaunchSpec,
} from '../components/cbt/ExamResults';
import { formatFriendlyAiError } from '../utils/aiErrorFormatting';
import SkeletonLoader from '../components/SkeletonLoader';
import MathText from '../components/MathText';
import RichExplanationRenderer from '../components/RichExplanationRenderer';
import BackButton from '../components/BackButton';
import {
  OfflineQuestionPack,
  deleteOfflinePack,
  enqueueOfflineExam,
  getOfflinePackById,
  getOfflinePacks,
  saveOfflinePack,
  subscribeOfflinePacks,
} from '../services/offlinePackService';
import {
  FREE_DAILY_QUESTION_LIMIT,
  getFreeQuestionsUsedToday,
  getRemainingFreeQuestionsToday,
  recordFreeQuestionsUsed,
  subscribeFreeTierUsage,
} from '../services/freeTierService';
import UpgradePromptModal from '../components/UpgradePromptModal';

function formatClockSeconds(totalSecs: number): string {
  const safe = Math.max(0, Math.floor(totalSecs));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(
      2,
      '0'
    )}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function ExamEngine() {
  useEffect(() => {
    runCurriculumArchitectureAudit();
  }, []);

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    user,
    loading: authLoading,
    profile: authProfile,
    hasProAccess,
    checkSubscriptionExpiry,
  } = useAuth();

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/', { replace: true });
    }
  }, [authLoading, user, navigate]);
  const [freeUsedToday, setFreeUsedToday] = useState<number>(() =>
    getFreeQuestionsUsedToday()
  );
  const [upgradeModal, setUpgradeModal] = useState<{
    title: string;
    description: string;
  } | null>(null);

  const openUpgradeModal = useCallback((title: string, description: string) => {
    setUpgradeModal({ title, description });
  }, []);

  useEffect(() => {
    return subscribeFreeTierUsage((used) => {
      setFreeUsedToday(used);
    });
  }, []);

  const freeRemainingToday = Math.max(
    0,
    FREE_DAILY_QUESTION_LIMIT - freeUsedToday
  );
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
  const [practiceOfflineExplainIds, setPracticeOfflineExplainIds] = useState<
    Record<string, boolean>
  >({});
  const [explainingQuestionId, setExplainingQuestionId] = useState<
    string | null
  >(null);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [showTopicInExam, setShowTopicInExam] = useState<boolean>(false);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState<boolean>(false);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );
  const [offlinePacks, setOfflinePacks] = useState<OfflineQuestionPack[]>(() =>
    getOfflinePacks()
  );
  const [activeOfflinePack, setActiveOfflinePack] =
    useState<OfflineQuestionPack | null>(null);
  const [isSavingOfflinePack, setIsSavingOfflinePack] =
    useState<boolean>(false);
  const [packToast, setPackToast] = useState<string | null>(null);
  const [savedOfflinePendingSync, setSavedOfflinePendingSync] =
    useState<boolean>(false);
  const autoLaunchedPackRef = useRef<string | null>(null);
  const autoLaunchedDrillRef = useRef<string | null>(null);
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
  const [isExitModalOpen, setIsExitModalOpen] = useState<boolean>(false);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [submittedTimeSpentSeconds, setSubmittedTimeSpentSeconds] =
    useState<number>(0);

  const hasRecordedSessionRef = useRef<boolean>(false);
  const generationRunIdRef = useRef<number>(0);
  const [activeGeneratedQuestions, setActiveGeneratedQuestions] = useState<
    CBTQuestion[]
  >([]);

  const sessionQuestions = resumedQuestions || activeGeneratedQuestions;

  const currentQuestion = sessionQuestions[currentIndex] || sessionQuestions[0];
  const totalExamSeconds =
    config.adaptiveDrill?.exactDurationSeconds ?? config.durationMinutes * 60;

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

  const [timerSeedSeconds, setTimerSeedSeconds] =
    useState<number>(totalExamSeconds);
  const [practiceSeedElapsedSeconds, setPracticeSeedElapsedSeconds] =
    useState<number>(0);
  const [timerResetNonce, setTimerResetNonce] = useState<number>(0);

  const remainingSecondsRef = useRef<number>(totalExamSeconds);
  const elapsedPracticeSecondsRef = useRef<number>(0);

  const resetTimer = useCallback(
    (nextRemainingSeconds: number, nextPracticeElapsed = 0) => {
      const safeRemaining = Math.max(0, Math.floor(nextRemainingSeconds));
      const safePractice = Math.max(0, Math.floor(nextPracticeElapsed));
      remainingSecondsRef.current = safeRemaining;
      elapsedPracticeSecondsRef.current = safePractice;
      setTimerSeedSeconds(safeRemaining);
      setPracticeSeedElapsedSeconds(safePractice);
      setTimerResetNonce((n) => n + 1);
    },
    []
  );

  const computeCurrentTimeSpentSeconds = useCallback((): number => {
    return config.mode === 'timed_mock'
      ? Math.max(0, totalExamSeconds - remainingSecondsRef.current)
      : elapsedPracticeSecondsRef.current;
  }, [config.mode, totalExamSeconds]);

  const handleTimeUp = useCallback(() => {
    storageService.clearActiveExamSession();
    setPendingRecoveryDraft(null);
    setIsCalculatorOpen(false);
    setSubmittedTimeSpentSeconds(computeCurrentTimeSpentSeconds());
    setIsSubmitted(true);
    setIsSubmitModalOpen(false);
    setIsExitModalOpen(false);
    setStage('results');
  }, [computeCurrentTimeSpentSeconds]);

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

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    const unsubPacks = subscribeOfflinePacks((packs) => {
      setOfflinePacks(packs);
    });
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      unsubPacks();
    };
  }, []);

  const showPackToast = useCallback((message: string) => {
    setPackToast(message);
    window.setTimeout(() => {
      setPackToast((prev) => (prev === message ? null : prev));
    }, 4500);
  }, []);

  const recordExamWithOfflineQueue = useCallback(
    (resolvedTimeSpent: number) => {
      const recorded = recordCompletedExamSession({
        classLevel: config.classLevel,
        selectedSubjects: config.selectedSubjects,
        mode: config.mode,
        questions: sessionQuestions,
        answers,
        timeSpentSeconds: resolvedTimeSpent,
        isUtmeMock: Boolean(config.isUtmeMock),
      });

      const currentlyOffline =
        typeof navigator !== 'undefined' && navigator.onLine === false;

      if (currentlyOffline) {
        const missedIds = new Set(
          sessionQuestions
            .filter((q) => answers[q.id] !== q.correctOption)
            .map((q) => q.id)
        );
        const missedItems = storageService
          .getMistakeBank()
          .filter((item) => missedIds.has(item.questionId));
        enqueueOfflineExam(recorded, missedItems);
        setSavedOfflinePendingSync(true);
      } else {
        setSavedOfflinePendingSync(false);
      }
    },
    [
      config.classLevel,
      config.selectedSubjects,
      config.mode,
      config.isUtmeMock,
      sessionQuestions,
      answers,
    ]
  );

  const submitExam = useCallback(() => {
    storageService.clearActiveExamSession();
    setPendingRecoveryDraft(null);
    setIsCalculatorOpen(false);
    const resolvedSpent = computeCurrentTimeSpentSeconds();
    setSubmittedTimeSpentSeconds(resolvedSpent);

    if (!hasRecordedSessionRef.current && sessionQuestions.length > 0) {
      hasRecordedSessionRef.current = true;
      recordExamWithOfflineQueue(resolvedSpent);
    }
    setIsSubmitted(true);
    setIsSubmitModalOpen(false);
    setStage('results');
  }, [
    sessionQuestions.length,
    computeCurrentTimeSpentSeconds,
    recordExamWithOfflineQueue,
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
      const resolvedSpent = computeCurrentTimeSpentSeconds();
      setSubmittedTimeSpentSeconds(resolvedSpent);
      hasRecordedSessionRef.current = true;
      recordExamWithOfflineQueue(resolvedSpent);
    }
  }, [
    stage,
    sessionQuestions.length,
    computeCurrentTimeSpentSeconds,
    recordExamWithOfflineQueue,
  ]);

  // Keep Free-tier setup config within daily allowance and out of locked UTME Mock mode
  useEffect(() => {
    if (hasProAccess || stage !== 'setup') return;
    if (config.isUtmeMock) {
      setConfig((prev) => ({
        ...prev,
        isUtmeMock: false,
        questionCount: Math.min(
          prev.questionCount,
          Math.max(1, freeRemainingToday || FREE_DAILY_QUESTION_LIMIT)
        ),
      }));
      openUpgradeModal(
        'Full 4-Subject UTME Mock (/400)',
        'Simulate the real JAMB CBT hall with Use of English + 3 electives, scientific calculator, and /400 aggregate scoring. Unlock with Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
      );
      return;
    }
    if (freeRemainingToday > 0 && config.questionCount > freeRemainingToday) {
      setConfig((prev) => ({
        ...prev,
        questionCount: freeRemainingToday,
        durationMinutes: calculateSuggestedDuration(freeRemainingToday),
      }));
    }
  }, [hasProAccess, stage, config.isUtmeMock, config.questionCount, freeRemainingToday, openUpgradeModal]);

  const startExamSession = async () => {
    const justExpired = checkSubscriptionExpiry();
    const effectivePro = hasProAccess && !justExpired;
    const isUtmeMock = Boolean(config.isUtmeMock);

    if (!effectivePro) {
      if (isUtmeMock) {
        openUpgradeModal(
          'Full 4-Subject UTME Mock (/400)',
          'Simulate the real JAMB CBT hall with Use of English + 3 electives, scientific calculator, and /400 aggregate scoring. Unlock with Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
        );
        return;
      }

      const remainingNow = getRemainingFreeQuestionsToday();
      if (remainingNow <= 0) {
        openUpgradeModal(
          'Daily Free Limit Reached (15 / 15)',
          "You've used your 15 free questions for today — unlock unlimited practice from ₦1,000/week or invite a friend for +1 Hour Pro."
        );
        return;
      }

      if (config.questionCount > remainingNow) {
        openUpgradeModal(
          'Unlock Unlimited Practice Questions',
          `You have ${remainingNow} free questions remaining today. Select ${remainingNow} or fewer questions, or upgrade to Weekly Pro (₦1,000) for unlimited practice.`
        );
        return;
      }
    }

    const runId = generationRunIdRef.current + 1;
    generationRunIdRef.current = runId;

    storageService.clearActiveExamSession();
    setPendingRecoveryDraft(null);
    setResumedQuestions(null);
    setActiveOfflinePack(null);
    setSavedOfflinePendingSync(false);
    setOfflineFallbackNotice(null);
    setSetupError(null);
    setPracticeAiExplanations({});
    setPracticeOfflineExplainIds({});
    setExplainingQuestionId(null);
    setExplainError(null);
    setIsCalculatorOpen(false);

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
    setIsSubmitModalOpen(false);
    resetTimer(config.durationMinutes * 60, 0);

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

        if (!hasProAccess && pastResult.questions.length > 0) {
          recordFreeQuestionsUsed(pastResult.questions.length);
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
      difficultyFilter: config.adaptiveDrill?.targetDifficulty,
      onProgress: (msg) => {
        if (generationRunIdRef.current === runId) {
          setPreparingMessage(msg);
        }
      },
    });

    if (generationRunIdRef.current !== runId) {
      return;
    }

    if (!hasProAccess && result.questions.length > 0) {
      recordFreeQuestionsUsed(result.questions.length);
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

    resetTimer(
      config.adaptiveDrill?.exactDurationSeconds ?? config.durationMinutes * 60
    );
    setIsPreparingPaper(false);
    setStage('active');
  };

  const handleLaunchAdaptiveDrill = useCallback(
    async (spec: AdaptiveDrillLaunchSpec) => {
      const justExpired = checkSubscriptionExpiry();
      if (!hasProAccess || justExpired) {
        openUpgradeModal(
          `Adaptive Post-Exam Drills (${spec.label})`,
          'Unlock Foundation Builder, Targeted Gap Closer, and Chief Examiner Challenge drills tailored to your exam scores. Upgrade to Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
        );
        return;
      }
      const runId = generationRunIdRef.current + 1;
      generationRunIdRef.current = runId;

      storageService.clearActiveExamSession();
      setPendingRecoveryDraft(null);
      setResumedQuestions(null);
      setActiveOfflinePack(null);
      setSavedOfflinePendingSync(false);
      setOfflineFallbackNotice(null);
      setSetupError(null);
      setPracticeAiExplanations({});
      setPracticeOfflineExplainIds({});
      setExplainingQuestionId(null);
      setExplainError(null);
      setIsCalculatorOpen(false);

      const classSubjects = getSubjectsForClass(spec.classLevel);
      const matchedSubjectMeta = classSubjects.find(
        (s) => s.id.toLowerCase() === spec.subject.toLowerCase()
      );
      const resolvedSubject =
        matchedSubjectMeta?.id || spec.subject || getDefaultSubjectForClass(spec.classLevel);

      const matchedTopics: string[] = [];
      if (spec.targetTopics.length > 0 && matchedSubjectMeta) {
        spec.targetTopics.forEach((rawTopic) => {
          const norm = rawTopic.trim().toLowerCase();
          const shortNorm = norm.split(':')[0].split(',')[0].trim();
          const found = matchedSubjectMeta.topics.find((t) => {
            const tl = t.toLowerCase();
            return (
              tl === norm ||
              tl.includes(norm) ||
              (shortNorm.length >= 4 && tl.includes(shortNorm))
            );
          });
          if (found && !matchedTopics.includes(found)) {
            matchedTopics.push(found);
          }
        });
      }

      const selectedTopicsRecord: Record<CBTSubjectId, string[]> =
        matchedTopics.length > 0
          ? { [resolvedSubject]: matchedTopics }
          : spec.targetTopics.length > 0
          ? { [resolvedSubject]: spec.targetTopics }
          : {};

      const durationSeconds =
        spec.exactDurationSeconds ??
        Math.max(5, spec.questionCount) * 60;
      const durationMinutes = Math.max(1, Math.ceil(durationSeconds / 60));

      const nextConfig: ExamConfiguration = {
        classLevel: spec.classLevel,
        selectedSubjects: [resolvedSubject],
        selectedTopics: selectedTopicsRecord,
        questionCount: spec.questionCount,
        mode: spec.mode,
        durationMinutes,
        practiceSource: 'ai_infinite',
        pastExamBoard: config.pastExamBoard || 'utme',
        pastExamYear: config.pastExamYear || 'any',
        isUtmeMock: false,
        adaptiveDrill: {
          type: spec.type,
          label: spec.label,
          allowHints: spec.allowHints,
          exactDurationSeconds: spec.exactDurationSeconds,
          targetDifficulty: spec.targetDifficulty,
          targetTopics:
            matchedTopics.length > 0 ? matchedTopics : spec.targetTopics,
        },
      };

      setConfig(nextConfig);
      setPreparingMessage(
        spec.type === 'chief_examiner'
          ? `Preparing your Chief Examiner Challenge — ${spec.questionCount} Hard ${resolvedSubject} questions (45s each)...`
          : spec.type === 'foundation_builder'
          ? `Building your ${spec.questionCount}-question Foundation Builder drill for ${resolvedSubject}...`
          : spec.type === 'retention_check'
          ? `Loading your Quick ${spec.questionCount}-Question Retention Check...`
          : `Preparing your ${spec.questionCount}-question Targeted Gap Closer for ${resolvedSubject}...`
      );
      setIsPreparingPaper(true);
      hasRecordedSessionRef.current = false;
      setIsSubmitted(false);
      setCurrentIndex(0);
      setAnswers({});
      setFlaggedIds([]);
      setIsSubmitModalOpen(false);
      resetTimer(durationSeconds, 0);

      const result = await generateDynamicCBTExam({
        classLevel: spec.classLevel,
        selectedSubjects: [resolvedSubject],
        selectedTopics: selectedTopicsRecord,
        questionCount: spec.questionCount,
        difficultyFilter: spec.targetDifficulty,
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
          `Offline mode active — prepared your ${spec.label} from your local syllabus bank.`
        );
      } else {
        setOfflineFallbackNotice(null);
      }

      resetTimer(durationSeconds, 0);
      setIsPreparingPaper(false);
      setStage('active');
    },
    [
      checkSubscriptionExpiry,
      hasProAccess,
      openUpgradeModal,
      config.pastExamBoard,
      config.pastExamYear,
      resetTimer,
    ]
  );

  const handleLaunchOfflinePack = useCallback(
    (pack: OfflineQuestionPack) => {
      checkSubscriptionExpiry();
      if (!pack || !Array.isArray(pack.questions) || pack.questions.length === 0) {
        return;
      }

      generationRunIdRef.current += 1;
      storageService.clearActiveExamSession();
      setPendingRecoveryDraft(null);
      setResumedQuestions(null);
      setSetupError(null);
      setPracticeAiExplanations({});
      setPracticeOfflineExplainIds({});
      setExplainingQuestionId(null);
      setExplainError(null);
      setIsCalculatorOpen(false);
      setSavedOfflinePendingSync(false);

      const packSubjects: CBTSubjectId[] = [];
      pack.questions.forEach((q) => {
        if (q.subject && !packSubjects.includes(q.subject)) {
          packSubjects.push(q.subject);
        }
      });
      if (packSubjects.length === 0) {
        packSubjects.push(pack.subject || 'Use of English');
      }

      const durationMinutes = calculateSuggestedDuration(pack.questions.length);
      const nextConfig: ExamConfiguration = {
        classLevel: pack.classLevel || 'SS3',
        selectedSubjects: packSubjects,
        selectedTopics: {},
        questionCount: pack.questions.length,
        mode: config.mode === 'practice' ? 'practice' : 'timed_mock',
        durationMinutes,
        practiceSource:
          pack.source === 'past_questions' ? 'past_questions' : 'ai_infinite',
        pastExamBoard: config.pastExamBoard || 'utme',
        pastExamYear: config.pastExamYear || 'any',
        isUtmeMock: false,
      };

      setActiveOfflinePack(pack);
      setConfig(nextConfig);
      setActiveGeneratedQuestions(pack.questions);
      setOfflineFallbackNotice(
        `Offline Pack Active — ${pack.title} (${pack.questions.length} questions loaded locally with zero data usage).`
      );
      hasRecordedSessionRef.current = false;
      setIsSubmitted(false);
      setCurrentIndex(0);
      setAnswers({});
      setFlaggedIds([]);
      setIsSubmitModalOpen(false);
      resetTimer(durationMinutes * 60, 0);
      setIsPreparingPaper(false);
      setStage('active');
    },
    [
      checkSubscriptionExpiry,
      config.mode,
      config.pastExamBoard,
      config.pastExamYear,
      resetTimer,
    ]
  );

  // Auto-launch offline pack when navigated via /dashboard/practice?pack=<id>
  useEffect(() => {
    const packId = searchParams.get('pack');
    if (!packId || autoLaunchedPackRef.current === packId) return;
    const found = getOfflinePackById(packId);
    if (found) {
      autoLaunchedPackRef.current = packId;
      handleLaunchOfflinePack(found);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('pack');
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, handleLaunchOfflinePack, setSearchParams]);

  // Auto-launch Quick 5-Question Retention Check when navigated from Dashboard spaced-repetition nudge
  useEffect(() => {
    const drillParam = searchParams.get('drill');
    if (drillParam !== 'retention') return;
    const subjectParam = searchParams.get('subject');
    const topicParam = searchParams.get('topic');
    const classParam = searchParams.get('class');
    const countParam = Number(searchParams.get('count') || '5');
    const drillKey = `${classParam || ''}|${subjectParam || ''}|${topicParam || ''}|${countParam}`;
    if (!subjectParam || autoLaunchedDrillRef.current === drillKey) return;

    autoLaunchedDrillRef.current = drillKey;
    const targetClass: ClassLevelId = isValidClassLevel(classParam)
      ? classParam
      : config.classLevel;
    const questionCount = Number.isFinite(countParam)
      ? Math.min(10, Math.max(5, Math.round(countParam)))
      : 5;

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('drill');
    nextParams.delete('count');
    setSearchParams(nextParams, { replace: true });

    void handleLaunchAdaptiveDrill({
      type: 'retention_check',
      label: 'Quick 5-Question Retention Check',
      subject: subjectParam,
      classLevel: targetClass,
      targetTopics: topicParam ? [topicParam] : [],
      questionCount,
      mode: 'practice',
      allowHints: false,
      targetDifficulty: 'mixed',
    });
  }, [
    searchParams,
    config.classLevel,
    handleLaunchAdaptiveDrill,
    setSearchParams,
  ]);

  const handleSavePackForOffline = async () => {
    const justExpired = checkSubscriptionExpiry();
    if (!hasProAccess || justExpired) {
      openUpgradeModal(
        'Offline / Low-Data Practice Mode',
        'Download question packs while online and take full timed CBT exams with zero internet, then auto-sync your scores when you reconnect. Unlock with Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
      );
      return;
    }
    if (isSavingOfflinePack) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setSetupError(
        'You are currently offline. Reconnect to the internet to download a new question pack.'
      );
      return;
    }

    setSetupError(null);
    setIsSavingOfflinePack(true);

    try {
      const isPast = config.practiceSource === 'past_questions';
      const activeBoard = config.pastExamBoard || 'utme';
      const activeYear = config.pastExamYear || 'any';
      const boardMeta =
        PAST_EXAM_BOARDS.find((b) => b.id === activeBoard) ||
        PAST_EXAM_BOARDS[0];

      let fetchedQuestions: CBTQuestion[] = [];
      let subjectLabel = config.selectedSubjects[0] || 'Use of English';
      let examTypeLabel: string = config.classLevel;
      let packTitle = '';

      if (isPast) {
        const pastResult = await fetchRealPastQuestions({
          subject: subjectLabel,
          examType: activeBoard,
          year: activeYear,
          questionCount: config.questionCount,
          classLevel: config.classLevel,
        });
        fetchedQuestions = pastResult.questions;
        examTypeLabel =
          activeYear === 'any'
            ? boardMeta.label
            : `${boardMeta.shortLabel} ${activeYear}`;
        packTitle = `${subjectLabel} • ${examTypeLabel}`;
      } else {
        const aiResult = await generateDynamicCBTExam({
          classLevel: config.classLevel,
          selectedSubjects: config.selectedSubjects,
          selectedTopics: config.selectedTopics,
          questionCount: config.questionCount,
        });
        fetchedQuestions = aiResult.questions;
        subjectLabel =
          config.selectedSubjects.length === 1
            ? config.selectedSubjects[0]
            : `${config.selectedSubjects[0]} +${
                config.selectedSubjects.length - 1
              }`;
        examTypeLabel = `${config.classLevel} AI Practice`;
        packTitle = `${config.classLevel} ${subjectLabel} Practice`;
      }

      const saveRes = saveOfflinePack({
        title: packTitle,
        subject: subjectLabel,
        classLevel: config.classLevel,
        examType: examTypeLabel,
        source: isPast ? 'past_questions' : 'ai_practice',
        questions: fetchedQuestions,
      });

      if (!saveRes.ok || !saveRes.pack) {
        setSetupError(
          saveRes.error || 'Could not save this question pack for offline use.'
        );
      } else {
        showPackToast(
          `Saved ${saveRes.pack.questionCount} ${saveRes.pack.subject} questions for offline practice`
        );
      }
    } catch (err: unknown) {
      setSetupError(
        err instanceof Error
          ? err.message
          : 'Could not download this question pack right now. Please try again.'
      );
    } finally {
      setIsSavingOfflinePack(false);
    }
  };

  const handleDeleteOfflinePack = (packId: string) => {
    deleteOfflinePack(packId);
    if (activeOfflinePack?.id === packId) {
      setActiveOfflinePack(null);
    }
    showPackToast('Offline question pack removed from this device.');
  };

  const handleExplainPracticeQuestion = async (
    question: CBTQuestion,
    selectedOpt?: CBTOptionKey
  ) => {
    if (explainingQuestionId === question.id) return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setExplainError(null);
      setPracticeOfflineExplainIds((prev) => ({
        ...prev,
        [question.id]: true,
      }));
      setPracticeAiExplanations((prev) => ({
        ...prev,
        [question.id]: {
          explanation:
            question.explanation ||
            `The correct option is ${question.correctOption}: ${
              question.options[question.correctOption]
            }.`,
          commonTrap: '',
          keyTakeaway: '',
        },
      }));
      return;
    }

    setExplainingQuestionId(question.id);
    setExplainError(null);
    setPracticeOfflineExplainIds((prev) => {
      const next = { ...prev };
      delete next[question.id];
      return next;
    });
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
        formatFriendlyAiError(err, {
          fallbackMessage:
            'AI Teacher is busy right now — tap Retry in a few seconds.',
        })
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
    resetTimer(
      draft.remainingSeconds > 0
        ? draft.remainingSeconds
        : draft.config.durationMinutes * 60,
      draft.elapsedPracticeSeconds || 0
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
    if (!isExitModalOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsExitModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isExitModalOpen]);

  const handleConfirmExitExam = useCallback(() => {
    persistCurrentActiveSnapshot();
    setIsExitModalOpen(false);
    setIsCalculatorOpen(false);
    navigate('/dashboard');
  }, [persistCurrentActiveSnapshot, navigate]);

  useEffect(() => {
    if (
      stage !== 'active' ||
      isSubmitModalOpen ||
      isExitModalOpen ||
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
    isExitModalOpen,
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

  const handleToggleCalculator = useCallback(() => {
    setIsCalculatorOpen((prev) => !prev);
  }, []);

  const handleRequestSubmitModal = useCallback(() => {
    setIsSubmitModalOpen(true);
  }, []);

  const handleRequestExitModal = useCallback(() => {
    setIsExitModalOpen(true);
  }, []);

  return (
    <div className="min-h-[100dvh] liquid-canvas text-zinc-950 dark:text-white flex flex-col">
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
          timerInitialSeconds={timerSeedSeconds}
          practiceInitialElapsedSeconds={practiceSeedElapsedSeconds}
          timerResetNonce={timerResetNonce}
          timerIsActive={stage === 'active' && !isSubmitted && !isPreparingPaper}
          remainingSecondsRef={remainingSecondsRef}
          elapsedPracticeSecondsRef={elapsedPracticeSecondsRef}
          onTimeUp={handleTimeUp}
          onPersistTick={persistCurrentActiveSnapshot}
          answeredCount={answeredCount}
          currentIndex={currentIndex}
          totalQuestions={sessionQuestions.length}
          isCalculatorOpen={isCalculatorOpen}
          onToggleCalculator={handleToggleCalculator}
          onJumpToSubject={setCurrentIndex}
          onRequestSubmit={handleRequestSubmitModal}
          onRequestExit={handleRequestExitModal}
        />
      )}

      <main
        className={`flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 ${
          stage === 'active' && !isPreparingPaper ? 'pb-28 md:pb-8' : ''
        }`}
      >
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
            className="max-w-4xl mx-auto mb-6 liquid-glass-elevated rounded-3xl p-6 sm:p-7 border border-emerald-500/35 shadow-glow-emerald flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden"
          >
            <div className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
            <div className="space-y-2 relative z-10">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 text-xs font-extrabold">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Unfinished Exam Saved</span>
                </span>
                {pendingRecoveryDraft.config.isUtmeMock && (
                  <span className="px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/35 text-amber-700 dark:text-amber-400 text-xs font-extrabold">
                    4-Subject UTME Mock (/400)
                  </span>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-zinc-950 dark:text-white">
                Resume Unfinished Exam
              </h2>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed tabular-nums">
                <strong className="text-zinc-950 dark:text-white">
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
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">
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

            <div className="flex flex-wrap items-center gap-3 shrink-0 relative z-10">
              <button
                type="button"
                onClick={handleResumePreviousSession}
                className="liquid-btn-primary inline-flex items-center gap-2 px-6 py-3 rounded-xl text-xs sm:text-sm font-extrabold"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume Exam</span>
              </button>

              <button
                type="button"
                onClick={handleDiscardPreviousSession}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-zinc-100 dark:bg-white/[0.06] hover:bg-red-50 dark:hover:bg-red-500/20 text-zinc-700 dark:text-zinc-200 hover:text-red-700 dark:hover:text-red-300 border border-zinc-200 dark:border-white/15 hover:border-red-300 dark:hover:border-red-500/40 text-xs sm:text-sm font-extrabold transition-all"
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
            offlinePacks={offlinePacks}
            isSavingOfflinePack={isSavingOfflinePack}
            isOffline={isOffline}
            onSavePackForOffline={handleSavePackForOffline}
            onPracticeOfflinePack={handleLaunchOfflinePack}
            onDeleteOfflinePack={handleDeleteOfflinePack}
            hasProAccess={hasProAccess}
            freeUsedToday={freeUsedToday}
            freeRemainingToday={freeRemainingToday}
            onTriggerUpgrade={openUpgradeModal}
          />
        )}

        {!isPreparingPaper &&
          stage === 'active' &&
          sessionQuestions.length === 0 && (
            <div className="max-w-xl mx-auto liquid-glass-elevated rounded-3xl border border-red-300 dark:border-red-500/35 p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/35 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white">
                Unable to Generate Question Paper
              </h2>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                No syllabus questions matched the current subject or topic
                filter. Reset your configuration to load the verified{' '}
                {config.classLevel} curriculum pool.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <BackButton label="Back to Dashboard" to="/dashboard" />
                <button
                  type="button"
                  onClick={handleResetToDefaultConfiguration}
                  className="liquid-btn-primary inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-extrabold"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Restore Default Exam Configuration</span>
                </button>
              </div>
            </div>
          )}

        {!isPreparingPaper && stage === 'active' && currentQuestion && (
          <div className="grid lg:grid-cols-12 gap-6 items-start min-w-0 w-full">
            <div className="lg:col-span-8 space-y-4 min-w-0 w-full">
              {offlineFallbackNotice && (
                <div
                  role="status"
                  className="flex items-start justify-between gap-3 px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-500/12 border border-amber-300 dark:border-amber-500/35 text-xs text-amber-900 dark:text-amber-200 backdrop-blur-md"
                >
                  <div className="flex items-start gap-2.5">
                    <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <p className="font-semibold leading-relaxed">
                      {offlineFallbackNotice}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOfflineFallbackNotice(null)}
                    aria-label="Dismiss offline mode notice"
                    className="p-1 rounded-lg text-amber-700 dark:text-amber-200 hover:bg-amber-200/60 dark:hover:bg-amber-500/20 transition-colors shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {config.mode === 'practice' && (
                <div className="flex flex-wrap items-center justify-between gap-2 liquid-glass px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl text-xs">
                  <span className="hidden sm:inline font-semibold text-zinc-500 dark:text-zinc-400">
                    Keyboard Shortcuts:{' '}
                    <strong className="text-zinc-950 dark:text-white font-mono">A–D</strong> Select •{' '}
                    <strong className="text-zinc-950 dark:text-white font-mono">N / P</strong> Navigate
                    • <strong className="text-zinc-950 dark:text-white font-mono">R</strong> Flag
                  </span>
                  <span className="sm:hidden font-semibold text-zinc-500 dark:text-zinc-400">
                    Tap an option to check instantly
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTopicInExam((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-zinc-100 dark:bg-white/[0.06] hover:bg-zinc-200 dark:hover:bg-white/[0.12] border border-zinc-200 dark:border-white/12 text-xs font-bold text-zinc-700 dark:text-zinc-200 transition-colors shrink-0"
                  >
                    {showTopicInExam ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-300" />
                        <span>Hide Topic</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Show Topic</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {config.adaptiveDrill?.type === 'chief_examiner' && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-amber-50 dark:bg-amber-500/12 border border-amber-400/70 dark:border-amber-500/40 text-xs">
                  <span className="inline-flex items-center gap-2 font-extrabold text-amber-900 dark:text-amber-300">
                    <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>
                      Chief Examiner Challenge • 100% Hard • 45s / Question • No Hints
                    </span>
                  </span>
                  <span className="text-[11px] font-bold text-amber-800 dark:text-amber-200">
                    Score ≥ 80% for Gold Distinction Cleared Badge
                  </span>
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
                allowHints={Boolean(config.adaptiveDrill?.allowHints)}
                adaptiveDrillBadge={
                  config.adaptiveDrill
                    ? {
                        label: config.adaptiveDrill.label,
                        tone:
                          config.adaptiveDrill.type === 'chief_examiner'
                            ? 'gold'
                            : config.adaptiveDrill.type === 'foundation_builder'
                            ? 'amber'
                            : 'emerald',
                      }
                    : null
                }
                onSelectOption={handleSelectOption}
                onClearOption={handleClearOption}
                onToggleFlag={handleToggleFlag}
                onPrev={handlePrev}
                onNext={handleNext}
                onRequestSubmit={handleRequestSubmitModal}
              />

              {config.mode === 'practice' && currentAnswer && (
                <div
                  className={`p-5 rounded-3xl border backdrop-blur-md space-y-2.5 ${
                    currentAnswer === currentQuestion.correctOption
                      ? 'bg-emerald-50 dark:bg-emerald-500/12 border-emerald-300 dark:border-emerald-500/35 text-zinc-900 dark:text-zinc-100'
                      : 'bg-amber-50 dark:bg-amber-500/12 border-amber-300 dark:border-amber-500/35 text-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
                    {currentAnswer === currentQuestion.correctOption ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-emerald-800 dark:text-emerald-300">
                          Correct Answer ({currentQuestion.correctOption})
                        </span>
                      </>
                    ) : (
                      <>
                        <Info className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span className="text-amber-800 dark:text-amber-300">
                          Correct Option is {currentQuestion.correctOption} (You
                          selected {currentAnswer})
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-200 leading-relaxed">
                    <strong className="text-zinc-950 dark:text-white">Explanation: </strong>
                    <MathText text={currentQuestion.explanation} />
                  </p>

                  <div className="pt-2 space-y-2.5">
                    {!practiceAiExplanations[currentQuestion.id] ? (
                      <button
                        type="button"
                        disabled={
                          hasProAccess &&
                          explainingQuestionId === currentQuestion.id
                        }
                        onClick={() => {
                          if (!hasProAccess) {
                            openUpgradeModal(
                              'Gemini AI Teacher Step-by-Step Explanations',
                              'Unlock deep 5-part step-by-step solutions, Option-by-Option Breakdowns, and Chief Examiner Tips for every question. Upgrade to Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
                            );
                            return;
                          }
                          handleExplainPracticeQuestion(
                            currentQuestion,
                            currentAnswer
                          );
                        }}
                        className="liquid-btn-cobalt inline-flex items-center gap-2 px-4 py-2 rounded-xl disabled:opacity-60 text-xs font-extrabold"
                      >
                        {!hasProAccess ? (
                          <>
                            <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>Explain with Gemini Teacher</span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold uppercase">
                              PRO
                            </span>
                          </>
                        ) : explainingQuestionId === currentQuestion.id ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                            <span>Generating Full AI Teacher Lesson...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Explain with Gemini Teacher</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#09090B]/95 border border-emerald-300 dark:border-emerald-500/35 space-y-3.5 text-xs sm:text-sm text-zinc-700 dark:text-zinc-200">
                        <div className="flex items-center gap-1.5 pb-2 border-b border-zinc-200 dark:border-white/10 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Gemini Teacher Deep Breakdown</span>
                        </div>
                        <div className="max-h-[60vh] overflow-y-auto pr-1">
                          <RichExplanationRenderer
                            content={
                              practiceAiExplanations[currentQuestion.id]
                                .explanation
                            }
                          />
                        </div>
                        {practiceOfflineExplainIds[currentQuestion.id] && (
                          <p className="text-xs text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/12 border border-amber-300 dark:border-amber-500/35 rounded-xl p-2.5 leading-relaxed flex items-center gap-2">
                            <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>
                              You&apos;re offline — reconnect to generate an extended AI Teacher breakdown.
                            </span>
                          </p>
                        )}
                        {practiceAiExplanations[currentQuestion.id]
                          .commonTrap && (
                          <p className="text-xs sm:text-sm text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/12 border border-amber-300 dark:border-amber-500/35 rounded-xl p-3 leading-relaxed">
                            <strong className="text-amber-800 dark:text-amber-400">Exam Trap: </strong>
                            <MathText
                              text={
                                practiceAiExplanations[currentQuestion.id]
                                  .commonTrap
                              }
                            />
                          </p>
                        )}
                        {practiceAiExplanations[currentQuestion.id]
                          .keyTakeaway && (
                          <p className="text-xs sm:text-sm text-emerald-950 dark:text-emerald-100 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/30 rounded-xl p-3 leading-relaxed">
                            <strong className="text-emerald-800 dark:text-emerald-400">Key Exam Rule: </strong>
                            <MathText
                              text={
                                practiceAiExplanations[currentQuestion.id]
                                  .keyTakeaway
                              }
                            />
                          </p>
                        )}
                      </div>
                    )}

                    {explainError && (
                      <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                        {explainError}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-4 min-w-0 w-full">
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
            timeSpentSeconds={submittedTimeSpentSeconds}
            isUtmeMock={Boolean(config.isUtmeMock)}
            savedOfflinePendingSync={savedOfflinePendingSync}
            adaptiveDrill={config.adaptiveDrill || null}
            hasProAccess={hasProAccess}
            onTriggerUpgrade={openUpgradeModal}
            onLaunchAdaptiveDrill={(spec) => {
              void handleLaunchAdaptiveDrill(spec);
            }}
            onRetake={() => {
              if (activeOfflinePack) {
                handleLaunchOfflinePack(activeOfflinePack);
              } else {
                void startExamSession();
              }
            }}
            onReconfigure={() => {
              storageService.clearActiveExamSession();
              setPendingRecoveryDraft(null);
              setResumedQuestions(null);
              setActiveOfflinePack(null);
              setSavedOfflinePendingSync(false);
              setConfig((prev) => ({ ...prev, adaptiveDrill: null }));
              setIsSubmitted(false);
              setIsCalculatorOpen(false);
              setStage('setup');
            }}
          />
        )}
      </main>

      {/* Fixed Native Mobile Exam Action Bar (< md): Previous / Submit / Next in natural thumb zone */}
      {stage === 'active' && !isPreparingPaper && currentQuestion && (
        <div className="md:hidden fixed bottom-0 inset-x-0 z-30 np-bottom-nav px-3 pt-2.5 pb-safe-3">
          <div className="max-w-lg mx-auto grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={handlePrev}
              className="liquid-btn-ghost min-h-[46px] px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 disabled:opacity-35 disabled:pointer-events-none active:scale-[0.98]"
            >
              <ChevronLeft className="w-4 h-4 shrink-0" />
              <span>Prev</span>
            </button>

            <button
              type="button"
              onClick={handleRequestSubmitModal}
              className="min-h-[46px] px-3 rounded-xl border border-emerald-500/45 bg-emerald-50 dark:bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
            >
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span>Submit</span>
            </button>

            {currentIndex < sessionQuestions.length - 1 ? (
              <button
                type="button"
                onClick={handleNext}
                className="liquid-btn-primary min-h-[46px] px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 active:scale-[0.98]"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRequestSubmitModal}
                className="liquid-btn-primary min-h-[46px] px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 active:scale-[0.98]"
              >
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span>Finish</span>
              </button>
            )}
          </div>
        </div>
      )}

      <UpgradePromptModal
        isOpen={Boolean(upgradeModal)}
        onClose={() => setUpgradeModal(null)}
        featureTitle={upgradeModal?.title || 'Unlock NaijaPass Pro'}
        description={
          upgradeModal?.description ||
          'Upgrade to NaijaPass Pro from ₦1,000/week or invite a friend for +1 Hour Free Pro.'
        }
      />

      {packToast && (
        <div
          role="status"
          className="animate-toast-in fixed bottom-24 md:bottom-5 right-3.5 sm:right-5 z-50 max-w-sm liquid-glass-elevated border-emerald-500/45 text-zinc-900 dark:text-zinc-100 px-4 py-3 rounded-2xl flex items-center gap-2.5 text-xs font-bold"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{packToast}</span>
          <button
            type="button"
            onClick={() => setPackToast(null)}
            aria-label="Dismiss toast"
            className="p-1 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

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

      {isExitModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md animate-backdrop-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-exam-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsExitModalOpen(false);
            }
          }}
        >
          <div className="liquid-glass-elevated animate-sheet-up sm:animate-modal-in w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl overflow-hidden pb-safe">
            <div className="sm:hidden pt-3 pb-1 flex justify-center bg-zinc-50 dark:bg-[#121216]">
              <div className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-white/20" />
            </div>
            <div className="px-5 sm:px-6 py-4 sm:py-5 bg-zinc-50 dark:bg-[#121216] border-b border-zinc-200 dark:border-white/10 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/[0.16] border border-amber-300 dark:border-amber-500/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h2
                    id="exit-exam-modal-title"
                    className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white leading-tight"
                  >
                    Leave exam?
                  </h2>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                    {answeredCount} of {sessionQuestions.length} answered
                    {config.mode === 'timed_mock'
                      ? ` • ${formatClockSeconds(remainingSecondsRef.current)} remaining`
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsExitModalOpen(false)}
                aria-label="Close leave exam confirmation"
                className="p-2 rounded-xl text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              <p className="text-sm text-zinc-700 dark:text-zinc-200 leading-relaxed">
                Your progress is saved and you can resume later.
              </p>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsExitModalOpen(false)}
                  className="liquid-btn-ghost min-h-[46px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold"
                >
                  Continue Exam
                </button>
                <button
                  type="button"
                  onClick={handleConfirmExitExam}
                  className="liquid-btn-primary min-h-[46px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold"
                >
                  Save &amp; Return to Dashboard
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}