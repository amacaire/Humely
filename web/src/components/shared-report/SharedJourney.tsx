"use client";

import { CARD, SectionHeading, useGrown } from '../campaign-report/parts';
import { buildProgression, wholePercent } from '../campaign-report/report-model';
import { withPercent } from '../../lib/format-locale';
import { useT } from '../../lib/i18n';
import type { SharedResults } from './shared-model';

/**
 * "Where do risky behaviours appear?" The message's journey, step by step, in collaborators: how many received it, opened it, clicked, reached the simulation page,
 * typed credentials. Reporting is not a step of this path (it can happen at any point), so it is said apart. Without a page to type on the last steps do not exist
 * — they are left out, not shown as zeros.
 */
export function SharedJourney({ results }: { results: SharedResults }) {
  const t = useT();
  const grown = useGrown();
  const hasPage = results.submissionMeasurable > 0;
  const steps = buildProgression(results.funnel, hasPage);
  const LABEL: Record<string, string> = { sent: t('Ont reçu le message'), opened: t('Ont ouvert le message (estimation)'), clicked: t('Ont cliqué sur le lien'), visited: t('Ont atteint la page de simulation'), submitted: t('Ont saisi des identifiants') };
  const { kpis } = results;

  return (
    <section id="parcours" aria-labelledby="parcours-titre" className="scroll-mt-24 print:break-inside-avoid">
      <SectionHeading id="parcours-titre" title={t('Le parcours du message')} description={t('De la réception du message à la saisie d’identifiants : combien de collaborateurs atteignent chaque étape.')} />
      <div className={`${CARD} p-6 sm:p-8`}>
        <ul className="space-y-5">
          {steps.map((s, i) => (
            <li key={s.key} className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[15rem_minmax(0,1fr)_10rem] sm:items-center">
              <p className="text-[15px] font-medium text-slate-800">{LABEL[s.key] ?? s.key}</p>
              <div className="h-3 rounded-full bg-slate-100" role="img" aria-label={t('{label} : {count} collaborateurs, {percent} des destinataires', { label: LABEL[s.key] ?? s.key, count: s.unique, percent: withPercent(wholePercent(s.share)) })}>
                <div className={`h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none ${s.estimated ? 'bg-slate-400' : i === 0 ? 'bg-slate-300' : 'bg-slate-800'}`} style={{ width: `${grown ? Math.min(100, s.share * 100) : 0}%`, minWidth: grown && s.unique > 0 ? 4 : 0 }} />
              </div>
              <p className="flex items-baseline justify-between gap-2 text-sm sm:justify-end">
                <span className="text-xl font-bold text-slate-950">{s.unique}</span>
                <span className="w-12 text-right text-slate-500">{withPercent(wholePercent(s.share))}</span>
              </p>
            </li>
          ))}
        </ul>
        <ul className="mt-6 list-disc space-y-1.5 border-t border-slate-100 pt-5 pl-5 text-sm leading-6 text-slate-500">
          <li>{t('Le signalement n’est pas une étape de ce parcours : {count, plural, one {# collaborateur a signalé le message} other {# collaborateurs ont signalé le message}} ({percent} des destinataires), avant ou après un clic.', { count: kpis.reportedUnique, percent: withPercent(wholePercent(kpis.reportRate)) })}</li>
          <li>{t('L’ouverture est une estimation : certaines messageries chargent les images sans que personne ne lise le message, d’autres bloquent le suivi.')}</li>
          {!hasPage && <li>{t('Cette campagne n’avait pas de page de saisie : les étapes « page de simulation » et « identifiants saisis » n’existent pas pour elle.')}</li>}
        </ul>
      </div>
    </section>
  );
}
