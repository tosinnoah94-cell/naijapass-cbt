import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Edit3,
  Flame,
  Loader2,
  Target,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { storageService } from '../services/storageService';
import type { CompletedExamRecord } from '../types';
import {
  EXAM_COUNTDOWN_PRESETS,
  calculateDaysUntilExam,
  calculateStudyStreakAndTodayProgress,
  clampDailyGoalQuestions,
  getDefaultExamDateForPreset,
  type StudyGoalSettings,
} from '../utils/studyStreak';

interface ExamCountdownStreakCardProps {
  examHistory: CompletedExamRecord[];
  historyVersion: number;
}

const DAILY_GOAL_PRESETS = [10, 20, 40, 60];

export default function ExamCountdownStreakCard({
  examHistory,
  historyVersion,
}: ExamCountdownStreakCardProps) {
  const { user, profile, updateProfile } = useAuth();
  const [settings, setSettings] = useState<StudyGoalSettings>(() =>
    storageService.getStudyGoalSettings()
  );
  const [isEditing, setIsEditing] = useState(false);
  const [draftExamName, setDraftExamName] = useState(settings.targetExamName);
  const [draftExamDate, setDraftExamDate] = useState(settings.targetExamDate);
  const [draftDailyGoal, setDraftDailyGoal] = useState(
    String(settings.dailyGoalQuestions)
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Stay synced whenever localStorage is hydrated from Supabase
  useEffect(() => {
    const fresh = storageService.getStudyGoalSettings();
    setSettings(fresh);
  }, [
    historyVersion,
    profile?.target_exam_name,
    profile?.target_exam_date,
    profile?.daily_goal_questions,
  ]);

  const countdown = useMemo(
    () => calculateDaysUntilExam(settings.targetExamDate),
    [settings.targetExamDate]
  );

  const streakMetrics = useMemo(
    () =>
      calculateStudyStreakAndTodayProgress(
        examHistory,
        settings.dailyGoalQuestions
      ),
    [examHistory, settings.dailyGoalQuestions]
  );

  const openEditor = () => {
    setDraftExamName(settings.targetExamName);
    setDraftExamDate(settings.targetExamDate);
    setDraftDailyGoal(String(settings.dailyGoalQuestions));
    setIsEditing(true);
  };

  const handleSelectExamPreset = (examName: string) => {
    setDraftExamName(examName);
    setDraftExamDate(getDefaultExamDateForPreset(examName));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const nextGoal = clampDailyGoalQuestions(Number(draftDailyGoal));
    const savedLocal = storageService.saveStudyGoalSettings({
      targetExamName: draftExamName.trim() || 'JAMB UTME',
      targetExamDate: draftExamDate,
      dailyGoalQuestions: nextGoal,
    });
    setSettings(savedLocal);
    setSaving(true);

    if (user) {
      await updateProfile({
        target_exam_name: savedLocal.targetExamName,
        target_exam_date: savedLocal.targetExamDate,
        daily_goal_questions: savedLocal.dailyGoalQuestions,
      });
    }

    setSaving(false);
    setIsEditing(false);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2600);
  };

  return (
    <section
      aria-label="Exam Countdown and Daily Study Streak"
      className="liquid-glass rounded-3xl overflow-visible relative"
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-white/10">
        {/* 1. Exam Countdown */}
        <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 truncate">
                  {settings.targetExamName} Countdown
                </p>
                {savedNotice && (
                  <span className="text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0">
                    · Saved
                  </span>
                )}
              </div>
              <p className="text-xl sm:text-2xl font-black text-zinc-950 dark:text-white tabular-nums leading-tight mt-0.5">
                {countdown.isToday ? (
                  <span className="text-emerald-600 dark:text-emerald-400">Exam Day!</span>
                ) : countdown.isPast ? (
                  <span className="text-amber-600 dark:text-amber-400 text-base">Date Passed</span>
                ) : (
                  <>
                    {countdown.daysRemaining}{' '}
                    <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                      {countdown.daysRemaining === 1 ? 'day left' : 'days left'}
                    </span>
                  </>
                )}
              </p>
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mt-0.5">
                Target: {countdown.formattedDate}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => (isEditing ? setIsEditing(false) : openEditor())}
            className="liquid-btn-ghost inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold shrink-0"
          >
            <Edit3 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            <span>Edit Date</span>
          </button>
        </div>

        {/* 2. Daily Study Streak */}
        <div className="p-4 sm:p-5 flex items-center gap-3.5">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
              streakMetrics.currentStreakDays > 0
                ? 'bg-amber-50 dark:bg-amber-500/[0.16] border-amber-300 dark:border-amber-500/40 text-amber-600 dark:text-amber-400'
                : 'bg-zinc-100 dark:bg-white/[0.05] border-zinc-200 dark:border-white/10 text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Flame className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Daily Study Streak
            </p>
            <p className="text-xl sm:text-2xl font-black text-zinc-950 dark:text-white tabular-nums leading-tight mt-0.5">
              {streakMetrics.currentStreakDays}{' '}
              <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                {streakMetrics.currentStreakDays === 1 ? 'day' : 'days'}
              </span>
            </p>
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
              {streakMetrics.practisedToday
                ? `Active today · ${streakMetrics.todayExamsCompleted} ${
                    streakMetrics.todayExamsCompleted === 1 ? 'exam' : 'exams'
                  } logged`
                : streakMetrics.currentStreakDays > 0
                ? 'Complete a drill today to keep your streak alive'
                : 'Complete 1 CBT drill today to start your streak'}
            </p>
          </div>
        </div>

        {/* 3. Daily Question Goal Bar */}
        <div className="p-4 sm:p-5 flex flex-col justify-center space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {streakMetrics.dailyGoalMet ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <Target className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              )}
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 truncate">
                Daily Goal
              </span>
            </div>
            <span className="text-xs font-extrabold text-zinc-950 dark:text-white tabular-nums shrink-0">
              {streakMetrics.todayQuestionsCompleted} /{' '}
              {streakMetrics.dailyGoalTarget} questions today
            </span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-zinc-200 dark:bg-white/[0.08] overflow-hidden border border-zinc-300/70 dark:border-white/10">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                streakMetrics.dailyGoalMet
                  ? 'bg-emerald-500 dark:bg-[#00E599] shadow-emerald-glow'
                  : 'bg-emerald-600 dark:bg-emerald-500'
              }`}
              style={{ width: `${streakMetrics.dailyGoalPercent}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            <span>
              {streakMetrics.dailyGoalMet
                ? 'Daily target achieved!'
                : `${Math.max(
                    0,
                    streakMetrics.dailyGoalTarget -
                      streakMetrics.todayQuestionsCompleted
                  )} more to hit today's goal`}
            </span>
            <span className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {streakMetrics.dailyGoalPercent}%
            </span>
          </div>
        </div>
      </div>

      {/* Inline Edit Date & Daily Goal Popover */}
      {isEditing && (
        <form
          onSubmit={handleSave}
          className="border-t border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#09090B]/90 p-4 sm:p-5 rounded-b-3xl space-y-4 animate-modal-in"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Personalise Exam Countdown &amp; Daily Goal
            </h3>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              aria-label="Close date editor"
              className="p-1 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Exam Picker */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                Target Examination
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {EXAM_COUNTDOWN_PRESETS.map((preset) => {
                  const active = draftExamName === preset.name;
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => handleSelectExamPreset(preset.name)}
                      className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border transition-all ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-500/[0.16] text-emerald-800 dark:text-emerald-300 border-emerald-500 dark:border-emerald-500/60'
                          : 'bg-white dark:bg-white/[0.04] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-white/10 hover:border-zinc-400 dark:hover:border-white/25 hover:text-zinc-950 dark:hover:text-white'
                      }`}
                    >
                      {preset.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Date Input */}
            <div className="space-y-1.5">
              <label
                htmlFor="target-exam-date-input"
                className="block text-[11px] font-bold text-zinc-700 dark:text-zinc-300"
              >
                Exam Date
              </label>
              <input
                id="target-exam-date-input"
                type="date"
                required
                value={draftExamDate}
                onChange={(e) => setDraftExamDate(e.target.value)}
                className="liquid-input w-full px-3 py-2 rounded-xl text-xs font-bold"
              />
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Set your exact UTME, WAEC, NECO, or Post-UTME sitting date.
              </p>
            </div>

            {/* Daily Goal Input */}
            <div className="space-y-1.5">
              <label
                htmlFor="daily-goal-questions-input"
                className="block text-[11px] font-bold text-zinc-700 dark:text-zinc-300"
              >
                Daily Question Target
              </label>
              <div className="flex items-center gap-1.5">
                {DAILY_GOAL_PRESETS.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setDraftDailyGoal(String(num))}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border tabular-nums transition-all ${
                      Number(draftDailyGoal) === num
                        ? 'bg-emerald-50 dark:bg-emerald-500/[0.16] text-emerald-800 dark:text-emerald-300 border-emerald-500 dark:border-emerald-500/60'
                        : 'bg-white dark:bg-white/[0.04] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-white/10 hover:border-zinc-400 dark:hover:border-white/25'
                    }`}
                  >
                    {num}
                  </button>
                ))}
                <input
                  id="daily-goal-questions-input"
                  type="number"
                  min={5}
                  max={200}
                  value={draftDailyGoal}
                  onChange={(e) => setDraftDailyGoal(e.target.value)}
                  className="liquid-input w-16 px-2 py-1.5 rounded-lg text-xs font-extrabold text-center tabular-nums"
                />
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Between 5 and 200 questions per day.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="liquid-btn-ghost px-3.5 py-2 rounded-xl text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="liquid-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl disabled:opacity-60 text-xs font-extrabold"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{saving ? 'Saving...' : 'Save Goal & Date'}</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
