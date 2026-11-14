"use client";

import { Info } from 'lucide-react';
import { DEFAULT_ENGAGEMENT_LABEL, type EngagementItem } from '../../lib/course-content';
import { fieldClass, hintClass, labelClass } from './field-styles';

/** A written commitment the learner confirms with a box. What is kept is a trace — who confirmed it, when, on which version of the course — never a signature. */
export function EngagementEditor({ item, onChange }: { item: EngagementItem; onChange: (item: EngagementItem) => void }) {
  return (
    <div className="space-y-6 p-6 sm:p-8">
      <p className="flex items-start gap-2 rounded-xl bg-blue-50 px-4 py-3 text-xs leading-5 text-blue-900 dark:bg-blue-500/10 dark:text-blue-200">
        <Info size={14} aria-hidden className="mt-0.5 shrink-0" />
        L’apprenant doit cocher la case pour continuer. Humely conserve qui l’a confirmé, quand, et sur quelle version de la formation : c’est une trace de prise de connaissance, pas une signature juridique.
      </p>
      <div>
        <label htmlFor="eng-title" className={labelClass}>Titre</label>
        <input id="eng-title" value={item.title} onChange={(e) => onChange({ ...item, title: e.target.value })} maxLength={200} placeholder="Ex. Charte d’utilisation des outils informatiques" className={`mt-1.5 ${fieldClass}`} />
      </div>
      <div>
        <label htmlFor="eng-statement" className={labelClass}>Texte de l’engagement</label>
        <textarea id="eng-statement" value={item.statement} onChange={(e) => onChange({ ...item, statement: e.target.value })} maxLength={2000} rows={8} placeholder="Ce que l’apprenant lit avant de confirmer. Les retours à la ligne sont conservés." className={`mt-1.5 ${fieldClass}`} />
        <p className={hintClass}>Obligatoire pour publier. Si vous modifiez ce texte, la trace conservée pour les personnes qui l’ont déjà confirmé reste celle du texte qu’elles ont lu.</p>
      </div>
      <div>
        <label htmlFor="eng-label" className={labelClass}>Phrase à côté de la case</label>
        <input id="eng-label" value={item.checkboxLabel} onChange={(e) => onChange({ ...item, checkboxLabel: e.target.value })} maxLength={200} placeholder={DEFAULT_ENGAGEMENT_LABEL} className={`mt-1.5 ${fieldClass}`} />
        <p className={hintClass}>Facultatif. Sans phrase, la case affiche « {DEFAULT_ENGAGEMENT_LABEL} ».</p>
      </div>
    </div>
  );
}
