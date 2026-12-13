import type { AcademicGoalOption, CompletedExamRecord } from '../types';

export interface StudyGoalSettings {
  targetExamName: string;
  targetExamDate: string; // YYYY-MM-DD
  dailyGoalQuestions: number;
  updatedAtIso: string;
}

export interface ExamCountdownPreset {
  name: string;
  month: number; // 1-12
  day: number; // 1-31
  shortHint: string;
}

export const EXAM_COUNTDOWN_PRESETS: ExamCountdownPreset[] = [
  { name: 'JAMB UTME', month: 4, day: 18, shortHint: 'Annual UTME Sitting' },
  { name: 'WAEC SSCE', month: 5, day: 12, shortHint: 'May/June WASSCE' },
  { name: 'NECO SSCE', month: 6, day: 16, shortHint: 'June/July NECO' },
  { name: 'Post-UTME', month: 8, day: 15, shortHint: 'University Screening' },
];

export const DEFAULT_DAILY_GOAL_QUESTIONS = 20;

export function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

export function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())}`;
}

export function parseLocalDateKey(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) return null;
  const [y, m, d] = dateStr.trim().split('-').map(Number);
  if (!y || !m || !d) return null;
  const parsed = new Date(y, m - 1, d);
  if (
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return null;
  }
  return parsed;
}

export function getNextUpcomingDateForMonthDay(
  month: number,
  day: number,
  now: Date = new Date()
): string {
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  let candidate = new Date(now.getFullYear(), month - 1, day);
  if (candidate.getTime() <= todayMidnight.getTime()) {
    candidate = new Date(now.getFullYear() + 1, month - 1, day);
  }
  return toLocalDateKey(candidate);
}

export function getDefaultExamDateForPreset(
  examName: string,
  now: Date = new Date()
): string {
  const normalized = examName.trim().toLowerCase();
  const match =
    EXAM_COUNTDOWN_PRESETS.find((p) => p.name.toLowerCase() === normalized) ||
    (normalized.includes('waec')
      ? EXAM_COUNTDOWN_PRESETS[1]
      : normalized.includes('neco')
      ? EXAM_COUNTDOWN_PRESETS[2]
      : normalized.includes('post')
      ? EXAM_COUNTDOWN_PRESETS[3]
      : EXAM_COUNTDOWN_PRESETS[0]);
  return getNextUpcomingDateForMonthDay(match.month, match.day, now);
}

export function getDefaultStudyGoalSettings(
  academicGoal?: AcademicGoalOption | string | null,
  now: Date = new Date()
): StudyGoalSettings {
  const goalLower = (academicGoal || '').toLowerCase();
  let targetExamName = 'JAMB UTME';
  if (goalLower.includes('waec')) {
    targetExamName = 'WAEC SSCE';
  } else if (goalLower.includes('neco')) {
    targetExamName = 'NECO SSCE';
  }

  return {
    targetExamName,
    targetExamDate: getDefaultExamDateForPreset(targetExamName, now),
    dailyGoalQuestions: DEFAULT_DAILY_GOAL_QUESTIONS,
    updatedAtIso: now.toISOString(),
  };
}

export function clampDailyGoalQuestions(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_DAILY_GOAL_QUESTIONS;
  }
  return Math.max(5, Math.min(200, Math.round(value)));
}

export function calculateDaysUntilExam(
  targetDateStr: string,
  now: Date = new Date()
): { daysRemaining: number; isToday: boolean; isPast: boolean; formattedDate: string } {
  const target = parseLocalDateKey(targetDateStr);
  if (!target) {
    return {
      daysRemaining: 0,
      isToday: false,
      isPast: false,
      formattedDate: 'Set date',
    };
  }

  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const diffMs = target.getTime() - todayMidnight.getTime();
  const diffDays = Math.round(diffMs / 86_400_000);

  const formattedDate = target.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return {
    daysRemaining: Math.max(0, diffDays),
    isToday: diffDays === 0,
    isPast: diffDays < 0,
    formattedDate,
  };
}

export interface StudyStreakMetrics {
  currentStreakDays: number;
  practisedToday: boolean;
  todayQuestionsCompleted: number;
  todayExamsCompleted: number;
  dailyGoalTarget: number;
  dailyGoalPercent: number;
  dailyGoalMet: boolean;
}

export function calculateStudyStreakAndTodayProgress(
  examHistory: CompletedExamRecord[],
  dailyGoalQuestions: number,
  now: Date = new Date()
): StudyStreakMetrics {
  const target = clampDailyGoalQuestions(dailyGoalQuestions);
  const todayKey = toLocalDateKey(now);

  const activeDayKeys = new Set<string>();
  let todayQuestionsCompleted = 0;
  let todayExamsCompleted = 0;

  for (const record of examHistory) {
    if (!record || !record.timestampIso) continue;
    const d = new Date(record.timestampIso);
    if (Number.isNaN(d.getTime())) continue;

    const key = toLocalDateKey(d);
    activeDayKeys.add(key);

    if (key === todayKey) {
      todayExamsCompleted += 1;
      const questionsCount =
        typeof record.answeredQuestions === 'number' && record.answeredQuestions > 0
          ? record.answeredQuestions
          : typeof record.totalQuestions === 'number' && record.totalQuestions > 0
          ? record.totalQuestions
          : 0;
      todayQuestionsCompleted += questionsCount;
    }
  }

  const practisedToday = activeDayKeys.has(todayKey);

  // Count consecutive days ending today (or yesterday if not yet practised today)
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!practisedToday) {
    cursor.setDate(cursor.getDate() - 1);
  }

  let currentStreakDays = 0;
  while (activeDayKeys.has(toLocalDateKey(cursor))) {
    currentStreakDays += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const dailyGoalPercent = Math.min(
    100,
    Math.round((todayQuestionsCompleted / target) * 100)
  );

  return {
    currentStreakDays,
    practisedToday,
    todayQuestionsCompleted,
    todayExamsCompleted,
    dailyGoalTarget: target,
    dailyGoalPercent,
    dailyGoalMet: todayQuestionsCompleted >= target,
  };
}
