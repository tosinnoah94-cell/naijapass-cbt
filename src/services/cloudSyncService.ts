import {
  SESSION_EXPIRED_MESSAGE,
  clearExpiredLocalSession,
  ensureFreshSession,
  executeWithJwtRetry,
  isJwtExpiredError,
  isSupabaseConfigured,
  supabase,
} from './supabase';
import { storageService } from './storageService';
import { buildStudentGrowthReport } from './progressStorage';
import type {
  CompletedExamRecord,
  MistakeBankItem,
  StudySummaryRecord,
} from '../types';

export interface CloudHydrationSummary {
  ok: boolean;
  examCount: number;
  mistakeCount: number;
  studyLibraryCount: number;
  errorMessage?: string | null;
  sessionExpired?: boolean;
}

export interface CloudSyncStateEvent {
  ok: boolean;
  errorMessage: string | null;
}

interface CloudExamAttemptRow {
  id: string;
  user_id: string;
  class_level: string;
  primary_subject: string;
  score_percentage: number;
  payload: CompletedExamRecord;
  created_at: string;
}

interface CloudMistakeRow {
  id: string;
  user_id: string;
  subject: string;
  topic: string;
  miss_count: number;
  payload: MistakeBankItem;
  updated_at: string;
}

interface CloudStudyLibraryRow {
  id: string;
  user_id: string;
  title: string;
  subject: string;
  payload: StudySummaryRecord;
  updated_at: string;
}

interface PostgrestErrorLike {
  message?: string;
  code?: string;
  details?: string | null;
  hint?: string | null;
}

let activeCloudUserId: string | null = null;
let bridgeRegistered = false;
let lastCloudSyncError: string | null = null;
const syncStateListeners = new Set<(event: CloudSyncStateEvent) => void>();

interface OfflineQueueHandlers {
  onExamSyncFailed?: (record: CompletedExamRecord) => void;
  onMistakesSyncFailed?: (items: MistakeBankItem[]) => void;
}

let offlineQueueHandlers: OfflineQueueHandlers = {};

export function registerOfflineQueueHandlers(
  handlers: OfflineQueueHandlers
): void {
  offlineQueueHandlers = handlers;
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function formatSupabaseError(
  context: string,
  err: PostgrestErrorLike | unknown
): string {
  if (isBrowserOffline()) {
    return 'No internet connection. Progress is saved locally and will sync once online.';
  }

  if (err && typeof err === 'object') {
    const pg = err as PostgrestErrorLike;
    const code = typeof pg.code === 'string' && pg.code.trim() ? pg.code.trim() : '';
    const msg =
      typeof pg.message === 'string' && pg.message.trim()
        ? pg.message.trim()
        : '';
    if (msg) {
      return code ? `${context} [${code}]: ${msg}` : `${context}: ${msg}`;
    }
  }

  if (err instanceof Error && err.message.trim()) {
    return `${context}: ${err.message.trim()}`;
  }

  return `${context}: Unexpected cloud sync error.`;
}

function logSupabaseError(
  context: string,
  err: PostgrestErrorLike | unknown
): string {
  const formatted = formatSupabaseError(context, err);
  if (err && typeof err === 'object') {
    const pg = err as PostgrestErrorLike;
    console.error(`[NaijaPass Cloud Sync] ${formatted}`, {
      code: pg.code,
      message: pg.message,
      details: pg.details,
      hint: pg.hint,
    });
  } else {
    console.error(`[NaijaPass Cloud Sync] ${formatted}`, err);
  }
  return formatted;
}

function emitCloudSyncState(ok: boolean, errorMessage: string | null): void {
  lastCloudSyncError = ok ? null : errorMessage;
  syncStateListeners.forEach((listener) => {
    try {
      listener({ ok, errorMessage: lastCloudSyncError });
    } catch {
      // Ignore listener errors
    }
  });
}

export function getLastCloudSyncError(): string | null {
  return lastCloudSyncError;
}

export function subscribeCloudSyncState(
  listener: (event: CloudSyncStateEvent) => void
): () => void {
  syncStateListeners.add(listener);
  return () => {
    syncStateListeners.delete(listener);
  };
}

function toTimestampMs(iso: string | null | undefined): number {
  if (!iso || typeof iso !== 'string') return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function toExamRow(
  userId: string,
  record: CompletedExamRecord
): CloudExamAttemptRow {
  return {
    id: String(record.id),
    user_id: userId,
    class_level: String(record.classLevel || 'SS1'),
    primary_subject: String(record.primarySubject || 'General'),
    score_percentage: Number.isFinite(record.scorePercentage)
      ? record.scorePercentage
      : 0,
    payload: record,
    created_at: record.timestampIso || new Date().toISOString(),
  };
}

function toMistakeRow(
  userId: string,
  mistake: MistakeBankItem
): CloudMistakeRow {
  return {
    id: String(mistake.questionId),
    user_id: userId,
    subject: String(mistake.subject || 'General'),
    topic: String(mistake.topic || 'General Topic'),
    miss_count: Math.max(1, Math.floor(Number(mistake.timesMissed) || 1)),
    payload: mistake,
    updated_at: mistake.lastAttemptedIso || new Date().toISOString(),
  };
}

function toStudyLibraryRow(
  userId: string,
  item: StudySummaryRecord
): CloudStudyLibraryRow {
  return {
    id: String(item.id),
    user_id: userId,
    title: String(item.title || 'Untitled Study Note'),
    subject: String(item.subject || item.detectedSubject || 'General'),
    payload: item,
    updated_at: item.createdAtIso || new Date().toISOString(),
  };
}

function isValidExamPayload(val: unknown): val is CompletedExamRecord {
  if (!val || typeof val !== 'object') return false;
  const obj = val as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.timestampIso === 'string' &&
    Array.isArray(obj.subjects) &&
    typeof obj.scorePercentage === 'number'
  );
}

function isValidMistakePayload(val: unknown): val is MistakeBankItem {
  if (!val || typeof val !== 'object') return false;
  const obj = val as Record<string, unknown>;
  return (
    typeof obj.questionId === 'string' &&
    typeof obj.subject === 'string' &&
    typeof obj.topic === 'string' &&
    Boolean(obj.question && typeof obj.question === 'object')
  );
}

function isValidStudySummaryPayload(val: unknown): val is StudySummaryRecord {
  if (!val || typeof val !== 'object') return false;
  const obj = val as Record<string, unknown>;
  return typeof obj.id === 'string' && typeof obj.title === 'string';
}

function countDeepDiveNotes(item: StudySummaryRecord): number {
  const lessons = item.teacherLecture?.lessons;
  if (!Array.isArray(lessons)) return 0;
  return lessons.reduce(
    (sum, lesson) => sum + (lesson.deepDiveFollowUps?.length || 0),
    0
  );
}

export function getActiveCloudSyncUser(): string | null {
  return activeCloudUserId;
}

export function setActiveCloudSyncUser(userId: string | null): void {
  activeCloudUserId = userId;
  if (!userId) {
    lastCloudSyncError = null;
  }
  ensureStorageCloudBridgeRegistered();
}

async function runCloudMutation(
  context: string,
  offlineMessage: string,
  operation: () => PromiseLike<{ error: PostgrestErrorLike | null }>
): Promise<boolean> {
  if (isBrowserOffline()) {
    emitCloudSyncState(false, offlineMessage);
    return false;
  }

  try {
    const { response, sessionExpired, offline } =
      await executeWithJwtRetry(operation);

    if (sessionExpired) {
      activeCloudUserId = null;
      return false;
    }

    if (offline) {
      emitCloudSyncState(false, offlineMessage);
      return false;
    }

    if (!response) {
      return false;
    }

    if (response.error) {
      const msg = logSupabaseError(`${context} failed`, response.error);
      emitCloudSyncState(false, msg);
      return false;
    }

    emitCloudSyncState(true, null);
    return true;
  } catch (err) {
    const msg = logSupabaseError(`${context} exception`, err);
    emitCloudSyncState(false, msg);
    return false;
  }
}

export async function syncExamAttempt(
  userId: string,
  record: CompletedExamRecord
): Promise<boolean> {
  if (!isSupabaseConfigured || !userId || !record?.id) return false;
  return runCloudMutation(
    'exam_attempts upsert',
    'No internet connection. Exam saved locally and will sync when back online.',
    () =>
      supabase
        .from('exam_attempts')
        .upsert(toExamRow(userId, record), { onConflict: 'user_id,id' })
  );
}

export async function syncMistakeItem(
  userId: string,
  mistake: MistakeBankItem
): Promise<boolean> {
  if (!isSupabaseConfigured || !userId || !mistake?.questionId) return false;
  return runCloudMutation(
    'mistake_bank upsert',
    'No internet connection. Mistakes saved locally and will sync when back online.',
    () =>
      supabase
        .from('mistake_bank')
        .upsert(toMistakeRow(userId, mistake), { onConflict: 'user_id,id' })
  );
}

export async function syncMistakeItems(
  userId: string,
  mistakes: MistakeBankItem[]
): Promise<boolean> {
  if (!isSupabaseConfigured || !userId || mistakes.length === 0) return true;
  const rows = mistakes.map((m) => toMistakeRow(userId, m));
  return runCloudMutation(
    'mistake_bank batch upsert',
    'No internet connection. Mistakes saved locally and will sync when back online.',
    () =>
      supabase
        .from('mistake_bank')
        .upsert(rows, { onConflict: 'user_id,id' })
  );
}

export async function deleteCloudMistake(
  userId: string,
  mistakeId: string
): Promise<boolean> {
  if (!isSupabaseConfigured || !userId || !mistakeId) return false;
  return runCloudMutation(
    'mistake_bank delete',
    'No internet connection. Mistake removal saved locally.',
    () =>
      supabase
        .from('mistake_bank')
        .delete()
        .eq('user_id', userId)
        .eq('id', mistakeId)
  );
}

export async function deleteCloudMistakes(
  userId: string,
  mistakeIds: string[]
): Promise<boolean> {
  if (!isSupabaseConfigured || !userId || mistakeIds.length === 0) return true;
  return runCloudMutation(
    'mistake_bank batch delete',
    'No internet connection. Mistake removals saved locally.',
    () =>
      supabase
        .from('mistake_bank')
        .delete()
        .eq('user_id', userId)
        .in('id', mistakeIds)
  );
}

export async function clearCloudMistakes(userId: string): Promise<boolean> {
  if (!isSupabaseConfigured || !userId) return false;
  return runCloudMutation(
    'mistake_bank clear',
    'No internet connection. Mistake Bank cleared locally.',
    () => supabase.from('mistake_bank').delete().eq('user_id', userId)
  );
}

export async function clearCloudExamAttempts(userId: string): Promise<boolean> {
  if (!isSupabaseConfigured || !userId) return false;
  return runCloudMutation(
    'exam_attempts clear',
    'No internet connection. Exam history cleared locally.',
    () => supabase.from('exam_attempts').delete().eq('user_id', userId)
  );
}

export async function syncStudyLibraryItem(
  userId: string,
  item: StudySummaryRecord
): Promise<boolean> {
  if (!isSupabaseConfigured || !userId || !item?.id) return false;
  return runCloudMutation(
    'study_library upsert',
    'No internet connection. Study note saved locally and will sync when online.',
    () =>
      supabase
        .from('study_library')
        .upsert(toStudyLibraryRow(userId, item), { onConflict: 'user_id,id' })
  );
}

export async function deleteCloudStudyItem(
  userId: string,
  itemId: string
): Promise<boolean> {
  if (!isSupabaseConfigured || !userId || !itemId) return false;
  return runCloudMutation(
    'study_library delete',
    'No internet connection. Study note removal saved locally.',
    () =>
      supabase
        .from('study_library')
        .delete()
        .eq('user_id', userId)
        .eq('id', itemId)
  );
}

export function ensureStorageCloudBridgeRegistered(): void {
  if (bridgeRegistered) return;
  bridgeRegistered = true;

  storageService.registerCloudSyncBridge({
    onExamRecorded(record) {
      const uid = activeCloudUserId;
      if (!uid) return;
      void syncExamAttempt(uid, record).then((ok) => {
        if (!ok) {
          offlineQueueHandlers.onExamSyncFailed?.(record);
        }
      });
    },
    onMistakesUpserted(items) {
      const uid = activeCloudUserId;
      if (!uid || items.length === 0) return;
      const syncPromise =
        items.length === 1
          ? syncMistakeItem(uid, items[0])
          : syncMistakeItems(uid, items);
      void syncPromise.then((ok) => {
        if (!ok) {
          offlineQueueHandlers.onMistakesSyncFailed?.(items);
        }
      });
    },
    onMistakeDeleted(mistakeId) {
      const uid = activeCloudUserId;
      if (!uid) return;
      void deleteCloudMistake(uid, mistakeId);
    },
    onMistakesBatchDeleted(mistakeIds) {
      const uid = activeCloudUserId;
      if (!uid || mistakeIds.length === 0) return;
      void deleteCloudMistakes(uid, mistakeIds);
    },
    onMistakesCleared() {
      const uid = activeCloudUserId;
      if (!uid) return;
      void clearCloudMistakes(uid);
    },
    onStudySummarySaved(summary) {
      const uid = activeCloudUserId;
      if (!uid) return;
      void syncStudyLibraryItem(uid, summary);
    },
    onStudySummaryDeleted(summaryId) {
      const uid = activeCloudUserId;
      if (!uid) return;
      void deleteCloudStudyItem(uid, summaryId);
    },
    onAllProgressCleared() {
      const uid = activeCloudUserId;
      if (!uid) return;
      void Promise.all([
        clearCloudExamAttempts(uid),
        clearCloudMistakes(uid),
      ]);
    },
  });
}

/**
 * Hydrates exam_attempts, mistake_bank, and study_library from Supabase for the authenticated student,
 * merges cleanly with any existing local items (deduplicating by (user_id, id) and keeping higher miss_count / newer timestamps),
 * updates localStorage via storageService, and upserts local-only items back to Supabase.
 *
 * Empty tables (0 rows, error === null) are treated as healthy synced state.
 */
export async function hydrateUserCloudData(
  userId: string
): Promise<CloudHydrationSummary> {
  ensureStorageCloudBridgeRegistered();

  if (!isSupabaseConfigured || !userId) {
    return {
      ok: false,
      examCount: storageService.getExamHistory().length,
      mistakeCount: storageService.getMistakeBank().length,
      studyLibraryCount: storageService.getStudySummaries().length,
      errorMessage: 'Supabase cloud sync is not configured in this environment.',
    };
  }

  const offlineMsg =
    'Browser is offline. Progress is safely cached locally and will sync when reconnected.';

  if (isBrowserOffline()) {
    emitCloudSyncState(false, offlineMsg);
    return {
      ok: false,
      examCount: storageService.getExamHistory().length,
      mistakeCount: storageService.getMistakeBank().length,
      studyLibraryCount: storageService.getStudySummaries().length,
      errorMessage: offlineMsg,
    };
  }

  // Ensure access token is fresh (refreshing proactively if past or within 60s of expiry)
  const fresh = await ensureFreshSession();
  if (fresh.expired) {
    activeCloudUserId = null;
    return {
      ok: false,
      examCount: storageService.getExamHistory().length,
      mistakeCount: storageService.getMistakeBank().length,
      studyLibraryCount: storageService.getStudySummaries().length,
      errorMessage: SESSION_EXPIRED_MESSAGE,
      sessionExpired: true,
    };
  }
  if (fresh.offline) {
    emitCloudSyncState(false, offlineMsg);
    return {
      ok: false,
      examCount: storageService.getExamHistory().length,
      mistakeCount: storageService.getMistakeBank().length,
      studyLibraryCount: storageService.getStudySummaries().length,
      errorMessage: offlineMsg,
    };
  }
  if (!fresh.session) {
    return {
      ok: false,
      examCount: storageService.getExamHistory().length,
      mistakeCount: storageService.getMistakeBank().length,
      studyLibraryCount: storageService.getStudySummaries().length,
      errorMessage: SESSION_EXPIRED_MESSAGE,
      sessionExpired: true,
    };
  }

  const fetchAllTables = () =>
    Promise.all([
      supabase
        .from('exam_attempts')
        .select(
          'id, user_id, class_level, primary_subject, score_percentage, payload, created_at'
        )
        .eq('user_id', userId)
        .order('created_at', { ascending: true }),
      supabase
        .from('mistake_bank')
        .select('id, user_id, subject, topic, miss_count, payload, updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false }),
      supabase
        .from('study_library')
        .select('id, user_id, title, subject, payload, updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false }),
    ]);

  try {
    let [examsRes, mistakesRes, libraryRes] = await fetchAllTables();

    // If any query returned PGRST303 / JWT expired, refresh once and retry
    if (
      isJwtExpiredError(examsRes.error) ||
      isJwtExpiredError(mistakesRes.error) ||
      isJwtExpiredError(libraryRes.error)
    ) {
      const refreshed = await ensureFreshSession({ forceRefresh: true });
      if (refreshed.offline) {
        emitCloudSyncState(false, offlineMsg);
        return {
          ok: false,
          examCount: storageService.getExamHistory().length,
          mistakeCount: storageService.getMistakeBank().length,
          studyLibraryCount: storageService.getStudySummaries().length,
          errorMessage: offlineMsg,
        };
      }
      if (!refreshed.session) {
        activeCloudUserId = null;
        return {
          ok: false,
          examCount: storageService.getExamHistory().length,
          mistakeCount: storageService.getMistakeBank().length,
          studyLibraryCount: storageService.getStudySummaries().length,
          errorMessage: SESSION_EXPIRED_MESSAGE,
          sessionExpired: true,
        };
      }

      [examsRes, mistakesRes, libraryRes] = await fetchAllTables();

      if (
        isJwtExpiredError(examsRes.error) ||
        isJwtExpiredError(mistakesRes.error) ||
        isJwtExpiredError(libraryRes.error)
      ) {
        activeCloudUserId = null;
        await clearExpiredLocalSession();
        return {
          ok: false,
          examCount: storageService.getExamHistory().length,
          mistakeCount: storageService.getMistakeBank().length,
          studyLibraryCount: storageService.getStudySummaries().length,
          errorMessage: SESSION_EXPIRED_MESSAGE,
          sessionExpired: true,
        };
      }
    }

    const tableErrors: string[] = [];
    if (examsRes.error) {
      tableErrors.push(logSupabaseError('exam_attempts fetch failed', examsRes.error));
    }
    if (mistakesRes.error) {
      tableErrors.push(logSupabaseError('mistake_bank fetch failed', mistakesRes.error));
    }
    if (libraryRes.error) {
      tableErrors.push(logSupabaseError('study_library fetch failed', libraryRes.error));
    }

    if (examsRes.error && mistakesRes.error && libraryRes.error) {
      const combinedError = tableErrors[0] || 'Cloud tables could not be reached.';
      emitCloudSyncState(false, combinedError);
      return {
        ok: false,
        examCount: storageService.getExamHistory().length,
        mistakeCount: storageService.getMistakeBank().length,
        studyLibraryCount: storageService.getStudySummaries().length,
        errorMessage: combinedError,
      };
    }

    // -------------------------------------------------------------
    // 1. MERGE EXAM HISTORY
    // -------------------------------------------------------------
    const localExams = storageService.getExamHistory();
    const remoteExamsMap = new Map<string, CompletedExamRecord>();

    if (!examsRes.error && Array.isArray(examsRes.data)) {
      for (const row of examsRes.data) {
        if (isValidExamPayload(row.payload)) {
          remoteExamsMap.set(row.payload.id, row.payload);
        }
      }
    }

    const mergedExamsMap = new Map<string, CompletedExamRecord>(remoteExamsMap);
    const examsToPush: CompletedExamRecord[] = [];

    for (const localExam of localExams) {
      const remote = mergedExamsMap.get(localExam.id);
      if (!remote) {
        mergedExamsMap.set(localExam.id, localExam);
        examsToPush.push(localExam);
      } else if (
        toTimestampMs(localExam.timestampIso) >
        toTimestampMs(remote.timestampIso)
      ) {
        mergedExamsMap.set(localExam.id, localExam);
        examsToPush.push(localExam);
      }
    }

    const mergedExams = Array.from(mergedExamsMap.values()).sort(
      (a, b) => toTimestampMs(a.timestampIso) - toTimestampMs(b.timestampIso)
    );
    storageService.saveExamHistory(mergedExams);

    // -------------------------------------------------------------
    // 2. MERGE MISTAKE BANK
    // -------------------------------------------------------------
    const localMistakes = storageService.getMistakeBank();
    const remoteMistakesMap = new Map<
      string,
      { item: MistakeBankItem; updatedAtMs: number; missCount: number }
    >();

    if (!mistakesRes.error && Array.isArray(mistakesRes.data)) {
      for (const row of mistakesRes.data) {
        if (isValidMistakePayload(row.payload)) {
          const missCount = Math.max(
            Number(row.miss_count) || 0,
            row.payload.timesMissed || 1
          );
          const item: MistakeBankItem = {
            ...row.payload,
            timesMissed: missCount,
          };
          remoteMistakesMap.set(item.questionId, {
            item,
            updatedAtMs: Math.max(
              toTimestampMs(row.updated_at),
              toTimestampMs(item.lastAttemptedIso)
            ),
            missCount,
          });
        }
      }
    }

    const mergedMistakesMap = new Map<string, MistakeBankItem>();
    remoteMistakesMap.forEach((entry, id) => {
      mergedMistakesMap.set(id, entry.item);
    });

    const mistakesToPush: MistakeBankItem[] = [];

    for (const localItem of localMistakes) {
      const remoteEntry = remoteMistakesMap.get(localItem.questionId);
      if (!remoteEntry) {
        mergedMistakesMap.set(localItem.questionId, localItem);
        mistakesToPush.push(localItem);
      } else {
        const localUpdatedMs = toTimestampMs(localItem.lastAttemptedIso);
        const higherMissCount = Math.max(
          localItem.timesMissed || 1,
          remoteEntry.missCount
        );
        const newerItem =
          localUpdatedMs >= remoteEntry.updatedAtMs
            ? localItem
            : remoteEntry.item;

        const mergedItem: MistakeBankItem = {
          ...newerItem,
          timesMissed: higherMissCount,
        };
        mergedMistakesMap.set(localItem.questionId, mergedItem);

        if (
          localUpdatedMs > remoteEntry.updatedAtMs ||
          higherMissCount > remoteEntry.missCount
        ) {
          mistakesToPush.push(mergedItem);
        }
      }
    }

    const mergedMistakes = Array.from(mergedMistakesMap.values()).sort(
      (a, b) =>
        b.timesMissed - a.timesMissed ||
        toTimestampMs(b.lastAttemptedIso) - toTimestampMs(a.lastAttemptedIso)
    );
    storageService.saveMistakeBank(mergedMistakes);

    // -------------------------------------------------------------
    // 3. MERGE STUDY LIBRARY
    // -------------------------------------------------------------
    const localLibrary = storageService.getStudySummaries();
    const remoteLibraryMap = new Map<
      string,
      { item: StudySummaryRecord; updatedAtMs: number }
    >();

    if (!libraryRes.error && Array.isArray(libraryRes.data)) {
      for (const row of libraryRes.data) {
        if (isValidStudySummaryPayload(row.payload)) {
          remoteLibraryMap.set(row.payload.id, {
            item: row.payload,
            updatedAtMs: Math.max(
              toTimestampMs(row.updated_at),
              toTimestampMs(row.payload.createdAtIso)
            ),
          });
        }
      }
    }

    const mergedLibraryMap = new Map<string, StudySummaryRecord>();
    remoteLibraryMap.forEach((entry, id) => {
      mergedLibraryMap.set(id, entry.item);
    });

    const libraryToPush: StudySummaryRecord[] = [];

    for (const localSummary of localLibrary) {
      const remoteEntry = remoteLibraryMap.get(localSummary.id);
      if (!remoteEntry) {
        mergedLibraryMap.set(localSummary.id, localSummary);
        libraryToPush.push(localSummary);
      } else {
        const localMs = toTimestampMs(localSummary.createdAtIso);
        const localNotes = countDeepDiveNotes(localSummary);
        const remoteNotes = countDeepDiveNotes(remoteEntry.item);

        if (
          localMs > remoteEntry.updatedAtMs ||
          localNotes > remoteNotes
        ) {
          mergedLibraryMap.set(localSummary.id, localSummary);
          libraryToPush.push(localSummary);
        }
      }
    }

    const mergedLibrary = Array.from(mergedLibraryMap.values())
      .sort(
        (a, b) =>
          toTimestampMs(b.createdAtIso) - toTimestampMs(a.createdAtIso)
      )
      .slice(0, 30);
    storageService.saveStudySummaries(mergedLibrary);

    // Recompute persisted Dashboard stats & analytics from hydrated exam history
    buildStudentGrowthReport();
    storageService.notifySyncUpdated();

    // Upsert local-only / locally newer items back to Supabase using exact composite PK (user_id, id)
    const pushErrors: string[] = [];
    let pushSessionExpired = false;
    const pushTasks: Promise<void>[] = [];

    if (examsToPush.length > 0 && !examsRes.error) {
      pushTasks.push(
        (async () => {
          const { response, sessionExpired, offline } =
            await executeWithJwtRetry(
              () =>
                supabase
                  .from('exam_attempts')
                  .upsert(
                    examsToPush.map((r) => toExamRow(userId, r)),
                    { onConflict: 'user_id,id' }
                  ),
              { skipPreCheck: true }
            );
          if (sessionExpired) {
            pushSessionExpired = true;
          } else if (offline) {
            pushErrors.push(offlineMsg);
          } else if (response?.error) {
            pushErrors.push(
              logSupabaseError('exam_attempts sync push failed', response.error)
            );
          }
        })()
      );
    }

    if (mistakesToPush.length > 0 && !mistakesRes.error) {
      pushTasks.push(
        (async () => {
          const { response, sessionExpired, offline } =
            await executeWithJwtRetry(
              () =>
                supabase
                  .from('mistake_bank')
                  .upsert(
                    mistakesToPush.map((m) => toMistakeRow(userId, m)),
                    { onConflict: 'user_id,id' }
                  ),
              { skipPreCheck: true }
            );
          if (sessionExpired) {
            pushSessionExpired = true;
          } else if (offline) {
            pushErrors.push(offlineMsg);
          } else if (response?.error) {
            pushErrors.push(
              logSupabaseError('mistake_bank sync push failed', response.error)
            );
          }
        })()
      );
    }

    if (libraryToPush.length > 0 && !libraryRes.error) {
      pushTasks.push(
        (async () => {
          const { response, sessionExpired, offline } =
            await executeWithJwtRetry(
              () =>
                supabase
                  .from('study_library')
                  .upsert(
                    libraryToPush.map((item) =>
                      toStudyLibraryRow(userId, item)
                    ),
                    { onConflict: 'user_id,id' }
                  ),
              { skipPreCheck: true }
            );
          if (sessionExpired) {
            pushSessionExpired = true;
          } else if (offline) {
            pushErrors.push(offlineMsg);
          } else if (response?.error) {
            pushErrors.push(
              logSupabaseError('study_library sync push failed', response.error)
            );
          }
        })()
      );
    }

    if (pushTasks.length > 0) {
      await Promise.allSettled(pushTasks);
    }

    if (pushSessionExpired) {
      activeCloudUserId = null;
      return {
        ok: false,
        examCount: mergedExams.length,
        mistakeCount: mergedMistakes.length,
        studyLibraryCount: mergedLibrary.length,
        errorMessage: SESSION_EXPIRED_MESSAGE,
        sessionExpired: true,
      };
    }

    const allErrors = [...tableErrors, ...pushErrors];
    if (allErrors.length > 0) {
      const summaryError = allErrors.join(' | ');
      emitCloudSyncState(false, summaryError);
      return {
        ok: false,
        examCount: mergedExams.length,
        mistakeCount: mergedMistakes.length,
        studyLibraryCount: mergedLibrary.length,
        errorMessage: summaryError,
      };
    }

    // All queries succeeded cleanly (even if tables have 0 rows!)
    emitCloudSyncState(true, null);
    return {
      ok: true,
      examCount: mergedExams.length,
      mistakeCount: mergedMistakes.length,
      studyLibraryCount: mergedLibrary.length,
      errorMessage: null,
    };
  } catch (err) {
    const msg = logSupabaseError('Cloud hydration request failed', err);
    emitCloudSyncState(false, msg);
    return {
      ok: false,
      examCount: storageService.getExamHistory().length,
      mistakeCount: storageService.getMistakeBank().length,
      studyLibraryCount: storageService.getStudySummaries().length,
      errorMessage: msg,
    };
  }
}
