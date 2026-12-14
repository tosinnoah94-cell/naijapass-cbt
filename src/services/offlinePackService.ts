import {
  CBTQuestion,
  ClassLevelId,
  CompletedExamRecord,
  MistakeBankItem,
} from '../types';
import {
  registerOfflineQueueHandlers,
  syncExamAttempt,
  syncMistakeItems,
} from './cloudSyncService';
import { storageService } from './storageService';
import { buildStudentGrowthReport } from './progressStorage';

export type OfflinePackSource = 'past_questions' | 'ai_practice';

export interface OfflineQuestionPack {
  id: string;
  title: string;
  subject: string;
  classLevel: ClassLevelId;
  examType: string;
  source: OfflinePackSource;
  questionCount: number;
  questions: CBTQuestion[];
  savedAt: string;
}

export interface OfflineSyncQueueState {
  pendingExams: CompletedExamRecord[];
  pendingMistakes: MistakeBankItem[];
  updatedAtIso: string;
}

export interface SaveOfflinePackResult {
  ok: boolean;
  pack?: OfflineQuestionPack;
  evictedOldest?: boolean;
  error?: string;
}

export interface FlushOfflineSyncResult {
  syncedCount: number;
  syncedExamsCount: number;
  syncedMistakesCount: number;
  remainingCount: number;
}

export const OFFLINE_PACKS_STORAGE_KEY = 'naijapass_offline_packs_v1';
export const OFFLINE_SYNC_QUEUE_STORAGE_KEY = 'naijapass_offline_sync_queue_v1';
export const MAX_OFFLINE_PACKS = 8;

type OfflinePacksListener = (packs: OfflineQuestionPack[]) => void;
type OfflineQueueListener = (queue: OfflineSyncQueueState) => void;

const packListeners = new Set<OfflinePacksListener>();
const queueListeners = new Set<OfflineQueueListener>();
let activeFlushPromise: Promise<FlushOfflineSyncResult> | null = null;

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function safeReadLocalJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback;
    }
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function notifyPackListeners(packs: OfflineQuestionPack[]): void {
  packListeners.forEach((listener) => {
    try {
      listener(packs);
    } catch {
      // Ignore individual subscriber errors
    }
  });
}

function notifyQueueListeners(queue: OfflineSyncQueueState): void {
  queueListeners.forEach((listener) => {
    try {
      listener(queue);
    } catch {
      // Ignore individual subscriber errors
    }
  });
}

function writePacksWithQuotaGuard(
  packs: OfflineQuestionPack[]
): { ok: boolean; savedList: OfflineQuestionPack[]; evictedForQuota: boolean } {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ok: false, savedList: packs, evictedForQuota: false };
  }

  const working = [...packs];
  let evictedForQuota = false;

  while (working.length > 0) {
    try {
      window.localStorage.setItem(
        OFFLINE_PACKS_STORAGE_KEY,
        JSON.stringify(working)
      );
      return { ok: true, savedList: working, evictedForQuota };
    } catch {
      // Drop oldest pack (tail of list) to free storage quota and retry
      if (working.length === 1) {
        return { ok: false, savedList: [], evictedForQuota };
      }
      working.pop();
      evictedForQuota = true;
    }
  }

  return { ok: false, savedList: [], evictedForQuota };
}

function writeSyncQueue(queue: OfflineSyncQueueState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(
      OFFLINE_SYNC_QUEUE_STORAGE_KEY,
      JSON.stringify(queue)
    );
  } catch {
    // Ignore storage quota errors in restricted browsing contexts
  }
}

function normalizeQueue(raw: unknown): OfflineSyncQueueState {
  if (!raw || typeof raw !== 'object') {
    return {
      pendingExams: [],
      pendingMistakes: [],
      updatedAtIso: new Date().toISOString(),
    };
  }
  const obj = raw as Partial<OfflineSyncQueueState>;
  return {
    pendingExams: Array.isArray(obj.pendingExams) ? obj.pendingExams : [],
    pendingMistakes: Array.isArray(obj.pendingMistakes)
      ? obj.pendingMistakes
      : [],
    updatedAtIso:
      typeof obj.updatedAtIso === 'string'
        ? obj.updatedAtIso
        : new Date().toISOString(),
  };
}

// ============================================================================
// OFFLINE QUESTION PACKS CRUD
// ============================================================================

export function getOfflinePacks(): OfflineQuestionPack[] {
  const stored = safeReadLocalJson<unknown>(OFFLINE_PACKS_STORAGE_KEY, []);
  if (!Array.isArray(stored)) return [];
  return stored
    .filter(
      (item): item is OfflineQuestionPack =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as OfflineQuestionPack).id === 'string' &&
        Array.isArray((item as OfflineQuestionPack).questions) &&
        (item as OfflineQuestionPack).questions.length > 0
    )
    .sort((a, b) => Date.parse(b.savedAt || '') - Date.parse(a.savedAt || ''));
}

export function getOfflinePackById(id: string): OfflineQuestionPack | null {
  if (!id) return null;
  return getOfflinePacks().find((pack) => pack.id === id) || null;
}

export function saveOfflinePack(input: {
  id?: string;
  title: string;
  subject: string;
  classLevel: ClassLevelId;
  examType: string;
  source: OfflinePackSource;
  questions: CBTQuestion[];
}): SaveOfflinePackResult {
  if (!Array.isArray(input.questions) || input.questions.length === 0) {
    return {
      ok: false,
      error: 'No questions were available to save for offline practice.',
    };
  }

  const nowIso = new Date().toISOString();
  const pack: OfflineQuestionPack = {
    id:
      input.id ||
      `pack-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: input.title.trim() || `${input.subject} Offline Pack`,
    subject: input.subject.trim() || 'General',
    classLevel: input.classLevel,
    examType: input.examType.trim() || input.classLevel,
    source: input.source,
    questionCount: input.questions.length,
    questions: input.questions,
    savedAt: nowIso,
  };

  const existing = getOfflinePacks().filter((p) => p.id !== pack.id);
  const combined = [pack, ...existing];
  let evictedOldest = false;

  if (combined.length > MAX_OFFLINE_PACKS) {
    combined.length = MAX_OFFLINE_PACKS;
    evictedOldest = true;
  }

  const writeResult = writePacksWithQuotaGuard(combined);
  if (!writeResult.ok) {
    return {
      ok: false,
      error:
        'Device storage is full. Delete an older offline pack to save a new one.',
    };
  }

  notifyPackListeners(writeResult.savedList);
  return {
    ok: true,
    pack,
    evictedOldest: evictedOldest || writeResult.evictedForQuota,
  };
}

export function deleteOfflinePack(id: string): OfflineQuestionPack[] {
  const remaining = getOfflinePacks().filter((pack) => pack.id !== id);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        OFFLINE_PACKS_STORAGE_KEY,
        JSON.stringify(remaining)
      );
    }
  } catch {
    // Ignore write failure
  }
  notifyPackListeners(remaining);
  return remaining;
}

export function subscribeOfflinePacks(
  listener: OfflinePacksListener
): () => void {
  packListeners.add(listener);
  return () => {
    packListeners.delete(listener);
  };
}

// ============================================================================
// OFFLINE SYNC QUEUE (COMPLETED EXAMS + NEWLY MISSED MISTAKE BANK ITEMS)
// ============================================================================

export function getOfflineSyncQueue(): OfflineSyncQueueState {
  const stored = safeReadLocalJson<unknown>(
    OFFLINE_SYNC_QUEUE_STORAGE_KEY,
    null
  );
  return normalizeQueue(stored);
}

export function getPendingOfflineExamCount(): number {
  return getOfflineSyncQueue().pendingExams.length;
}

export function getPendingOfflineSyncTotalCount(): number {
  const q = getOfflineSyncQueue();
  return q.pendingExams.length + (q.pendingMistakes.length > 0 && q.pendingExams.length === 0 ? 1 : 0);
}

export function enqueueOfflineExam(
  record: CompletedExamRecord,
  missedItems: MistakeBankItem[] = []
): OfflineSyncQueueState {
  const queue = getOfflineSyncQueue();

  const examMap = new Map<string, CompletedExamRecord>();
  queue.pendingExams.forEach((item) => examMap.set(item.id, item));
  examMap.set(record.id, record);

  const mistakeMap = new Map<string, MistakeBankItem>();
  queue.pendingMistakes.forEach((item) => mistakeMap.set(item.questionId, item));
  missedItems.forEach((item) => {
    const prev = mistakeMap.get(item.questionId);
    if (!prev || (item.timesMissed || 1) >= (prev.timesMissed || 1)) {
      mistakeMap.set(item.questionId, item);
    }
  });

  const next: OfflineSyncQueueState = {
    pendingExams: Array.from(examMap.values()).slice(-40),
    pendingMistakes: Array.from(mistakeMap.values()).slice(-200),
    updatedAtIso: new Date().toISOString(),
  };

  writeSyncQueue(next);
  notifyQueueListeners(next);
  return next;
}

export function enqueueOfflineMistakes(
  items: MistakeBankItem[]
): OfflineSyncQueueState {
  if (!Array.isArray(items) || items.length === 0) {
    return getOfflineSyncQueue();
  }

  const queue = getOfflineSyncQueue();
  const mistakeMap = new Map<string, MistakeBankItem>();
  queue.pendingMistakes.forEach((item) => mistakeMap.set(item.questionId, item));
  items.forEach((item) => {
    const prev = mistakeMap.get(item.questionId);
    if (!prev || (item.timesMissed || 1) >= (prev.timesMissed || 1)) {
      mistakeMap.set(item.questionId, item);
    }
  });

  const next: OfflineSyncQueueState = {
    pendingExams: queue.pendingExams,
    pendingMistakes: Array.from(mistakeMap.values()).slice(-200),
    updatedAtIso: new Date().toISOString(),
  };

  writeSyncQueue(next);
  notifyQueueListeners(next);
  return next;
}

export function subscribeOfflineSyncQueue(
  listener: OfflineQueueListener
): () => void {
  queueListeners.add(listener);
  return () => {
    queueListeners.delete(listener);
  };
}

export async function flushOfflineSyncQueue(
  userId: string
): Promise<FlushOfflineSyncResult> {
  const initialQueue = getOfflineSyncQueue();
  const initialRemaining =
    initialQueue.pendingExams.length + initialQueue.pendingMistakes.length;

  if (!userId || isBrowserOffline() || initialRemaining === 0) {
    return {
      syncedCount: 0,
      syncedExamsCount: 0,
      syncedMistakesCount: 0,
      remainingCount: initialRemaining,
    };
  }

  if (activeFlushPromise) {
    return activeFlushPromise;
  }

  activeFlushPromise = (async () => {
    const snapshot = getOfflineSyncQueue();
    const syncedExamIds = new Set<string>();
    let syncedExamsCount = 0;

    for (const exam of snapshot.pendingExams) {
      if (isBrowserOffline()) break;
      const ok = await syncExamAttempt(userId, exam);
      if (ok) {
        syncedExamIds.add(exam.id);
        syncedExamsCount += 1;
      }
    }

    const syncedMistakeIds = new Set<string>();
    let syncedMistakesCount = 0;

    if (snapshot.pendingMistakes.length > 0 && !isBrowserOffline()) {
      const ok = await syncMistakeItems(userId, snapshot.pendingMistakes);
      if (ok) {
        snapshot.pendingMistakes.forEach((m) =>
          syncedMistakeIds.add(m.questionId)
        );
        syncedMistakesCount = snapshot.pendingMistakes.length;
      }
    }

    // Re-read queue in case new items arrived while flushing
    const latest = getOfflineSyncQueue();
    const remainingExams = latest.pendingExams.filter(
      (exam) => !syncedExamIds.has(exam.id)
    );
    const remainingMistakes = latest.pendingMistakes.filter(
      (m) => !syncedMistakeIds.has(m.questionId)
    );

    const updatedQueue: OfflineSyncQueueState = {
      pendingExams: remainingExams,
      pendingMistakes: remainingMistakes,
      updatedAtIso: new Date().toISOString(),
    };

    writeSyncQueue(updatedQueue);
    notifyQueueListeners(updatedQueue);

    if (syncedExamsCount > 0 || syncedMistakesCount > 0) {
      buildStudentGrowthReport();
      storageService.notifySyncUpdated();
    }

    const syncedCount = syncedExamsCount + syncedMistakesCount;
    const remainingCount = remainingExams.length + remainingMistakes.length;

    return {
      syncedCount,
      syncedExamsCount,
      syncedMistakesCount,
      remainingCount,
    };
  })();

  try {
    return await activeFlushPromise;
  } finally {
    activeFlushPromise = null;
  }
}

// Register automatic fallback queueing whenever live cloud sync fails due to network loss
registerOfflineQueueHandlers({
  onExamSyncFailed: (record) => {
    enqueueOfflineExam(record);
  },
  onMistakesSyncFailed: (items) => {
    enqueueOfflineMistakes(items);
  },
});
