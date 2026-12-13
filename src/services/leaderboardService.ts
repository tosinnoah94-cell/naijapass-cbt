import {
  ensureFreshSession,
  executeWithJwtRetry,
  isSupabaseConfigured,
  supabase,
} from './supabase';
import type { ClassLevelId } from '../types';

export type LeaderboardPeriod = 'week' | 'month';

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  studentName: string;
  classLevel: string;
  department: string;
  examsCompleted: number;
  averageScore: number;
  bestScore: number;
  totalPoints: number;
  isCurrentUser: boolean;
}

export interface FetchLeaderboardResult {
  entries: LeaderboardEntry[];
  error: string | null;
}

interface RawLeaderboardRow {
  rank?: number | string | null;
  user_id?: string | null;
  full_name?: string | null;
  student_name?: string | null;
  display_name?: string | null;
  class_level?: string | null;
  department?: string | null;
  exams_completed?: number | string | null;
  exam_count?: number | string | null;
  average_score?: number | string | null;
  avg_score?: number | string | null;
  best_score?: number | string | null;
  total_points?: number | string | null;
  points?: number | string | null;
}

function toFiniteNumber(value: number | string | null | undefined, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function normalizeRow(
  row: RawLeaderboardRow,
  index: number,
  currentUserId: string | null,
): LeaderboardEntry {
  const userId = typeof row.user_id === 'string' ? row.user_id : `anon-${index}`;
  const rawName =
    row.full_name || row.student_name || row.display_name || 'NaijaPass Scholar';
  const studentName = rawName.trim() || 'NaijaPass Scholar';

  const rankValue = toFiniteNumber(row.rank, index + 1);
  const examsCompleted = Math.max(
    0,
    Math.round(toFiniteNumber(row.exams_completed ?? row.exam_count, 0)),
  );
  const averageScore = Math.max(
    0,
    Math.min(100, Math.round(toFiniteNumber(row.average_score ?? row.avg_score, 0) * 10) / 10),
  );
  const bestScore = Math.max(
    0,
    Math.min(100, Math.round(toFiniteNumber(row.best_score, 0) * 10) / 10),
  );
  const totalPoints = Math.max(
    0,
    Math.round(toFiniteNumber(row.total_points ?? row.points, 0)),
  );

  return {
    rank: rankValue > 0 ? Math.round(rankValue) : index + 1,
    userId,
    studentName,
    classLevel: (row.class_level || '—').trim() || '—',
    department: (row.department || 'General').trim() || 'General',
    examsCompleted,
    averageScore,
    bestScore,
    totalPoints,
    isCurrentUser: Boolean(currentUserId && userId === currentUserId),
  };
}

export async function fetchLeaderboard(
  period: LeaderboardPeriod,
  classFilter: ClassLevelId | null,
  currentUserId: string | null,
): Promise<FetchLeaderboardResult> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      entries: [],
      error:
        'Cloud leaderboard is currently unavailable because Supabase is not configured.',
    };
  }

  const client = supabase;
  const params = {
    p_period: period,
    p_class_level: classFilter,
  };

  try {
    if (currentUserId) {
      const fresh = await ensureFreshSession();
      if (fresh.session) {
        const result = await executeWithJwtRetry(() =>
          client.rpc('get_naijapass_leaderboard', params),
        );
        if (result.offline) {
          return {
            entries: [],
            error:
              'You appear to be offline. Reconnect to view live leaderboard rankings.',
          };
        }
        if (result.sessionExpired || !result.response) {
          // Fall back to anonymous RPC if session expired so rankings still display
          const fallback = await client.rpc(
            'get_naijapass_leaderboard',
            params,
          );
          if (fallback.error) {
            return {
              entries: [],
              error:
                fallback.error.message ||
                'Unable to load leaderboard rankings right now.',
            };
          }
          const fallbackRows = Array.isArray(fallback.data)
            ? (fallback.data as RawLeaderboardRow[])
            : [];
          return {
            entries: fallbackRows
              .map((row, index) => normalizeRow(row, index, currentUserId))
              .sort((a, b) => a.rank - b.rank),
            error: null,
          };
        }
        if (result.response.error) {
          return {
            entries: [],
            error:
              result.response.error.message ||
              'Unable to load leaderboard rankings right now.',
          };
        }
        const rows = Array.isArray(result.response.data)
          ? (result.response.data as RawLeaderboardRow[])
          : [];
        return {
          entries: rows
            .map((row, index) => normalizeRow(row, index, currentUserId))
            .sort((a, b) => a.rank - b.rank),
          error: null,
        };
      }
    }

    const { data, error } = await client.rpc(
      'get_naijapass_leaderboard',
      params,
    );
    if (error) {
      return {
        entries: [],
        error:
          error.message || 'Unable to load leaderboard rankings right now.',
      };
    }

    const rows = Array.isArray(data) ? (data as RawLeaderboardRow[]) : [];
    return {
      entries: rows
        .map((row, index) => normalizeRow(row, index, currentUserId))
        .sort((a, b) => a.rank - b.rank),
      error: null,
    };
  } catch (err) {
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Network error while loading the leaderboard. Please try again.';
    return {
      entries: [],
      error: message,
    };
  }
}
