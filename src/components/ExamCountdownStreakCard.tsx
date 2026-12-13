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
      className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-visible relative"
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
        {/* 1. Exam Countdown */}
        <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-brand-navy/10 text-brand-navy flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 truncate">
                  {settings.targetExamName} Countdown
                </p>
                {savedNotice && (
                  <span className="text-[10px] font-extrabold text-brand-green shrink-0">
                    · Saved
                  </span>
                )}
              </div>
              <p className="text-xl sm:text-2xl font-black text-brand-navy tabular-nums leading-tight mt-0.5">
                {countdown.isToday ? (
                  <span className="text-brand-green">Exam Day!</span>
                ) : countdown.isPast ? (
                  <span className="text-amber-700 text-base">Date Passed</span>
                ) : (
                  <>
                    {countdown.daysRemaining}{' '}
                    <span className="text-xs font-bold text-slate-500">
                      {countdown.daysRemaining === 1 ? 'day left' : 'days left'}
                    </span>
                  </>
                )}
              </p>
              <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                Target: {countdown.formattedDate}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => (isEditing ? setIsEditing(false) : openEditor())}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-extrabold text-brand-navy transition-colors shrink-0"
          >
            <Edit3 className="w-3 h-3 text-brand-green" />
            <span>Edit Date</span>
          </button>
        </div>

        {/* 2. Daily Study Streak */}
        <div className="p-4 sm:p-5 flex items-center gap-3.5">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
              streakMetrics.currentStreakDays > 0
                ? 'bg-amber-100 text-amber-600'
                : 'bg-slate-100 text-slate-400'
            }`}
          >
            <Flame className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Daily Study Streak
            </p>
            <p className="text-xl sm:text-2xl font-black text-brand-navy tabular-nums leading-tight mt-0.5">
              {streakMetrics.currentStreakDays}{' '}
              <span className="text-xs font-bold text-slate-500">
                {streakMetrics.currentStreakDays === 1 ? 'day' : 'days'}
              </span>
            </p>
            <p className="text-[11px] font-medium text-slate-500 mt-0.5 truncate">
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
                <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0" />
              ) : (
                <Target className="w-4 h-4 text-brand-navy shrink-0" />
              )}
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 truncate">
                Daily Goal
              </span>
            </div>
            <span className="text-xs font-extrabold text-brand-navy tabular-nums shrink-0">
              {streakMetrics.todayQuestionsCompleted} /{' '}
              {streakMetrics.dailyGoalTarget} questions today
            </span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden border border-slate-200/70">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                streakMetrics.dailyGoalMet ? 'bg-brand-green' : 'bg-brand-navy'
              }`}
              style={{ width: `${streakMetrics.dailyGoalPercent}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
            <span>
              {streakMetrics.dailyGoalMet
                ? 'Daily target achieved!'
                : `${Math.max(
                    0,
                    streakMetrics.dailyGoalTarget -
                      streakMetrics.todayQuestionsCompleted
                  )} more to hit today's goal`}
            </span>
            <span className="font-bold text-slate-600 tabular-nums">
              {streakMetrics.dailyGoalPercent}%
            </span>
          </div>
        </div>
      </div>

      {/* Inline Edit Date & Daily Goal Popover */}
      {isEditing && (
        <form
          onSubmit={handleSave}
          className="border-t border-slate-200 bg-slate-50/95 p-4 sm:p-5 rounded-b-2xl space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-brand-navy">
              Personalise Exam Countdown &amp; Daily Goal
            </h3>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              aria-label="Close date editor"
              className="p-1 rounded-lg text-slate-400 hover:text-brand-navy hover:bg-slate-200/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Exam Picker */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-600">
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
                      className={`px-2.5 py-2 rounded-lg text-xs font-extrabold border transition-colors ${
                        active
                          ? 'bg-brand-navy text-white border-brand-navy'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-brand-navy/40'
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
                className="block text-[11px] font-bold text-slate-600"
              >
                Exam Date
              </label>
              <input
                id="target-exam-date-input"
                type="date"
                required
                value={draftExamDate}
                onChange={(e) => setDraftExamDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-brand-navy focus:outline-none focus:border-brand-navy"
              />
              <p className="text-[11px] text-slate-500">
                Set your exact UTME, WAEC, NECO, or Post-UTME sitting date.
              </p>
            </div>

            {/* Daily Goal Input */}
            <div className="space-y-1.5">
              <label
                htmlFor="daily-goal-questions-input"
                className="block text-[11px] font-bold text-slate-600"
              >
                Daily Question Target
              </label>
              <div className="flex items-center gap-1.5">
                {DAILY_GOAL_PRESETS.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setDraftDailyGoal(String(num))}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border tabular-nums transition-colors ${
                      Number(draftDailyGoal) === num
                        ? 'bg-brand-green text-white border-brand-green'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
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
                  className="w-16 px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-extrabold text-brand-navy text-center tabular-nums focus:outline-none focus:border-brand-navy"
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Between 5 and 200 questions per day.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-green hover:bg-brand-greenDark disabled:opacity-60 text-white text-xs font-extrabold transition-colors"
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
