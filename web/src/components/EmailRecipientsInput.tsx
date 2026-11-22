"use client";

import { X } from 'lucide-react';
import { useState } from 'react';
import { useT } from '../lib/i18n';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Recipients as chips: type an address, Entrée/virgule/Tab adds it, a validated shape only — matches what the server
 * itself accepts (common/email-list.ts on the API side), so nothing typed here can silently be dropped on save. Shared
 * between the organization-wide report schedule (ReportScheduleModal) and a campaign's own report recipients (the
 * creation wizard) — one input, one validation rule, used wherever "who gets this report by e-mail" is configured.
 * An address that is not valid, or one too many, is said right away: it used to vanish without a word. `inputId`,
 * `describedBy` and `invalid` tie the field to its label, help and error (see the wizard's Field). */
export function EmailRecipientsInput({ value, onChange, max, inputId, describedBy, invalid }: { value: string[]; onChange: (next: string[]) => void; max?: number; inputId?: string; describedBy?: string; invalid?: boolean }) {
  const t = useT();
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const commit = () => {
    const email = draft.trim().toLowerCase();
    if (!email) return;
    if (!EMAIL_RE.test(email)) { setProblem(t('« {email} » n’est pas une adresse e-mail valide : vérifiez-la, puis validez avec Entrée.', { email })); return; }
    if (value.includes(email)) { setDraft(''); setProblem(null); return; }
    if (max !== undefined && value.length >= max) { setProblem(t('Vous ne pouvez pas ajouter plus de {max} adresses.', { max })); return; }
    setDraft('');
    setProblem(null);
    onChange([...value, email]);
  };

  return (
    <div>
      <div className={`rounded-xl border p-2 focus-within:ring-2 focus-within:ring-violet-400/30 ${invalid || problem ? 'border-rose-400' : 'border-slate-200 focus-within:border-violet-400 dark:border-slate-800'}`}>
        <div className="flex flex-wrap gap-1.5">
          {value.map((email) => (
            <span key={email} className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-sm font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {email}
              <button type="button" onClick={() => onChange(value.filter((e) => e !== email))} aria-label={t('Retirer {email}', { email })} className="flex h-6 w-6 items-center justify-center rounded-full text-slate-400 outline-none hover:bg-slate-200 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-200"><X size={13} aria-hidden /></button>
            </span>
          ))}
          <input
            id={inputId}
            type="email"
            inputMode="email"
            autoComplete="off"
            aria-describedby={describedBy}
            aria-invalid={invalid || Boolean(problem) || undefined}
            value={draft}
            onChange={(e) => { setDraft(e.target.value); if (problem) setProblem(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',' || e.key === 'Tab') { if (draft.trim()) { e.preventDefault(); commit(); } } }}
            onBlur={commit}
            placeholder={value.length === 0 ? 'adresse@exemple.com' : t('Ajouter une adresse…')}
            className="min-h-9 min-w-[10rem] flex-1 border-none bg-transparent px-1.5 py-1 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>
      </div>
      {problem && <p role="alert" className="mt-2 text-sm font-medium leading-5 text-rose-700 dark:text-rose-300">{problem}</p>}
    </div>
  );
}
