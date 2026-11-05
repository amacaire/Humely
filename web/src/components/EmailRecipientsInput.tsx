"use client";

import { X } from 'lucide-react';
import { useState } from 'react';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Recipients as chips: type an address, Entrée/virgule/Tab adds it, a validated shape only — matches what the server
 * itself accepts (common/email-list.ts on the API side), so nothing typed here can silently be dropped on save. Shared
 * between the organization-wide report schedule (ReportScheduleModal) and a campaign's own report recipients (the
 * creation wizard) — one input, one validation rule, used wherever "who gets this report by e-mail" is configured. */
export function EmailRecipientsInput({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const [draft, setDraft] = useState('');

  const commit = () => {
    const email = draft.trim().toLowerCase();
    setDraft('');
    if (!email) return;
    if (!EMAIL_RE.test(email)) return;
    if (!value.includes(email)) onChange([...value, email]);
  };

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2">
      <div className="flex flex-wrap gap-1.5">
        {value.map((email) => (
          <span key={email} className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 py-1 pl-2.5 pr-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            {email}
            <button type="button" onClick={() => onChange(value.filter((e) => e !== email))} aria-label={`Retirer ${email}`} className="rounded-full p-0.5 text-slate-400 dark:text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-300"><X size={11} /></button>
          </span>
        ))}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',' || e.key === 'Tab') { if (draft.trim()) { e.preventDefault(); commit(); } } }}
          onBlur={commit}
          placeholder={value.length === 0 ? 'adresse@exemple.com' : 'Ajouter…'}
          className="min-w-[160px] flex-1 border-none px-1 py-1 text-sm outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
        />
      </div>
    </div>
  );
}
