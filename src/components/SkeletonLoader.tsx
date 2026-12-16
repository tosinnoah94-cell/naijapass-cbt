import React from 'react';

interface SkeletonLoaderProps {
  type?: 'card' | 'table' | 'profile' | 'chart' | 'question';
  count?: number;
  message?: string;
}

export default function SkeletonLoader({
  type = 'card',
  count = 3,
  message = 'Loading your learning workspace...',
}: SkeletonLoaderProps) {
  return (
    <div
      className="space-y-4 w-full max-w-5xl mx-auto py-6"
      role="status"
      aria-live="polite"
      aria-label={message}
    >
      {message && (
        <div className="flex items-center justify-center gap-2.5 text-xs font-bold text-zinc-600 dark:text-zinc-300 pb-2">
          <div className="w-4 h-4 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
          <span>{message}</span>
        </div>
      )}

      {type === 'profile' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {[...Array(5)].map((_, i) => (
            <div
              key={i}
              className="liquid-glass liquid-shimmer p-5 rounded-2xl h-24 flex items-center gap-3.5"
            >
              <div className="w-11 h-11 rounded-xl bg-zinc-200/80 dark:bg-white/10 shrink-0" />
              <div className="space-y-2 flex-1">
                <div className="w-16 h-3 bg-zinc-200/80 dark:bg-white/10 rounded" />
                <div className="w-12 h-5 bg-zinc-300/80 dark:bg-white/15 rounded" />
              </div>
            </div>
          ))}
        </div>
      )}

      {type === 'card' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(count)].map((_, i) => (
            <div
              key={i}
              className="liquid-glass liquid-shimmer rounded-3xl p-6 h-64 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-6 bg-zinc-200/80 dark:bg-white/10 rounded-xl" />
                  <div className="w-20 h-6 bg-zinc-200/80 dark:bg-white/10 rounded-full" />
                </div>
                <div className="space-y-2">
                  <div className="w-3/4 h-5 bg-zinc-300/80 dark:bg-white/15 rounded" />
                  <div className="w-1/2 h-4 bg-zinc-200/80 dark:bg-white/10 rounded" />
                </div>
                <div className="w-full h-2 bg-zinc-200/80 dark:bg-white/10 rounded-full" />
              </div>
              <div className="w-full h-10 bg-zinc-200/80 dark:bg-white/10 rounded-xl" />
            </div>
          ))}
        </div>
      )}

      {type === 'question' && (
        <div className="liquid-glass-elevated liquid-shimmer rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-zinc-200 dark:border-white/10">
            <div className="w-36 h-6 bg-zinc-200/80 dark:bg-white/10 rounded-xl" />
            <div className="w-28 h-8 bg-zinc-200/80 dark:bg-white/10 rounded-xl" />
          </div>
          <div className="space-y-3">
            <div className="w-full h-6 bg-zinc-300/80 dark:bg-white/15 rounded-lg" />
            <div className="w-5/6 h-6 bg-zinc-200/80 dark:bg-white/10 rounded-lg" />
            <div className="w-2/3 h-5 bg-zinc-200/70 dark:bg-white/[0.08] rounded-lg" />
          </div>
          <div className="space-y-3 pt-4">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="w-full h-14 bg-white/60 dark:bg-white/[0.04] rounded-2xl border border-zinc-200/80 dark:border-white/10"
              />
            ))}
          </div>
        </div>
      )}

      {type === 'chart' && (
        <div className="liquid-glass liquid-shimmer rounded-3xl p-6 h-72 flex flex-col justify-between">
          <div className="flex justify-between items-center">
            <div className="w-40 h-5 bg-zinc-300/80 dark:bg-white/15 rounded" />
            <div className="w-24 h-5 bg-zinc-200/80 dark:bg-white/10 rounded" />
          </div>
          <div className="flex items-end justify-between gap-3 h-40 pt-4">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className="w-full bg-zinc-200/80 dark:bg-white/10 rounded-t-xl"
                style={{ height: `${(i % 3) * 25 + 40}%` }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}