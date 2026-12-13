import { isSupabaseConfigured, supabase } from './supabase';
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

let activeCloudUserId: string | null = null;
let bridgeRegistered = false;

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
    id: record.id,
    user_id: userId,
    class_level: record.classLevel,
    primary_subject: record.primarySubject,
    score_percentage: record.scorePercentage,
    payload: record,
    created_at: record.timestampIso || new Date().toISOString(),
  };
}

function toMistakeRow(
  userId: string,
  mistake: MistakeBankItem
): CloudMistakeRow {
  return {
    id: mistake.questionId,
    user_id: userId,
    subject: mistake.subject,
    topic: mistake.topic,
    miss_count: mistake.timesMissed,
    payload: mistake,
    updated_at: mistake.lastAttemptedIso || new Date().toISOString(),
  };
}

function toStudyLibraryRow(
  userId: string,
  item: StudySummaryRecord
): CloudStudyLibraryRow {
  return {
    id: item.id,
    user_id: userId,
    title: item.title,
    subject: item.subject || item.detectedSubject || 'General',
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
  ensureStorageCloudBridgeRegistered();
}

export async function syncExamAttempt(
  userId: string,
  record: CompletedExamRecord
): Promise<void> {
  if (!isSupabaseConfigured || !userId || !record?.id) return;
  try {
    const { error } = await supabase
      .from('exam_attempts')
      .upsert(toExamRow(userId, record));
    if (error) {
      console.warn('[NaijaPass Cloud Sync] exam_attempts upsert warning:', error.message);
    }
  } catch (err) {
    console.warn('[NaijaPass Cloud Sync] exam_attempts offline/skipped:', err);
  }
}

export async function syncMistakeItem(
  userId: string,
  mistake: MistakeBankItem
): Promise<void> {
  if (!isSupabaseConfigured || !userId || !mistake?.questionId) return;
  try {
    const { error } = await supabase
      .from('mistake_bank')
      .upsert(toMistakeRow(userId, mistake));
    if (error) {
      console.warn('[NaijaPass Cloud Sync] mistake_bank upsert warning:', error.message);
    }
  } catch (err) {
    console.warn('[NaijaPass Cloud Sync] mistake_bank offline/skipped:', err);
  }
}

export async function syncMistakeItems(
  userId: string,
  mistakes: MistakeBankItem[]
): Promise<void> {
  if (!isSupabaseConfigured || !userId || mistakes.length === 0) return;
  try {
    const rows = mistakes.map((m) => toMistakeRow(userId, m));
    const { error } = await supabase.from('mistake_bank').upsert(rows);
    if (error) {
      console.warn('[NaijaPass Cloud Sync] mistake_bank batch upsert warning:', error.message);
    }
  } catch (err) {
    console.warn('[NaijaPass Cloud Sync] mistake_bank batch offline/skipped:', err);
  }
}

export async function deleteCloudMistake(
  userId: string,
  mistakeId: string
): Promise<void> {
  if (!isSupabaseConfigured || !userId || !mistakeId) return;
  try {
    const { error } = await supabase
      .from('mistake_bank')
      .delete()
      .eq('user_id', userId)
      .eq('id', mistakeId);
    if (error) {
      console.warn('[NaijaPass Cloud Sync] mistake_bank delete warning:', error.message);
    }
  } catch (err) {
    console.warn('[NaijaPass Cloud Sync] mistake_bank delete offline/skipped:', err);
  }
}

export async function deleteCloudMistakes(
  userId: string,
  mistakeIds: string[]
): Promise<void> {
  if (!isSupabaseConfigured || !userId || mistakeIds.length === 0) return;
  try {
    const { error } = await supabase
      .from('mistake_bank')
      .delete()
      .eq('user_id', userId)
      .in('id', mistakeIds);
    if (error) {
      console.warn('[NaijaPass Cloud Sync] mistake_bank batch delete warning:', error.message);
    }
  } catch (err) {
    console.warn('[NaijaPass Cloud Sync] mistake_bank batch delete offline/skipped:', err);
  }
}

export async function clearCloudMistakes(userId: string): Promise<void> {
  if (!isSupabaseConfigured || !userId) return;
  try {
    const { error } = await supabase
      .from('mistake_bank')
      .delete()
      .eq('user_id', userId);
    if (error) {
      console.warn('[NaijaPass Cloud Sync] mistake_bank clear warning:', error.message);
    }
  } catch (err) {
    console.warn('[NaijaPass Cloud Sync] mistake_bank clear offline/skipped:', err);
  }
}

export async function clearCloudExamAttempts(userId: string): Promise<void> {
  if (!isSupabaseConfigured || !userId) return;
  try {
    const { error } = await supabase
      .from('exam_attempts')
      .delete()
      .eq('user_id', userId);
    if (error) {
      console.warn('[NaijaPass Cloud Sync] exam_attempts clear warning:', error.message);
    }
  } catch (err) {
    console.warn('[NaijaPass Cloud Sync] exam_attempts clear offline/skipped:', err);
  }
}

export async function syncStudyLibraryItem(
  userId: string,
  item: StudySummaryRecord
): Promise<void> {
  if (!isSupabaseConfigured || !userId || !item?.id) return;
  try {
    const { error } = await supabase
      .from('study_library')
      .upsert(toStudyLibraryRow(userId, item));
    if (error) {
      console.warn('[NaijaPass Cloud Sync] study_library upsert warning:', error.message);
    }
  } catch (err) {
    console.warn('[NaijaPass Cloud Sync] study_library offline/skipped:', err);
  }
}

export async function deleteCloudStudyItem(
  userId: string,
  itemId: string
): Promise<void> {
  if (!isSupabaseConfigured || !userId || !itemId) return;
  try {
    const { error } = await supabase
      .from('study_library')
      .delete()
      .eq('user_id', userId)
      .eq('id', itemId);
    if (error) {
      console.warn('[NaijaPass Cloud Sync] study_library delete warning:', error.message);
    }
  } catch (err) {
    console.warn('[NaijaPass Cloud Sync] study_library delete offline/skipped:', err);
  }
}

export function ensureStorageCloudBridgeRegistered(): void {
  if (bridgeRegistered) return;
  bridgeRegistered = true;

  storageService.registerCloudSyncBridge({
    onExamRecorded(record) {
      const uid = activeCloudUserId;
      if (!uid) return;
      void syncExamAttempt(uid, record);
    },
    onMistakesUpserted(items) {
      const uid = activeCloudUserId;
      if (!uid || items.length === 0) return;
      if (items.length === 1) {
        void syncMistakeItem(uid, items[0]);
      } else {
        void syncMistakeItems(uid, items);
      }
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
 * merges cleanly with any existing local items (deduplicating by id and keeping higher miss_count / newer timestamps),
 * updates localStorage via storageService, and upserts local-only items back to Supabase.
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
    };
  }

  try {
    const [examsRes, mistakesRes, libraryRes] = await Promise.all([
      supabase
        .from('exam_attempts')
        .select('id, payload, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: true }),
      supabase
        .from('mistake_bank')
        .select('id, miss_count, payload, updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false }),
      supabase
        .from('study_library')
        .select('id, payload, updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false }),
    ]);

    if (examsRes.error && mistakesRes.error && libraryRes.error) {
      console.warn('[NaijaPass Cloud Sync] Hydration failed across all tables.');
      return {
        ok: false,
        examCount: storageService.getExamHistory().length,
        mistakeCount: storageService.getMistakeBank().length,
        studyLibraryCount: storageService.getStudySummaries().length,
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

    // Upsert local-only / locally newer items back to Supabase in the background
    const pushTasks: Promise<unknown>[] = [];
    if (examsToPush.length > 0 && !examsRes.error) {
      pushTasks.push(
        Promise.resolve(
          supabase
            .from('exam_attempts')
            .upsert(examsToPush.map((r) => toExamRow(userId, r)))
        ).catch(() => undefined)
      );
    }
    if (mistakesToPush.length > 0 && !mistakesRes.error) {
      pushTasks.push(syncMistakeItems(userId, mistakesToPush));
    }
    if (libraryToPush.length > 0 && !libraryRes.error) {
      pushTasks.push(
        Promise.resolve(
          supabase
            .from('study_library')
            .upsert(libraryToPush.map((item) => toStudyLibraryRow(userId, item)))
        ).catch(() => undefined)
      );
    }

    if (pushTasks.length > 0) {
      await Promise.allSettled(pushTasks);
    }

    return {
      ok: true,
      examCount: mergedExams.length,
      mistakeCount: mergedMistakes.length,
      studyLibraryCount: mergedLibrary.length,
    };
  } catch (err) {
    console.warn('[NaijaPass Cloud Sync] Hydration encountered network error:', err);
    return {
      ok: false,
      examCount: storageService.getExamHistory().length,
      mistakeCount: storageService.getMistakeBank().length,
      studyLibraryCount: storageService.getStudySummaries().length,
    };
  }
}
