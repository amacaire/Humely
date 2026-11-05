"use client";

import { ShieldCheck } from 'lucide-react';
import type { PasswordSimulatorItem } from '../../lib/course-content';
import { fieldClass, hintClass, labelClass } from './field-styles';

/**
 * The texts around the password simulator. The calculation itself (scenarios, speeds, advice) is part of the product, not of the course, so that
 * every course shows the same honest figures: an author only frames it with a title, a short introduction and a closing message.
 */
export function PasswordSimulatorEditor({ item, onChange }: { item: PasswordSimulatorItem; onChange: (item: PasswordSimulatorItem) => void }) {
  return (
    <div className="space-y-6 p-6 sm:p-8">
      <p className="flex items-start gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-xs leading-5 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">
        <ShieldCheck size={14} aria-hidden className="mt-0.5 shrink-0" />
        Le mot de passe saisi par l’apprenant est analysé uniquement dans son navigateur : il n’est ni transmis, ni enregistré, ni conservé dans le suivi de la formation.
      </p>
      <div>
        <label htmlFor="sim-title" className={labelClass}>Titre</label>
        <input id="sim-title" value={item.title} onChange={(e) => onChange({ ...item, title: e.target.value })} maxLength={200} placeholder="Ex. Testez la solidité d’un mot de passe" className={`mt-1.5 ${fieldClass}`} />
      </div>
      <div>
        <label htmlFor="sim-intro" className={labelClass}>Introduction</label>
        <textarea id="sim-intro" value={item.intro} onChange={(e) => onChange({ ...item, intro: e.target.value })} maxLength={2000} rows={3} placeholder="Une ou deux phrases pour inviter l’apprenant à essayer." className={`mt-1.5 ${fieldClass}`} />
      </div>
      <div>
        <label htmlFor="sim-debrief" className={labelClass}>Message de conclusion</label>
        <textarea id="sim-debrief" value={item.debrief} onChange={(e) => onChange({ ...item, debrief: e.target.value })} maxLength={2000} rows={3} placeholder="Ce que l’apprenant doit retenir après avoir essayé (facultatif)." className={`mt-1.5 ${fieldClass}`} />
        <p className={hintClass}>Affiché sous le simulateur.</p>
      </div>
    </div>
  );
}
