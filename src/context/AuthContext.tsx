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
import { isSupabaseConfigured, supabase } from '../services/supabase';
import {
  getDefaultSubjectsForDepartment,
  storageService,
} from '../services/storageService';
import {
  ensureStorageCloudBridgeRegistered,
  hydrateUserCloudData,
  setActiveCloudSyncUser,
} from '../services/cloudSyncService';
import { isValidClassLevel } from '../data/curriculumData';
import type {
  AcademicGoalOption,
  ClassLevelId,
  StudentDepartment,
} from '../types';

export type CloudSyncStatus = 'guest' | 'syncing' | 'synced' | 'offline';

export interface SupabaseStudentProfile {
  id: string;
  full_name: string | null;
  class_level: ClassLevelId | null;
  department: string | null;
  target_exam: string | null;
  core_subjects: string[] | null;
}

export interface ProfileUpdatePayload {
  full_name?: string;
  class_level?: ClassLevelId;
  department?: string;
  target_exam?: string;
  core_subjects?: string[];
}

export interface AuthActionResult {
  error: string | null;
  requiresEmailConfirmation?: boolean;
}

export interface UpdateProfileResult {
  error: string | null;
  profile: SupabaseStudentProfile | null;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: SupabaseStudentProfile | null;
  loading: boolean;
  syncStatus: CloudSyncStatus;
  isSupabaseConfigured: boolean;
  signUp: (
    email: string,
    password: string,
    fullName: string,
    classLevel: ClassLevelId,
    department: string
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

  storageService.saveStudentProfile({
    studentName,
    classLevel,
    department,
    targetSubjects,
    academicGoal,
    completedOnboarding: true,
    updatedAtIso: new Date().toISOString(),
  });
}

function buildFallbackProfileFromUser(
  authUser: User,
  overrides?: ProfileUpdatePayload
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

  return {
    id: authUser.id,
    full_name: fullName,
    class_level: classLevel,
    department: rawDept || appDept,
    target_exam: targetExam,
    core_subjects: coreSubjects,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<SupabaseStudentProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('guest');
  const isMountedRef = useRef<boolean>(true);
  const hydratedUserIdRef = useRef<string | null>(null);

  const runCloudHydration = useCallback(async (userId: string) => {
    setActiveCloudSyncUser(userId);
    if (hydratedUserIdRef.current === userId) {
      if (isMountedRef.current) setSyncStatus('synced');
      return;
    }

    hydratedUserIdRef.current = userId;
    if (isMountedRef.current) setSyncStatus('syncing');

    const result = await hydrateUserCloudData(userId);
    if (!isMountedRef.current) return;

    if (result.ok) {
      setSyncStatus('synced');
    } else {
      hydratedUserIdRef.current = null;
      setSyncStatus('offline');
    }
  }, []);

  const ensureAndLoadProfile = useCallback(
    async (
      authUser: User,
      explicitSeed?: ProfileUpdatePayload
    ): Promise<SupabaseStudentProfile | null> => {
      if (!isSupabaseConfigured) return null;

      try {
        if (!explicitSeed) {
          const { data: existing, error: fetchError } = await supabase
            .from('profiles')
            .select(
              'id, full_name, class_level, department, target_exam, core_subjects'
            )
            .eq('id', authUser.id)
            .maybeSingle();

          if (!fetchError && existing) {
            const loaded: SupabaseStudentProfile = {
              id: String(existing.id),
              full_name:
                typeof existing.full_name === 'string'
                  ? existing.full_name
                  : null,
              class_level: isValidClassLevel(existing.class_level)
                ? existing.class_level
                : null,
              department:
                typeof existing.department === 'string'
                  ? existing.department
                  : null,
              target_exam:
                typeof existing.target_exam === 'string'
                  ? existing.target_exam
                  : null,
              core_subjects: Array.isArray(existing.core_subjects)
                ? existing.core_subjects.filter(
                    (s: unknown): s is string => typeof s === 'string'
                  )
                : null,
            };
            syncProfileToLocalStorage(loaded);
            return loaded;
          }
        }

        // First login or sign-up: upsert the student's profile row strictly scoped to authUser.id
        const seedRow = buildFallbackProfileFromUser(authUser, explicitSeed);
        const { data: upserted, error: upsertError } = await supabase
          .from('profiles')
          .upsert(seedRow, { onConflict: 'id' })
          .select(
            'id, full_name, class_level, department, target_exam, core_subjects'
          )
          .single();

        if (!upsertError && upserted) {
          const saved: SupabaseStudentProfile = {
            id: String(upserted.id),
            full_name:
              typeof upserted.full_name === 'string'
                ? upserted.full_name
                : seedRow.full_name,
            class_level: isValidClassLevel(upserted.class_level)
              ? upserted.class_level
              : seedRow.class_level,
            department:
              typeof upserted.department === 'string'
                ? upserted.department
                : seedRow.department,
            target_exam:
              typeof upserted.target_exam === 'string'
                ? upserted.target_exam
                : seedRow.target_exam,
            core_subjects: Array.isArray(upserted.core_subjects)
              ? upserted.core_subjects.filter(
                  (s: unknown): s is string => typeof s === 'string'
                )
              : seedRow.core_subjects,
          };
          syncProfileToLocalStorage(saved);
          return saved;
        }

        // Even if the profiles table is temporarily unavailable, keep local profile synced cleanly
        syncProfileToLocalStorage(seedRow);
        return seedRow;
      } catch {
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

    const hydrateInitialSession = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!isMountedRef.current) return;

        if (error || !data.session) {
          setActiveCloudSyncUser(null);
          setSession(null);
          setUser(null);
          setProfile(null);
          setSyncStatus('guest');
          setLoading(false);
          return;
        }

        setSession(data.session);
        setUser(data.session.user);
        setActiveCloudSyncUser(data.session.user.id);
        setSyncStatus('syncing');

        const [loadedProfile] = await Promise.all([
          ensureAndLoadProfile(data.session.user),
          runCloudHydration(data.session.user.id),
        ]);

        if (isMountedRef.current) {
          setProfile(loadedProfile);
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
      (_event, nextSession) => {
        if (!isMountedRef.current) return;
        setSession(nextSession);
        setUser(nextSession?.user ?? null);

        if (!nextSession?.user) {
          setActiveCloudSyncUser(null);
          hydratedUserIdRef.current = null;
          setProfile(null);
          setSyncStatus('guest');
          setLoading(false);
          return;
        }

        const nextUser = nextSession.user;
        setActiveCloudSyncUser(nextUser.id);

        window.setTimeout(() => {
          Promise.all([
            ensureAndLoadProfile(nextUser),
            runCloudHydration(nextUser.id),
          ])
            .then(([loaded]) => {
              if (isMountedRef.current) {
                setProfile(loaded);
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

    return () => {
      isMountedRef.current = false;
      authListener.subscription.unsubscribe();
    };
  }, [ensureAndLoadProfile, runCloudHydration]);

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      fullName: string,
      classLevel: ClassLevelId,
      department: string
    ): Promise<AuthActionResult> => {
      if (!isSupabaseConfigured) {
        return {
          error:
            'Cloud accounts are not configured in this environment yet. You can continue studying in Guest mode.',
        };
      }

      const trimmedEmail = email.trim().toLowerCase();
      const trimmedName = fullName.trim();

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

        if (data.session && data.user) {
          setSession(data.session);
          setUser(data.user);
          const [createdProfile] = await Promise.all([
            ensureAndLoadProfile(data.user, profileSeed),
            runCloudHydration(data.user.id),
          ]);
          if (isMountedRef.current) {
            setProfile(createdProfile);
          }
          return { error: null, requiresEmailConfirmation: false };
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
          setSession(data.session);
          setUser(data.user);
          const [loadedProfile] = await Promise.all([
            ensureAndLoadProfile(data.user),
            runCloudHydration(data.user.id),
          ]);
          if (isMountedRef.current) {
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
      };

      try {
        const { data, error } = await supabase
          .from('profiles')
          .upsert(nextRow, { onConflict: 'id' })
          .select(
            'id, full_name, class_level, department, target_exam, core_subjects'
          )
          .single();

        if (error) {
          return { error: formatFriendlyAuthError(error), profile: null };
        }

        const saved: SupabaseStudentProfile = {
          id: String(data.id),
          full_name:
            typeof data.full_name === 'string'
              ? data.full_name
              : nextRow.full_name,
          class_level: isValidClassLevel(data.class_level)
            ? data.class_level
            : nextRow.class_level,
          department:
            typeof data.department === 'string'
              ? data.department
              : nextRow.department,
          target_exam:
            typeof data.target_exam === 'string'
              ? data.target_exam
              : nextRow.target_exam,
          core_subjects: Array.isArray(data.core_subjects)
            ? data.core_subjects.filter(
                (s: unknown): s is string => typeof s === 'string'
              )
            : nextRow.core_subjects,
        };

        if (isMountedRef.current) {
          setProfile(saved);
        }
        return { error: null, profile: saved };
      } catch (err) {
        return { error: formatFriendlyAuthError(err), profile: null };
      }
    },
    [profile, user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      profile,
      loading,
      syncStatus,
      isSupabaseConfigured,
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
      syncStatus,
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
