import React, { useState, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Clock,
  RotateCcw,
  LayoutDashboard,
  Settings2,
  Eye,
  BarChart3,
  TrendingUp,
  AlertTriangle,
  Sparkles,
  Target,
  FileCheck2,
  Flag,
  Loader2,
  Share2,
  Trophy,
  X,
  WifiOff,
  Crown,
  Lightbulb,
  Zap,
  ArrowRight,
  BookOpen,
  Lock,
} from 'lucide-react';
import {
  AdaptiveDrillMeta,
  AdaptiveDrillType,
  CBTQuestion,
  CBTOptionKey,
  CBTSubjectId,
  ClassLevelId,
  ExamMode,
} from '../../types';
import {
  explainQuestionWithGeminiTeacher,
  GeminiQuestionExplanation,
} from '../../services/cbtGeminiClient';
import { storageService } from '../../services/storageService';
import MathText from '../MathText';
import FeedbackModal, {
  type FeedbackPrefillContext,
} from '../FeedbackModal';
import ShareScoreCardModal from '../ShareScoreCardModal';
import BackButton from '../BackButton';
import type { ScoreCardData } from '../../utils/scoreCardCanvas';
import { formatFriendlyAiError } from '../../utils/aiErrorFormatting';

export interface AdaptiveDrillLaunchSpec {
  type: AdaptiveDrillType;
  label: string;
  subject: CBTSubjectId;
  classLevel: ClassLevelId;
  targetTopics: string[];
  questionCount: number;
  mode: ExamMode;
  allowHints: boolean;
  exactDurationSeconds?: number;
  targetDifficulty: 'easy_medium' | 'hard' | 'mixed';
}

interface ExamResultsProps {
  selectedSubjects: CBTSubjectId[];
  questions: CBTQuestion[];
  answers: Record<string, CBTOptionKey>;
  flaggedIds: string[];
  timeSpentSeconds: number;
  isUtmeMock?: boolean;
  savedOfflinePendingSync?: boolean;
  adaptiveDrill?: AdaptiveDrillMeta | null;
  onLaunchAdaptiveDrill?: (spec: AdaptiveDrillLaunchSpec) => void;
  onRetake: () => void;
  onReconfigure: () => void;
  hasProAccess?: boolean;
  onTriggerUpgrade?: (title: string, description: string) => void;
}

type ReviewFilter = 'all' | 'incorrect' | 'unanswered' | 'correct';

interface SubjectPerformanceRow {
  subject: CBTSubjectId;
  startQuestionNumber: number;
  endQuestionNumber: number;
  total: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  percentage: number;
}

interface TopicPerformanceRow {
  key: string;
  subject: CBTSubjectId;
  topic: string;
  total: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  accuracyPercentage: number;
}

export default function ExamResults({
  selectedSubjects,
  questions,
  answers,
  flaggedIds,
  timeSpentSeconds,
  isUtmeMock = false,
  savedOfflinePendingSync = false,
  adaptiveDrill = null,
  onLaunchAdaptiveDrill,
  onRetake,
  onReconfigure,
  hasProAccess = true,
  onTriggerUpgrade,
}: ExamResultsProps) {
  const navigate = useNavigate();
  const [showReviewSection, setShowReviewSection] = useState<boolean>(true);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [subjectFilter, setSubjectFilter] = useState<CBTSubjectId | 'ALL'>('ALL');
  const [topicFilter, setTopicFilter] = useState<string>('ALL');
  const [aiExplanations, setAiExplanations] = useState<
    Record<string, GeminiQuestionExplanation>
  >({});
  const [offlineExplainNoticeIds, setOfflineExplainNoticeIds] = useState<
    Record<string, boolean>
  >({});
  const [loadingExplainIds, setLoadingExplainIds] = useState<
    Record<string, boolean>
  >({});
  const [explainErrors, setExplainErrors] = useState<Record<string, string>>(
    {}
  );
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [shareCardOpen, setShareCardOpen] = useState<boolean>(false);
  const [reportContext, setReportContext] =
    useState<FeedbackPrefillContext | null>(null);
  const [reportToast, setReportToast] = useState<string | null>(null);
  const reviewRef = useRef<HTMLDivElement | null>(null);

  const handleOpenQuestionReport = (q: CBTQuestion) => {
    const cleanText = q.questionText.replace(/\s+/g, ' ').trim();
    const snippet =
      cleanText.length > 220 ? `${cleanText.slice(0, 219)}…` : cleanText;
    setReportContext({
      category: 'question_issue',
      subject: q.subject,
      topic: q.topic,
      questionPreview: `${snippet} [Key: ${q.correctOption}]`,
    });
  };

  const handleReportSubmitted = (msg: string) => {
    setReportToast(msg);
    window.setTimeout(() => {
      setReportToast((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const handleExplainWithGemini = async (
    q: CBTQuestion,
    userAnswer?: CBTOptionKey
  ) => {
    if (loadingExplainIds[q.id]) return;

    const isCurrentlyOffline =
      typeof navigator !== 'undefined' && navigator.onLine === false;

    if (isCurrentlyOffline) {
      setExplainErrors((prev) => {
        const next = { ...prev };
        delete next[q.id];
        return next;
      });
      setOfflineExplainNoticeIds((prev) => ({ ...prev, [q.id]: true }));
      setAiExplanations((prev) => ({
        ...prev,
        [q.id]: {
          explanation:
            q.explanation ||
            `The correct option is ${q.correctOption}: ${q.options[q.correctOption]}.`,
          commonTrap: '',
          keyTakeaway: '',
        },
      }));
      return;
    }

    setLoadingExplainIds((prev) => ({ ...prev, [q.id]: true }));
    setExplainErrors((prev) => {
      const next = { ...prev };
      delete next[q.id];
      return next;
    });
    setOfflineExplainNoticeIds((prev) => {
      const next = { ...prev };
      delete next[q.id];
      return next;
    });

    try {
      const result = await explainQuestionWithGeminiTeacher({
        subject: q.subject,
        question: q.questionText,
        options: q.options,
        correctOption: q.correctOption,
        studentSelectedOption: userAnswer || null,
        sourceBadge: q.sourceBadge,
      });
      setAiExplanations((prev) => ({ ...prev, [q.id]: result }));
    } catch (err: unknown) {
      const msg = formatFriendlyAiError(err, {
        fallbackMessage:
          'AI Teacher is busy right now — tap Retry in a few seconds.',
      });
      setExplainErrors((prev) => ({ ...prev, [q.id]: msg }));
    } finally {
      setLoadingExplainIds((prev) => ({ ...prev, [q.id]: false }));
    }
  };

  const activeClassLevel = questions[0]?.classLevel || 'SS1';

  // 1. Overall Score, Correct, Incorrect, Unanswered
  const {
    totalQuestions,
    correctCount,
    incorrectCount,
    unansweredCount,
    percentage,
  } = useMemo(() => {
    const total = questions.length;
    let correct = 0;
    let incorrect = 0;
    let unanswered = 0;

    questions.forEach((q) => {
      const studentAns = answers[q.id];
      if (!studentAns) {
        unanswered += 1;
      } else if (studentAns === q.correctOption) {
        correct += 1;
      } else {
        incorrect += 1;
      }
    });

    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    return {
      totalQuestions: total,
      correctCount: correct,
      incorrectCount: incorrect,
      unansweredCount: unanswered,
      percentage: pct,
    };
  }, [questions, answers]);

  // 2. Subject-by-Subject Performance Breakdown
  const subjectBreakdown = useMemo<SubjectPerformanceRow[]>(() => {
    const rows: SubjectPerformanceRow[] = [];

    selectedSubjects.forEach((subj) => {
      const matchingIndices: number[] = [];
      let correct = 0;
      let incorrect = 0;
      let unanswered = 0;

      questions.forEach((q, idx) => {
        if (q.subject === subj) {
          matchingIndices.push(idx + 1);
          const studentAns = answers[q.id];
          if (!studentAns) {
            unanswered += 1;
          } else if (studentAns === q.correctOption) {
            correct += 1;
          } else {
            incorrect += 1;
          }
        }
      });

      if (matchingIndices.length > 0) {
        const total = matchingIndices.length;
        rows.push({
          subject: subj,
          startQuestionNumber: matchingIndices[0],
          endQuestionNumber: matchingIndices[matchingIndices.length - 1],
          total,
          correct,
          incorrect,
          unanswered,
          percentage: Math.round((correct / total) * 100),
        });
      }
    });

    return rows;
  }, [selectedSubjects, questions, answers]);

  // 2b. UTME Aggregate Score out of 400 (Each of 4 subjects normalized out of 100)
  const utmeAggregateScore = useMemo(() => {
    if (!isUtmeMock) return null;
    return subjectBreakdown.reduce((sum, row) => sum + row.percentage, 0);
  }, [isUtmeMock, subjectBreakdown]);

  const utmePerformanceRemark = useMemo(() => {
    if (utmeAggregateScore === null) return '';
    if (utmeAggregateScore >= 300) return 'Distinction • Top Merit Cut-off';
    if (utmeAggregateScore >= 260) return 'Strong Competitive Merit';
    if (utmeAggregateScore >= 200) return 'Above General Cut-off';
    return 'Keep Practising to Hit 250+';
  }, [utmeAggregateScore]);

  // 3. Dynamic Topic Performance Breakdown (Zero hardcoded topics; supports JSS1-SS3)
  const topicBreakdown = useMemo<TopicPerformanceRow[]>(() => {
    const map = new Map<string, TopicPerformanceRow>();

    questions.forEach((q) => {
      const key = `${q.subject}::${q.topic}`;
      const existing = map.get(key) || {
        key,
        subject: q.subject,
        topic: q.topic,
        total: 0,
        attempted: 0,
        correct: 0,
        incorrect: 0,
        unanswered: 0,
        accuracyPercentage: 0,
      };

      existing.total += 1;
      const studentAns = answers[q.id];
      if (!studentAns) {
        existing.unanswered += 1;
      } else {
        existing.attempted += 1;
        if (studentAns === q.correctOption) {
          existing.correct += 1;
        } else {
          existing.incorrect += 1;
        }
      }

      existing.accuracyPercentage = Math.round(
        (existing.correct / existing.total) * 100
      );
      map.set(key, existing);
    });

    return Array.from(map.values()).sort(
      (a, b) =>
        b.accuracyPercentage - a.accuracyPercentage || b.total - a.total
    );
  }, [questions, answers]);

  // 4. Identify Strengths (Strongest Topics >= 70%) and Weaknesses (Needs Improvement < 70%)
  const { strongestTopics, weakTopics, studyRecommendations } = useMemo(() => {
    const strong = topicBreakdown.filter((t) => t.accuracyPercentage >= 70);
    const weak = [...topicBreakdown]
      .filter((t) => t.accuracyPercentage < 70)
      .sort((a, b) => a.accuracyPercentage - b.accuracyPercentage);

    const recommendations = weak.map((item) => {
      const actionVerb =
        item.accuracyPercentage === 0
          ? 'Revise foundational principles of'
          : item.unanswered > item.incorrect
          ? 'Practise timed speed drills on'
          : item.accuracyPercentage < 45
          ? 'Review core concepts and worked examples in'
          : 'Practise application questions on';

      const detailNote =
        item.unanswered > 0 && item.incorrect > 0
          ? `(${item.correct}/${item.total} correct • ${item.incorrect} missed, ${item.unanswered} unattempted)`
          : item.unanswered > 0
          ? `(${item.correct}/${item.total} correct • ${item.unanswered} left unattempted)`
          : `(${item.correct}/${item.total} correct • ${item.accuracyPercentage}% accuracy)`;

      return {
        key: item.key,
        subject: item.subject,
        topic: item.topic,
        correct: item.correct,
        total: item.total,
        accuracyPercentage: item.accuracyPercentage,
        message: `${actionVerb} ${item.topic} in ${activeClassLevel} ${item.subject} ${detailNote}.`,
      };
    });

    return {
      strongestTopics: strong,
      weakTopics: weak,
      studyRecommendations: recommendations,
    };
  }, [topicBreakdown, activeClassLevel]);

  const minutesSpent = Math.floor(timeSpentSeconds / 60);
  const secondsSpent = timeSpentSeconds % 60;

  const scoreCardData = useMemo<ScoreCardData>(() => {
    const profile = storageService.getStudentProfile();
    return {
      variant: 'exam',
      studentName: profile.studentName || 'NaijaPass Scholar',
      classLevel: activeClassLevel,
      examTitle: isUtmeMock
        ? 'JAMB UTME 4-Subject Mock'
        : selectedSubjects.length === 1
        ? `${selectedSubjects[0]} CBT Exam`
        : 'NaijaPass CBT Assessment',
      isUtmeMock,
      utmeAggregate: utmeAggregateScore,
      utmeRemark: utmePerformanceRemark,
      percentage,
      correctCount,
      totalQuestions,
      timeSpentLabel: `${minutesSpent}m ${secondsSpent}s`,
      subjectRows: subjectBreakdown.map((row) => ({
        subject: row.subject,
        score: row.percentage,
        maxScore: 100,
        correct: row.correct,
        total: row.total,
      })),
    };
  }, [
    activeClassLevel,
    isUtmeMock,
    selectedSubjects,
    utmeAggregateScore,
    utmePerformanceRemark,
    percentage,
    correctCount,
    totalQuestions,
    minutesSpent,
    secondsSpent,
    subjectBreakdown,
  ]);

  const handleReviewExamClick = () => {
    setShowReviewSection(true);
    window.setTimeout(() => {
      reviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleJumpToTopicReview = (subject: CBTSubjectId, topic: string) => {
    setSubjectFilter(subject);
    setTopicFilter(topic);
    setReviewFilter('all');
    setShowReviewSection(true);
    window.setTimeout(() => {
      reviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  // Deep-link into Study Assistant with Class, Subject, Topic, and Performance Data
  const handleLaunchStudyAssistantForTopic = (target?: {
    subject: CBTSubjectId;
    topic: string;
    accuracyPercentage: number;
    correct: number;
    total: number;
  }) => {
    const selected = target || weakTopics[0] || topicBreakdown[0];
    if (!selected) return;

    const params = new URLSearchParams({
      tab: 'study-assistant',
      class: activeClassLevel,
      subject: selected.subject,
      topic: selected.topic,
      accuracy: String(selected.accuracyPercentage),
      correct: String(selected.correct),
      total: String(selected.total),
    });
    navigate(`/dashboard?${params.toString()}`);
  };

  // Filtered questions for the review section
  const filteredReviewQuestions = useMemo(() => {
    return questions
      .map((q, index) => ({ question: q, number: index + 1 }))
      .filter(({ question }) => {
        if (subjectFilter !== 'ALL' && question.subject !== subjectFilter) {
          return false;
        }
        if (topicFilter !== 'ALL' && question.topic !== topicFilter) {
          return false;
        }
        const userAns = answers[question.id];
        if (reviewFilter === 'correct')
          return userAns === question.correctOption;
        if (reviewFilter === 'incorrect')
          return Boolean(userAns) && userAns !== question.correctOption;
        if (reviewFilter === 'unanswered') return !userAns;
        return true;
      });
  }, [questions, answers, reviewFilter, subjectFilter, topicFilter]);

  const isChiefExaminerDistinction =
    adaptiveDrill?.type === 'chief_examiner' && percentage >= 80;

  // Derive top weak topics (grouped by primary weak subject) for adaptive drills
  const adaptiveTargetContext = useMemo(() => {
    const primaryWeak = weakTopics[0] || topicBreakdown[topicBreakdown.length - 1];
    const targetSubject: CBTSubjectId =
      primaryWeak?.subject || selectedSubjects[0] || 'Use of English';
    const subjectWeakTopics = weakTopics
      .filter((t) => t.subject === targetSubject)
      .slice(0, 2);
    const fallbackTopics =
      subjectWeakTopics.length > 0
        ? subjectWeakTopics
        : primaryWeak
        ? [primaryWeak]
        : [];
    const challengeSubject: CBTSubjectId =
      selectedSubjects[0] || targetSubject;

    return {
      targetSubject,
      challengeSubject,
      focusTopics: fallbackTopics,
      focusTopicNames: fallbackTopics.map((t) => t.topic),
      focusShortNames: fallbackTopics.map(
        (t) => t.topic.split(':')[0].split(',')[0].trim()
      ),
    };
  }, [weakTopics, topicBreakdown, selectedSubjects]);

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Top-Left Back to Dashboard Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackButton label="Back to Dashboard" to="/dashboard" />
        <button
          type="button"
          onClick={onReconfigure}
          className="liquid-btn-ghost inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold"
        >
          <Settings2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>New CBT Setup</span>
        </button>
      </div>

      {/* Top Score Summary Banner */}
      <div
        className={`liquid-glass-elevated relative overflow-hidden rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 ${
          isChiefExaminerDistinction
            ? 'border-amber-400/75 dark:border-amber-500/45 shadow-glow-gold'
            : 'border-emerald-300 dark:border-emerald-500/20'
        }`}
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full blur-3xl ${
            isChiefExaminerDistinction
              ? 'bg-amber-400/20 dark:bg-amber-500/20'
              : 'bg-emerald-50 dark:bg-emerald-500/15'
          }`}
        />
        <div className="relative space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="liquid-pill inline-flex items-center gap-2 px-3 py-1 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
              {isUtmeMock ? (
                <>
                  <Trophy className="w-4 h-4" /> Official JAMB UTME 4-Subject Mock Report
                </>
              ) : adaptiveDrill ? (
                <>
                  <Sparkles className="w-4 h-4" /> {adaptiveDrill.label} ({activeClassLevel})
                </>
              ) : (
                <>
                  <Award className="w-4 h-4" /> Official NaijaPass CBT Assessment Summary ({activeClassLevel})
                </>
              )}
            </span>

            {isChiefExaminerDistinction && (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-500 text-[#09090B] border border-amber-300 text-xs font-extrabold shadow-glow-gold">
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>Distinction Cleared</span>
              </span>
            )}

            {(savedOfflinePendingSync ||
              (typeof navigator !== 'undefined' && navigator.onLine === false)) && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-400/70 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 text-xs font-extrabold">
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
                <span>Saved Offline — Will Auto-Sync When Online</span>
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950 dark:text-white tracking-tight">
            {isChiefExaminerDistinction
              ? 'Chief Examiner Distinction Cleared!'
              : isUtmeMock
              ? 'UTME Mock Examination Completed'
              : adaptiveDrill
              ? `${adaptiveDrill.label} Completed`
              : 'Examination Completed'}
          </h1>
          <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 max-w-xl leading-relaxed">
            Subjects Tested:{' '}
            <strong className="text-zinc-950 dark:text-white">
              {selectedSubjects.join(', ')}
            </strong>
            .{' '}
            {isChiefExaminerDistinction
              ? 'You conquered 10 high-intensity Hard questions under strict 45s/question exam pressure with 80%+ accuracy.'
              : isUtmeMock
              ? 'Each subject has been scored out of 100 and summed to compute your JAMB UTME aggregate out of 400.'
              : 'Review your adaptive next step, topic-level diagnostic analytics, and personalized study recommendations below.'}
          </p>
        </div>

        <div className="relative flex flex-wrap items-center gap-3.5 shrink-0">
          {isUtmeMock && utmeAggregateScore !== null ? (
            <>
              <div className="bg-amber-50 dark:bg-amber-500/15 border border-amber-400/70 dark:border-amber-400/45 rounded-2xl p-5 text-center min-w-[164px] shadow-glow-gold">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  UTME Aggregate
                </p>
                <p className="text-3xl sm:text-4xl font-extrabold mt-1 text-zinc-950 dark:text-white tabular-nums">
                  {utmeAggregateScore}{' '}
                  <span className="text-lg text-amber-600 dark:text-amber-400">/ 400</span>
                </p>
                <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300 mt-1">
                  {utmePerformanceRemark}
                </p>
              </div>

              <div className="bg-zinc-50 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/15 backdrop-blur-md rounded-2xl p-5 text-center min-w-[138px]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Overall Accuracy
                </p>
                <p className="text-3xl sm:text-4xl font-extrabold mt-1 text-zinc-950 dark:text-white tabular-nums">
                  {percentage}%
                </p>
                <p className="text-xs text-zinc-700 dark:text-zinc-300 mt-1 tabular-nums">
                  {correctCount} / {totalQuestions} Correct
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="bg-zinc-50 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/15 backdrop-blur-md rounded-2xl p-5 text-center min-w-[140px]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Total Score
                </p>
                <p className="text-3xl sm:text-4xl font-extrabold mt-1 text-zinc-950 dark:text-white tabular-nums">
                  {correctCount}{' '}
                  <span className="text-lg text-zinc-500 dark:text-zinc-400">/ {totalQuestions}</span>
                </p>
                <p className="text-xs text-zinc-700 dark:text-zinc-300 mt-1">Questions Correct</p>
              </div>

              <div
                className={`rounded-2xl p-5 text-center min-w-[140px] ${
                  isChiefExaminerDistinction
                    ? 'bg-amber-500 border border-amber-300 shadow-glow-gold'
                    : 'bg-emerald-600 dark:bg-emerald-500 border border-emerald-700 dark:border-emerald-400/50 shadow-glow-emerald'
                }`}
              >
                <p
                  className={`text-[11px] font-extrabold uppercase tracking-wider ${
                    isChiefExaminerDistinction
                      ? 'text-[#09090B]/80'
                      : 'text-emerald-50 dark:text-[#02130C]/80'
                  }`}
                >
                  Overall Score
                </p>
                <p
                  className={`text-3xl sm:text-4xl font-extrabold mt-1 tabular-nums ${
                    isChiefExaminerDistinction
                      ? 'text-[#09090B]'
                      : 'text-white dark:text-[#02130C]'
                  }`}
                >
                  {percentage}%
                </p>
                <p
                  className={`text-xs font-semibold mt-1 ${
                    isChiefExaminerDistinction
                      ? 'text-[#09090B]/80'
                      : 'text-emerald-50/95 dark:text-[#02130C]/80'
                  }`}
                >
                  {isChiefExaminerDistinction ? 'Distinction' : 'Accuracy Rate'}
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ADAPTIVE POST-EXAM "RECOMMENDED NEXT STEP" CARD */}
      {onLaunchAdaptiveDrill && (
        <section
          aria-label="Recommended Next Step"
          className={`liquid-glass-elevated relative overflow-hidden rounded-3xl p-6 sm:p-7 border ${
            percentage < 50
              ? 'border-amber-400/60 dark:border-amber-500/40'
              : percentage < 85
              ? 'border-emerald-400/60 dark:border-emerald-500/40'
              : 'border-amber-400/75 dark:border-amber-500/50 shadow-glow-gold'
          }`}
        >
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -bottom-20 -right-20 w-64 h-64 rounded-full blur-3xl ${
              percentage < 50
                ? 'bg-amber-400/15 dark:bg-amber-500/12'
                : percentage < 85
                ? 'bg-emerald-400/15 dark:bg-emerald-500/12'
                : 'bg-amber-400/20 dark:bg-amber-500/18'
            }`}
          />

          {percentage < 50 ? (
            <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-2.5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-400/70 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 text-[11px] font-extrabold uppercase tracking-wider">
                    <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                    <span>Recommended Next Step • Foundation Builder Drill</span>
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold">
                    Easy / Medium • Untimed • Hints Enabled
                  </span>
                </div>

                <h2 className="text-lg sm:text-xl font-extrabold text-zinc-950 dark:text-white">
                  Rebuild Core Mastery in{' '}
                  {adaptiveTargetContext.focusShortNames.length > 0
                    ? adaptiveTargetContext.focusShortNames.join(' & ')
                    : adaptiveTargetContext.targetSubject}
                </h2>
                <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {adaptiveTargetContext.focusShortNames.length > 0 ? (
                    <>
                      Your score dipped primarily on{' '}
                      <strong className="text-zinc-950 dark:text-white">
                        {adaptiveTargetContext.focusShortNames.join(' and ')}
                      </strong>{' '}
                      in {adaptiveTargetContext.targetSubject}. Take a relaxed 10-question
                      Foundation Builder drill with optional concept hints to lock in the
                      core rules before retaking a timed exam.
                    </>
                  ) : (
                    <>
                      Strengthen your core principles in{' '}
                      <strong className="text-zinc-950 dark:text-white">
                        {adaptiveTargetContext.targetSubject}
                      </strong>{' '}
                      with a relaxed 10-question Easy/Medium drill featuring non-spoiler
                      concept hints on every question.
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (!hasProAccess) {
                      onTriggerUpgrade?.(
                        'Adaptive Post-Exam Drills (Foundation Builder)',
                        'Get tailored 10-question Foundation Builder drills with concept hints focused on your weakest syllabus topics. Unlock with Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
                      );
                      return;
                    }
                    onLaunchAdaptiveDrill({
                      type: 'foundation_builder',
                      label: 'Foundation Builder Drill',
                      subject: adaptiveTargetContext.targetSubject,
                      classLevel: activeClassLevel,
                      targetTopics: adaptiveTargetContext.focusTopicNames,
                      questionCount: 10,
                      mode: 'practice',
                      allowHints: true,
                      targetDifficulty: 'easy_medium',
                    });
                  }}
                  className="liquid-btn-primary inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold"
                >
                  {!hasProAccess ? (
                    <Lock className="w-4 h-4 shrink-0" />
                  ) : (
                    <Lightbulb className="w-4 h-4 shrink-0" />
                  )}
                  <span>Start Foundation Builder (10 Qs)</span>
                  {!hasProAccess ? (
                    <span className="px-1.5 py-0.5 rounded bg-black/20 text-[10px] font-extrabold uppercase">
                      PRO
                    </span>
                  ) : (
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  )}
                </button>
              </div>
            </div>
          ) : percentage < 85 ? (
            <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-2.5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-400/60 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider">
                    <Target className="w-3.5 h-3.5 shrink-0" />
                    <span>Recommended Next Step • Targeted Gap Closer</span>
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/12 text-zinc-700 dark:text-zinc-300 text-[11px] font-bold tabular-nums">
                    Score {percentage}% → Push to 85%+
                  </span>
                </div>

                <h2 className="text-lg sm:text-xl font-extrabold text-zinc-950 dark:text-white">
                  Close Your Remaining Gaps in{' '}
                  {adaptiveTargetContext.focusShortNames.length > 0
                    ? adaptiveTargetContext.focusShortNames.join(' & ')
                    : adaptiveTargetContext.targetSubject}
                </h2>
                <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  You&apos;re close to distinction! Fixing your top missed{' '}
                  {adaptiveTargetContext.focusShortNames.length > 1 ? 'topics' : 'topic'}{' '}
                  will push you past 85% and unlock the Gold Chief Examiner Challenge.
                </p>

                {adaptiveTargetContext.focusTopics.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {adaptiveTargetContext.focusTopics.map((ft) => (
                      <span
                        key={ft.key}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/12 text-xs font-bold text-zinc-800 dark:text-zinc-200 tabular-nums"
                      >
                        <span>{ft.topic.split(':')[0].trim()}</span>
                        <span className="text-amber-700 dark:text-amber-400 font-extrabold">
                          ({ft.accuracyPercentage}%)
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (!hasProAccess) {
                      onTriggerUpgrade?.(
                        'NaijaPass Study Assistant',
                        'Review weak topics with AI lecture breakdowns, flashcards, PDF notes, and topic mastery checks. Unlock with Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
                      );
                      return;
                    }
                    handleLaunchStudyAssistantForTopic(
                      adaptiveTargetContext.focusTopics[0]
                    );
                  }}
                  className="liquid-btn-ghost inline-flex items-center gap-2 px-4 py-3 rounded-xl text-xs sm:text-sm font-extrabold"
                >
                  {!hasProAccess ? (
                    <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  ) : (
                    <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                  <span>Review in Study Assistant</span>
                  {!hasProAccess && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold uppercase">
                      PRO
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!hasProAccess) {
                      onTriggerUpgrade?.(
                        'Adaptive Post-Exam Drills',
                        'Retry your exact weak syllabus topics with targeted 10-question adaptive drills. Unlock with Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
                      );
                      return;
                    }
                    onLaunchAdaptiveDrill({
                      type: 'gap_closer',
                      label: 'Targeted Gap Closer',
                      subject: adaptiveTargetContext.targetSubject,
                      classLevel: activeClassLevel,
                      targetTopics: adaptiveTargetContext.focusTopicNames,
                      questionCount: 10,
                      mode: 'practice',
                      allowHints: false,
                      targetDifficulty: 'mixed',
                    });
                  }}
                  className="liquid-btn-primary inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold"
                >
                  {!hasProAccess ? (
                    <Lock className="w-4 h-4 shrink-0" />
                  ) : (
                    <Zap className="w-4 h-4 shrink-0" />
                  )}
                  <span>Retry Weak Topics (10 Qs)</span>
                  {!hasProAccess && (
                    <span className="px-1.5 py-0.5 rounded bg-black/20 text-[10px] font-extrabold uppercase">
                      PRO
                    </span>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-2.5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/20 border border-amber-400/75 dark:border-amber-500/45 text-amber-800 dark:text-amber-300 text-[11px] font-extrabold uppercase tracking-wider">
                    <Crown className="w-3.5 h-3.5 shrink-0" />
                    <span>Recommended Next Step • Chief Examiner Challenge</span>
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/12 text-amber-700 dark:text-amber-300 text-[11px] font-extrabold tabular-nums">
                    100% Hard • 45s / Question • No Hints
                  </span>
                </div>

                <h2 className="text-lg sm:text-xl font-extrabold text-zinc-950 dark:text-white">
                  {isChiefExaminerDistinction
                    ? `Distinction Cleared in ${adaptiveTargetContext.challengeSubject}! Ready for Round 2?`
                    : `You Scored ${percentage}% — Unlock the Chief Examiner Challenge`}
                </h2>
                <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  Test your exam readiness under peak WAEC/JAMB pressure: 10 tough{' '}
                  <strong className="text-zinc-950 dark:text-white">
                    {adaptiveTargetContext.challengeSubject}
                  </strong>{' '}
                  questions in <strong className="text-zinc-950 dark:text-white">7m 30s</strong>{' '}
                  with zero hints. Score <strong className="text-amber-700 dark:text-amber-300">≥ 80%</strong> to earn the Gold{' '}
                  <strong className="text-amber-700 dark:text-amber-300">Distinction Cleared</strong> badge.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (!hasProAccess) {
                      onTriggerUpgrade?.(
                        'Chief Examiner Challenge (Adaptive Drill)',
                        'Push your exam readiness with 10 high-difficulty WAEC/JAMB questions under strict 45-second pacing to earn Distinction badges. Unlock with Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
                      );
                      return;
                    }
                    onLaunchAdaptiveDrill({
                      type: 'chief_examiner',
                      label: 'Chief Examiner Challenge',
                      subject: adaptiveTargetContext.challengeSubject,
                      classLevel: activeClassLevel,
                      targetTopics: [],
                      questionCount: 10,
                      mode: 'timed_mock',
                      allowHints: false,
                      exactDurationSeconds: 450,
                      targetDifficulty: 'hard',
                    });
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#09090B] border border-amber-300 text-xs sm:text-sm font-extrabold shadow-glow-gold transition-all"
                >
                  {!hasProAccess ? (
                    <Lock className="w-4 h-4 shrink-0" />
                  ) : (
                    <Crown className="w-4 h-4 shrink-0" />
                  )}
                  <span>Accept Chief Examiner Challenge (10 Hard Qs)</span>
                  {!hasProAccess ? (
                    <span className="px-1.5 py-0.5 rounded bg-black/15 text-[10px] font-extrabold uppercase">
                      PRO
                    </span>
                  ) : (
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  )}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 4 Core Automatic Marking Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="liquid-glass p-5 rounded-2xl flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">Correct Answers</p>
            <p className="text-xl font-extrabold text-zinc-950 dark:text-white tabular-nums">
              {correctCount}
            </p>
          </div>
        </div>

        <div className="liquid-glass p-5 rounded-2xl flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-300 dark:border-red-500/25 text-red-700 dark:text-red-400 flex items-center justify-center shrink-0">
            <XCircle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
              Incorrect Answers
            </p>
            <p className="text-xl font-extrabold text-zinc-950 dark:text-white tabular-nums">
              {incorrectCount}
            </p>
          </div>
        </div>

        <div className="liquid-glass p-5 rounded-2xl flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/25 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <HelpCircle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
              Unanswered Questions
            </p>
            <p className="text-xl font-extrabold text-zinc-950 dark:text-white tabular-nums">
              {unansweredCount}
            </p>
          </div>
        </div>

        <div className="liquid-glass p-5 rounded-2xl flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">Time Spent</p>
            <p className="text-xl font-extrabold text-zinc-950 dark:text-white tabular-nums">
              {minutesSpent}m {secondsSpent}s
            </p>
          </div>
        </div>
      </div>

      {/* Subject-by-Subject Performance Breakdown */}
      <section className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              {isUtmeMock ? (
                <Trophy className="w-5 h-5" />
              ) : (
                <BarChart3 className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                {isUtmeMock
                  ? 'UTME Subject-by-Subject Score Card (/100 Each)'
                  : 'Subject-by-Subject Performance'}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {isUtmeMock
                  ? 'Normalized JAMB UTME score out of 100 per subject summing to your /400 aggregate'
                  : `Sequential score breakdown across your selected ${activeClassLevel} subject combination`}
              </p>
            </div>
          </div>

          {isUtmeMock && utmeAggregateScore !== null && (
            <span className="px-3.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-zinc-950 dark:text-white text-xs font-extrabold tabular-nums">
              Total Aggregate:{' '}
              <span className="text-emerald-700 dark:text-emerald-300">{utmeAggregateScore} / 400</span>
            </span>
          )}
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {subjectBreakdown.map((row) => (
            <div
              key={row.subject}
              className="p-5 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    Questions {row.startQuestionNumber}–{row.endQuestionNumber}
                  </span>
                  <h3 className="text-base font-extrabold text-zinc-950 dark:text-white">
                    {row.subject}
                  </h3>
                </div>
                <div className="text-right tabular-nums">
                  {isUtmeMock ? (
                    <>
                      <span className="text-xl font-extrabold text-zinc-950 dark:text-white">
                        {row.percentage}
                        <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                          {' '}
                          / 100
                        </span>
                      </span>
                      <span className="block text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        {row.correct} / {row.total} raw correct
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-lg font-extrabold text-zinc-950 dark:text-white">
                        {row.correct} / {row.total}
                      </span>
                      <span className="block text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                        {row.percentage}%
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="w-full h-2.5 bg-black/70 rounded-full overflow-hidden border border-zinc-200 dark:border-white/10">
                <div
                  className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full transition-all duration-500 shadow-[0_0_12px_rgba(16,185,129,0.5)]"
                  style={{ width: `${row.percentage}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs font-semibold pt-1 tabular-nums">
                <span className="text-emerald-700 dark:text-emerald-300">
                  ✓ {row.correct} Correct
                </span>
                <span className="text-red-700 dark:text-red-400">
                  ✗ {row.incorrect} Incorrect
                </span>
                <span className="text-amber-700 dark:text-amber-300">
                  • {row.unanswered} Unanswered
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Topic Performance Breakdown with Visual Progress Bars */}
      <section className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                Topic Performance Analytics ({topicBreakdown.length} Syllabus
                Topics Tested)
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Accuracy breakdown across every {activeClassLevel} curriculum
                topic encountered in this examination
              </p>
            </div>
          </div>

          <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
            Click any topic card to filter question review
          </span>
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5 max-h-[460px] overflow-y-auto pr-1">
          {topicBreakdown.map((item) => {
            const isStrong = item.accuracyPercentage >= 70;
            const isModerate =
              item.accuracyPercentage >= 50 && item.accuracyPercentage < 70;
            const barColor = isStrong
              ? 'bg-emerald-600 dark:bg-emerald-500'
              : isModerate
              ? 'bg-amber-500 dark:bg-amber-400'
              : 'bg-red-600 dark:bg-red-500';
            const badgeColor = isStrong
              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/30'
              : isModerate
              ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30'
              : 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400 border border-red-300 dark:border-red-500/30';

            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  handleJumpToTopicReview(item.subject, item.topic)
                }
                className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] hover:bg-zinc-100 dark:hover:bg-white/[0.08] border border-zinc-200 dark:border-white/10 hover:border-emerald-400 dark:hover:border-emerald-500/40 text-left transition-all space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-[10px] font-extrabold">
                      {item.subject}
                    </span>
                    <h3 className="text-xs sm:text-sm font-extrabold text-zinc-950 dark:text-white leading-snug">
                      {item.topic}
                    </h3>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <span className="text-sm font-extrabold text-zinc-950 dark:text-white block">
                      {item.correct}/{item.total}
                    </span>
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-extrabold mt-0.5 ${badgeColor}`}
                    >
                      {item.accuracyPercentage}%
                    </span>
                  </div>
                </div>

                {/* Visual Progress Bar */}
                <div className="w-full h-2 bg-black/70 rounded-full overflow-hidden border border-zinc-200 dark:border-white/10">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                    style={{ width: `${item.accuracyPercentage}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 tabular-nums">
                  <span>
                    Attempted: {item.attempted}/{item.total}
                  </span>
                  <span>Correct: {item.correct}</span>
                  {item.unanswered > 0 && (
                    <span className="text-amber-700 dark:text-amber-300">
                      Skipped: {item.unanswered}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Strengths, Weaknesses & Study Recommendations Grid */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Strongest Topics */}
        <section className="lg:col-span-4 liquid-glass rounded-3xl p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5 pb-3 border-b border-zinc-200 dark:border-white/10">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-zinc-950 dark:text-white">
                  Strongest Topics
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Syllabus units with ≥ 70% accuracy
                </p>
              </div>
            </div>

            {strongestTopics.length > 0 ? (
              <ul className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {strongestTopics.map((item) => (
                  <li
                    key={item.key}
                    className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/25 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="font-bold text-zinc-950 dark:text-white leading-snug">
                      <span className="mr-1.5" aria-hidden="true">
                        ✅
                      </span>
                      <span>{item.topic}</span>
                      {selectedSubjects.length > 1 && (
                        <span className="block text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 ml-5">
                          {item.subject}
                        </span>
                      )}
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold shrink-0 tabular-nums">
                      {item.correct}/{item.total} ({item.accuracyPercentage}%)
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                No topics reached the 70% mastery threshold on this attempt.
                Review the explanations below or open the Study Assistant to
                build mastery.
              </div>
            )}
          </div>
        </section>

        {/* Needs Improvement */}
        <section className="lg:col-span-4 liquid-glass rounded-3xl p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5 pb-3 border-b border-zinc-200 dark:border-white/10">
              <div className="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-300 dark:border-red-500/25 text-red-700 dark:text-red-400 flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-zinc-950 dark:text-white">
                  Needs Improvement
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Syllabus units scoring below 70%
                </p>
              </div>
            </div>

            {weakTopics.length > 0 ? (
              <ul className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {weakTopics.map((item) => (
                  <li
                    key={item.key}
                    className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-300 dark:border-red-500/25 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="font-bold text-zinc-950 dark:text-white leading-snug">
                      <span className="mr-1.5" aria-hidden="true">
                        ❌
                      </span>
                      <span>{item.topic}</span>
                      {selectedSubjects.length > 1 && (
                        <span className="block text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 ml-5">
                          {item.subject}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleLaunchStudyAssistantForTopic(item)}
                      className="px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-500/85 hover:bg-emerald-500 text-zinc-950 dark:text-white text-[10px] font-extrabold shrink-0 transition-colors tabular-nums"
                    >
                      {item.accuracyPercentage}% • Study
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/30 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                Outstanding performance! You achieved 70% or higher across every
                topic tested in this session.
              </div>
            )}
          </div>
        </section>

        {/* Actionable Study Recommendations */}
        <section className="lg:col-span-4 liquid-glass-elevated border-emerald-300 dark:border-emerald-500/25 rounded-3xl p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5 pb-3 border-b border-zinc-200 dark:border-white/10">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-zinc-950 dark:text-white">
                  Recommended Focus
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Personalized revision plan from weak topics
                </p>
              </div>
            </div>

            {studyRecommendations.length > 0 ? (
              <ul className="space-y-2.5 max-h-52 overflow-y-auto pr-1 text-xs">
                {studyRecommendations.map((rec) => (
                  <li
                    key={rec.key}
                    className="p-3 rounded-xl bg-zinc-50 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/10 space-y-2"
                  >
                    <p className="font-semibold text-zinc-800 dark:text-zinc-200 leading-relaxed">
                      • {rec.message}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleJumpToTopicReview(rec.subject, rec.topic)
                        }
                        className="text-[11px] font-extrabold text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:underline"
                      >
                        Inspect missed questions →
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLaunchStudyAssistantForTopic(rec)}
                        className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 hover:text-emerald-700 dark:hover:text-emerald-300 hover:underline"
                      >
                        Open in Study Assistant →
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.05] border border-zinc-200 dark:border-white/10 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                • You demonstrated strong mastery across all tested{' '}
                {activeClassLevel} topics. Use the Study Assistant to generate
                flashcards or summary notes for your next syllabus unit.
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleLaunchStudyAssistantForTopic()}
            className="liquid-btn-primary w-full py-2.5 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Study Weak Topics in Assistant</span>
          </button>
        </section>
      </div>

      {/* Primary Action Bar */}
      <div className="liquid-glass flex flex-wrap items-center justify-between gap-4 p-5 rounded-3xl">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => handleLaunchStudyAssistantForTopic()}
            className="liquid-btn-primary inline-flex items-center gap-2 px-6 py-3 rounded-xl text-xs sm:text-sm font-extrabold"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              Study Weak Topics
              {weakTopics.length > 0 ? ` (${weakTopics.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShareCardOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/20 hover:bg-emerald-100 dark:hover:bg-emerald-500/30 border border-emerald-300 dark:border-emerald-500/35 transition-colors"
          >
            <Share2 className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
            <span>Share Score Card</span>
          </button>

          <button
            type="button"
            onClick={handleReviewExamClick}
            className="liquid-btn-cobalt inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold"
          >
            <Eye className="w-4 h-4" />
            <span>Review Examination ({totalQuestions})</span>
          </button>

          <button
            type="button"
            onClick={onRetake}
            className="liquid-btn-ghost inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Retake Same Exam</span>
          </button>

          <button
            type="button"
            onClick={onReconfigure}
            className="liquid-btn-ghost inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold"
          >
            <Settings2 className="w-4 h-4" />
            <span>New Configuration</span>
          </button>
        </div>

        <Link
          to="/dashboard"
          className="liquid-btn-ghost inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold"
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>Dashboard</span>
        </Link>
      </div>

      {/* Detailed Question-by-Question Review & Explanations */}
      {showReviewSection && (
        <div ref={reviewRef} className="space-y-5 pt-2">
          <div className="liquid-glass flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-3xl">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <BackButton
                  variant="compact"
                  label="Back to Dashboard"
                  to="/dashboard"
                />
                <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                  Detailed Examination Review & Explanations
                </h2>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                Showing {filteredReviewQuestions.length} of {totalQuestions}{' '}
                questions
                {topicFilter !== 'ALL' ? ` • Filtered by "${topicFilter}"` : ''}
              </p>
            </div>

            {/* Filter Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {topicFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setTopicFilter('ALL')}
                  className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/30 transition-colors"
                >
                  Clear Topic Filter ✕
                </button>
              )}

              {selectedSubjects.length > 1 && (
                <select
                  value={subjectFilter}
                  onChange={(e) => {
                    setSubjectFilter(e.target.value as CBTSubjectId | 'ALL');
                    setTopicFilter('ALL');
                  }}
                  aria-label="Filter by subject"
                  className="liquid-input px-3 py-2 rounded-xl text-xs font-extrabold"
                >
                  <option value="ALL">
                    All Subjects ({selectedSubjects.length})
                  </option>
                  {selectedSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              )}

              <div className="inline-flex flex-wrap items-center gap-1 bg-black/70 p-1 rounded-xl border border-zinc-200 dark:border-white/10 text-xs font-extrabold">
                {(
                  [
                    { id: 'all', label: `All (${totalQuestions})` },
                    {
                      id: 'incorrect',
                      label: `Incorrect (${incorrectCount})`,
                    },
                    {
                      id: 'unanswered',
                      label: `Unanswered (${unansweredCount})`,
                    },
                    { id: 'correct', label: `Correct (${correctCount})` },
                  ] as { id: ReviewFilter; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setReviewFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg transition-colors tabular-nums ${
                      reviewFilter === tab.id
                        ? 'bg-emerald-50 dark:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/35'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Review Cards */}
          <div className="space-y-4">
            {filteredReviewQuestions.map(({ question: q, number }) => {
              const userAnswer = answers[q.id];
              const isCorrect = userAnswer === q.correctOption;
              const isUnanswered = !userAnswer;
              const wasFlagged = flaggedIds.includes(q.id);

              return (
                <div
                  key={q.id}
                  className={`liquid-glass-matte rounded-3xl p-6 border space-y-4 ${
                    isCorrect
                      ? 'border-emerald-300 dark:border-emerald-500/30'
                      : isUnanswered
                      ? 'border-amber-300 dark:border-amber-500/35'
                      : 'border-red-300 dark:border-red-500/35'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[11px] font-extrabold">
                        {q.subject}
                      </span>
                      {q.isRealPastQuestion && q.sourceBadge && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/30 text-[11px] font-extrabold">
                          <FileCheck2 className="w-3 h-3 text-emerald-700 dark:text-emerald-300" />
                          <span>{q.sourceBadge}</span>
                        </span>
                      )}
                      <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                        Question {number} • {q.topic}
                      </span>
                      {wasFlagged && (
                        <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-extrabold">
                          Flagged During Exam
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenQuestionReport(q)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.04] hover:bg-amber-100 dark:hover:bg-amber-500/15 hover:border-amber-400 dark:hover:border-amber-500/35 hover:text-amber-700 dark:hover:text-amber-300 text-[11px] font-bold text-zinc-500 dark:text-zinc-400 transition-colors"
                        title="Flag wrong answer key, typo, or formula issue"
                      >
                        <Flag className="w-3 h-3" />
                        <span>Report Question</span>
                      </button>

                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border ${
                          isCorrect
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/30'
                            : isUnanswered
                            ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-500/30'
                            : 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400 border-red-300 dark:border-red-500/30'
                        }`}
                      >
                        {isCorrect ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" /> Correct (
                            {q.correctOption})
                          </>
                        ) : isUnanswered ? (
                          <>
                            <HelpCircle className="w-3.5 h-3.5" /> Unanswered
                            (Correct: {q.correctOption})
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3.5 h-3.5" /> Your Answer:{' '}
                            {userAnswer} (Correct: {q.correctOption})
                          </>
                        )}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm sm:text-base font-bold text-zinc-950 dark:text-white leading-relaxed whitespace-pre-line">
                    <MathText text={q.questionText} />
                  </p>

                  {q.imageUrl && !failedImages[q.id] && (
                    <div className="rounded-2xl border border-zinc-200 dark:border-white/15 bg-white/95 p-3 flex justify-center">
                      <img
                        src={q.imageUrl}
                        alt={`${q.subject} diagram for question ${number}`}
                        loading="lazy"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [q.id]: true }))
                        }
                        className="max-h-64 w-auto rounded-xl object-contain"
                      />
                    </div>
                  )}

                  <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                    {(['A', 'B', 'C', 'D'] as CBTOptionKey[]).map((key) => {
                      const isRightOption = key === q.correctOption;
                      const isUserWrongOption =
                        userAnswer === key && !isRightOption;

                      return (
                        <div
                          key={key}
                          className={`p-3.5 rounded-xl border font-semibold flex items-center justify-between gap-2.5 ${
                            isRightOption
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/60 text-emerald-700 dark:text-emerald-300 font-bold shadow-sm shadow-emerald-500/10'
                              : isUserWrongOption
                              ? 'bg-red-50 dark:bg-red-500/15 border-red-300 dark:border-red-500/60 text-red-700 dark:text-red-400'
                              : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono font-extrabold">
                              {key}.
                            </span>
                            <span>
                              <MathText text={q.options[key]} />
                            </span>
                          </div>
                          {isRightOption && (
                            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] shrink-0">
                              Correct
                            </span>
                          )}
                          {isUserWrongOption && (
                            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-red-600 dark:bg-red-500 text-white shrink-0">
                              Your Pick
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed space-y-3">
                    <div>
                      <strong className="text-emerald-700 dark:text-emerald-300">Explanation: </strong>
                      <MathText text={q.explanation} />
                    </div>

                    {(q.isRealPastQuestion || isUtmeMock) && (
                      <div className="pt-2.5 border-t border-zinc-200 dark:border-white/10 space-y-3">
                        {!aiExplanations[q.id] ? (
                          <button
                            type="button"
                            disabled={hasProAccess && Boolean(loadingExplainIds[q.id])}
                            onClick={() => {
                              if (!hasProAccess) {
                                onTriggerUpgrade?.(
                                  'Gemini AI Teacher Step-by-Step Explanations',
                                  'Unlock full step-by-step solutions, Common Exam Traps, and Key Exam Rules for every past question. Upgrade to Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
                                );
                                return;
                              }
                              handleExplainWithGemini(q, userAnswer);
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
                            ) : loadingExplainIds[q.id] ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700 dark:text-emerald-300" />
                                <span>Generating Gemini Teacher Breakdown...</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                                <span>Explain with Gemini Teacher</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <div className="p-4 rounded-2xl bg-white dark:bg-[#121216] border border-emerald-300 dark:border-emerald-500/35 space-y-3 text-xs text-zinc-900 dark:text-zinc-100">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Gemini Teacher Step-by-Step Breakdown</span>
                              </span>
                              {q.sourceBadge && (
                                <span className="text-[10px] font-extrabold text-zinc-500 dark:text-zinc-400">
                                  {q.sourceBadge}
                                </span>
                              )}
                            </div>

                            <p className="leading-relaxed whitespace-pre-line text-zinc-900 dark:text-zinc-100">
                              <MathText text={aiExplanations[q.id].explanation} />
                            </p>

                            {offlineExplainNoticeIds[q.id] && (
                              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-amber-900 dark:text-amber-200">
                                <span className="inline-flex items-center gap-1.5 font-semibold">
                                  <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                  <span>
                                    You&apos;re offline — reconnect to generate an extended AI Teacher breakdown.
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleExplainWithGemini(q, userAnswer)
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-[11px] font-extrabold transition-colors"
                                >
                                  Retry When Online
                                </button>
                              </div>
                            )}

                            {aiExplanations[q.id].commonTrap && (
                              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 text-amber-950 dark:text-zinc-100 leading-relaxed">
                                <strong className="font-extrabold text-amber-800 dark:text-amber-400">
                                  Common Exam Trap:{' '}
                                </strong>
                                <MathText text={aiExplanations[q.id].commonTrap} />
                              </div>
                            )}

                            {aiExplanations[q.id].keyTakeaway && (
                              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/30 text-emerald-950 dark:text-zinc-100 leading-relaxed">
                                <strong className="font-extrabold text-emerald-800 dark:text-emerald-400">
                                  Key Exam Rule:{' '}
                                </strong>
                                <MathText
                                  text={aiExplanations[q.id].keyTakeaway}
                                />
                              </div>
                            )}
                          </div>
                        )}

                        {explainErrors[q.id] && (
                          <div
                            role="alert"
                            className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-300 dark:border-red-500/30 flex flex-wrap items-center justify-between gap-2 text-xs text-red-800 dark:text-red-300"
                          >
                            <span className="font-semibold">
                              {explainErrors[q.id]}
                            </span>
                            <button
                              type="button"
                              disabled={Boolean(loadingExplainIds[q.id])}
                              onClick={() =>
                                handleExplainWithGemini(q, userAnswer)
                              }
                              className="px-3 py-1 rounded-lg bg-red-600 dark:bg-red-500 hover:bg-red-700 dark:hover:bg-red-400 text-white font-extrabold text-[11px] transition-colors disabled:opacity-50"
                            >
                              Retry
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {filteredReviewQuestions.length === 0 && (
              <div className="liquid-glass rounded-3xl p-8 text-center text-sm font-semibold text-zinc-500 dark:text-zinc-400">
                No questions match the selected filter.
              </div>
            )}
          </div>
        </div>
      )}
      <ShareScoreCardModal
        isOpen={shareCardOpen}
        onClose={() => setShareCardOpen(false)}
        data={scoreCardData}
      />

      <FeedbackModal
        isOpen={Boolean(reportContext)}
        onClose={() => setReportContext(null)}
        initialContext={reportContext}
        onSubmitted={handleReportSubmitted}
      />

      {reportToast && (
        <div
          role="status"
          className="liquid-glass-elevated fixed bottom-5 right-5 z-50 max-w-sm text-zinc-950 dark:text-white px-4 py-3 rounded-2xl border-emerald-300 dark:border-emerald-500/35 flex items-center gap-2.5 text-xs font-bold"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{reportToast}</span>
          <button
            type="button"
            onClick={() => setReportToast(null)}
            aria-label="Dismiss toast"
            className="p-1 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}