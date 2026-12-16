import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  SESSION_EXPIRED_MESSAGE,
  ensureFreshSession,
  executeWithJwtRetry,
  isSupabaseConfigured,
  onSessionExpired,
  supabase,
} from '../services/supabase';
import {
  getDefaultSubjectsForDepartment,
  normalizeSubscriptionTier,
  storageService,
} from '../services/storageService';
import {
  ensureStorageCloudBridgeRegistered,
  getActiveCloudSyncUser,
  hydrateUserCloudData,
  setActiveCloudSyncUser,
  subscribeCloudSyncState,
} from '../services/cloudSyncService';
import { notifyAdminSignup } from '../services/adminNotifyClient';
import { checkIsNaijapassAdmin } from '../services/adminService';
import {
  claimReferralCode,
  clearPendingReferralCode,
  getPendingReferralCode,
  getPendingSignupReferralForEmail,
  normalizeReferralCode,
  savePendingSignupReferral,
} from '../services/referralService';
import { isValidClassLevel } from '../data/curriculumData';
import type {
  AcademicGoalOption,
  ClassLevelId,
  StudentDepartment,
  SubscriptionTier,
} from '../types';

export type CloudSyncStatus = 'guest' | 'syncing' | 'synced' | 'offline';

export interface SupabaseStudentProfile {
  id: string;
  full_name: string | null;
  class_level: ClassLevelId | null;
  department: string | null;
  target_exam: string | null;
  core_subjects: string[] | null;
  target_exam_name?: string | null;
  target_exam_date?: string | null;
  daily_goal_questions?: number | null;
  subscription_tier: SubscriptionTier;
  subscription_plan?: string | null;
  subscription_expires_at?: string | null;
  referral_code?: string | null;
  referral_count?: number;
}

export interface ProfileUpdatePayload {
  full_name?: string;
  class_level?: ClassLevelId;
  department?: string;
  target_exam?: string;
  core_subjects?: string[];
  target_exam_name?: string | null;
  target_exam_date?: string | null;
  daily_goal_questions?: number | null;
}

const PROFILE_SELECT_EXTENDED: string =
  'id, full_name, class_level, department, target_exam, core_subjects, target_exam_name, target_exam_date, daily_goal_questions, subscription_tier, subscription_plan, subscription_expires_at, referral_code, referral_count';
const PROFILE_SELECT_BASE: string =
  'id, full_name, class_level, department, target_exam, core_subjects';

function isMissingColumnError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string };
  const code = typeof e.code === 'string' ? e.code.trim().toUpperCase() : '';
  const msg = typeof e.message === 'string' ? e.message.toLowerCase() : '';
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('target_exam_name') ||
    msg.includes('target_exam_date') ||
    msg.includes('daily_goal_questions') ||
    msg.includes('subscription_tier') ||
    msg.includes('subscription_plan') ||
    msg.includes('subscription_expires_at') ||
    msg.includes('referral_code') ||
    msg.includes('referral_count')
  );
}

export interface AuthActionResult {
  error: string | null;
  requiresEmailConfirmation?: boolean;
}

export interface UpdateProfileResult {
  error: string | null;
  profile: SupabaseStudentProfile | null;
}

export function formatProTimeRemaining(
  expiresAt?: string | null,
  nowMs: number = Date.now()
): string | null {
  if (!expiresAt || !expiresAt.trim()) return null;
  const expiryMs = Date.parse(expiresAt);
  if (Number.isNaN(expiryMs)) return null;
  const diffMs = expiryMs - nowMs;
  if (diffMs <= 0) return null;

  const hourMs = 60 * 60 * 1000;
  const dayMs = 24 * hourMs;

  if (diffMs >= dayMs) {
    const days = Math.ceil(diffMs / dayMs);
    return `${days} ${days === 1 ? 'day' : 'days'} left`;
  }
  if (diffMs >= hourMs) {
    const hours = Math.ceil(diffMs / hourMs);
    return `${hours} ${hours === 1 ? 'hr' : 'hrs'} left`;
  }
  const mins = Math.max(1, Math.ceil(diffMs / (60 * 1000)));
  return `${mins} ${mins === 1 ? 'min' : 'mins'} left`;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: SupabaseStudentProfile | null;
  loading: boolean;
  isAdmin: boolean;
  hasProAccess: boolean;
  proTimeRemainingLabel: string | null;
  proExpiredNotice: boolean;
  dismissProExpiredNotice: () => void;
  checkSubscriptionExpiry: () => boolean;
  syncStatus: CloudSyncStatus;
  lastSyncError: string | null;
  sessionExpiredNotice: string | null;
  isSupabaseConfigured: boolean;
  dismissSessionExpiredNotice: () => void;
  retrySync: () => Promise<void>;
  refreshProfile: () => Promise<SupabaseStudentProfile | null>;
  signUp: (
    email: string,
    password: string,
    fullName: string,
    classLevel: ClassLevelId,
    department: string,
    referralCode?: string
  ) => Promise<AuthActionResult>;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signOut: () => Promise<AuthActionResult>;
  updateProfile: (updates: ProfileUpdatePayload) => Promise<UpdateProfileResult>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const VALID_GOALS: readonly AcademicGoalOption[] = [
  'Improve School Performance',
  'Prepare for Promotion Exams',
  'Prepare for WAEC',
  'Prepare for NECO',
  'Prepare for JAMB',
];

export function normalizeDepartmentToApp(
  rawDept: string | null | undefined,
  classLevel: ClassLevelId
): StudentDepartment {
  if (classLevel === 'JSS1' || classLevel === 'JSS2' || classLevel === 'JSS3') {
    return 'Junior Secondary';
  }
  const normalized = (rawDept || '').trim().toLowerCase();
  if (normalized === 'arts' || normalized === 'art') return 'Arts';
  if (normalized === 'commercial' || normalized === 'commerce') {
    return 'Commercial';
  }
  if (normalized === 'junior secondary') return 'Junior Secondary';
  return 'Science';
}

function normalizeAcademicGoal(
  rawGoal: string | null | undefined,
  classLevel: ClassLevelId
): AcademicGoalOption {
  if (rawGoal && VALID_GOALS.includes(rawGoal as AcademicGoalOption)) {
    return rawGoal as AcademicGoalOption;
  }
  return classLevel.startsWith('JSS')
    ? 'Prepare for Promotion Exams'
    : 'Prepare for JAMB';
}

function formatFriendlyAuthError(err: unknown): string {
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'object' &&
        err !== null &&
        'message' in err &&
        typeof (err as { message?: unknown }).message === 'string'
      ? (err as { message: string }).message
      : 'Authentication request failed. Please try again.';

  const lower = rawMessage.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check your credentials and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address using the link we sent to your inbox before logging in.';
  }
  if (
    lower.includes('user already registered') ||
    lower.includes('already been registered')
  ) {
    return 'An account with this email is already registered. Please switch to Log In.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password must be at least 6 characters long.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment before trying again.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Could not connect to NaijaPass Cloud right now. You can continue studying in Guest mode.';
  }

  return rawMessage;
}

function syncProfileToLocalStorage(remote: SupabaseStudentProfile): void {
  const localCurrent = storageService.getStudentProfile();
  const classLevel: ClassLevelId = isValidClassLevel(remote.class_level)
    ? remote.class_level
    : localCurrent.classLevel || 'SS1';
  const department = normalizeDepartmentToApp(remote.department, classLevel);
  const targetSubjects =
    Array.isArray(remote.core_subjects) && remote.core_subjects.length > 0
      ? remote.core_subjects.filter(
          (s): s is string => typeof s === 'string' && s.trim().length > 0
        )
      : getDefaultSubjectsForDepartment(classLevel, department);
  const academicGoal = normalizeAcademicGoal(remote.target_exam, classLevel);
  const studentName =
    (remote.full_name || '').trim() || localCurrent.studentName || 'Student';

  const resolvedTier = normalizeSubscriptionTier(remote.subscription_tier);

  storageService.saveStudentProfile({
    studentName,
    classLevel,
    department,
    targetSubjects,
    academicGoal,
    completedOnboarding: true,
    updatedAtIso: new Date().toISOString(),
    subscriptionTier: resolvedTier,
    subscriptionPlan:
      typeof remote.subscription_plan === 'string' &&
      remote.subscription_plan.trim()
        ? remote.subscription_plan.trim()
        : resolvedTier === 'free'
        ? 'free'
        : null,
    subscriptionExpiresAt:
      typeof remote.subscription_expires_at === 'string' &&
      remote.subscription_expires_at.trim()
        ? remote.subscription_expires_at.trim()
        : null,
  });

  if (
    remote.target_exam_name ||
    remote.target_exam_date ||
    typeof remote.daily_goal_questions === 'number'
  ) {
    storageService.saveStudyGoalSettings({
      targetExamName: remote.target_exam_name || undefined,
      targetExamDate: remote.target_exam_date || undefined,
      dailyGoalQuestions:
        typeof remote.daily_goal_questions === 'number'
          ? remote.daily_goal_questions
          : undefined,
    });
  }
}

function buildFallbackProfileFromUser(
  authUser: User,
  overrides?: ProfileUpdatePayload,
  isNewSignup = false
): SupabaseStudentProfile {
  const meta = (authUser.user_metadata || {}) as Record<string, unknown>;
  const local = storageService.getStudentProfile();

  const candidateClass =
    overrides?.class_level ||
    (typeof meta.class_level === 'string' ? meta.class_level : null);
  const classLevel: ClassLevelId = isValidClassLevel(candidateClass)
    ? candidateClass
    : local.classLevel || 'SS1';

  const rawDept =
    overrides?.department ||
    (typeof meta.department === 'string' ? meta.department : null) ||
    local.department;
  const appDept = normalizeDepartmentToApp(rawDept, classLevel);

  const metaSubjects = Array.isArray(meta.core_subjects)
    ? meta.core_subjects.filter(
        (s): s is string => typeof s === 'string' && s.trim().length > 0
      )
    : [];

  const coreSubjects =
    overrides?.core_subjects && overrides.core_subjects.length > 0
      ? overrides.core_subjects
      : metaSubjects.length > 0
      ? metaSubjects
      : local.completedOnboarding && local.targetSubjects.length > 0
      ? local.targetSubjects
      : getDefaultSubjectsForDepartment(classLevel, appDept);

  const fullName =
    (overrides?.full_name || '').trim() ||
    (typeof meta.full_name === 'string' ? meta.full_name.trim() : '') ||
    (local.completedOnboarding ? local.studentName : '') ||
    (authUser.email ? authUser.email.split('@')[0] : 'Student');

  const targetExam =
    (overrides?.target_exam || '').trim() ||
    (typeof meta.target_exam === 'string' ? meta.target_exam.trim() : '') ||
    normalizeAcademicGoal(local.academicGoal, classLevel);

  const localGoal = storageService.getStudyGoalSettings();

  return {
    id: authUser.id,
    full_name: fullName,
    class_level: classLevel,
    department: rawDept || appDept,
    target_exam: targetExam,
    core_subjects: coreSubjects,
    target_exam_name:
      overrides?.target_exam_name !== undefined
        ? overrides.target_exam_name
        : localGoal.targetExamName,
    target_exam_date:
      overrides?.target_exam_date !== undefined
        ? overrides.target_exam_date
        : localGoal.targetExamDate,
    daily_goal_questions:
      overrides?.daily_goal_questions !== undefined
        ? overrides.daily_goal_questions
        : localGoal.dailyGoalQuestions,
    subscription_tier: isNewSignup
      ? 'free'
      : normalizeSubscriptionTier(local.subscriptionTier),
    subscription_plan: isNewSignup
      ? 'free'
      : local.subscriptionPlan ??
        (normalizeSubscriptionTier(local.subscriptionTier) === 'free'
          ? 'free'
          : null),
    subscription_expires_at: isNewSignup
      ? null
      : local.subscriptionExpiresAt ?? null,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<SupabaseStudentProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('guest');
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<
    string | null
  >(null);
  const [proExpiredNotice, setProExpiredNotice] = useState<boolean>(false);
  const [expiryClockTick, setExpiryClockTick] = useState<number>(0);
  const isMountedRef = useRef<boolean>(true);
  const syncStatusRef = useRef<CloudSyncStatus>('guest');
  const hydratedUserIdRef = useRef<string | null>(null);
  const syncedExpiryKeysRef = useRef<Set<string>>(new Set());
  const inFlightHydrationRef = useRef<{
    userId: string;
    promise: Promise<void>;
  } | null>(null);

  useEffect(() => {
    syncStatusRef.current = syncStatus;
  }, [syncStatus]);

  const dismissSessionExpiredNotice = useCallback(() => {
    setSessionExpiredNotice(null);
  }, []);

  const dismissProExpiredNotice = useCallback(() => {
    setProExpiredNotice(false);
  }, []);

  const runCloudHydration = useCallback(
    async (userId: string, options?: { force?: boolean }) => {
      const force = Boolean(options?.force);
      setActiveCloudSyncUser(userId);

      if (!force && hydratedUserIdRef.current === userId) {
        if (isMountedRef.current) {
          setSyncStatus(
            typeof navigator !== 'undefined' && navigator.onLine === false
              ? 'offline'
              : 'synced'
          );
        }
        return;
      }

      if (
        !force &&
        inFlightHydrationRef.current &&
        inFlightHydrationRef.current.userId === userId
      ) {
        await inFlightHydrationRef.current.promise;
        return;
      }

      const task = (async () => {
        if (isMountedRef.current) {
          setSyncStatus('syncing');
          setLastSyncError(null);
        }

        const result = await hydrateUserCloudData(userId);
        if (!isMountedRef.current) return;

        if (result.sessionExpired) {
          hydratedUserIdRef.current = null;
          return;
        }

        if (result.ok) {
          hydratedUserIdRef.current = userId;
          setLastSyncError(null);
          setSyncStatus('synced');
        } else {
          hydratedUserIdRef.current = null;
          setLastSyncError(
            result.errorMessage ||
              'Cloud sync could not complete. Click Retry Sync to try again.'
          );
          setSyncStatus('offline');
        }
      })();

      inFlightHydrationRef.current = { userId, promise: task };
      try {
        await task;
      } finally {
        if (inFlightHydrationRef.current?.promise === task) {
          inFlightHydrationRef.current = null;
        }
      }
    },
    []
  );

  const ensureAndLoadProfile = useCallback(
    async (
      authUser: User,
      explicitSeed?: ProfileUpdatePayload
    ): Promise<SupabaseStudentProfile | null> => {
      if (!isSupabaseConfigured) return null;

      try {
        if (!explicitSeed) {
          let { response, sessionExpired, offline } =
            await executeWithJwtRetry(() =>
              supabase
                .from('profiles')
                .select(PROFILE_SELECT_EXTENDED)
                .eq('id', authUser.id)
                .maybeSingle()
            );

          if (
            !sessionExpired &&
            !offline &&
            response?.error &&
            isMissingColumnError(response.error)
          ) {
            const fallbackSelect = await executeWithJwtRetry(() =>
              supabase
                .from('profiles')
                .select(PROFILE_SELECT_BASE)
                .eq('id', authUser.id)
                .maybeSingle()
            );
            response = fallbackSelect.response;
            sessionExpired = fallbackSelect.sessionExpired;
            offline = fallbackSelect.offline;
          }

          if (sessionExpired) {
            return null;
          }

          if (offline || !response) {
            const fallback = buildFallbackProfileFromUser(authUser);
            syncProfileToLocalStorage(fallback);
            return fallback;
          }

          const { data: existing, error: fetchError } = response;

          if (fetchError) {
            console.error('[NaijaPass Auth] profiles select failed:', {
              code: fetchError.code,
              message: fetchError.message,
              details: fetchError.details,
            });
          } else if (existing) {
            const existingRec = existing as unknown as Record<string, unknown>;
            const loaded: SupabaseStudentProfile = {
              id: String(existingRec.id),
              full_name:
                typeof existingRec.full_name === 'string'
                  ? existingRec.full_name
                  : null,
              class_level: isValidClassLevel(
                typeof existingRec.class_level === 'string'
                  ? existingRec.class_level
                  : null
              )
                ? (existingRec.class_level as ClassLevelId)
                : null,
              department:
                typeof existingRec.department === 'string'
                  ? existingRec.department
                  : null,
              target_exam:
                typeof existingRec.target_exam === 'string'
                  ? existingRec.target_exam
                  : null,
              core_subjects: Array.isArray(existingRec.core_subjects)
                ? existingRec.core_subjects.filter(
                    (s: unknown): s is string => typeof s === 'string'
                  )
                : null,
              target_exam_name:
                typeof existingRec.target_exam_name === 'string'
                  ? existingRec.target_exam_name
                  : null,
              target_exam_date:
                typeof existingRec.target_exam_date === 'string'
                  ? existingRec.target_exam_date
                  : null,
              daily_goal_questions:
                typeof existingRec.daily_goal_questions === 'number'
                  ? existingRec.daily_goal_questions
                  : null,
              subscription_tier: normalizeSubscriptionTier(
                existingRec.subscription_tier
              ),
              subscription_plan:
                typeof existingRec.subscription_plan === 'string' &&
                existingRec.subscription_plan.trim()
                  ? existingRec.subscription_plan.trim()
                  : null,
              subscription_expires_at:
                typeof existingRec.subscription_expires_at === 'string' &&
                existingRec.subscription_expires_at.trim()
                  ? existingRec.subscription_expires_at.trim()
                  : null,
              referral_code:
                typeof existingRec.referral_code === 'string' &&
                existingRec.referral_code.trim()
                  ? existingRec.referral_code.trim().toUpperCase()
                  : null,
              referral_count:
                typeof existingRec.referral_count === 'number' &&
                Number.isFinite(existingRec.referral_count)
                  ? Math.max(0, Math.floor(existingRec.referral_count))
                  : 0,
            };
            syncProfileToLocalStorage(loaded);
            return loaded;
          }
        }

        // First login or sign-up: upsert the student's profile row with exact schema columns
        // Newly created accounts always default to 'free' (never 'beta')
        const seedRow = buildFallbackProfileFromUser(
          authUser,
          explicitSeed,
          true
        );
        const baseUpsertPayload = {
          id: seedRow.id,
          full_name: seedRow.full_name,
          class_level: seedRow.class_level,
          department: seedRow.department,
          target_exam: seedRow.target_exam,
          core_subjects: seedRow.core_subjects,
          updated_at: new Date().toISOString(),
        };
        const extendedUpsertPayload = {
          ...baseUpsertPayload,
          target_exam_name: seedRow.target_exam_name ?? null,
          target_exam_date: seedRow.target_exam_date ?? null,
          daily_goal_questions: seedRow.daily_goal_questions ?? null,
        };
        const newProfileUpsertPayload = {
          ...extendedUpsertPayload,
          subscription_tier: 'free' as SubscriptionTier,
          subscription_plan: 'free',
        };

        let {
          response: upsertRes,
          sessionExpired: upsertExpired,
          offline: upsertOffline,
        } = await executeWithJwtRetry(() =>
          supabase
            .from('profiles')
            .upsert(newProfileUpsertPayload, { onConflict: 'id' })
            .select(PROFILE_SELECT_EXTENDED)
            .single()
        );

        // If RLS or schema blocks setting subscription columns directly, retry without them
        if (
          !upsertExpired &&
          !upsertOffline &&
          upsertRes?.error &&
          !isMissingColumnError(upsertRes.error)
        ) {
          const retryWithoutTier = await executeWithJwtRetry(() =>
            supabase
              .from('profiles')
              .upsert(extendedUpsertPayload, { onConflict: 'id' })
              .select(PROFILE_SELECT_EXTENDED)
              .single()
          );
          if (!retryWithoutTier.response?.error) {
            upsertRes = retryWithoutTier.response;
            upsertExpired = retryWithoutTier.sessionExpired;
            upsertOffline = retryWithoutTier.offline;
          }
        }

        if (
          !upsertExpired &&
          !upsertOffline &&
          upsertRes?.error &&
          isMissingColumnError(upsertRes.error)
        ) {
          const fallbackUpsert = await executeWithJwtRetry(() =>
            supabase
              .from('profiles')
              .upsert(baseUpsertPayload, { onConflict: 'id' })
              .select(PROFILE_SELECT_BASE)
              .single()
          );
          upsertRes = fallbackUpsert.response;
          upsertExpired = fallbackUpsert.sessionExpired;
          upsertOffline = fallbackUpsert.offline;
        }

        if (upsertExpired) {
          return null;
        }

        if (!upsertOffline && upsertRes) {
          const { data: upserted, error: upsertError } = upsertRes;

          if (upsertError) {
            console.error('[NaijaPass Auth] profiles upsert failed:', {
              code: upsertError.code,
              message: upsertError.message,
              details: upsertError.details,
            });
          }

          if (!upsertError && upserted) {
            const upsertedRec = upserted as unknown as Record<string, unknown>;
            const saved: SupabaseStudentProfile = {
              id: String(upsertedRec.id),
              full_name:
                typeof upsertedRec.full_name === 'string'
                  ? upsertedRec.full_name
                  : seedRow.full_name,
              class_level: isValidClassLevel(
                typeof upsertedRec.class_level === 'string'
                  ? upsertedRec.class_level
                  : null
              )
                ? (upsertedRec.class_level as ClassLevelId)
                : seedRow.class_level,
              department:
                typeof upsertedRec.department === 'string'
                  ? upsertedRec.department
                  : seedRow.department,
              target_exam:
                typeof upsertedRec.target_exam === 'string'
                  ? upsertedRec.target_exam
                  : seedRow.target_exam,
              core_subjects: Array.isArray(upsertedRec.core_subjects)
                ? upsertedRec.core_subjects.filter(
                    (s: unknown): s is string => typeof s === 'string'
                  )
                : seedRow.core_subjects,
              target_exam_name:
                typeof upsertedRec.target_exam_name === 'string'
                  ? upsertedRec.target_exam_name
                  : seedRow.target_exam_name,
              target_exam_date:
                typeof upsertedRec.target_exam_date === 'string'
                  ? upsertedRec.target_exam_date
                  : seedRow.target_exam_date,
              daily_goal_questions:
                typeof upsertedRec.daily_goal_questions === 'number'
                  ? upsertedRec.daily_goal_questions
                  : seedRow.daily_goal_questions,
              subscription_tier: normalizeSubscriptionTier(
                upsertedRec.subscription_tier ?? seedRow.subscription_tier
              ),
              subscription_plan:
                typeof upsertedRec.subscription_plan === 'string' &&
                upsertedRec.subscription_plan.trim()
                  ? upsertedRec.subscription_plan.trim()
                  : seedRow.subscription_plan ?? null,
              subscription_expires_at:
                typeof upsertedRec.subscription_expires_at === 'string' &&
                upsertedRec.subscription_expires_at.trim()
                  ? upsertedRec.subscription_expires_at.trim()
                  : seedRow.subscription_expires_at ?? null,
              referral_code:
                typeof upsertedRec.referral_code === 'string' &&
                upsertedRec.referral_code.trim()
                  ? upsertedRec.referral_code.trim().toUpperCase()
                  : null,
              referral_count:
                typeof upsertedRec.referral_count === 'number' &&
                Number.isFinite(upsertedRec.referral_count)
                  ? Math.max(0, Math.floor(upsertedRec.referral_count))
                  : 0,
            };
            syncProfileToLocalStorage(saved);
            return saved;
          }
        }

        // Even if the profiles table is temporarily unavailable, keep local profile synced cleanly
        syncProfileToLocalStorage(seedRow);
        return seedRow;
      } catch (err) {
        console.error('[NaijaPass Auth] profiles request exception:', err);
        const fallback = buildFallbackProfileFromUser(authUser, explicitSeed);
        syncProfileToLocalStorage(fallback);
        return fallback;
      }
    },
    []
  );

  useEffect(() => {
    isMountedRef.current = true;
    ensureStorageCloudBridgeRegistered();

    if (!isSupabaseConfigured) {
      setActiveCloudSyncUser(null);
      setSyncStatus('guest');
      setLoading(false);
      return;
    }

    const unsubscribeSessionExpired = onSessionExpired((message) => {
      if (!isMountedRef.current) return;
      setActiveCloudSyncUser(null);
      hydratedUserIdRef.current = null;
      inFlightHydrationRef.current = null;
      setSession(null);
      setUser(null);
      setProfile(null);
      setSyncStatus('guest');
      setLastSyncError(null);
      setSessionExpiredNotice(message || SESSION_EXPIRED_MESSAGE);
      setLoading(false);
    });

    const hydrateInitialSession = async () => {
      try {
        const fresh = await ensureFreshSession();
        if (!isMountedRef.current) return;

        if (fresh.expired) {
          // onSessionExpired already cleared stale auth state and displayed the friendly notice
          setLoading(false);
          return;
        }

        if (fresh.offline) {
          const { data } = await supabase.auth.getSession();
          if (!isMountedRef.current) return;
          if (data.session?.user) {
            setSession(data.session);
            setUser(data.session.user);
            setActiveCloudSyncUser(data.session.user.id);
            setProfile(buildFallbackProfileFromUser(data.session.user));
            setLastSyncError(
              'Your device is offline. Changes are saved locally and will sync automatically when reconnected.'
            );
            setSyncStatus('offline');
          } else {
            setActiveCloudSyncUser(null);
            setSession(null);
            setUser(null);
            setProfile(null);
            setSyncStatus('guest');
          }
          setLoading(false);
          return;
        }

        if (!fresh.session) {
          setActiveCloudSyncUser(null);
          setSession(null);
          setUser(null);
          setProfile(null);
          setSyncStatus('guest');
          setLoading(false);
          return;
        }

        setSession(fresh.session);
        setUser(fresh.session.user);
        setActiveCloudSyncUser(fresh.session.user.id);
        setSyncStatus('syncing');

        const [loadedProfile] = await Promise.all([
          ensureAndLoadProfile(fresh.session.user),
          runCloudHydration(fresh.session.user.id),
        ]);

        if (isMountedRef.current) {
          if (loadedProfile) {
            setProfile(loadedProfile);
          }
          setLoading(false);
        }
      } catch {
        // Degrade gracefully into Guest mode if Supabase is unreachable
        if (isMountedRef.current) {
          setActiveCloudSyncUser(null);
          setSession(null);
          setUser(null);
          setProfile(null);
          setSyncStatus('guest');
          setLoading(false);
        }
      }
    };

    hydrateInitialSession();

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (event, nextSession) => {
        if (!isMountedRef.current) return;

        if (!nextSession?.user) {
          setActiveCloudSyncUser(null);
          hydratedUserIdRef.current = null;
          inFlightHydrationRef.current = null;
          setSession(null);
          setUser(null);
          setProfile(null);
          setSyncStatus('guest');
          setLastSyncError(null);
          setLoading(false);
          return;
        }

        setSession(nextSession);
        setUser(nextSession.user);
        setActiveCloudSyncUser(nextSession.user.id);

        if (event === 'SIGNED_IN') {
          setSessionExpiredNotice(null);
        }

        const nextUser = nextSession.user;

        // Avoid redundant refetches on routine periodic TOKEN_REFRESHED when already synced
        if (
          event === 'TOKEN_REFRESHED' &&
          hydratedUserIdRef.current === nextUser.id &&
          syncStatusRef.current === 'synced'
        ) {
          return;
        }

        const shouldForceSync =
          event === 'TOKEN_REFRESHED' && syncStatusRef.current === 'offline';

        window.setTimeout(() => {
          Promise.all([
            ensureAndLoadProfile(nextUser),
            runCloudHydration(nextUser.id, { force: shouldForceSync }),
          ])
            .then(([loaded]) => {
              if (isMountedRef.current) {
                if (loaded) {
                  setProfile(loaded);
                }
                setLoading(false);
              }
            })
            .catch(() => {
              if (isMountedRef.current) {
                setLoading(false);
              }
            });
        }, 0);
      }
    );

    const unsubscribeCloudState = subscribeCloudSyncState((event) => {
      if (!isMountedRef.current) return;
      if (event.ok) {
        setLastSyncError(null);
        setSyncStatus((prev) => (prev === 'guest' ? 'guest' : 'synced'));
      } else {
        setLastSyncError(event.errorMessage);
        setSyncStatus((prev) => (prev === 'guest' ? 'guest' : 'offline'));
      }
    });

    const handleOffline = () => {
      if (!isMountedRef.current) return;
      setLastSyncError(
        'Your device is offline. Changes are saved locally and will sync automatically when reconnected.'
      );
      setSyncStatus((prev) => (prev === 'guest' ? 'guest' : 'offline'));
    };

    const handleOnline = () => {
      if (!isMountedRef.current) return;
      const uid = hydratedUserIdRef.current || getActiveCloudSyncUser();
      if (uid) {
        void runCloudHydration(uid, { force: true });
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      isMountedRef.current = false;
      unsubscribeSessionExpired();
      authListener.subscription.unsubscribe();
      unsubscribeCloudState();
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [ensureAndLoadProfile, runCloudHydration]);

  useEffect(() => {
    let cancelled = false;
    if (!isSupabaseConfigured || !user) {
      setIsAdmin(false);
      return;
    }

    void checkIsNaijapassAdmin().then((allowed) => {
      if (!cancelled && isMountedRef.current) {
        setIsAdmin(allowed === true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const retrySync = useCallback(async (): Promise<void> => {
    if (!isSupabaseConfigured || !user) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setLastSyncError(
        'Your device is currently offline. Reconnect to the internet and click Retry Sync.'
      );
      setSyncStatus('offline');
      return;
    }

    const fresh = await ensureFreshSession();
    if (!isMountedRef.current) return;

    if (fresh.expired) {
      return;
    }

    if (fresh.offline) {
      setLastSyncError(
        'Could not reach NaijaPass Cloud right now. Check your connection and click Retry Sync.'
      );
      setSyncStatus('offline');
      return;
    }

    const targetUser = fresh.session?.user ?? user;
    if (fresh.session) {
      setSession(fresh.session);
      setUser(fresh.session.user);
    }

    const [reloadedProfile] = await Promise.all([
      ensureAndLoadProfile(targetUser),
      runCloudHydration(targetUser.id, { force: true }),
    ]);

    if (isMountedRef.current && reloadedProfile) {
      setProfile(reloadedProfile);
    }
  }, [user, ensureAndLoadProfile, runCloudHydration]);

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      fullName: string,
      classLevel: ClassLevelId,
      department: string,
      referralCode?: string
    ): Promise<AuthActionResult> => {
      if (!isSupabaseConfigured) {
        return {
          error:
            'Cloud accounts are not configured in this environment yet. You can continue studying in Guest mode.',
        };
      }

      const trimmedEmail = email.trim().toLowerCase();
      const trimmedName = fullName.trim();
      const effectiveRefCode =
        normalizeReferralCode(referralCode) || getPendingReferralCode();

      if (!trimmedName || trimmedName.length < 2) {
        return { error: 'Please enter your full name.' };
      }
      if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        return { error: 'Please enter a valid email address.' };
      }
      if (!password || password.length < 6) {
        return { error: 'Password must be at least 6 characters long.' };
      }

      const safeClass: ClassLevelId = isValidClassLevel(classLevel)
        ? classLevel
        : 'SS1';
      const appDept = normalizeDepartmentToApp(department, safeClass);
      const coreSubjects = getDefaultSubjectsForDepartment(safeClass, appDept);
      const targetExam = normalizeAcademicGoal(undefined, safeClass);

      try {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: {
              full_name: trimmedName,
              class_level: safeClass,
              department: department.trim() || appDept,
              target_exam: targetExam,
              core_subjects: coreSubjects,
            },
          },
        });

        if (error) {
          return { error: formatFriendlyAuthError(error) };
        }

        // Supabase returns an empty identities array when email already exists and confirmations are enabled
        if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          return {
            error:
              'An account with this email is already registered. Please switch to Log In.',
          };
        }

        const profileSeed: ProfileUpdatePayload = {
          full_name: trimmedName,
          class_level: safeClass,
          department: department.trim() || appDept,
          target_exam: targetExam,
          core_subjects: coreSubjects,
        };

        // Fire-and-forget admin email notification (never delays or blocks signup)
        notifyAdminSignup({
          fullName: trimmedName,
          email: trimmedEmail,
          classLevel: safeClass,
          department: department.trim() || appDept,
        });

        if (data.session && data.user) {
          setSessionExpiredNotice(null);
          setSession(data.session);
          setUser(data.user);
          const [createdProfile] = await Promise.all([
            ensureAndLoadProfile(data.user, profileSeed),
            runCloudHydration(data.user.id),
          ]);
          if (isMountedRef.current && createdProfile) {
            setProfile(createdProfile);
          }

          // Registration-only referral claim: only triggered right after a brand-new registration completes
          if (effectiveRefCode) {
            const claimRes = await claimReferralCode(effectiveRefCode);
            clearPendingReferralCode();
            if (claimRes.claimed && isMountedRef.current) {
              const refreshed = await ensureAndLoadProfile(data.user);
              if (isMountedRef.current && refreshed) {
                setProfile(refreshed);
              }
            }
          }

          return { error: null, requiresEmailConfirmation: false };
        }

        // Email confirmation flow: remember registration referral code for this email so it claims once confirmed
        if (effectiveRefCode) {
          savePendingSignupReferral(trimmedEmail, effectiveRefCode);
        }

        // Save locally right away so even before confirming email, student has their chosen setup
        storageService.saveStudentProfile({
          studentName: trimmedName,
          classLevel: safeClass,
          department: appDept,
          targetSubjects: coreSubjects,
          academicGoal: targetExam,
          completedOnboarding: true,
          updatedAtIso: new Date().toISOString(),
          subscriptionTier: 'free',
          subscriptionPlan: 'free',
          subscriptionExpiresAt: null,
        });

        return { error: null, requiresEmailConfirmation: true };
      } catch (err) {
        return { error: formatFriendlyAuthError(err) };
      }
    },
    [ensureAndLoadProfile, runCloudHydration]
  );

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!isSupabaseConfigured) {
        return {
          error:
            'Cloud accounts are not configured in this environment yet. You can continue studying in Guest mode.',
        };
      }

      const trimmedEmail = email.trim().toLowerCase();
      if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        return { error: 'Please enter a valid email address.' };
      }
      if (!password) {
        return { error: 'Please enter your password.' };
      }

      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error) {
          return { error: formatFriendlyAuthError(error) };
        }

        if (data.session && data.user) {
          setSessionExpiredNotice(null);
          setSession(data.session);
          setUser(data.user);
          const [loadedProfile] = await Promise.all([
            ensureAndLoadProfile(data.user),
            runCloudHydration(data.user.id),
          ]);
          if (isMountedRef.current && loadedProfile) {
            setProfile(loadedProfile);
          }
        }

        return { error: null };
      } catch (err) {
        return { error: formatFriendlyAuthError(err) };
      }
    },
    [ensureAndLoadProfile, runCloudHydration]
  );

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    setActiveCloudSyncUser(null);
    hydratedUserIdRef.current = null;
    inFlightHydrationRef.current = null;
    setLastSyncError(null);
    setSessionExpiredNotice(null);

    if (!isSupabaseConfigured) {
      storageService.clearLocalUserCacheOnSignOut();
      setSession(null);
      setUser(null);
      setProfile(null);
      setSyncStatus('guest');
      return { error: null };
    }

    try {
      const { error } = await supabase.auth.signOut();
      storageService.clearLocalUserCacheOnSignOut();
      if (isMountedRef.current) {
        setSession(null);
        setUser(null);
        setProfile(null);
        setSyncStatus('guest');
        setLastSyncError(null);
      }
      if (error) {
        return { error: formatFriendlyAuthError(error) };
      }
      return { error: null };
    } catch (err) {
      storageService.clearLocalUserCacheOnSignOut();
      if (isMountedRef.current) {
        setSession(null);
        setUser(null);
        setProfile(null);
        setSyncStatus('guest');
        setLastSyncError(null);
      }
      return { error: formatFriendlyAuthError(err) };
    }
  }, []);

  const updateProfile = useCallback(
    async (updates: ProfileUpdatePayload): Promise<UpdateProfileResult> => {
      if (!isSupabaseConfigured || !user) {
        return { error: null, profile: null };
      }

      const base = profile || buildFallbackProfileFromUser(user);
      const nextRow: SupabaseStudentProfile = {
        id: user.id,
        full_name:
          updates.full_name !== undefined
            ? updates.full_name.trim() || base.full_name
            : base.full_name,
        class_level:
          updates.class_level !== undefined &&
          isValidClassLevel(updates.class_level)
            ? updates.class_level
            : base.class_level,
        department:
          updates.department !== undefined
            ? updates.department.trim() || base.department
            : base.department,
        target_exam:
          updates.target_exam !== undefined
            ? updates.target_exam.trim() || base.target_exam
            : base.target_exam,
        core_subjects:
          updates.core_subjects !== undefined
            ? updates.core_subjects.filter(
                (s): s is string => typeof s === 'string' && s.trim().length > 0
              )
            : base.core_subjects,
        target_exam_name:
          updates.target_exam_name !== undefined
            ? updates.target_exam_name
            : base.target_exam_name ?? null,
        target_exam_date:
          updates.target_exam_date !== undefined
            ? updates.target_exam_date
            : base.target_exam_date ?? null,
        daily_goal_questions:
          updates.daily_goal_questions !== undefined
            ? updates.daily_goal_questions
            : base.daily_goal_questions ?? null,
        subscription_tier: normalizeSubscriptionTier(base.subscription_tier),
        subscription_plan: base.subscription_plan ?? null,
        subscription_expires_at: base.subscription_expires_at ?? null,
      };

      try {
        const baseUpsertPayload = {
          id: nextRow.id,
          full_name: nextRow.full_name,
          class_level: nextRow.class_level,
          department: nextRow.department,
          target_exam: nextRow.target_exam,
          core_subjects: nextRow.core_subjects,
          updated_at: new Date().toISOString(),
        };
        const extendedUpsertPayload = {
          ...baseUpsertPayload,
          target_exam_name: nextRow.target_exam_name ?? null,
          target_exam_date: nextRow.target_exam_date ?? null,
          daily_goal_questions: nextRow.daily_goal_questions ?? null,
        };

        let { response, sessionExpired, offline } =
          await executeWithJwtRetry(() =>
            supabase
              .from('profiles')
              .upsert(extendedUpsertPayload, { onConflict: 'id' })
              .select(PROFILE_SELECT_EXTENDED)
              .single()
          );

        if (
          !sessionExpired &&
          !offline &&
          response?.error &&
          isMissingColumnError(response.error)
        ) {
          const fallbackRes = await executeWithJwtRetry(() =>
            supabase
              .from('profiles')
              .upsert(baseUpsertPayload, { onConflict: 'id' })
              .select(PROFILE_SELECT_BASE)
              .single()
          );
          response = fallbackRes.response;
          sessionExpired = fallbackRes.sessionExpired;
          offline = fallbackRes.offline;
        }

        if (sessionExpired) {
          return { error: SESSION_EXPIRED_MESSAGE, profile: null };
        }

        if (offline || !response) {
          setLastSyncError(
            'Your device appears offline. Profile changes are saved locally and will sync when reconnected.'
          );
          setSyncStatus('offline');
          return {
            error:
              'Could not sync profile while offline. Your changes are saved on this device.',
            profile: null,
          };
        }

        const { data, error } = response;

        if (error) {
          console.error('[NaijaPass Auth] profiles updateProfile upsert failed:', {
            code: error.code,
            message: error.message,
            details: error.details,
          });
          setLastSyncError(
            `profiles upsert failed${error.code ? ` [${error.code}]` : ''}: ${error.message}`
          );
          setSyncStatus('offline');
          return { error: formatFriendlyAuthError(error), profile: null };
        }

        const dataRec = (data || {}) as unknown as Record<string, unknown>;
        const saved: SupabaseStudentProfile = {
          id: String(dataRec.id ?? nextRow.id),
          full_name:
            typeof dataRec.full_name === 'string'
              ? dataRec.full_name
              : nextRow.full_name,
          class_level: isValidClassLevel(
            typeof dataRec.class_level === 'string' ? dataRec.class_level : null
          )
            ? (dataRec.class_level as ClassLevelId)
            : nextRow.class_level,
          department:
            typeof dataRec.department === 'string'
              ? dataRec.department
              : nextRow.department,
          target_exam:
            typeof dataRec.target_exam === 'string'
              ? dataRec.target_exam
              : nextRow.target_exam,
          core_subjects: Array.isArray(dataRec.core_subjects)
            ? dataRec.core_subjects.filter(
                (s: unknown): s is string => typeof s === 'string'
              )
            : nextRow.core_subjects,
          target_exam_name:
            typeof dataRec.target_exam_name === 'string'
              ? dataRec.target_exam_name
              : nextRow.target_exam_name,
          target_exam_date:
            typeof dataRec.target_exam_date === 'string'
              ? dataRec.target_exam_date
              : nextRow.target_exam_date,
          daily_goal_questions:
            typeof dataRec.daily_goal_questions === 'number'
              ? dataRec.daily_goal_questions
              : nextRow.daily_goal_questions,
          subscription_tier: normalizeSubscriptionTier(
            dataRec.subscription_tier ?? nextRow.subscription_tier
          ),
          subscription_plan:
            typeof dataRec.subscription_plan === 'string' &&
            dataRec.subscription_plan.trim()
              ? dataRec.subscription_plan.trim()
              : nextRow.subscription_plan ?? null,
          subscription_expires_at:
            typeof dataRec.subscription_expires_at === 'string' &&
            dataRec.subscription_expires_at.trim()
              ? dataRec.subscription_expires_at.trim()
              : nextRow.subscription_expires_at ?? null,
          referral_code:
            typeof dataRec.referral_code === 'string' &&
            dataRec.referral_code.trim()
              ? dataRec.referral_code.trim().toUpperCase()
              : profile?.referral_code ?? null,
          referral_count:
            typeof dataRec.referral_count === 'number' &&
            Number.isFinite(dataRec.referral_count)
              ? Math.max(0, Math.floor(dataRec.referral_count))
              : profile?.referral_count ?? 0,
        };

        syncProfileToLocalStorage(saved);
        if (isMountedRef.current) {
          setProfile(saved);
          setLastSyncError(null);
          setSyncStatus('synced');
        }
        return { error: null, profile: saved };
      } catch (err) {
        console.error('[NaijaPass Auth] updateProfile exception:', err);
        return { error: formatFriendlyAuthError(err), profile: null };
      }
    },
    [profile, user]
  );

  const refreshProfile = useCallback(async (): Promise<SupabaseStudentProfile | null> => {
    if (!isSupabaseConfigured || !user) return null;
    const loaded = await ensureAndLoadProfile(user);
    if (isMountedRef.current && loaded) {
      setProfile(loaded);
    }
    return loaded;
  }, [user, ensureAndLoadProfile]);

  // Registration-only deferred claim: only claims if the user registered with email confirmation enabled
  const claimedSignupReferralRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isSupabaseConfigured || loading || !user) {
      if (!user) {
        claimedSignupReferralRef.current = null;
      }
      return;
    }

    const pendingSignupCode = getPendingSignupReferralForEmail(user.email);
    if (!pendingSignupCode) return;

    const claimKey = `${user.id}:${pendingSignupCode}`;
    if (claimedSignupReferralRef.current === claimKey) return;
    claimedSignupReferralRef.current = claimKey;

    let cancelled = false;
    void (async () => {
      const result = await claimReferralCode(pendingSignupCode);
      if (cancelled || !isMountedRef.current) return;
      if (!result.attempted) {
        claimedSignupReferralRef.current = null;
        return;
      }
      clearPendingReferralCode();
      if (result.claimed) {
        const refreshed = await ensureAndLoadProfile(user);
        if (!cancelled && isMountedRef.current && refreshed) {
          setProfile(refreshed);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, loading, ensureAndLoadProfile]);

  const checkSubscriptionExpiry = useCallback((): boolean => {
    if (isAdmin) return false;

    const localProfile = storageService.getStudentProfile();
    const tier: SubscriptionTier = normalizeSubscriptionTier(
      profile ? profile.subscription_tier : localProfile.subscriptionTier
    );
    if (tier !== 'pro') return false;

    const expiresAt = profile
      ? profile.subscription_expires_at ?? null
      : localProfile.subscriptionExpiresAt ?? null;
    if (!expiresAt || !expiresAt.trim()) return false;

    const expiryMs = Date.parse(expiresAt);
    if (Number.isNaN(expiryMs) || expiryMs > Date.now()) {
      return false;
    }

    // Immediately downgrade client state + local cache so Free limits apply without refresh
    if (isMountedRef.current) {
      setProfile((prev) =>
        prev && prev.subscription_tier === 'pro'
          ? {
              ...prev,
              subscription_tier: 'free',
              subscription_plan: 'free',
            }
          : prev
      );
      setProExpiredNotice(true);
    }

    if (
      localProfile.subscriptionTier === 'pro' ||
      localProfile.subscriptionPlan !== 'free'
    ) {
      storageService.saveStudentProfile({
        ...localProfile,
        subscriptionTier: 'free',
        subscriptionPlan: 'free',
      });
    }

    // Fire background Supabase expiry sync once per user+expiry without blocking UI
    if (
      isSupabaseConfigured &&
      user?.id &&
      (typeof navigator === 'undefined' || navigator.onLine !== false)
    ) {
      const dedupeKey = `${user.id}:${expiresAt}`;
      if (!syncedExpiryKeysRef.current.has(dedupeKey)) {
        syncedExpiryKeysRef.current.add(dedupeKey);
        void Promise.resolve(supabase.rpc('sync_my_subscription_expiry'))
          .then(({ error }) => {
            if (error) {
              console.warn(
                '[NaijaPass Auth] sync_my_subscription_expiry RPC warning:',
                error.message
              );
            }
          })
          .catch(() => {
            // Safe ignore — client state is already downgraded
          });
      }
    }

    return true;
  }, [isAdmin, profile, user?.id]);

  // Run expiry check on app load, profile updates, and periodic clock tick
  useEffect(() => {
    checkSubscriptionExpiry();
  }, [checkSubscriptionExpiry, expiryClockTick]);

  // Keep countdown chip fresh and catch exact expiry while user stays signed in
  useEffect(() => {
    if (isAdmin) return;
    const localProfile = storageService.getStudentProfile();
    const tier: SubscriptionTier = normalizeSubscriptionTier(
      profile ? profile.subscription_tier : localProfile.subscriptionTier
    );
    const expiresAt = profile
      ? profile.subscription_expires_at ?? null
      : localProfile.subscriptionExpiresAt ?? null;
    if (tier !== 'pro' || !expiresAt) return;

    const timerId = window.setInterval(() => {
      setExpiryClockTick((t) => t + 1);
    }, 60000);
    return () => window.clearInterval(timerId);
  }, [isAdmin, profile?.subscription_tier, profile?.subscription_expires_at]);

  // Reset expired banner on sign-out or successful renewal
  useEffect(() => {
    if (!user) {
      setProExpiredNotice(false);
    }
  }, [user]);

  // Grant Pro access ONLY when isAdmin is true, subscription_tier === 'beta',
  // or (subscription_tier === 'pro' and not expired). Missing/new profiles default to 'free'.
  const hasProAccess = useMemo<boolean>(() => {
    if (isAdmin) return true;
    const localProfile = storageService.getStudentProfile();
    const tier: SubscriptionTier = normalizeSubscriptionTier(
      profile ? profile.subscription_tier : localProfile.subscriptionTier
    );
    if (tier === 'beta') return true;
    if (tier === 'pro') {
      const expiresAt = profile
        ? profile.subscription_expires_at ?? null
        : localProfile.subscriptionExpiresAt ?? null;
      if (!expiresAt || !expiresAt.trim()) return true;
      const expiryMs = Date.parse(expiresAt);
      return !Number.isNaN(expiryMs) && expiryMs > Date.now();
    }
    return false;
  }, [isAdmin, profile, expiryClockTick]);

  useEffect(() => {
    if (hasProAccess && proExpiredNotice) {
      setProExpiredNotice(false);
    }
  }, [hasProAccess, proExpiredNotice]);

  const proTimeRemainingLabel = useMemo<string | null>(() => {
    if (isAdmin || !hasProAccess) return null;
    const localProfile = storageService.getStudentProfile();
    const tier: SubscriptionTier = normalizeSubscriptionTier(
      profile ? profile.subscription_tier : localProfile.subscriptionTier
    );
    if (tier !== 'pro') return null;
    const expiresAt = profile
      ? profile.subscription_expires_at ?? null
      : localProfile.subscriptionExpiresAt ?? null;
    return formatProTimeRemaining(expiresAt);
  }, [isAdmin, hasProAccess, profile, expiryClockTick]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      profile,
      loading,
      isAdmin,
      hasProAccess,
      proTimeRemainingLabel,
      proExpiredNotice,
      dismissProExpiredNotice,
      checkSubscriptionExpiry,
      syncStatus,
      lastSyncError,
      sessionExpiredNotice,
      isSupabaseConfigured,
      dismissSessionExpiredNotice,
      retrySync,
      refreshProfile,
      signUp,
      signIn,
      signOut,
      updateProfile,
    }),
    [
      user,
      session,
      profile,
      loading,
      isAdmin,
      hasProAccess,
      proTimeRemainingLabel,
      proExpiredNotice,
      dismissProExpiredNotice,
      checkSubscriptionExpiry,
      syncStatus,
      lastSyncError,
      sessionExpiredNotice,
      dismissSessionExpiredNotice,
      retrySync,
      refreshProfile,
      signUp,
      signIn,
      signOut,
      updateProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return ctx;
}
