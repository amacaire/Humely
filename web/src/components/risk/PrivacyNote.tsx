"use client";

import { Lock } from 'lucide-react';

/** What the confidentiality actually does on this page — said once, in plain words, with the organisation's own threshold. */
export function PrivacyNote({ minGroupSize = 5, individual = false }: { minGroupSize?: number; individual?: boolean }) {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-4 py-3 text-[11px] leading-5 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
      <Lock size={13} className="mt-0.5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden />
      {individual
        ? 'Ces évaluations reposent sur des simulations et des formations de l’organisation : elles décrivent des comportements observés pour accompagner la personne, pas un jugement sur elle, et ne justifient pas à elles seules une décision à son égard. Leur consultation est réservée aux personnes habilitées et enregistrée dans le journal d’audit.'
        : `Chiffres agrégés. Aucune valeur n’est affichée pour moins de ${minGroupSize} personnes mesurées, ni pour un groupe qu’on pourrait reconstituer par différence avec d’autres chiffres. Les évaluations individuelles sont réservées aux personnes habilitées, consultées sous journal d’audit, et servent à accompagner.`}
    </p>
  );
}
