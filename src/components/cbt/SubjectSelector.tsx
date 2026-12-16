import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  CheckSquare,
  Square,
  Layers,
  Search,
} from 'lucide-react';
import { CBTSubjectConfig, CBTSubjectId, ClassLevelId } from '../../types';

interface SubjectSelectorProps {
  classLevel: ClassLevelId;
  subjects: CBTSubjectConfig[];
  selectedSubjects: CBTSubjectId[];
  onToggleSubject: (subjectId: CBTSubjectId) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
}

export default function SubjectSelector({
  classLevel,
  subjects,
  selectedSubjects,
  onToggleSubject,
  onSelectAll,
  onClearAll,
}: SubjectSelectorProps) {
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const categories = useMemo(() => {
    const unique = Array.from(new Set(subjects.map((s) => s.category)));
    return ['ALL', ...unique];
  }, [subjects]);

  const filteredSubjects = useMemo(() => {
    return subjects.filter((sub) => {
      const matchesCategory =
        activeCategory === 'ALL' || sub.category === activeCategory;
      const matchesSearch =
        searchQuery.trim() === '' ||
        sub.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        sub.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        sub.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [subjects, activeCategory, searchQuery]);

  return (
    <section className="liquid-glass rounded-3xl p-4 sm:p-7 space-y-5 min-w-0 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-white/10">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            Step 2 • {classLevel} Subject Combination ({subjects.length} Available)
          </span>
          <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white mt-0.5">
            Select {classLevel} Examination Subject(s)
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Dynamically loaded from the official {classLevel} unified curriculum scheme.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={onSelectAll}
            className="liquid-btn-ghost px-3 py-1.5 rounded-xl text-xs font-bold"
          >
            Select All ({subjects.length})
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="px-3 py-1.5 rounded-xl text-xs font-bold text-zinc-600 dark:text-zinc-400 bg-zinc-100 dark:bg-white/[0.04] hover:bg-zinc-200 dark:hover:bg-white/[0.1] hover:text-zinc-950 dark:hover:text-white border border-zinc-200 dark:border-white/10 transition-colors"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Search & Department Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 min-w-0 w-full">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar min-w-0 w-full max-w-full">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 transition-all border ${
                activeCategory === cat
                  ? 'bg-emerald-50 dark:bg-emerald-500/[0.16] text-emerald-800 dark:text-emerald-300 border-emerald-500/50'
                  : 'bg-zinc-50 dark:bg-white/[0.04] text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-white/10 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
              }`}
            >
              {cat === 'ALL' ? `All (${subjects.length})` : cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${classLevel} subjects...`}
            className="liquid-input w-full pl-9 pr-3.5 py-2 rounded-xl text-xs font-semibold"
          />
        </div>
      </div>

      {/* Dynamic Subject Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5 md:max-h-[520px] md:overflow-y-auto md:pr-1 min-w-0 w-full">
        {filteredSubjects.map((sub) => {
          const isSelected = selectedSubjects.includes(sub.id);
          return (
            <button
              key={`${sub.classLevel}-${sub.id}`}
              type="button"
              onClick={() => onToggleSubject(sub.id)}
              aria-pressed={isSelected}
              className={`min-w-0 w-full p-3.5 sm:p-4 rounded-2xl border text-left transition-all active:scale-[0.98] flex flex-col justify-between space-y-3 ${
                isSelected
                  ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-500/[0.14] shadow-glow-emerald'
                  : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] hover:border-zinc-400 dark:hover:border-white/25 hover:bg-zinc-100/70 dark:hover:bg-white/[0.07]'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-[11px] font-mono font-extrabold border ${
                        isSelected
                          ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] border-emerald-500'
                          : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-700 dark:text-zinc-200 border-zinc-300 dark:border-white/15'
                      }`}
                    >
                      {sub.code}
                    </span>
                    <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                      <Layers className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      {sub.category}
                    </span>
                  </div>

                  {isSelected ? (
                    <CheckSquare className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Square className="w-5 h-5 text-zinc-400 dark:text-zinc-500 shrink-0" />
                  )}
                </div>

                <h3 className="text-base font-extrabold text-zinc-950 dark:text-white">
                  {sub.id}
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                  {sub.description}
                </p>
              </div>

              <div className="pt-2.5 border-t border-zinc-200 dark:border-white/10 flex items-center justify-between text-[11px] font-bold text-zinc-500 dark:text-zinc-400 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <BookOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  {sub.topicCount} Topics • {sub.availableQuestions} Questions
                </span>
                <span className={isSelected ? 'text-emerald-700 dark:text-emerald-400' : 'text-zinc-500 dark:text-zinc-500'}>
                  {isSelected ? 'Included' : 'Select'}
                </span>
              </div>
            </button>
          );
        })}

        {filteredSubjects.length === 0 && (
          <div className="sm:col-span-2 p-8 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-center text-xs font-bold text-zinc-500 dark:text-zinc-400">
            No {classLevel} subjects match "{searchQuery}".
          </div>
        )}
      </div>
    </section>
  );
}