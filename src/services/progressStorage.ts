import {
  CBTQuestion,
  CBTOptionKey,
  CBTSubjectId,
  ClassLevelId,
  CompletedExamRecord,
  ExamMode,
  StudentGrowthReport,
  SubjectPerformanceAggregate,
  TopicAttemptSnapshot,
  TopicMasteryRecord,
  TopicMasteryTier,
  TopicRecoveryRecord,
  UtmeSubjectScoreBreakdown,
} from '../types';
import { storageService } from './storageService';

export function calculateUtmeScoreBreakdown(
  selectedSubjects: CBTSubjectId[],
  questions: CBTQuestion[],
  answers: Record<string, CBTOptionKey>
): {
  subjectScores: UtmeSubjectScoreBreakdown[];
  aggregateScore: number;
} {
  const subjectScores: UtmeSubjectScoreBreakdown[] = [];

  selectedSubjects.forEach((subject) => {
    let total = 0;
    let correct = 0;

    questions.forEach((q) => {
      if (q.subject === subject) {
        total += 1;
        if (answers[q.id] === q.correctOption) {
          correct += 1;
        }
      }
    });

    if (total > 0) {
      subjectScores.push({
        subject,
        correct,
        total,
        scoreOutOf100: Math.round((correct / total) * 100),
      });
    }
  });

  const aggregateScore = subjectScores.reduce(
    (sum, item) => sum + item.scoreOutOf100,
    0
  );

  return { subjectScores, aggregateScore };
}

const MASTERY_TIER_ORDER: TopicMasteryTier[] = [
  'Beginner',
  'Improving',
  'Proficient',
  'Mastered',
];

function classifyMasteryTier(accuracyPercentage: number): TopicMasteryTier {
  if (accuracyPercentage >= 85) return 'Mastered';
  if (accuracyPercentage >= 65) return 'Proficient';
  if (accuracyPercentage >= 45) return 'Improving';
  return 'Beginner';
}

function getTierRank(tier: TopicMasteryTier): number {
  const idx = MASTERY_TIER_ORDER.indexOf(tier);
  return idx >= 0 ? idx : 0;
}

function promoteMasteryTier(current: TopicMasteryTier): TopicMasteryTier {
  const idx = getTierRank(current);
  if (idx >= MASTERY_TIER_ORDER.length - 1) return 'Mastered';
  return MASTERY_TIER_ORDER[idx + 1];
}

function getTierFloorAccuracy(tier: TopicMasteryTier): number {
  switch (tier) {
    case 'Mastered':
      return 90;
    case 'Proficient':
      return 75;
    case 'Improving':
      return 55;
    default:
      return 0;
  }
}

export function getDaysSinceIso(iso?: string | null): number | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  const diffMs = Math.max(0, Date.now() - ts);
  return Math.floor(diffMs / 86400000);
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function loadExamHistory(): CompletedExamRecord[] {
  return storageService.getExamHistory();
}

export function clearExamHistory(): void {
  storageService.clearAllStudentData();
}

export function recordCompletedExamSession(params: {
  classLevel: ClassLevelId;
  selectedSubjects: CBTSubjectId[];
  mode: ExamMode;
  questions: CBTQuestion[];
  answers: Record<string, CBTOptionKey>;
  timeSpentSeconds: number;
  isUtmeMock?: boolean;
}): CompletedExamRecord {
  const {
    classLevel,
    selectedSubjects,
    mode,
    questions,
    answers,
    timeSpentSeconds,
    isUtmeMock = false,
  } = params;

  const totalQuestions = questions.length;
  let answeredQuestions = 0;
  let correctAnswers = 0;

  const topicMap = new Map<string, TopicAttemptSnapshot>();

  questions.forEach((q) => {
    const userAns = answers[q.id];
    const isAnswered = Boolean(userAns);
    const isCorrect = userAns === q.correctOption;

    if (isAnswered) answeredQuestions += 1;
    if (isCorrect) correctAnswers += 1;

    const key = `${q.subject}::${q.topic}`;
    const snap = topicMap.get(key) || {
      subject: q.subject,
      topic: q.topic,
      attempted: 0,
      correct: 0,
      total: 0,
      accuracy: 0,
    };

    snap.total += 1;
    if (isAnswered) snap.attempted += 1;
    if (isCorrect) snap.correct += 1;
    snap.accuracy = Math.round((snap.correct / snap.total) * 100);
    topicMap.set(key, snap);
  });

  const scorePercentage =
    totalQuestions > 0 ? Math.round((correctAnswers / totalQuestions) * 100) : 0;

  const utmeScoring = isUtmeMock
    ? calculateUtmeScoreBreakdown(selectedSubjects, questions, answers)
    : null;

  const now = new Date();
  const nowIso = now.toISOString();
  const snapshots = Array.from(topicMap.values());

  const newRecord: CompletedExamRecord = {
    id: `exam-${now.getTime()}`,
    timestampIso: nowIso,
    dateLabel: formatShortDate(now),
    classLevel,
    subjects: selectedSubjects,
    primarySubject:
      isUtmeMock && utmeScoring
        ? `UTME Mock (${utmeScoring.aggregateScore}/400)`
        : selectedSubjects.length === 1
        ? selectedSubjects[0]
        : `${selectedSubjects[0]} +${selectedSubjects.length - 1}`,
    mode,
    totalQuestions,
    answeredQuestions,
    correctAnswers,
    scorePercentage,
    timeSpentSeconds,
    topicSnapshots: snapshots,
    ...(isUtmeMock && utmeScoring
      ? {
          isUtmeMock: true,
          utmeAggregateScore: utmeScoring.aggregateScore,
          utmeSubjectScores: utmeScoring.subjectScores,
        }
      : {}),
  };

  storageService.appendExamRecord(newRecord);
  storageService.captureExamMistakes(questions, answers);

  const existingRecoveryKeys = new Set(
    storageService.getTopicRecoveryRecords().map((r) => r.key)
  );

  snapshots.forEach((snap) => {
    const key = `${snap.subject}::${snap.topic}`;
    if (snap.accuracy < 70 || existingRecoveryKeys.has(key)) {
      storageService.upsertTopicRecoveryProgress({
        classLevel,
        subject: snap.subject,
        topic: snap.topic,
        initialWeakAccuracy: snap.accuracy,
        currentAccuracy: snap.accuracy,
        lastPracticedAt: nowIso,
      });
    }
  });

  buildStudentGrowthReport();

  return newRecord;
}

export interface TopicMasteryCheckResult {
  scorePercentage: number;
  correctCount: number;
  totalCount: number;
  passed: boolean;
  previousTier: TopicMasteryTier;
  newTier: TopicMasteryTier;
  tierUpgraded: boolean;
  newCumulativeAccuracy: number;
  resolvedMistakesCount: number;
  recoveryRecord: TopicRecoveryRecord;
}

export function recordTopicMasteryCheckSession(params: {
  classLevel: ClassLevelId;
  subject: CBTSubjectId;
  topic: string;
  questions: CBTQuestion[];
  answers: Record<string, CBTOptionKey>;
  initialWeakAccuracy?: number;
  skipMistakeCapture?: boolean;
}): TopicMasteryCheckResult {
  const {
    classLevel,
    subject,
    topic,
    questions,
    answers,
    initialWeakAccuracy,
    skipMistakeCapture = false,
  } = params;

  const totalCount = questions.length;
  let correctCount = 0;
  const reviewSessionId = `mastery-check-${Date.now()}`;

  questions.forEach((q) => {
    const picked = answers[q.id];
    if (picked === q.correctOption) {
      correctCount += 1;
    }
    if (picked) {
      storageService.recordMistakeReviewAttempt({
        questionId: q.id,
        selectedOption: picked,
        reviewSessionId,
      });
    }
  });

  const scorePercentage =
    totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
  const passed = scorePercentage >= 80;

  const beforeReport = buildStudentGrowthReport();
  const topicKey = `${subject}::${topic}`;
  const normTopic = topic.trim().toLowerCase();
  const shortNormTopic = normTopic.split(':')[0].split(',')[0].trim();

  const existingMastery = beforeReport.topicMasteryList.find((t) => {
    if (t.key === topicKey) return true;
    if (t.subject.toLowerCase() !== subject.toLowerCase()) return false;
    const tShort = t.topic.trim().toLowerCase().split(':')[0].split(',')[0].trim();
    return tShort === shortNormTopic && shortNormTopic.length >= 4;
  });

  const previousTier: TopicMasteryTier =
    existingMastery?.masteryTier || 'Beginner';

  const now = new Date();
  const nowIso = now.toISOString();

  let resolvedMistakesCount = 0;

  if (passed) {
    const masteryRecord: CompletedExamRecord = {
      id: `mastery-${now.getTime()}`,
      timestampIso: nowIso,
      dateLabel: formatShortDate(now),
      classLevel,
      subjects: [subject],
      primarySubject: subject,
      mode: 'practice',
      totalQuestions: totalCount,
      answeredQuestions: Object.keys(answers).length,
      correctAnswers: correctCount,
      scorePercentage,
      timeSpentSeconds: totalCount * 45,
      topicSnapshots: [
        {
          subject,
          topic,
          attempted: Object.keys(answers).length,
          correct: correctCount,
          total: totalCount,
          accuracy: scorePercentage,
        },
      ],
    };
    storageService.appendExamRecord(masteryRecord);
    resolvedMistakesCount = storageService.resolveTopicMistakes(subject, topic);
  } else if (!skipMistakeCapture) {
    storageService.captureExamMistakes(questions, answers);
  }

  const afterReport = buildStudentGrowthReport();
  const updatedMastery = afterReport.topicMasteryList.find(
    (t) => t.key === topicKey
  );

  const rawCumulativeAccuracy =
    updatedMastery?.accuracyPercentage ?? scorePercentage;

  const newTier: TopicMasteryTier = passed
    ? promoteMasteryTier(previousTier)
    : previousTier;

  const tierFloor = getTierFloorAccuracy(newTier);
  const boostedAccuracy = passed
    ? Math.min(100, Math.max(rawCumulativeAccuracy, tierFloor))
    : rawCumulativeAccuracy;

  const recoveryRecord = storageService.upsertTopicRecoveryProgress({
    classLevel,
    subject,
    topic,
    initialWeakAccuracy:
      initialWeakAccuracy ?? existingMastery?.accuracyPercentage ?? scorePercentage,
    currentAccuracy: boostedAccuracy,
    masteryCheckScore: scorePercentage,
    passedMasteryCheck: passed,
    promotedTier: passed ? newTier : undefined,
    lastPracticedAt: nowIso,
    forceStatus: passed
      ? newTier === 'Mastered'
        ? 'Mastered'
        : 'Improved'
      : 'Recovering',
  });

  buildStudentGrowthReport();

  return {
    scorePercentage,
    correctCount,
    totalCount,
    passed,
    previousTier,
    newTier,
    tierUpgraded: passed && getTierRank(newTier) > getTierRank(previousTier),
    newCumulativeAccuracy: boostedAccuracy,
    resolvedMistakesCount,
    recoveryRecord,
  };
}

function calculateStreakDays(history: CompletedExamRecord[]): number {
  if (history.length === 0) return 0;

  const uniqueDayNumbers = Array.from(
    new Set(
      history.map((item) => {
        const d = new Date(item.timestampIso);
        return Math.floor(
          new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() /
            86400000
        );
      })
    )
  ).sort((a, b) => b - a);

  let streak = 1;
  for (let i = 0; i < uniqueDayNumbers.length - 1; i++) {
    if (uniqueDayNumbers[i] - uniqueDayNumbers[i + 1] === 1) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

export function buildStudentGrowthReport(): StudentGrowthReport {
  const history = loadExamHistory();
  const totalExamsTaken = history.length;

  const totalScoreSum = history.reduce((sum, e) => sum + e.scorePercentage, 0);
  const averageScorePercentage =
    totalExamsTaken > 0 ? Math.round(totalScoreSum / totalExamsTaken) : 0;

  const bestScorePercentage =
    totalExamsTaken > 0
      ? Math.max(...history.map((e) => e.scorePercentage))
      : 0;

  const totalQuestionsAnswered = history.reduce(
    (sum, e) => sum + e.answeredQuestions,
    0
  );

  const currentStreakDays = calculateStreakDays(history);
  const lastFiveExams = [...history].slice(-5).reverse();

  const scoreTrendSeries = history.slice(-7).map((exam, idx) => ({
    id: exam.id,
    label: `Exam ${idx + 1}`,
    subject: exam.primarySubject,
    scorePercentage: exam.scorePercentage,
    dateLabel: exam.dateLabel,
  }));

  const subjectMap = new Map<
    string,
    {
      subject: string;
      examsCount: number;
      totalQuestions: number;
      correctAnswers: number;
      scoreSum: number;
      bestScore: number;
    }
  >();

  const topicHistoryMap = new Map<
    string,
    {
      subject: string;
      topic: string;
      attemptsCount: number;
      questionsAnswered: number;
      correctAnswers: number;
      totalQuestions: number;
      sessionAccuracies: number[];
      lastPracticedAt: string | null;
    }
  >();

  history.forEach((exam) => {
    exam.subjects.forEach((subj) => {
      const sEntry = subjectMap.get(subj) || {
        subject: subj,
        examsCount: 0,
        totalQuestions: 0,
        correctAnswers: 0,
        scoreSum: 0,
        bestScore: 0,
      };
      sEntry.examsCount += 1;
      sEntry.totalQuestions += exam.totalQuestions;
      sEntry.correctAnswers += exam.correctAnswers;
      sEntry.scoreSum += exam.scorePercentage;
      sEntry.bestScore = Math.max(sEntry.bestScore, exam.scorePercentage);
      subjectMap.set(subj, sEntry);
    });

    exam.topicSnapshots.forEach((snap) => {
      const key = `${snap.subject}::${snap.topic}`;
      const tEntry = topicHistoryMap.get(key) || {
        subject: snap.subject,
        topic: snap.topic,
        attemptsCount: 0,
        questionsAnswered: 0,
        correctAnswers: 0,
        totalQuestions: 0,
        sessionAccuracies: [],
        lastPracticedAt: null,
      };
      tEntry.attemptsCount += 1;
      tEntry.questionsAnswered += snap.attempted;
      tEntry.correctAnswers += snap.correct;
      tEntry.totalQuestions += snap.total;
      tEntry.sessionAccuracies.push(snap.accuracy);
      if (
        !tEntry.lastPracticedAt ||
        (exam.timestampIso && exam.timestampIso > tEntry.lastPracticedAt)
      ) {
        tEntry.lastPracticedAt = exam.timestampIso;
      }
      topicHistoryMap.set(key, tEntry);
    });
  });

  const subjectPerformance: SubjectPerformanceAggregate[] = Array.from(
    subjectMap.values()
  )
    .map((s) => ({
      subject: s.subject,
      examsCount: s.examsCount,
      totalQuestions: s.totalQuestions,
      correctAnswers: s.correctAnswers,
      averageScorePercentage: Math.round(s.scoreSum / s.examsCount),
      bestScorePercentage: s.bestScore,
    }))
    .sort((a, b) => b.averageScorePercentage - a.averageScorePercentage);

  const topicRecoveryList = storageService.getTopicRecoveryRecords();
  const recoveryByKey = new Map<string, TopicRecoveryRecord>();
  topicRecoveryList.forEach((rec) => {
    recoveryByKey.set(rec.key, rec);
  });

  const topicMasteryMap = new Map<string, TopicMasteryRecord>();

  Array.from(topicHistoryMap.entries()).forEach(([key, t]) => {
    const rawAccuracy =
      t.totalQuestions > 0
        ? Math.round((t.correctAnswers / t.totalQuestions) * 100)
        : 0;
    const len = t.sessionAccuracies.length;
    const previousAccuracyPercentage =
      len >= 2 ? t.sessionAccuracies[len - 2] : null;
    const latestSessionAccuracy =
      len >= 1 ? t.sessionAccuracies[len - 1] : rawAccuracy;
    const improvementDelta =
      previousAccuracyPercentage !== null
        ? latestSessionAccuracy - previousAccuracyPercentage
        : null;

    const recovery = recoveryByKey.get(key);
    let masteryTier = classifyMasteryTier(rawAccuracy);
    let accuracyPercentage = rawAccuracy;

    if (
      recovery?.promotedTier &&
      getTierRank(recovery.promotedTier) > getTierRank(masteryTier)
    ) {
      masteryTier = recovery.promotedTier;
      accuracyPercentage = Math.max(
        accuracyPercentage,
        recovery.currentAccuracy,
        getTierFloorAccuracy(recovery.promotedTier)
      );
    }

    const recoveryLastIso = recovery?.lastPracticedAt || recovery?.updatedAtIso || null;
    const lastPracticedAt =
      recoveryLastIso &&
      (!t.lastPracticedAt || recoveryLastIso > t.lastPracticedAt)
        ? recoveryLastIso
        : t.lastPracticedAt;

    topicMasteryMap.set(key, {
      key,
      subject: t.subject,
      topic: t.topic,
      attemptsCount: t.attemptsCount,
      questionsAnswered: t.questionsAnswered,
      correctAnswers: t.correctAnswers,
      totalQuestions: t.totalQuestions,
      accuracyPercentage,
      previousAccuracyPercentage,
      improvementDelta,
      masteryTier,
      lastPracticedAt,
      daysSinceLastPracticed: getDaysSinceIso(lastPracticedAt),
      recoveryStatus: recovery?.status ?? null,
    });
  });

  // Include topics promoted or tracked via Study Assistant Mastery Checks even if not yet in examHistory
  topicRecoveryList.forEach((rec) => {
    if (topicMasteryMap.has(rec.key)) return;
    const lastPracticedAt = rec.lastPracticedAt || rec.updatedAtIso || null;
    const masteryTier =
      rec.promotedTier || classifyMasteryTier(rec.currentAccuracy);
    const accuracyPercentage = Math.max(
      rec.currentAccuracy,
      getTierFloorAccuracy(masteryTier)
    );
    topicMasteryMap.set(rec.key, {
      key: rec.key,
      subject: rec.subject,
      topic: rec.topic,
      attemptsCount: Math.max(1, rec.masteryChecksCompleted),
      questionsAnswered: Math.max(5, rec.masteryChecksCompleted * 5),
      correctAnswers: Math.round((accuracyPercentage / 100) * 5),
      totalQuestions: 5,
      accuracyPercentage,
      previousAccuracyPercentage: rec.initialWeakAccuracy,
      improvementDelta: accuracyPercentage - rec.initialWeakAccuracy,
      masteryTier,
      lastPracticedAt,
      daysSinceLastPracticed: getDaysSinceIso(lastPracticedAt),
      recoveryStatus: rec.status,
    });
  });

  const topicMasteryList: TopicMasteryRecord[] = Array.from(
    topicMasteryMap.values()
  ).sort((a, b) => b.accuracyPercentage - a.accuracyPercentage);

  const strongAreas = topicMasteryList.filter(
    (t) => t.accuracyPercentage >= 65
  );

  const needsAttentionAreas = [...topicMasteryList]
    .filter((t) => t.accuracyPercentage < 65)
    .sort((a, b) => a.accuracyPercentage - b.accuracyPercentage);

  const smartRecommendations: string[] = [];

  topicMasteryList
    .filter((t) => t.improvementDelta !== null && t.improvementDelta > 0)
    .sort((a, b) => (b.improvementDelta || 0) - (a.improvementDelta || 0))
    .slice(0, 2)
    .forEach((t) => {
      const shortTopic = t.topic.split(':')[0].split(',')[0].trim();
      smartRecommendations.push(
        `Your performance in ${shortTopic} (${t.subject}) has improved by ${t.improvementDelta}%.`
      );
    });

  needsAttentionAreas.slice(0, 3).forEach((t, idx) => {
    const shortTopic = t.topic.split(':')[0].split(',')[0].trim();
    if (idx === 0) {
      smartRecommendations.push(
        `You struggle with ${shortTopic} questions in ${t.subject} (${t.accuracyPercentage}% accuracy).`
      );
    } else {
      smartRecommendations.push(
        `Consider revising ${shortTopic} (${t.subject}) to move from ${t.masteryTier} to Proficient.`
      );
    }
  });

  const nowIso = new Date().toISOString();

  storageService.savePerformanceAnalytics({
    updatedAtIso: nowIso,
    topicScores: topicMasteryList,
    strongTopics: strongAreas,
    weakTopics: needsAttentionAreas,
    subjectPerformance,
  });

  storageService.saveDashboardStats({
    updatedAtIso: nowIso,
    totalExamsTaken,
    averageScorePercentage,
    bestScorePercentage,
    currentStreakDays,
    totalQuestionsAnswered,
    recentActivity: lastFiveExams,
  });

  return {
    totalExamsTaken,
    averageScorePercentage,
    bestScorePercentage,
    currentStreakDays,
    totalQuestionsAnswered,
    lastFiveExams,
    scoreTrendSeries,
    subjectPerformance,
    topicMasteryList,
    topicRecoveryList,
    strongAreas,
    needsAttentionAreas,
    smartRecommendations,
  };
}