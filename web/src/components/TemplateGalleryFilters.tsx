"use client";

import { ArrowDownAZ, Calendar, Flame, Search } from 'lucide-react';
import { languageFlag, languageLabel } from '../lib/template-languages';

export type SortKey = 'name' | 'newest' | 'modified' | 'oldest' | 'popular';

const SORT_OPTIONS: { key: SortKey; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { key: 'newest', label: 'Plus récent', icon: Calendar },
  { key: 'modified', label: 'Modifié récemment', icon: Calendar },
  { key: 'oldest', label: 'Plus ancien', icon: Calendar },
  { key: 'name', label: 'Nom (A→Z)', icon: ArrowDownAZ },
  { key: 'popular', label: 'Plus utilisé', icon: Flame },
];

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
        active ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
      }`}
    >
      {children}
    </button>
  );
}

export function TemplateGalleryFilters({
  search,
  onSearchChange,
  categories,
  category,
  onCategoryChange,
  languages,
  language,
  onLanguageChange,
  sort,
  onSortChange,
}: {
  search: string;
  onSearchChange: (v: string) => void;
  categories: string[];
  category: string;
  onCategoryChange: (v: string) => void;
  languages: string[];
  language: string;
  onLanguageChange: (v: string) => void;
  sort: SortKey;
  onSortChange: (v: SortKey) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[200px] flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => onSearchChange(e.target.value)} placeholder="Rechercher un template…" className="h-10 w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-9 pr-3 text-sm" />
        </div>
        <select value={sort} onChange={(e) => onSortChange(e.target.value as SortKey)} className="h-10 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm">
          {SORT_OPTIONS.map((opt) => <option key={opt.key} value={opt.key}>{opt.label}</option>)}
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Chip active={category === 'Toutes'} onClick={() => onCategoryChange('Toutes')}>Toutes catégories</Chip>
        {categories.map((c) => (
          <Chip key={c} active={category === c} onClick={() => onCategoryChange(c)}>{c}</Chip>
        ))}
      </div>

      {languages.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip active={language === 'Toutes'} onClick={() => onLanguageChange('Toutes')}>Toutes langues</Chip>
          {languages.map((code) => (
            <Chip key={code} active={language === code} onClick={() => onLanguageChange(code)}>
              {languageFlag(code)} {languageLabel(code)}
            </Chip>
          ))}
        </div>
      )}
    </div>
  );
}
