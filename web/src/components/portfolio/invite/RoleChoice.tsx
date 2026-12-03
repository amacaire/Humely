"use client";

import { useId } from 'react';
import { ROLE_CHOICES, type InviteRole } from '../../../lib/invite-form';

/**
 * The access level: three plain choices side by side, and what the chosen one allows in a line right under them (the description follows the choice, so nothing is read that does
 * not apply). Chosen directly, no extra screen. The selected one is marked by its border and its filled radio, not by colour alone. Two of them are not available everywhere: each
 * client decides for itself, and the check says so before anything is sent.
 */
export function RoleChoice({ value, onChange }: { value: InviteRole; onChange: (next: InviteRole) => void }) {
  const name = useId();
  const current = ROLE_CHOICES.find((r) => r.value === value)!;
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-slate-950 dark:text-slate-100">Niveau d’accès</legend>
      <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Le même pour toutes les personnes, sur tous les clients choisis.</p>
      <div className="mt-2 grid grid-cols-1 gap-2 min-[480px]:grid-cols-3">
        {ROLE_CHOICES.map((r) => {
          const on = r.value === value;
          return (
            <label key={r.value} className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-500 motion-reduce:transition-none ${on ? 'border-violet-500 bg-violet-50/60 font-semibold text-slate-950 dark:border-violet-400 dark:bg-violet-500/10 dark:text-slate-100' : 'border-slate-200 font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800/50'}`}>
              <input type="radio" name={name} value={r.value} checked={on} onChange={() => onChange(r.value)} aria-describedby={`${name}-line`} className="h-4 w-4 shrink-0 accent-violet-600 outline-none" />
              {r.label}
            </label>
          );
        })}
      </div>
      <p id={`${name}-line`} aria-live="polite" className="mt-2 text-[13px] leading-5 text-slate-700 dark:text-slate-300">
        {current.line}
        {current.restricted && <span className="mt-1 block text-xs text-slate-600 dark:text-slate-400">Réservé à ceux qui gèrent les rôles du client (« Gérer les rôles ») : l’invitation sera refusée chez les clients où vous n’avez pas ce droit, et la vérification vous le dira.</span>}
      </p>
    </fieldset>
  );
}
