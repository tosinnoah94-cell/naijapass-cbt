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
    <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
            Step 2 • {classLevel} Subject Combination ({subjects.length} Available)
          </span>
          <h2 className="text-xl font-extrabold text-brand-navy mt-0.5">
            Select {classLevel} Examination Subject(s)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Dynamically loaded from the official {classLevel} unified curriculum scheme.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={onSelectAll}
            className="px-3 py-1.5 rounded-xl text-xs font-bold text-brand-navy bg-brand-bg hover:bg-slate-200/70 transition-colors"
          >
            Select All ({subjects.length})
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Search & Department Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 transition-colors ${
                activeCategory === cat
                  ? 'bg-brand-navy text-white'
                  : 'bg-brand-bg text-slate-600 hover:text-brand-navy'
              }`}
            >
              {cat === 'ALL' ? `All (${subjects.length})` : cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${classLevel} subjects...`}
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-brand-bg border border-slate-200 text-xs font-semibold text-brand-navy focus:outline-none focus:border-brand-navy"
          />
        </div>
      </div>

      {/* Dynamic Subject Grid */}
      <div className="grid sm:grid-cols-2 gap-3.5 max-h-[520px] overflow-y-auto pr-1">
        {filteredSubjects.map((sub) => {
          const isSelected = selectedSubjects.includes(sub.id);
          return (
            <button
              key={`${sub.classLevel}-${sub.id}`}
              type="button"
              onClick={() => onToggleSubject(sub.id)}
              aria-pressed={isSelected}
              className={`p-4 rounded-2xl border-2 text-left transition-all flex flex-col justify-between space-y-3 ${
                isSelected
                  ? 'border-brand-green bg-brand-green/5 shadow-2xs'
                  : 'border-slate-200 bg-brand-bg/30 hover:border-brand-navy/40'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold ${
                        isSelected
                          ? 'bg-brand-green text-white'
                          : 'bg-brand-navy text-white'
                      }`}
                    >
                      {sub.code}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                      <Layers className="w-3 h-3 text-brand-green" />
                      {sub.category}
                    </span>
                  </div>

                  {isSelected ? (
                    <CheckSquare className="w-5 h-5 text-brand-green shrink-0" />
                  ) : (
                    <Square className="w-5 h-5 text-slate-400 shrink-0" />
                  )}
                </div>

                <h3 className="text-base font-extrabold text-brand-navy">
                  {sub.id}
                </h3>
                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                  {sub.description}
                </p>
              </div>

              <div className="pt-2.5 border-t border-slate-200/70 flex items-center justify-between text-[11px] font-bold text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <BookOpen className="w-3.5 h-3.5 text-brand-navy" />
                  {sub.topicCount} Topics • {sub.availableQuestions} Questions
                </span>
                <span className={isSelected ? 'text-brand-green' : 'text-slate-400'}>
                  {isSelected ? 'Included' : 'Select'}
                </span>
              </div>
            </button>
          );
        })}

        {filteredSubjects.length === 0 && (
          <div className="sm:col-span-2 p-8 rounded-2xl bg-brand-bg text-center text-xs font-bold text-slate-500">
            No {classLevel} subjects match "{searchQuery}".
          </div>
        )}
      </div>
    </section>
  );
}