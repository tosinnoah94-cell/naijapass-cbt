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

function classifyMasteryTier(accuracyPercentage: number): TopicMasteryTier {
  if (accuracyPercentage >= 85) return 'Mastered';
  if (accuracyPercentage >= 65) return 'Proficient';
  if (accuracyPercentage >= 45) return 'Improving';
  return 'Beginner';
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
  const snapshots = Array.from(topicMap.values());

  const newRecord: CompletedExamRecord = {
    id: `exam-${now.getTime()}`,
    timestampIso: now.toISOString(),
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

  snapshots.forEach((snap) => {
    if (snap.accuracy < 70) {
      storageService.upsertTopicRecoveryProgress({
        classLevel,
        subject: snap.subject,
        topic: snap.topic,
        initialWeakAccuracy: snap.accuracy,
        currentAccuracy: snap.accuracy,
      });
    }
  });

  buildStudentGrowthReport();

  return newRecord;
}

export function recordTopicMasteryCheckSession(params: {
  classLevel: ClassLevelId;
  subject: CBTSubjectId;
  topic: string;
  questions: CBTQuestion[];
  answers: Record<string, CBTOptionKey>;
  initialWeakAccuracy?: number;
}): {
  scorePercentage: number;
  correctCount: number;
  totalCount: number;
  passed: boolean;
  previousTier: TopicMasteryTier;
  newTier: TopicMasteryTier;
  newCumulativeAccuracy: number;
  recoveryRecord: TopicRecoveryRecord;
} {
  const {
    classLevel,
    subject,
    topic,
    questions,
    answers,
    initialWeakAccuracy,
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
  const existingMastery = beforeReport.topicMasteryList.find(
    (t) => t.key === topicKey
  );
  const previousTier: TopicMasteryTier =
    existingMastery?.masteryTier || 'Beginner';

  if (passed) {
    const now = new Date();
    const masteryRecord: CompletedExamRecord = {
      id: `mastery-${now.getTime()}`,
      timestampIso: now.toISOString(),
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
  }

  const afterReport = buildStudentGrowthReport();
  const updatedMastery = afterReport.topicMasteryList.find(
    (t) => t.key === topicKey
  );

  const rawCumulativeAccuracy =
    updatedMastery?.accuracyPercentage ?? scorePercentage;
  const boostedAccuracy = passed
    ? Math.max(rawCumulativeAccuracy, scorePercentage >= 100 ? 86 : 75)
    : rawCumulativeAccuracy;

  const newTier = classifyMasteryTier(boostedAccuracy);

  const recoveryRecord = storageService.upsertTopicRecoveryProgress({
    classLevel,
    subject,
    topic,
    initialWeakAccuracy,
    currentAccuracy: boostedAccuracy,
    masteryCheckScore: scorePercentage,
    passedMasteryCheck: passed,
  });

  return {
    scorePercentage,
    correctCount,
    totalCount,
    passed,
    previousTier,
    newTier,
    newCumulativeAccuracy: boostedAccuracy,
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
      };
      tEntry.attemptsCount += 1;
      tEntry.questionsAnswered += snap.attempted;
      tEntry.correctAnswers += snap.correct;
      tEntry.totalQuestions += snap.total;
      tEntry.sessionAccuracies.push(snap.accuracy);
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

  const topicMasteryList: TopicMasteryRecord[] = Array.from(
    topicHistoryMap.entries()
  )
    .map(([key, t]) => {
      const accuracyPercentage =
        t.totalQuestions > 0
          ? Math.round((t.correctAnswers / t.totalQuestions) * 100)
          : 0;
      const len = t.sessionAccuracies.length;
      const previousAccuracyPercentage =
        len >= 2 ? t.sessionAccuracies[len - 2] : null;
      const latestSessionAccuracy =
        len >= 1 ? t.sessionAccuracies[len - 1] : accuracyPercentage;
      const improvementDelta =
        previousAccuracyPercentage !== null
          ? latestSessionAccuracy - previousAccuracyPercentage
          : null;

      return {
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
        masteryTier: classifyMasteryTier(accuracyPercentage),
      };
    })
    .sort((a, b) => b.accuracyPercentage - a.accuracyPercentage);

  const topicRecoveryList = storageService.getTopicRecoveryRecords();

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