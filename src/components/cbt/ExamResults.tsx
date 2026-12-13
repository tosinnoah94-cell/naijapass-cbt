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
} from 'lucide-react';
import { CBTQuestion, CBTOptionKey, CBTSubjectId } from '../../types';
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
import type { ScoreCardData } from '../../utils/scoreCardCanvas';

interface ExamResultsProps {
  selectedSubjects: CBTSubjectId[];
  questions: CBTQuestion[];
  answers: Record<string, CBTOptionKey>;
  flaggedIds: string[];
  timeSpentSeconds: number;
  isUtmeMock?: boolean;
  onRetake: () => void;
  onReconfigure: () => void;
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
  onRetake,
  onReconfigure,
}: ExamResultsProps) {
  const navigate = useNavigate();
  const [showReviewSection, setShowReviewSection] = useState<boolean>(true);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [subjectFilter, setSubjectFilter] = useState<CBTSubjectId | 'ALL'>('ALL');
  const [topicFilter, setTopicFilter] = useState<string>('ALL');
  const [aiExplanations, setAiExplanations] = useState<
    Record<string, GeminiQuestionExplanation>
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
    setLoadingExplainIds((prev) => ({ ...prev, [q.id]: true }));
    setExplainErrors((prev) => {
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
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not generate Gemini Teacher explanation.';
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

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Top Score Summary Banner */}
      <div className="bg-brand-navy text-white rounded-3xl p-6 sm:p-8 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2.5">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-brand-green text-xs font-extrabold">
            {isUtmeMock ? (
              <>
                <Trophy className="w-4 h-4" /> Official JAMB UTME 4-Subject Mock Report
              </>
            ) : (
              <>
                <Award className="w-4 h-4" /> Official NaijaPass CBT Assessment Summary ({activeClassLevel})
              </>
            )}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            {isUtmeMock ? 'UTME Mock Examination Completed' : 'Examination Completed'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-200 max-w-xl leading-relaxed">
            Subjects Tested:{' '}
            <strong className="text-white">
              {selectedSubjects.join(', ')}
            </strong>
            .{' '}
            {isUtmeMock
              ? 'Each subject has been scored out of 100 and summed to compute your JAMB UTME aggregate out of 400.'
              : 'Review your topic-level diagnostic analytics, strengths, and personalized study recommendations below.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3.5 shrink-0">
          {isUtmeMock && utmeAggregateScore !== null ? (
            <>
              <div className="bg-brand-green rounded-2xl p-5 text-center min-w-[164px] shadow-sm">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-white/90">
                  UTME Aggregate
                </p>
                <p className="text-3xl sm:text-4xl font-extrabold mt-1 text-white">
                  {utmeAggregateScore}{' '}
                  <span className="text-lg text-white/80">/ 400</span>
                </p>
                <p className="text-[11px] font-bold text-white/95 mt-1">
                  {utmePerformanceRemark}
                </p>
              </div>

              <div className="bg-white/10 border border-white/15 rounded-2xl p-5 text-center min-w-[138px]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-brand-green">
                  Overall Accuracy
                </p>
                <p className="text-3xl sm:text-4xl font-extrabold mt-1">
                  {percentage}%
                </p>
                <p className="text-xs text-slate-300 mt-1">
                  {correctCount} / {totalQuestions} Correct
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="bg-white/10 border border-white/15 rounded-2xl p-5 text-center min-w-[140px]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-brand-green">
                  Total Score
                </p>
                <p className="text-3xl sm:text-4xl font-extrabold mt-1">
                  {correctCount}{' '}
                  <span className="text-lg text-slate-300">/ {totalQuestions}</span>
                </p>
                <p className="text-xs text-slate-300 mt-1">Questions Correct</p>
              </div>

              <div className="bg-brand-green rounded-2xl p-5 text-center min-w-[140px] shadow-sm">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-white/90">
                  Overall Score
                </p>
                <p className="text-3xl sm:text-4xl font-extrabold mt-1 text-white">
                  {percentage}%
                </p>
                <p className="text-xs text-white/90 mt-1">Accuracy Rate</p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* 4 Core Automatic Marking Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-brand-green/15 text-brand-green flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500">Correct Answers</p>
            <p className="text-xl font-extrabold text-brand-navy">
              {correctCount}
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
            <XCircle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500">
              Incorrect Answers
            </p>
            <p className="text-xl font-extrabold text-brand-navy">
              {incorrectCount}
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <HelpCircle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500">
              Unanswered Questions
            </p>
            <p className="text-xl font-extrabold text-brand-navy">
              {unansweredCount}
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-brand-navy/10 text-brand-navy flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500">Time Spent</p>
            <p className="text-xl font-extrabold text-brand-navy">
              {minutesSpent}m {secondsSpent}s
            </p>
          </div>
        </div>
      </div>

      {/* Subject-by-Subject Performance Breakdown */}
      <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-navy/10 text-brand-navy flex items-center justify-center">
              {isUtmeMock ? (
                <Trophy className="w-5 h-5 text-brand-green" />
              ) : (
                <BarChart3 className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-brand-navy">
                {isUtmeMock
                  ? 'UTME Subject-by-Subject Score Card (/100 Each)'
                  : 'Subject-by-Subject Performance'}
              </h2>
              <p className="text-xs text-slate-500">
                {isUtmeMock
                  ? 'Normalized JAMB UTME score out of 100 per subject summing to your /400 aggregate'
                  : `Sequential score breakdown across your selected ${activeClassLevel} subject combination`}
              </p>
            </div>
          </div>

          {isUtmeMock && utmeAggregateScore !== null && (
            <span className="px-3.5 py-1.5 rounded-xl bg-brand-navy text-white text-xs font-extrabold">
              Total Aggregate: <span className="text-brand-green">{utmeAggregateScore} / 400</span>
            </span>
          )}
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {subjectBreakdown.map((row) => (
            <div
              key={row.subject}
              className="p-5 rounded-2xl bg-brand-bg/70 border border-slate-200/80 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-brand-green">
                    Questions {row.startQuestionNumber}–{row.endQuestionNumber}
                  </span>
                  <h3 className="text-base font-extrabold text-brand-navy">
                    {row.subject}
                  </h3>
                </div>
                <div className="text-right">
                  {isUtmeMock ? (
                    <>
                      <span className="text-xl font-extrabold text-brand-navy">
                        {row.percentage}
                        <span className="text-xs font-bold text-slate-500">
                          {' '}
                          / 100
                        </span>
                      </span>
                      <span className="block text-xs font-bold text-brand-green">
                        {row.correct} / {row.total} raw correct
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-lg font-extrabold text-brand-navy">
                        {row.correct} / {row.total}
                      </span>
                      <span className="block text-xs font-extrabold text-brand-green">
                        {row.percentage}%
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-slate-200/70">
                <div
                  className="h-full bg-brand-green rounded-full transition-all duration-500"
                  style={{ width: `${row.percentage}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs font-semibold text-slate-600 pt-1">
                <span className="text-brand-green">
                  ✓ {row.correct} Correct
                </span>
                <span className="text-rose-600">
                  ✗ {row.incorrect} Incorrect
                </span>
                <span className="text-amber-700">
                  • {row.unanswered} Unanswered
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Topic Performance Breakdown with Visual Progress Bars */}
      <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-green/15 text-brand-green flex items-center justify-center">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-brand-navy">
                Topic Performance Analytics ({topicBreakdown.length} Syllabus
                Topics Tested)
              </h2>
              <p className="text-xs text-slate-500">
                Accuracy breakdown across every {activeClassLevel} curriculum
                topic encountered in this examination
              </p>
            </div>
          </div>

          <span className="text-xs font-bold text-slate-500">
            Click any topic card to filter question review
          </span>
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5 max-h-[460px] overflow-y-auto pr-1">
          {topicBreakdown.map((item) => {
            const isStrong = item.accuracyPercentage >= 70;
            const isModerate =
              item.accuracyPercentage >= 50 && item.accuracyPercentage < 70;
            const barColor = isStrong
              ? 'bg-brand-green'
              : isModerate
              ? 'bg-amber-500'
              : 'bg-rose-500';
            const badgeColor = isStrong
              ? 'bg-brand-green/15 text-brand-green'
              : isModerate
              ? 'bg-amber-100 text-amber-800'
              : 'bg-rose-100 text-rose-700';

            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  handleJumpToTopicReview(item.subject, item.topic)
                }
                className="p-4 rounded-2xl bg-brand-bg/60 hover:bg-brand-bg border border-slate-200/80 hover:border-brand-navy/40 text-left transition-all space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <span className="inline-block px-2 py-0.5 rounded bg-brand-navy text-white text-[10px] font-extrabold">
                      {item.subject}
                    </span>
                    <h3 className="text-xs sm:text-sm font-extrabold text-brand-navy leading-snug">
                      {item.topic}
                    </h3>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-sm font-extrabold text-brand-navy block">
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
                <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-slate-200/80">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                    style={{ width: `${item.accuracyPercentage}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                  <span>
                    Attempted: {item.attempted}/{item.total}
                  </span>
                  <span>Correct: {item.correct}</span>
                  {item.unanswered > 0 && (
                    <span className="text-amber-700">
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
        <section className="lg:col-span-4 bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-8 h-8 rounded-xl bg-brand-green/15 text-brand-green flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-brand-navy">
                  Strongest Topics
                </h2>
                <p className="text-[11px] text-slate-500">
                  Syllabus units with ≥ 70% accuracy
                </p>
              </div>
            </div>

            {strongestTopics.length > 0 ? (
              <ul className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {strongestTopics.map((item) => (
                  <li
                    key={item.key}
                    className="p-3 rounded-xl bg-brand-green/5 border border-brand-green/25 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="font-bold text-brand-navy leading-snug">
                      <span className="mr-1.5" aria-hidden="true">
                        ✅
                      </span>
                      <span>{item.topic}</span>
                      {selectedSubjects.length > 1 && (
                        <span className="block text-[10px] font-semibold text-slate-500 ml-5">
                          {item.subject}
                        </span>
                      )}
                    </div>
                    <span className="px-2 py-0.5 rounded bg-brand-green text-white text-[11px] font-extrabold shrink-0">
                      {item.correct}/{item.total} ({item.accuracyPercentage}%)
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4 rounded-2xl bg-brand-bg/60 text-xs font-semibold text-slate-500">
                No topics reached the 70% mastery threshold on this attempt.
                Review the explanations below or open the Study Assistant to
                build mastery.
              </div>
            )}
          </div>
        </section>

        {/* Needs Improvement */}
        <section className="lg:col-span-4 bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-brand-navy">
                  Needs Improvement
                </h2>
                <p className="text-[11px] text-slate-500">
                  Syllabus units scoring below 70%
                </p>
              </div>
            </div>

            {weakTopics.length > 0 ? (
              <ul className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {weakTopics.map((item) => (
                  <li
                    key={item.key}
                    className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/80 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="font-bold text-slate-800 leading-snug">
                      <span className="mr-1.5" aria-hidden="true">
                        ❌
                      </span>
                      <span>{item.topic}</span>
                      {selectedSubjects.length > 1 && (
                        <span className="block text-[10px] font-semibold text-slate-500 ml-5">
                          {item.subject}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleLaunchStudyAssistantForTopic(item)}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-brand-navy text-white text-[10px] font-extrabold shrink-0 transition-colors"
                    >
                      {item.accuracyPercentage}% • Study
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4 rounded-2xl bg-brand-green/10 border border-brand-green/30 text-xs font-bold text-brand-navy">
                Outstanding performance! You achieved 70% or higher across every
                topic tested in this session.
              </div>
            )}
          </div>
        </section>

        {/* Actionable Study Recommendations */}
        <section className="lg:col-span-4 bg-brand-navy text-white rounded-3xl p-6 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5 pb-3 border-b border-white/15">
              <div className="w-8 h-8 rounded-xl bg-brand-green text-white flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-white">
                  Recommended Focus
                </h2>
                <p className="text-[11px] text-slate-300">
                  Personalized revision plan from weak topics
                </p>
              </div>
            </div>

            {studyRecommendations.length > 0 ? (
              <ul className="space-y-2.5 max-h-52 overflow-y-auto pr-1 text-xs">
                {studyRecommendations.map((rec) => (
                  <li
                    key={rec.key}
                    className="p-3 rounded-xl bg-white/10 border border-white/10 space-y-2"
                  >
                    <p className="font-semibold text-slate-100 leading-relaxed">
                      • {rec.message}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleJumpToTopicReview(rec.subject, rec.topic)
                        }
                        className="text-[11px] font-extrabold text-slate-300 hover:text-white hover:underline"
                      >
                        Inspect missed questions →
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLaunchStudyAssistantForTopic(rec)}
                        className="text-[11px] font-extrabold text-brand-green hover:underline"
                      >
                        Open in Study Assistant →
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4 rounded-2xl bg-white/10 text-xs text-slate-200 leading-relaxed">
                • You demonstrated strong mastery across all tested{' '}
                {activeClassLevel} topics. Use the Study Assistant to generate
                flashcards or summary notes for your next syllabus unit.
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleLaunchStudyAssistantForTopic()}
            className="w-full py-2.5 px-4 rounded-xl bg-brand-green hover:bg-brand-greenDark text-white text-xs font-extrabold transition-colors flex items-center justify-center gap-2"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Study Weak Topics in Assistant</span>
          </button>
        </section>
      </div>

      {/* Primary Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-slate-200/90 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => handleLaunchStudyAssistantForTopic()}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-brand-green hover:bg-brand-greenDark transition-colors shadow-xs"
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
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors shadow-xs"
          >
            <Share2 className="w-4 h-4" />
            <span>Share Score Card</span>
          </button>

          <button
            type="button"
            onClick={handleReviewExamClick}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-brand-navy hover:bg-slate-800 transition-colors shadow-xs"
          >
            <Eye className="w-4 h-4" />
            <span>Review Examination ({totalQuestions})</span>
          </button>

          <button
            type="button"
            onClick={onRetake}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold text-brand-navy bg-brand-bg border border-slate-200 hover:bg-slate-200/70 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Retake Same Exam</span>
          </button>

          <button
            type="button"
            onClick={onReconfigure}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold text-brand-navy bg-brand-bg border border-slate-200 hover:bg-slate-200/70 transition-colors"
          >
            <Settings2 className="w-4 h-4" />
            <span>New Configuration</span>
          </button>
        </div>

        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold text-slate-700 hover:text-brand-navy bg-slate-100 hover:bg-slate-200 transition-colors"
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>Dashboard</span>
        </Link>
      </div>

      {/* Detailed Question-by-Question Review & Explanations */}
      {showReviewSection && (
        <div ref={reviewRef} className="space-y-5 pt-2">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-slate-200/90">
            <div>
              <h2 className="text-lg font-extrabold text-brand-navy">
                Detailed Examination Review & Explanations
              </h2>
              <p className="text-xs text-slate-500">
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
                  className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-brand-green/15 text-brand-navy hover:bg-brand-green/25 transition-colors"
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
                  className="px-3 py-2 rounded-xl text-xs font-extrabold text-brand-navy bg-brand-bg border border-slate-200 focus:outline-none"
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

              <div className="inline-flex items-center gap-1 bg-brand-bg p-1 rounded-xl border border-slate-200 text-xs font-extrabold">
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
                    className={`px-3 py-1.5 rounded-lg transition-colors ${
                      reviewFilter === tab.id
                        ? 'bg-brand-navy text-white'
                        : 'text-slate-600 hover:text-brand-navy'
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
                  className={`bg-white rounded-3xl p-6 border-2 space-y-4 ${
                    isCorrect
                      ? 'border-brand-green/30'
                      : isUnanswered
                      ? 'border-amber-300'
                      : 'border-rose-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-brand-navy text-white text-[11px] font-extrabold">
                        {q.subject}
                      </span>
                      {q.isRealPastQuestion && q.sourceBadge && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-extrabold">
                          <FileCheck2 className="w-3 h-3 text-brand-green" />
                          <span>{q.sourceBadge}</span>
                        </span>
                      )}
                      <span className="text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                        Question {number} • {q.topic}
                      </span>
                      {wasFlagged && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold">
                          Flagged During Exam
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenQuestionReport(q)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-900 text-[11px] font-bold text-slate-500 transition-colors"
                        title="Flag wrong answer key, typo, or formula issue"
                      >
                        <Flag className="w-3 h-3" />
                        <span>Report Question</span>
                      </button>

                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${
                          isCorrect
                            ? 'bg-brand-green/15 text-brand-green'
                            : isUnanswered
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-700'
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

                  <p className="text-sm sm:text-base font-bold text-slate-900 leading-relaxed whitespace-pre-line">
                    <MathText text={q.questionText} />
                  </p>

                  {q.imageUrl && !failedImages[q.id] && (
                    <div className="rounded-2xl border border-slate-200 bg-brand-bg/50 p-3 flex justify-center">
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
                              ? 'bg-brand-green/10 border-brand-green text-brand-navy font-bold'
                              : isUserWrongOption
                              ? 'bg-rose-50 border-rose-300 text-rose-800'
                              : 'bg-brand-bg/50 border-slate-200 text-slate-600'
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
                            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-brand-green text-white shrink-0">
                              Correct
                            </span>
                          )}
                          {isUserWrongOption && (
                            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-rose-600 text-white shrink-0">
                              Your Pick
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="p-4 rounded-2xl bg-brand-bg border border-slate-200/80 text-xs text-slate-700 leading-relaxed space-y-3">
                    <div>
                      <strong className="text-brand-navy">Explanation: </strong>
                      <MathText text={q.explanation} />
                    </div>

                    {(q.isRealPastQuestion || isUtmeMock) && (
                      <div className="pt-2 border-t border-slate-200/80 space-y-3">
                        {!aiExplanations[q.id] ? (
                          <button
                            type="button"
                            disabled={Boolean(loadingExplainIds[q.id])}
                            onClick={() =>
                              handleExplainWithGemini(q, userAnswer)
                            }
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-navy hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-extrabold transition-colors"
                          >
                            {loadingExplainIds[q.id] ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-green" />
                                <span>Generating Gemini Teacher Breakdown...</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3.5 h-3.5 text-brand-green" />
                                <span>Explain with Gemini Teacher</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <div className="p-4 rounded-2xl bg-white border border-brand-green/35 space-y-2.5 text-xs text-slate-800">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-brand-green">
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Gemini Teacher Step-by-Step Breakdown</span>
                              </span>
                              {q.sourceBadge && (
                                <span className="text-[10px] font-extrabold text-slate-400">
                                  {q.sourceBadge}
                                </span>
                              )}
                            </div>

                            <p className="leading-relaxed whitespace-pre-line text-slate-800">
                              <MathText text={aiExplanations[q.id].explanation} />
                            </p>

                            {aiExplanations[q.id].commonTrap && (
                              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200/90 text-amber-950">
                                <strong className="font-extrabold">
                                  Common Exam Trap:{' '}
                                </strong>
                                <MathText text={aiExplanations[q.id].commonTrap} />
                              </div>
                            )}

                            {aiExplanations[q.id].keyTakeaway && (
                              <div className="p-3 rounded-xl bg-brand-green/10 border border-brand-green/25 text-brand-navy">
                                <strong className="font-extrabold">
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
                          <p className="text-xs font-semibold text-rose-700">
                            {explainErrors[q.id]}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {filteredReviewQuestions.length === 0 && (
              <div className="bg-white rounded-3xl p-8 text-center border border-slate-200 text-sm font-semibold text-slate-500">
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
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-brand-navy text-white px-4 py-3 rounded-2xl shadow-xl border border-white/15 flex items-center gap-2.5 text-xs font-bold"
        >
          <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0" />
          <span>{reportToast}</span>
          <button
            type="button"
            onClick={() => setReportToast(null)}
            aria-label="Dismiss toast"
            className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}