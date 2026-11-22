"use client";

import { CheckCircle2 } from 'lucide-react';
import { CARD, SectionHeading, TONE } from '../campaign-report/parts';
import { splitAction } from '../campaign-report/wording';
import { withPercent } from '../../lib/format-locale';
import { wholePercent } from '../campaign-report/report-model';
import { useT, type TFunction } from '../../lib/i18n';
import type { Lesson, SharedAnalysis } from './shared-model';

const MAX_ACTIONS = 3;

function Item({ tone, children, note }: { tone: (typeof TONE)[keyof typeof TONE]; children: React.ReactNode; note?: string }) {
  const Icon = tone.icon;
  return (
    <li className="flex items-start gap-3">
      <Icon size={17} aria-hidden className={`mt-1 shrink-0 ${tone.text}`} />
      <span className="min-w-0">
        <span className="text-[15px] leading-7 text-slate-800">{children}</span>
        {note && <span className="block text-sm leading-6 text-slate-500">{note}</span>}
      </span>
    </li>
  );
}

/** One lesson, in a sentence a stakeholder can repeat. It interprets; the figures are already above. */
function wording(t: TFunction, lesson: Lesson): { text: string; note?: string } {
  switch (lesson.id) {
    case 'reports-good': {
      const base = lesson.before !== null && lesson.before > 0
        ? t('Le signalement est un réflexe présent : {count, plural, one {# collaborateur a signalé le message} other {# collaborateurs ont signalé le message}}, dont {before} avant même d’avoir cliqué.', { count: lesson.count, before: lesson.before })
        : t('Le signalement est un réflexe présent : {count, plural, one {# collaborateur a signalé le message} other {# collaborateurs ont signalé le message}}.', { count: lesson.count });
      return { text: base, note: lesson.late > 0 ? t('{count, plural, one {# signalement est intervenu après un clic ou une saisie : le message a bien été signalé, mais après l’erreur.} other {# signalements sont intervenus après un clic ou une saisie : les messages ont bien été signalés, mais après l’erreur.}}', { count: lesson.late }) : undefined };
    }
    case 'clicks-none': return { text: t('Aucun collaborateur n’a cliqué sur le lien du faux message.') };
    case 'clicks-low': return { text: t('Le lien du faux message a suscité peu de clics.') };
    case 'no-error': {
      const f = lesson.fact;
      if (f.id !== 'no-error') return { text: '' };
      return { text: t('{count} collaborateurs sur {total} ({percent}) n’ont ni cliqué ni saisi d’identifiants.', { count: f.count, total: f.total, percent: withPercent(wholePercent(f.count / f.total)) }), note: t('Ne pas avoir cliqué ne prouve pas que le message a été reconnu comme suspect.') };
    }
    case 'credentials-none': return { text: t('Aucune saisie d’identifiants n’a été enregistrée.') };
    case 'credentials-some': return { text: t('{count, plural, one {# collaborateur est allé jusqu’à saisir des identifiants sur la page de simulation} other {# collaborateurs sont allés jusqu’à saisir des identifiants sur la page de simulation}} : c’est le comportement le plus sensible d’une simulation.', { count: lesson.count }) };
    case 'clicks-many': return { text: t('Le lien du faux message a suscité de nombreux clics : une part importante des collaborateurs reste sensible à ce type de message.') };
    case 'reports-low': return { text: t('Le signalement reste un réflexe à renforcer : peu de collaborateurs ont signalé le message.') };
    case 'reports-none': return { text: t('Aucun collaborateur n’a signalé le message : le réflexe de signalement reste à installer.') };
  }
}

/**
 * What this campaign teaches, and what could follow. Two short lists — what works, what needs attention — written as interpretations of the figures (never the figures again),
 * then the improvement leads: the rules engine's recommendations, each shown only because a figure of this report triggers it — the gesture and its reason, not the client's own follow-up.
 */
export function SharedLessons({ analysis, positives, vigilance }: { analysis: SharedAnalysis; positives: Lesson[]; vigilance: Lesson[] }) {
  const t = useT();
  const insufficient = analysis.reliability === 'insufficient';
  const actions = analysis.actions.slice(0, MAX_ACTIONS);

  return (
    <section id="enseignements" aria-labelledby="enseignements-titre" className="scroll-mt-24">
      <SectionHeading id="enseignements-titre" title={t('Ce qu’il faut retenir')} description={t('Ce que cette campagne a montré, puis ce qu’il serait utile de faire.')} />

      {positives.length === 0 && vigilance.length === 0 ? (
        <div className={`${CARD} p-6 sm:p-8`}>
          <p className="text-[15px] leading-7 text-slate-600">{insufficient ? t('Un échantillon aussi réduit ne permet pas de dégager d’enseignements.') : t('Aucun point positif ni point de vigilance ne ressort de cette campagne.')}</p>
        </div>
      ) : (
      <div className={`${CARD} grid md:grid-cols-2 print:break-inside-avoid`}>
        <div className="p-6 sm:p-8">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-950"><CheckCircle2 size={18} aria-hidden className={TONE.good.text} />{t('Ce qui fonctionne')}</h3>
          {positives.length === 0 ? (
            <p className="mt-4 text-sm leading-6 text-slate-500">{insufficient ? t('Échantillon trop réduit pour dégager un point positif.') : t('Aucun point positif ne ressort de cette campagne au regard des repères de vigilance.')}</p>
          ) : (
            <ul className="mt-5 space-y-4">{positives.map((l) => { const w = wording(t, l); return <Item key={l.id} tone={TONE.good} note={w.note}>{w.text}</Item>; })}</ul>
          )}
        </div>
        <div className="border-t border-slate-100 p-6 sm:p-8 md:border-l md:border-t-0">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-950"><TONE.watch.icon size={18} aria-hidden className={TONE.watch.text} />{t('Ce qui demande de l’attention')}</h3>
          {vigilance.length === 0 ? (
            <p className="mt-4 text-sm leading-6 text-slate-500">{insufficient ? t('Aucun constat n’est tiré d’un échantillon aussi réduit.') : t('Aucun indicateur ne dépasse les repères de vigilance.')}</p>
          ) : (
            <ul className="mt-5 space-y-4">{vigilance.map((l) => <Item key={l.id} tone={l.id === 'credentials-some' ? TONE.alert : TONE.watch}>{wording(t, l).text}</Item>)}</ul>
          )}
        </div>
      </div>
      )}

      {actions.length > 0 && (
        <div className={`${CARD} mt-4 p-6 sm:p-8 print:break-inside-avoid`}>
          <h3 className="text-base font-semibold text-slate-950">{t('Pistes d’amélioration')}</h3>
          <p className="mt-1 text-sm leading-6 text-slate-500">{t('Des actions de sensibilisation qui découlent directement de ces résultats.')}</p>
          <ol className="mt-5 divide-y divide-slate-100">
            {actions.map((a, i) => (
              <li key={a.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-950 text-sm font-semibold text-white">{i + 1}</span>
                <div className="min-w-0">
                  <p className="text-base font-semibold leading-7 text-slate-950"><span className="sr-only">{t('Piste {number} : ', { number: i + 1 })}</span>{splitAction(a.action).headline}</p>
                  <p className="mt-0.5 text-sm leading-6 text-slate-500">{t('Pourquoi : {figure}', { figure: a.figure })}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-xs leading-5 text-slate-500">{t('Les effets attendus ne sont pas garantis et les échéances sont des suggestions.')}</p>
        </div>
      )}
    </section>
  );
}
