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
import { ReferralMiniCard } from './ReferralHubPanel';
import type { ScoreCardData } from '../utils/scoreCardCanvas';

interface CompeteLeaderboardPanelProps {
  studentProfile: StudentOnboardingProfile;
  onStartPractice: () => void;
  onOpenAuthModal: (tab?: 'login' | 'signup') => void;
  onOpenInviteHub?: () => void;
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
  onOpenInviteHub,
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
      <section className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 text-zinc-950 dark:text-white">
              <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/[0.15] border border-amber-300 dark:border-amber-500/35 flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                Compete Leaderboard
              </h2>
            </div>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {chartTitle} · Compare total exam points and accuracy against scholars across Nigeria.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Period Toggle */}
            <div
              role="tablist"
              aria-label="Leaderboard timeframe"
              className="inline-flex rounded-xl bg-zinc-100 dark:bg-[#09090B]/90 p-1 border border-zinc-200 dark:border-white/10"
            >
              <button
                type="button"
                role="tab"
                aria-selected={period === 'week'}
                onClick={() => setPeriod('week')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors border ${
                  period === 'week'
                    ? 'bg-emerald-50 dark:bg-emerald-500/[0.18] text-emerald-800 dark:text-emerald-300 border-emerald-500/50 dark:border-emerald-500/50'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white border-transparent'
                }`}
              >
                This Week
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={period === 'month'}
                onClick={() => setPeriod('month')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors border ${
                  period === 'month'
                    ? 'bg-emerald-50 dark:bg-emerald-500/[0.18] text-emerald-800 dark:text-emerald-300 border-emerald-500/50 dark:border-emerald-500/50'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white border-transparent'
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
              className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Class Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-zinc-200 dark:border-white/10">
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
                      ? 'bg-emerald-50 dark:bg-emerald-500/[0.16] text-emerald-800 dark:text-emerald-300 border-emerald-500/50'
                      : 'bg-zinc-50 dark:bg-white/[0.04] text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-white/10 hover:border-zinc-400 dark:hover:border-white/25 hover:text-zinc-950 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 tabular-nums">
            {loading
              ? 'Loading rankings...'
              : `${entries.length} ${entries.length === 1 ? 'scholar' : 'scholars'} ranked · ${periodLabel}`}
          </span>
        </div>
      </section>

      {/* Your Standing Card */}
      <section className="liquid-glass-elevated border-emerald-500/30 dark:border-emerald-500/25 rounded-3xl p-5 sm:p-6">
        {!user ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Your Standing
              </p>
              <h3 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
                Sign in to join the {chartTitle}
              </h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-300 max-w-2xl">
                Guest sessions stay on this device. Sign in to sync your CBT mock scores to the cloud and compete for a spot in the national Top 10.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuthModal('login')}
              className="liquid-btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold shrink-0"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In to Compete</span>
            </button>
          </div>
        ) : currentUserEntry ? (
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 rounded-2xl bg-emerald-600 dark:bg-emerald-500 border border-emerald-400/50 text-white dark:text-[#02130C] flex flex-col items-center justify-center shrink-0 shadow-emerald-glow">
                <span className="text-[10px] font-bold uppercase tracking-wider opacity-85 leading-none">
                  Rank
                </span>
                <span className="text-xl font-black tabular-nums leading-tight">
                  #{currentUserEntry.rank}
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Your Standing · {periodLabel}
                </p>
                <h3 className="text-lg font-extrabold text-zinc-950 dark:text-white truncate">
                  {currentUserEntry.studentName}
                </h3>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {currentUserEntry.classLevel} · {currentUserEntry.department}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-3.5 lg:min-w-[430px]">
                <div className="rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    Total Points
                  </p>
                  <p className="text-lg font-extrabold text-zinc-950 dark:text-white tabular-nums">
                    {currentUserEntry.totalPoints.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    Avg Score
                  </p>
                  <p className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatScore(currentUserEntry.averageScore)}
                  </p>
                </div>
                <div className="rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    Best Score
                  </p>
                  <p className="text-lg font-extrabold text-zinc-950 dark:text-white tabular-nums">
                    {formatScore(currentUserEntry.bestScore)}
                  </p>
                </div>
                <div className="rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    Exams Done
                  </p>
                  <p className="text-lg font-extrabold text-zinc-950 dark:text-white tabular-nums">
                    {currentUserEntry.examsCompleted}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShareCardOpen(true)}
                className="liquid-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold shrink-0"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share Score Card</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Your Standing · {periodLabel}
              </p>
              <h3 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
                Not ranked yet{classFilter !== 'ALL' ? ` in ${classFilter}` : ''} for {periodLabel.toLowerCase()}
              </h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-300">
                Complete a timed CBT practice or 4-subject UTME mock as{' '}
                <strong className="text-zinc-950 dark:text-white">
                  {studentProfile.studentName}
                </strong>{' '}
                to earn points and appear on the board.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartPractice}
              className="liquid-btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold shrink-0"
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
                className="liquid-glass rounded-3xl p-5 space-y-3 animate-pulse"
              >
                <div className="h-4 w-20 bg-zinc-200 dark:bg-white/10 rounded" />
                <div className="h-6 w-36 bg-zinc-200 dark:bg-white/15 rounded" />
                <div className="h-4 w-28 bg-zinc-200 dark:bg-white/10 rounded" />
                <div className="h-8 w-24 bg-zinc-200 dark:bg-white/15 rounded" />
              </div>
            ))}
          </div>
          <div className="liquid-glass rounded-3xl p-6 space-y-3 animate-pulse">
            <div className="h-5 w-48 bg-zinc-200 dark:bg-white/15 rounded" />
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="h-9 w-full bg-zinc-100 dark:bg-white/[0.06] rounded-lg" />
            ))}
          </div>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <section className="liquid-glass border-red-500/35 rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-red-700 dark:text-red-300">
                Could not load leaderboard rankings
              </h3>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadRankings()}
            className="liquid-btn-cobalt inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Try Again</span>
          </button>
        </section>
      )}

      {/* Empty State */}
      {!loading && !error && entries.length === 0 && (
        <section className="liquid-glass rounded-3xl p-8 sm:p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/10 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-lg font-extrabold text-zinc-950 dark:text-white">
              No ranked scores yet for {periodLabel}
              {classFilter !== 'ALL' ? ` (${classFilter})` : ''}
            </h3>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Be the first scholar to set the pace. Complete a CBT mock exam to claim the #1 spot on the {chartTitle}.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onStartPractice}
              className="liquid-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-extrabold"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start CBT Mock Now</span>
            </button>
            {classFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setClassFilter('ALL')}
                className="liquid-btn-ghost inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold"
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
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Top 3 Podium · {periodLabel}
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              {/* 1st Place (first on mobile, center on desktop) */}
              {podiumSlots.first && (
                <div
                  className={`order-1 md:order-2 liquid-glass-elevated rounded-3xl p-5 sm:p-6 relative overflow-hidden ${
                    podiumSlots.first.isCurrentUser
                      ? 'border-emerald-500/60 shadow-[0_0_32px_rgba(16,185,129,0.2)]'
                      : 'border-amber-500/55 shadow-[0_0_32px_rgba(245,158,11,0.16)]'
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-14 -right-14 w-36 h-36 rounded-full bg-amber-500/15 blur-2xl"
                  />
                  <div className="relative flex items-center justify-between gap-2 mb-4">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-600 dark:text-amber-400">
                      <Crown className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                      1st Place
                    </span>
                    {podiumSlots.first.isCurrentUser && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-500/40 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                        You
                      </span>
                    )}
                  </div>
                  <div className="relative flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-zinc-950 font-black text-base flex items-center justify-center shrink-0 shadow-lg shadow-amber-500/25">
                      {getInitials(podiumSlots.first.studentName)}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-base font-extrabold text-zinc-950 dark:text-white truncate">
                        {podiumSlots.first.studentName}
                      </h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {podiumSlots.first.classLevel} · {podiumSlots.first.department}
                      </p>
                    </div>
                  </div>
                  <div className="relative mt-5 pt-4 border-t border-zinc-200 dark:border-white/10 grid grid-cols-3 gap-2 text-left">
                    <div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">Points</p>
                      <p className="text-base font-black text-amber-600 dark:text-amber-400 tabular-nums">
                        {podiumSlots.first.totalPoints.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">Avg</p>
                      <p className="text-base font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatScore(podiumSlots.first.averageScore)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">Exams</p>
                      <p className="text-base font-extrabold text-zinc-950 dark:text-white tabular-nums">
                        {podiumSlots.first.examsCompleted}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* 2nd Place (second on mobile, left on desktop) */}
              {podiumSlots.second && (
                <div
                  className={`order-2 md:order-1 liquid-glass rounded-3xl p-5 relative overflow-hidden ${
                    podiumSlots.second.isCurrentUser
                      ? 'border-emerald-500/55 shadow-[0_0_24px_rgba(16,185,129,0.16)]'
                      : 'border-zinc-300 dark:border-zinc-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-3.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-zinc-700 dark:text-zinc-200">
                      <Medal className="w-4 h-4 text-zinc-500 dark:text-zinc-300" />
                      2nd Place
                    </span>
                    {podiumSlots.second.isCurrentUser && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-500/40 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                        You
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-zinc-200 to-zinc-400 text-zinc-950 font-extrabold text-sm flex items-center justify-center shrink-0">
                      {getInitials(podiumSlots.second.studentName)}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-zinc-950 dark:text-white truncate">
                        {podiumSlots.second.studentName}
                      </h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {podiumSlots.second.classLevel} · {podiumSlots.second.department}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 pt-3.5 border-t border-zinc-200 dark:border-white/10 grid grid-cols-3 gap-2">
                    <div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">Points</p>
                      <p className="text-sm font-extrabold text-zinc-950 dark:text-white tabular-nums">
                        {podiumSlots.second.totalPoints.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">Avg</p>
                      <p className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatScore(podiumSlots.second.averageScore)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">Exams</p>
                      <p className="text-sm font-extrabold text-zinc-700 dark:text-zinc-200 tabular-nums">
                        {podiumSlots.second.examsCompleted}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* 3rd Place (third on mobile, right on desktop) */}
              {podiumSlots.third && (
                <div
                  className={`order-3 md:order-3 liquid-glass rounded-3xl p-5 relative overflow-hidden ${
                    podiumSlots.third.isCurrentUser
                      ? 'border-emerald-500/55 shadow-[0_0_24px_rgba(16,185,129,0.16)]'
                      : 'border-amber-600/35 dark:border-amber-700/45'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-3.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-700 dark:text-amber-500">
                      <Award className="w-4 h-4 text-amber-600 dark:text-amber-500" />
                      3rd Place
                    </span>
                    {podiumSlots.third.isCurrentUser && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-500/40 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                        You
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-600 to-amber-800 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                      {getInitials(podiumSlots.third.studentName)}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-zinc-950 dark:text-white truncate">
                        {podiumSlots.third.studentName}
                      </h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {podiumSlots.third.classLevel} · {podiumSlots.third.department}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 pt-3.5 border-t border-zinc-200 dark:border-white/10 grid grid-cols-3 gap-2">
                    <div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">Points</p>
                      <p className="text-sm font-extrabold text-zinc-950 dark:text-white tabular-nums">
                        {podiumSlots.third.totalPoints.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">Avg</p>
                      <p className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatScore(podiumSlots.third.averageScore)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">Exams</p>
                      <p className="text-sm font-extrabold text-zinc-700 dark:text-zinc-200 tabular-nums">
                        {podiumSlots.third.examsCompleted}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Chart of the Week / Chart of the Month */}
          <section className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-zinc-950 dark:text-white">
                  <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <h3 className="text-base sm:text-lg font-extrabold">
                    {chartTitle} — Top {topTen.length} Scholars
                  </h3>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Comparing Total Points and Average Score across top performers.
                </p>
              </div>

              <div className="inline-flex rounded-xl bg-zinc-100 dark:bg-[#09090B]/90 p-1 border border-zinc-200 dark:border-white/10 self-start">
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
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-colors border ${
                      chartMetric === mode.id
                        ? 'bg-emerald-50 dark:bg-emerald-500/[0.18] text-emerald-800 dark:text-emerald-300 border-emerald-500/45'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white border-transparent'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Chart Legend */}
            <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-600 dark:text-zinc-300">
              {(chartMetric === 'combined' || chartMetric === 'points') && (
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span className="w-3 h-2.5 rounded-sm bg-zinc-700 dark:bg-zinc-300 inline-block" />
                  Total Points
                </span>
              )}
              {(chartMetric === 'combined' || chartMetric === 'average') && (
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span className="w-3 h-2.5 rounded-sm bg-zinc-400 dark:bg-zinc-500 inline-block" />
                  Average Score (%)
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span className="w-3 h-2.5 rounded-sm bg-amber-500 inline-block" />
                #1 Leader
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span className="w-3 h-2.5 rounded-sm bg-emerald-500 inline-block" />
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
                        ? 'bg-emerald-50/90 dark:bg-emerald-500/[0.12] border-emerald-500/45'
                        : 'bg-zinc-50/70 dark:bg-white/[0.03] border-zinc-200 dark:border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 text-xs font-black tabular-nums shrink-0 ${
                            entry.rank === 1
                              ? 'text-amber-600 dark:text-amber-400'
                              : entry.isCurrentUser
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          #{entry.rank}
                        </span>
                        <span className="text-xs sm:text-sm font-extrabold text-zinc-950 dark:text-white truncate">
                          {entry.studentName}
                        </span>
                        {entry.isCurrentUser && (
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 shrink-0">
                            · You
                          </span>
                        )}
                        <span className="hidden sm:inline text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
                          {entry.classLevel} · {entry.department}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-xs tabular-nums shrink-0">
                        {(chartMetric === 'combined' ||
                          chartMetric === 'points') && (
                          <span className="font-extrabold text-zinc-950 dark:text-white">
                            {entry.totalPoints.toLocaleString()} pts
                          </span>
                        )}
                        {(chartMetric === 'combined' ||
                          chartMetric === 'average') && (
                          <span className="font-bold text-zinc-600 dark:text-zinc-300">
                            {formatScore(entry.averageScore)} avg
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      {(chartMetric === 'combined' ||
                        chartMetric === 'points') && (
                        <div className="h-2.5 w-full rounded-full bg-zinc-200 dark:bg-[#09090B]/90 border border-zinc-300/60 dark:border-white/10 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              entry.isCurrentUser
                                ? 'bg-emerald-500 dark:bg-[#00E599] shadow-[0_0_10px_rgba(16,185,129,0.45)]'
                                : entry.rank === 1
                                ? 'bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.4)]'
                                : 'bg-zinc-700 dark:bg-zinc-300'
                            }`}
                            style={{ width: `${pointsPct}%` }}
                          />
                        </div>
                      )}
                      {(chartMetric === 'combined' ||
                        chartMetric === 'average') && (
                        <div className="h-2 w-full rounded-full bg-zinc-200/80 dark:bg-[#09090B]/70 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              entry.isCurrentUser
                                ? 'bg-emerald-600 dark:bg-emerald-400'
                                : 'bg-zinc-400 dark:bg-zinc-500'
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
          <section className="liquid-glass rounded-3xl overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-zinc-200 dark:border-white/10 flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-zinc-950 dark:text-white">
                Full Rankings · {periodLabel}
              </h3>
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 tabular-nums">
                Top {entries.length}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.04] text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <th className="py-3 pl-5 pr-3 w-16">Rank</th>
                    <th className="py-3 px-3">Student Name</th>
                    <th className="py-3 px-3">Class &amp; Department</th>
                    <th className="py-3 px-3 text-right">Exams</th>
                    <th className="py-3 px-3 text-right">Avg Score</th>
                    <th className="py-3 px-3 text-right">Best Score</th>
                    <th className="py-3 pl-3 pr-5 text-right">Total Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/80 dark:divide-white/[0.07] text-sm">
                  {entries.map((entry) => (
                    <tr
                      key={`${entry.userId}-row-${entry.rank}`}
                      className={
                        entry.isCurrentUser
                          ? 'bg-emerald-50/80 dark:bg-emerald-500/[0.12] font-semibold'
                          : 'hover:bg-zinc-50 dark:hover:bg-white/[0.04] transition-colors'
                      }
                    >
                      <td className="py-3.5 pl-5 pr-3 tabular-nums font-extrabold">
                        <span
                          className={
                            entry.rank === 1
                              ? 'text-amber-600 dark:text-amber-400'
                              : entry.rank === 2
                              ? 'text-zinc-700 dark:text-zinc-200'
                              : entry.rank === 3
                              ? 'text-amber-700 dark:text-amber-500'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }
                        >
                          #{entry.rank}
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0 border ${
                              entry.isCurrentUser
                                ? 'bg-emerald-100 dark:bg-emerald-500/20 border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
                                : 'bg-zinc-100 dark:bg-white/[0.06] border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-200'
                            }`}
                          >
                            {getInitials(entry.studentName)}
                          </span>
                          <span className="font-bold text-zinc-950 dark:text-white truncate max-w-[220px]">
                            {entry.studentName}
                          </span>
                          {entry.isCurrentUser && (
                            <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 shrink-0">
                              (You)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="font-bold text-zinc-800 dark:text-zinc-200">
                          {entry.classLevel}
                        </span>{' '}
                        · {entry.department}
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums font-semibold text-zinc-700 dark:text-zinc-200">
                        {entry.examsCompleted}
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                        {formatScore(entry.averageScore)}
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums font-semibold text-zinc-700 dark:text-zinc-200">
                        {formatScore(entry.bestScore)}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right tabular-nums font-extrabold text-zinc-950 dark:text-white">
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
      {onOpenInviteHub && (
        <ReferralMiniCard
          studentName={studentProfile.studentName}
          onOpenInviteHub={onOpenInviteHub}
          onOpenAuthModal={onOpenAuthModal}
        />
      )}

      <ShareScoreCardModal
        isOpen={shareCardOpen}
        onClose={() => setShareCardOpen(false)}
        data={standingShareData}
      />
    </div>
  );
}
