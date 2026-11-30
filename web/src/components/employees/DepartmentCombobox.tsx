'use client';

import { useId, useMemo, useRef, useState } from 'react';
import { Building2, Check, ChevronDown, X } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { inputClass } from '../ui/FormField';
import { matchDepartment, searchByName, type KnownDepartment } from '../../lib/employee-add';

/**
 * The department: typed or picked. The list is the departments that really exist (people are in them, or an automatic group follows them), with how many
 * people are in each; typing narrows it, and a department that is not in it is allowed (it becomes theirs: the API stores any department). A sentence under
 * the field says what the typed value does, in the app's own words: joins the automatic group, is known, or is new. The list opens inline, below the
 * field, so no scrolling container can clip it and a phone's keyboard never hides it. ARIA combobox: arrows, Enter, Escape (which closes the list, not the form).
 */
export function DepartmentCombobox({ id, value, onChange, known, loading }: { id: string; value: string; onChange: (value: string) => void; known: KnownDepartment[]; loading?: boolean }) {
  const t = useT();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const options = useMemo(() => searchByName(known.map((department) => ({ ...department })), value), [known, value]);
  const match = matchDepartment(value, known);
  const exact = options.length === 1 && match.kind !== 'new' && match.kind !== 'empty' && options[0].name === value;
  const listed = open && options.length > 0 && !exact;

  const pick = (department: KnownDepartment) => { onChange(department.name); setOpen(false); setCursor(-1); };

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      if (listed) { event.stopPropagation(); event.nativeEvent.stopImmediatePropagation(); setOpen(false); setCursor(-1); }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (options.length === 0) return;
      event.preventDefault();
      if (!open) { setOpen(true); setCursor(event.key === 'ArrowDown' ? 0 : options.length - 1); return; }
      setCursor((current) => (event.key === 'ArrowDown' ? (current + 1) % options.length : (current - 1 + options.length) % options.length));
      return;
    }
    if (event.key === 'Enter' && listed && cursor >= 0) { event.preventDefault(); pick(options[cursor]); }
  }

  const sentence = (() => {
    if (match.kind === 'with-group') return { tone: 'ok' as const, text: t('Elle rejoindra le groupe automatique « {group} ».', { group: match.group }) };
    if (match.kind === 'existing') return { tone: 'quiet' as const, text: t('Département connu. Aucun groupe automatique ne le suit : la personne y est simplement rattachée.') };
    if (match.kind === 'new') return { tone: 'quiet' as const, text: known.length === 0 ? t('Premier département de votre organisation : aucun groupe automatique ne le suit pour l’instant.') : t('Nouveau département : aucun groupe automatique ne le suit pour l’instant.') };
    return { tone: 'quiet' as const, text: known.length === 0 && !loading ? t('Aucun département n’existe encore : celui que vous saisirez sera le premier.') : t('La personne rejoint le groupe automatique de ce département, s’il existe.') };
  })();

  return (
    <div ref={rootRef} onBlur={(event) => { if (!rootRef.current?.contains(event.relatedTarget as Node)) { setOpen(false); setCursor(-1); if (match.kind !== 'empty' && match.canonical !== value) onChange(match.canonical); } }}>
      <div className="relative">
        <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500"><Building2 size={15} /></span>
        <input
          id={id}
          role="combobox"
          aria-expanded={listed}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={listed && cursor >= 0 ? `${listId}-${cursor}` : undefined}
          aria-describedby={`${id}-hint`}
          value={value}
          maxLength={255}
          autoComplete="off"
          placeholder={known.length > 0 ? t('Choisir ou saisir un département') : t('Ex. Finance')}
          onChange={(event) => { onChange(event.target.value); setOpen(true); setCursor(-1); }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className={`${inputClass({ icon: true })} ${value ? 'pr-16' : 'pr-9'}`}
        />
        <div className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center">
          {value && <button type="button" aria-label={t('Effacer le département')} onClick={() => { onChange(''); setOpen(false); document.getElementById(id)?.focus(); }} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 outline-none hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:hover:bg-slate-800"><X size={14} aria-hidden /></button>}
          {known.length > 0 && <button type="button" tabIndex={-1} aria-label={listed ? t('Masquer la liste des départements') : t('Afficher la liste des départements')} onClick={() => { setOpen((current) => !current); document.getElementById(id)?.focus(); }} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><ChevronDown size={15} aria-hidden className={`transition-transform duration-150 motion-reduce:transition-none ${listed ? 'rotate-180' : ''}`} /></button>}
        </div>
      </div>

      {listed && (
        <ul id={listId} role="listbox" aria-label={t('Départements')} className="pt-fade mt-1.5 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
          {options.map((department, index) => (
            <li key={department.name} id={`${listId}-${index}`} role="option" aria-selected={departmentIsValue(department.name, value)} onMouseDown={(event) => event.preventDefault()} onClick={() => pick(department)} onMouseEnter={() => setCursor(index)} className={`flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-sm ${index === cursor ? 'bg-violet-50 dark:bg-violet-500/15' : ''}`}>
              <span className="flex min-w-0 items-center gap-2 text-slate-900 dark:text-slate-100">{departmentIsValue(department.name, value) ? <Check size={14} aria-hidden className="shrink-0 text-violet-600" /> : <span className="w-3.5 shrink-0" />}<span className="truncate">{department.name}</span></span>
              <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{department.count > 0 ? t('{count, plural, one {# personne} other {# personnes}}', { count: department.count }) : t('Groupe automatique')}</span>
            </li>
          ))}
        </ul>
      )}

      <p id={`${id}-hint`} aria-live="polite" className={`mt-1.5 flex items-start gap-1.5 text-xs leading-5 ${sentence.tone === 'ok' ? 'font-medium text-emerald-700 dark:text-emerald-300' : 'text-slate-500 dark:text-slate-400'}`}>
        {sentence.tone === 'ok' && <Check size={13} strokeWidth={3} aria-hidden className="mt-1 shrink-0" />}{sentence.text}
      </p>
    </div>
  );
}

const departmentIsValue = (name: string, value: string) => name.toLocaleLowerCase('fr-FR') === value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr-FR');
