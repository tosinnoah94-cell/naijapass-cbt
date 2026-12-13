import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  Crown,
  LogIn,
  Medal,
  Play,
  RefreshCw,
  Share2,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  fetchLeaderboard,
  type LeaderboardEntry,
  type LeaderboardPeriod,
} from '../services/leaderboardService';
import type { ClassLevelId, StudentOnboardingProfile } from '../types';
import ShareScoreCardModal from './ShareScoreCardModal';
import type { ScoreCardData } from '../utils/scoreCardCanvas';

interface CompeteLeaderboardPanelProps {
  studentProfile: StudentOnboardingProfile;
  onStartPractice: () => void;
  onOpenAuthModal: (tab?: 'login' | 'signup') => void;
}

type ClassFilterOption = 'ALL' | ClassLevelId;
type ChartMetricMode = 'combined' | 'points' | 'average';

const CLASS_FILTER_OPTIONS: { value: ClassFilterOption; label: string }[] = [
  { value: 'ALL', label: 'All Classes' },
  { value: 'SS3', label: 'SS3' },
  { value: 'SS2', label: 'SS2' },
  { value: 'SS1', label: 'SS1' },
  { value: 'JSS3', label: 'JSS3' },
  { value: 'JSS2', label: 'JSS2' },
  { value: 'JSS1', label: 'JSS1' },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatScore(value: number): string {
  return Number.isInteger(value) ? `${value}%` : `${value.toFixed(1)}%`;
}

export default function CompeteLeaderboardPanel({
  studentProfile,
  onStartPractice,
  onOpenAuthModal,
}: CompeteLeaderboardPanelProps) {
  const { user } = useAuth();
  const [period, setPeriod] = useState<LeaderboardPeriod>('week');
  const [classFilter, setClassFilter] = useState<ClassFilterOption>('ALL');
  const [chartMetric, setChartMetric] = useState<ChartMetricMode>('combined');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [shareCardOpen, setShareCardOpen] = useState<boolean>(false);

  const loadRankings = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await fetchLeaderboard(
      period,
      classFilter === 'ALL' ? null : classFilter,
      user?.id ?? null,
    );
    setEntries(result.entries);
    setError(result.error);
    setLoading(false);
  }, [period, classFilter, user?.id]);

  useEffect(() => {
    void loadRankings();
  }, [loadRankings]);

  const currentUserEntry = useMemo(
    () => entries.find((entry) => entry.isCurrentUser) ?? null,
    [entries],
  );

  const topThree = useMemo(() => entries.slice(0, 3), [entries]);
  const topTen = useMemo(() => entries.slice(0, 10), [entries]);

  const maxPoints = useMemo(() => {
    if (topTen.length === 0) return 100;
    return Math.max(...topTen.map((e) => e.totalPoints), 1);
  }, [topTen]);

  const periodLabel = period === 'week' ? 'This Week' : 'This Month';
  const chartTitle =
    period === 'week' ? 'Chart of the Week' : 'Chart of the Month';

  const standingShareData = useMemo<ScoreCardData | null>(() => {
    if (!currentUserEntry) return null;
    return {
      variant: 'leaderboard',
      studentName: currentUserEntry.studentName,
      classLevel: currentUserEntry.classLevel,
      department: currentUserEntry.department,
      periodTitle: chartTitle,
      scopeLabel: classFilter === 'ALL' ? 'All Classes' : classFilter,
      rank: currentUserEntry.rank,
      totalPoints: currentUserEntry.totalPoints,
      averageScore: currentUserEntry.averageScore,
      bestScore: currentUserEntry.bestScore,
      examsCompleted: currentUserEntry.examsCompleted,
    };
  }, [currentUserEntry, chartTitle, classFilter]);

  // Arrange podium visually on md+ as [2nd, 1st, 3rd] while keeping 1st first on mobile
  const podiumSlots = useMemo(() => {
    const first = topThree[0] ?? null;
    const second = topThree[1] ?? null;
    const third = topThree[2] ?? null;
    return { first, second, third };
  }, [topThree]);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-brand-navy">
              <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                Compete Leaderboard
              </h2>
            </div>
            <p className="text-sm text-slate-600">
              {chartTitle} · Compare total exam points and accuracy against scholars across Nigeria.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Period Toggle */}
            <div
              role="tablist"
              aria-label="Leaderboard timeframe"
              className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/80"
            >
              <button
                type="button"
                role="tab"
                aria-selected={period === 'week'}
                onClick={() => setPeriod('week')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${
                  period === 'week'
                    ? 'bg-brand-navy text-white shadow-xs'
                    : 'text-slate-600 hover:text-brand-navy'
                }`}
              >
                This Week
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={period === 'month'}
                onClick={() => setPeriod('month')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${
                  period === 'month'
                    ? 'bg-brand-navy text-white shadow-xs'
                    : 'text-slate-600 hover:text-brand-navy'
                }`}
              >
                This Month
              </button>
            </div>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={() => void loadRankings()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 disabled:opacity-60 transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Class Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by class level">
            {CLASS_FILTER_OPTIONS.map((opt) => {
              const active = classFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setClassFilter(opt.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border ${
                    active
                      ? 'bg-brand-green text-white border-brand-green'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-brand-navy'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            {loading
              ? 'Loading rankings...'
              : `${entries.length} ${entries.length === 1 ? 'scholar' : 'scholars'} ranked · ${periodLabel}`}
          </span>
        </div>
      </section>

      {/* Your Standing Card */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
        {!user ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                Your Standing
              </p>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                Sign in to join the {chartTitle}
              </h3>
              <p className="text-sm text-slate-600 max-w-2xl">
                Guest sessions stay on this device. Sign in to sync your CBT mock scores to the cloud and compete for a spot in the national Top 10.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuthModal('login')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-brand-green hover:bg-brand-greenDark text-white text-xs sm:text-sm font-extrabold transition-colors shrink-0"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In to Compete</span>
            </button>
          </div>
        ) : currentUserEntry ? (
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 rounded-2xl bg-brand-navy text-white flex flex-col items-center justify-center shrink-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 leading-none">
                  Rank
                </span>
                <span className="text-xl font-black tabular-nums leading-tight">
                  #{currentUserEntry.rank}
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                  Your Standing · {periodLabel}
                </p>
                <h3 className="text-lg font-extrabold text-brand-navy truncate">
                  {currentUserEntry.studentName}
                </h3>
                <p className="text-xs font-medium text-slate-500">
                  {currentUserEntry.classLevel} · {currentUserEntry.department}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 lg:min-w-[430px]">
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Total Points
                  </p>
                  <p className="text-lg font-extrabold text-brand-navy tabular-nums">
                    {currentUserEntry.totalPoints.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Avg Score
                  </p>
                  <p className="text-lg font-extrabold text-brand-green tabular-nums">
                    {formatScore(currentUserEntry.averageScore)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Best Score
                  </p>
                  <p className="text-lg font-extrabold text-slate-900 tabular-nums">
                    {formatScore(currentUserEntry.bestScore)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Exams Done
                  </p>
                  <p className="text-lg font-extrabold text-slate-900 tabular-nums">
                    {currentUserEntry.examsCompleted}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShareCardOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-green hover:bg-brand-greenDark text-white text-xs font-extrabold transition-colors shrink-0"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share Score Card</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                Your Standing · {periodLabel}
              </p>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                Not ranked yet{classFilter !== 'ALL' ? ` in ${classFilter}` : ''} for {periodLabel.toLowerCase()}
              </h3>
              <p className="text-sm text-slate-600">
                Complete a timed CBT practice or 4-subject UTME mock as{' '}
                <strong className="text-brand-navy">
                  {studentProfile.studentName}
                </strong>{' '}
                to earn points and appear on the board.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartPractice}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-brand-navy hover:bg-brand-green text-white text-xs sm:text-sm font-extrabold transition-colors shrink-0"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Take a CBT Mock</span>
            </button>
          </div>
        )}
      </section>

      {/* Loading State */}
      {loading && (
        <div className="space-y-6" aria-busy="true" aria-label="Loading leaderboard">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 animate-pulse"
              >
                <div className="h-4 w-20 bg-slate-200 rounded" />
                <div className="h-6 w-36 bg-slate-200 rounded" />
                <div className="h-4 w-28 bg-slate-100 rounded" />
                <div className="h-8 w-24 bg-slate-200 rounded" />
              </div>
            ))}
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3 animate-pulse">
            <div className="h-5 w-48 bg-slate-200 rounded" />
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="h-9 w-full bg-slate-100 rounded-lg" />
            ))}
          </div>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <section className="bg-white rounded-2xl border border-rose-200 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-rose-900">
                Could not load leaderboard rankings
              </h3>
              <p className="text-xs sm:text-sm text-slate-600">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadRankings()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-green text-white text-xs font-extrabold transition-colors shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Try Again</span>
          </button>
        </section>
      )}

      {/* Empty State */}
      {!loading && !error && entries.length === 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-brand-navy mx-auto flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-lg font-extrabold text-brand-navy">
              No ranked scores yet for {periodLabel}
              {classFilter !== 'ALL' ? ` (${classFilter})` : ''}
            </h3>
            <p className="text-sm text-slate-600">
              Be the first scholar to set the pace. Complete a CBT mock exam to claim the #1 spot on the {chartTitle}.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onStartPractice}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-green hover:bg-brand-greenDark text-white text-sm font-extrabold transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start CBT Mock Now</span>
            </button>
            {classFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setClassFilter('ALL')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-bold transition-colors"
              >
                View All Classes
              </button>
            )}
          </div>
        </section>
      )}

      {/* Ranked Content: Podium + Visual Chart + Full Table */}
      {!loading && !error && entries.length > 0 && (
        <>
          {/* Top 3 Podium */}
          <section aria-label="Top 3 Scholars" className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Top 3 Podium · {periodLabel}
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              {/* 1st Place (first on mobile, center on desktop) */}
              {podiumSlots.first && (
                <div
                  className={`order-1 md:order-2 rounded-2xl border-2 p-5 sm:p-6 bg-white relative ${
                    podiumSlots.first.isCurrentUser
                      ? 'border-brand-green'
                      : 'border-amber-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-700">
                      <Crown className="w-4 h-4 text-amber-500" />
                      1st Place
                    </span>
                    {podiumSlots.first.isCurrentUser && (
                      <span className="text-[11px] font-extrabold text-brand-green">
                        You
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white font-black text-base flex items-center justify-center shrink-0">
                      {getInitials(podiumSlots.first.studentName)}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-base font-extrabold text-brand-navy truncate">
                        {podiumSlots.first.studentName}
                      </h4>
                      <p className="text-xs text-slate-500 truncate">
                        {podiumSlots.first.classLevel} · {podiumSlots.first.department}
                      </p>
                    </div>
                  </div>
                  <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-3 gap-2 text-left">
                    <div>
                      <p className="text-[11px] text-slate-500 font-medium">Points</p>
                      <p className="text-base font-black text-brand-navy tabular-nums">
                        {podiumSlots.first.totalPoints.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 font-medium">Avg</p>
                      <p className="text-base font-extrabold text-brand-green tabular-nums">
                        {formatScore(podiumSlots.first.averageScore)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 font-medium">Exams</p>
                      <p className="text-base font-extrabold text-slate-800 tabular-nums">
                        {podiumSlots.first.examsCompleted}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* 2nd Place (second on mobile, left on desktop) */}
              {podiumSlots.second && (
                <div
                  className={`order-2 md:order-1 rounded-2xl border p-5 bg-white ${
                    podiumSlots.second.isCurrentUser
                      ? 'border-brand-green ring-1 ring-brand-green/30'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-3.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-600">
                      <Medal className="w-4 h-4 text-slate-400" />
                      2nd Place
                    </span>
                    {podiumSlots.second.isCurrentUser && (
                      <span className="text-[11px] font-extrabold text-brand-green">
                        You
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-slate-700 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                      {getInitials(podiumSlots.second.studentName)}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-brand-navy truncate">
                        {podiumSlots.second.studentName}
                      </h4>
                      <p className="text-xs text-slate-500 truncate">
                        {podiumSlots.second.classLevel} · {podiumSlots.second.department}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 pt-3.5 border-t border-slate-100 grid grid-cols-3 gap-2">
                    <div>
                      <p className="text-[11px] text-slate-500 font-medium">Points</p>
                      <p className="text-sm font-extrabold text-brand-navy tabular-nums">
                        {podiumSlots.second.totalPoints.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 font-medium">Avg</p>
                      <p className="text-sm font-extrabold text-brand-green tabular-nums">
                        {formatScore(podiumSlots.second.averageScore)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 font-medium">Exams</p>
                      <p className="text-sm font-extrabold text-slate-800 tabular-nums">
                        {podiumSlots.second.examsCompleted}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* 3rd Place (third on mobile, right on desktop) */}
              {podiumSlots.third && (
                <div
                  className={`order-3 md:order-3 rounded-2xl border p-5 bg-white ${
                    podiumSlots.third.isCurrentUser
                      ? 'border-brand-green ring-1 ring-brand-green/30'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-3.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-800">
                      <Award className="w-4 h-4 text-amber-700" />
                      3rd Place
                    </span>
                    {podiumSlots.third.isCurrentUser && (
                      <span className="text-[11px] font-extrabold text-brand-green">
                        You
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-amber-800 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                      {getInitials(podiumSlots.third.studentName)}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-brand-navy truncate">
                        {podiumSlots.third.studentName}
                      </h4>
                      <p className="text-xs text-slate-500 truncate">
                        {podiumSlots.third.classLevel} · {podiumSlots.third.department}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 pt-3.5 border-t border-slate-100 grid grid-cols-3 gap-2">
                    <div>
                      <p className="text-[11px] text-slate-500 font-medium">Points</p>
                      <p className="text-sm font-extrabold text-brand-navy tabular-nums">
                        {podiumSlots.third.totalPoints.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 font-medium">Avg</p>
                      <p className="text-sm font-extrabold text-brand-green tabular-nums">
                        {formatScore(podiumSlots.third.averageScore)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 font-medium">Exams</p>
                      <p className="text-sm font-extrabold text-slate-800 tabular-nums">
                        {podiumSlots.third.examsCompleted}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Chart of the Week / Chart of the Month */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-brand-navy">
                  <BarChart3 className="w-4 h-4 text-brand-green shrink-0" />
                  <h3 className="text-base sm:text-lg font-extrabold">
                    {chartTitle} — Top {topTen.length} Scholars
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Comparing Total Points and Average Score across top performers.
                </p>
              </div>

              <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/80 self-start">
                {(
                  [
                    { id: 'combined', label: 'Points + Avg' },
                    { id: 'points', label: 'Total Points' },
                    { id: 'average', label: 'Avg Score' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setChartMetric(mode.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-colors ${
                      chartMetric === mode.id
                        ? 'bg-white text-brand-navy shadow-xs'
                        : 'text-slate-600 hover:text-brand-navy'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Chart Legend */}
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
              {(chartMetric === 'combined' || chartMetric === 'points') && (
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span className="w-3 h-2.5 rounded-xs bg-brand-navy inline-block" />
                  Total Points
                </span>
              )}
              {(chartMetric === 'combined' || chartMetric === 'average') && (
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span className="w-3 h-2.5 rounded-xs bg-sky-500 inline-block" />
                  Average Score (%)
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span className="w-3 h-2.5 rounded-xs bg-brand-green inline-block" />
                Your Bar
              </span>
            </div>

            {/* Responsive Horizontal Comparison Bars */}
            <div className="space-y-3">
              {topTen.map((entry) => {
                const pointsPct = Math.max(
                  4,
                  Math.round((entry.totalPoints / maxPoints) * 100),
                );
                const avgPct = Math.max(4, Math.round(entry.averageScore));

                return (
                  <div
                    key={`${entry.userId}-${entry.rank}`}
                    className={`rounded-xl px-3.5 py-2.5 border transition-colors ${
                      entry.isCurrentUser
                        ? 'bg-emerald-50/70 border-brand-green/40'
                        : 'bg-slate-50/60 border-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 text-xs font-black tabular-nums shrink-0 ${
                            entry.rank === 1
                              ? 'text-amber-600'
                              : entry.isCurrentUser
                              ? 'text-brand-green'
                              : 'text-slate-500'
                          }`}
                        >
                          #{entry.rank}
                        </span>
                        <span className="text-xs sm:text-sm font-extrabold text-brand-navy truncate">
                          {entry.studentName}
                        </span>
                        {entry.isCurrentUser && (
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-brand-green shrink-0">
                            · You
                          </span>
                        )}
                        <span className="hidden sm:inline text-xs text-slate-400 shrink-0">
                          {entry.classLevel} · {entry.department}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-xs tabular-nums shrink-0">
                        {(chartMetric === 'combined' ||
                          chartMetric === 'points') && (
                          <span className="font-extrabold text-brand-navy">
                            {entry.totalPoints.toLocaleString()} pts
                          </span>
                        )}
                        {(chartMetric === 'combined' ||
                          chartMetric === 'average') && (
                          <span className="font-bold text-slate-600">
                            {formatScore(entry.averageScore)} avg
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      {(chartMetric === 'combined' ||
                        chartMetric === 'points') && (
                        <div className="h-2.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              entry.isCurrentUser
                                ? 'bg-brand-green'
                                : entry.rank === 1
                                ? 'bg-amber-500'
                                : 'bg-brand-navy'
                            }`}
                            style={{ width: `${pointsPct}%` }}
                          />
                        </div>
                      )}
                      {(chartMetric === 'combined' ||
                        chartMetric === 'average') && (
                        <div className="h-2 w-full rounded-full bg-slate-200/60 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              entry.isCurrentUser
                                ? 'bg-emerald-400'
                                : 'bg-sky-500'
                            }`}
                            style={{ width: `${avgPct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Full Ranked Leaderboard Table */}
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-brand-navy">
                Full Rankings · {periodLabel}
              </h3>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                Top {entries.length}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pl-5 pr-3 w-16">Rank</th>
                    <th className="py-3 px-3">Student Name</th>
                    <th className="py-3 px-3">Class &amp; Department</th>
                    <th className="py-3 px-3 text-right">Exams</th>
                    <th className="py-3 px-3 text-right">Avg Score</th>
                    <th className="py-3 px-3 text-right">Best Score</th>
                    <th className="py-3 pl-3 pr-5 text-right">Total Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {entries.map((entry) => (
                    <tr
                      key={`${entry.userId}-row-${entry.rank}`}
                      className={
                        entry.isCurrentUser
                          ? 'bg-emerald-50/70 font-semibold'
                          : 'hover:bg-slate-50/80 transition-colors'
                      }
                    >
                      <td className="py-3.5 pl-5 pr-3 tabular-nums font-extrabold">
                        <span
                          className={
                            entry.rank === 1
                              ? 'text-amber-600'
                              : entry.rank === 2
                              ? 'text-slate-600'
                              : entry.rank === 3
                              ? 'text-amber-800'
                              : 'text-slate-500'
                          }
                        >
                          #{entry.rank}
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0 ${
                              entry.isCurrentUser
                                ? 'bg-brand-green text-white'
                                : 'bg-brand-navy/10 text-brand-navy'
                            }`}
                          >
                            {getInitials(entry.studentName)}
                          </span>
                          <span className="font-bold text-brand-navy truncate max-w-[220px]">
                            {entry.studentName}
                          </span>
                          {entry.isCurrentUser && (
                            <span className="text-[11px] font-extrabold text-brand-green shrink-0">
                              (You)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-600">
                        <span className="font-bold text-slate-800">
                          {entry.classLevel}
                        </span>{' '}
                        · {entry.department}
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums font-semibold text-slate-700">
                        {entry.examsCompleted}
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums font-bold text-brand-green">
                        {formatScore(entry.averageScore)}
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums font-semibold text-slate-700">
                        {formatScore(entry.bestScore)}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right tabular-nums font-extrabold text-brand-navy">
                        {entry.totalPoints.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
      <ShareScoreCardModal
        isOpen={shareCardOpen}
        onClose={() => setShareCardOpen(false)}
        data={standingShareData}
      />
    </div>
  );
}
