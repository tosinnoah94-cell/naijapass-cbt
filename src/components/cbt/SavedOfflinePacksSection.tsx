import React from 'react';
import {
  HardDriveDownload,
  Play,
  Trash2,
  WifiOff,
  FileCheck2,
  Sparkles,
  Calendar,
  Hash,
} from 'lucide-react';
import {
  MAX_OFFLINE_PACKS,
  OfflineQuestionPack,
} from '../../services/offlinePackService';

interface SavedOfflinePacksSectionProps {
  packs: OfflineQuestionPack[];
  onPracticePack: (pack: OfflineQuestionPack) => void;
  onDeletePack: (packId: string) => void;
  isOffline?: boolean;
  compact?: boolean;
  onManagePacks?: () => void;
}

function formatSavedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recently saved';
  return date.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function SavedOfflinePacksSection({
  packs,
  onPracticePack,
  onDeletePack,
  isOffline = false,
  compact = false,
  onManagePacks,
}: SavedOfflinePacksSectionProps) {
  if (packs.length === 0 && !isOffline) {
    return null;
  }

  return (
    <section
      aria-label="Saved Offline Packs"
      className="liquid-glass rounded-3xl p-5 sm:p-6 border border-emerald-500/25 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-zinc-200 dark:border-white/10">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <HardDriveDownload className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white tracking-tight">
                Saved Offline Packs
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 tabular-nums">
                {packs.length} / {MAX_OFFLINE_PACKS} Saved
              </span>
              {isOffline && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/35 text-amber-700 dark:text-amber-300">
                  <WifiOff className="w-3 h-3" />
                  <span>Zero-Data Ready</span>
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Take full timed CBT exams anywhere with zero internet. Scores &amp; Mistake Bank auto-sync once you reconnect.
            </p>
          </div>
        </div>

        {onManagePacks && (
          <button
            type="button"
            onClick={onManagePacks}
            className="liquid-btn-ghost px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0"
          >
            Download More Packs
          </button>
        )}
      </div>

      {packs.length === 0 ? (
        <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-500/[0.08] border border-amber-300 dark:border-amber-500/30 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
          <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="font-extrabold">You&rsquo;re currently offline</strong> and have no downloaded question packs yet. When you reconnect, tap{' '}
            <strong className="font-extrabold">Save Pack for Offline</strong> on any Past Questions or AI Practice set so you can practice with zero data next time.
          </p>
        </div>
      ) : (
        <div
          className={`grid gap-3.5 ${
            compact
              ? 'sm:grid-cols-2 lg:grid-cols-3'
              : 'sm:grid-cols-2 xl:grid-cols-3'
          }`}
        >
          {packs.map((pack) => {
            const isPast = pack.source === 'past_questions';
            return (
              <div
                key={pack.id}
                className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#121216] border border-zinc-200 dark:border-white/10 hover:border-emerald-400 dark:hover:border-emerald-500/45 transition-all flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                          isPast
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/35 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {isPast ? (
                          <FileCheck2 className="w-3 h-3" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        <span>{isPast ? 'Past Questions' : 'AI Practice'}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-white/[0.07] border border-zinc-200 dark:border-white/10 text-[10px] font-extrabold text-zinc-700 dark:text-zinc-300">
                        {pack.examType || pack.classLevel}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeletePack(pack.id)}
                      aria-label={`Delete ${pack.title}`}
                      title="Delete offline pack"
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div>
                    <h3 className="text-sm font-extrabold text-zinc-950 dark:text-white leading-snug line-clamp-1">
                      {pack.subject}
                    </h3>
                    <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                      {pack.title}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold text-zinc-600 dark:text-zinc-400 tabular-nums pt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <Hash className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      {pack.questionCount} Questions
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-zinc-400" />
                      Saved {formatSavedDate(pack.savedAt)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onPracticePack(pack)}
                  className="liquid-btn-primary w-full py-2.5 px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Practice Offline</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
