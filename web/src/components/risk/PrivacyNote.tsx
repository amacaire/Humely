"use client";

import { Lock } from 'lucide-react';

export function PrivacyNote() {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-slate-50 dark:bg-slate-800 px-4 py-3 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
      <Lock size={13} className="mt-0.5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden />
      Les scores de risque reposent sur les comportements de sensibilisation observés dans les simulations et formations autorisées de l’organisation. Ils estiment un risque observé, pas un jugement sur une personne, et ne sont jamais utilisés pour des décisions automatisées.
    </p>
  );
}
