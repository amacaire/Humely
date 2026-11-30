"use client";

import { ArrowRight, CheckCircle2, ShieldAlert } from 'lucide-react';
import { CARD, SectionHeading, TONE } from '../campaign-report/parts';
import { factText } from '../campaign-report/wording';
import { useT } from '../../lib/i18n';
import type { TakeAways } from '../../lib/simulation-results';

/**
 * « Ce qu'il faut retenir »: at most three points of vigilance, then what works. Each point is a finding of the rules engine — the same the PDF states —
 * so it rests on a figure of this page; nothing is added to fill the space. An empty column says why it is empty.
 */
export function TakeAwaysSection({ takeAways, hasActions, insufficient }: { takeAways: TakeAways; hasActions: boolean; insufficient: boolean }) {
  const t = useT();
  const { vigilance, strengths, facts } = takeAways;
  const positives = facts.length + strengths.length;
  return (
    <section id="retenir" aria-labelledby="retenir-title" className="scroll-mt-24">
      <SectionHeading id="retenir-title" title={t('Ce qu’il faut retenir')} description={t('Les points de vigilance les plus importants de la période, puis ce qui fonctionne. Chacun s’appuie sur un chiffre de cette page.')} />
      <div className={`${CARD} grid md:grid-cols-2`}>
        <div className="p-6">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-50"><ShieldAlert size={16} aria-hidden className={TONE.watch.text} />{t('À surveiller')}</h3>
          {vigilance.length === 0 ? (
            <p className="mt-4 text-sm leading-6 text-slate-600 dark:text-slate-400">{insufficient ? t('Échantillon trop réduit pour dégager un point de vigilance.') : t('Aucun point de vigilance ne ressort de cette période au regard des repères.')}</p>
          ) : (
            <ol className="mt-4 space-y-4">
              {vigilance.map((f, i) => (
                <li key={f.id} className="flex items-start gap-3">
                  <span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-50 text-xs font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">{i + 1}</span>
                  <p className="text-[15px] leading-6 text-slate-900 dark:text-slate-100">{f.short ?? f.text}</p>
                </li>
              ))}
            </ol>
          )}
          {vigilance.length > 0 && hasActions && (
            <a href="#recommandations" className="mt-5 inline-flex min-h-9 items-center gap-1.5 rounded text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300">{t('Voir les actions recommandées')}<ArrowRight size={14} aria-hidden /></a>
          )}
        </div>
        <div className="border-t border-slate-100 p-6 md:border-l md:border-t-0 dark:border-slate-800">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-50"><CheckCircle2 size={16} aria-hidden className={TONE.good.text} />{t('Ce qui fonctionne')}</h3>
          {positives === 0 ? (
            <p className="mt-4 text-sm leading-6 text-slate-600 dark:text-slate-400">{insufficient ? t('Échantillon trop réduit pour dégager un point positif.') : t('Aucun point positif ne ressort de cette période au regard des repères de vigilance.')}</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {facts.map((f) => { const w = factText(t, f); return <li key={f.id} className="text-[15px] leading-6 text-slate-900 dark:text-slate-100">{w.main}{w.note && <span className="block text-sm text-slate-500 dark:text-slate-400">{w.note}</span>}</li>; })}
              {strengths.map((f) => <li key={f.id} className="text-[15px] leading-6 text-slate-900 dark:text-slate-100">{f.short ?? f.text}</li>)}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
