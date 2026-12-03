"use client";

import Link from 'next/link';
import { ArrowRight, Check, Rocket } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { isSettled, type SetupStepKey, type StepStatus } from '../../lib/quickstart-status';
import type { PeopleStats } from './PeopleStep';
import { btnGhost, btnSecondary, linkClass, Notice, rise, StateGlyph, stateText } from './quickstart-ui';

export type StepMeta = { key: SetupStepKey; title: string; essential: boolean; action: { todo: string; settled: string } };

/**
 * The last screen: what is in place (from the server's real state, one row per setting), what remains, and — only when it is true —
 * that the space is ready. The optional settings come last and quiet: they never compete with the settings a campaign needs.
 */
export function ReadySummary({ index, steps, meta, readiness, missingCount, stats, exposureEnabled, leagueEnabled, onGoTo, onNavigate }: {
  index: number; steps: Record<SetupStepKey, StepStatus>; meta: StepMeta[]; readiness: 'missing' | 'verify' | 'ready'; missingCount: number; stats: PeopleStats | undefined;
  exposureEnabled?: boolean; leagueEnabled?: boolean; onGoTo: (i: number) => void; onNavigate: () => void;
}) {
  const t = useT();
  const title = readiness === 'ready' ? t('Votre espace est prêt pour une première simulation')
    : readiness === 'verify' ? t('Presque prêt : une vérification reste à faire')
      : t('{count, plural, one {Encore une étape indispensable} other {Encore # étapes indispensables}}', { count: missingCount });
  const lead = readiness === 'ready' ? t('Vous avez des collaborateurs et un serveur d’envoi vérifié : vous pouvez planifier une campagne dès maintenant.')
    : readiness === 'verify' ? t('Vous avez des collaborateurs et un serveur d’envoi, mais la connexion n’a pas été vérifiée. Vous pouvez planifier une campagne ; la vérification évite qu’elle échoue à l’envoi.')
      : t('Sans ces réglages, aucune simulation ne peut partir. Vous pourrez y revenir à tout moment depuis le bouton Démarrage rapide, en haut de l’écran.');

  const optional = [
    exposureEnabled !== undefined && { label: t('Détection des fuites de données'), state: exposureEnabled ? t('Activée') : t('Désactivée'), text: t('Demande votre accord explicite : les adresses sont transmises à un prestataire.'), href: '/risk/exposure' },
    leagueEnabled !== undefined && { label: 'Cyber League', state: leagueEnabled ? t('Activée') : t('Désactivée'), text: t('Points, badges et défis pour vos collaborateurs. Participation volontaire.'), href: '/settings/gamification' },
  ].filter(Boolean) as { label: string; state: string; text: string; href: string }[];

  return (
    <section aria-labelledby={`quickstart-heading-${index}`}>
      <header className="mb-8 flex items-start gap-4">
        <span aria-hidden className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${readiness === 'ready' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'} ${readiness === 'ready' ? 'motion-safe:animate-[lx-halo_900ms_ease-out_1]' : ''}`}>
          {readiness === 'ready' ? <Check size={26} strokeWidth={3} /> : <Rocket size={22} />}
        </span>
        <div>
          <p className={`text-xs font-semibold uppercase tracking-[0.1em] ${readiness === 'ready' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'}`}>{readiness === 'ready' ? t('Tout est en place') : t('Votre avancement')}</p>
          <h3 id={`quickstart-heading-${index}`} tabIndex={-1} className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950 outline-none dark:text-white">{title}</h3>
          <p className="mt-2 max-w-[34rem] text-[15px] leading-6 text-slate-600 dark:text-slate-400">{lead}</p>
        </div>
      </header>

      <ul className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {meta.map((s, i) => {
          const status = steps[s.key];
          const settled = isSettled(status);
          const detail = s.key === 'users' && stats && status.state === 'done' && stats.inactive > 0 ? ` · ${t('{active} actifs', { active: stats.active })}` : '';
          return (
            <li key={s.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
              <StateGlyph state={status.state} number={i + 1} size={32} />
              <div className="min-w-0 flex-1 basis-48">
                <p className="text-sm font-semibold text-slate-950 dark:text-white">{s.title}<span className="block text-xs font-normal text-slate-600 sm:ml-2 sm:inline dark:text-slate-400">{s.essential ? t('Indispensable') : t('Recommandé')}</span></p>
                <p className={`mt-0.5 text-[13px] ${stateText[status.state]}`}>
                  {status.state === 'unknown' ? t('Non visible avec votre rôle') : `${status.label}${detail}`}
                </p>
              </div>
              <button type="button" onClick={() => onGoTo(i)} className={settled ? btnGhost : btnSecondary}>{settled ? t('Modifier') : t(s.action.todo)}<span className="sr-only"> {s.title}</span></button>
            </li>
          );
        })}
      </ul>

      {readiness === 'verify' && (
        <div className="mt-4">
          <Notice tone="amber" title={steps.smtp.label === t('Dernier test en échec') ? t('Le dernier test du serveur d’envoi a échoué') : t('Le serveur d’envoi n’a pas encore été testé')} action={<button type="button" onClick={() => onGoTo(1)} className={`min-h-11 text-sm ${linkClass}`}>{t('Tester la connexion')}</button>}>
            {steps.smtp.label === t('Dernier test en échec') ? t('Les e-mails risquent de ne pas partir tant que la connexion n’est pas vérifiée.') : t('Enregistré ne veut pas dire vérifié : testez la connexion avant votre première campagne.')}
          </Notice>
        </div>
      )}

      {optional.length > 0 && (
        <div className={`mt-10 ${rise}`}>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Pour aller plus loin, quand vous le souhaitez')}</h4>
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/70">
            {optional.map((o) => (
              <li key={o.href} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{o.label}<span className="ml-2 text-xs font-normal text-slate-600 dark:text-slate-400">· {o.state}</span></p>
                  <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{o.text}</p>
                </div>
                <Link href={o.href} onClick={onNavigate} className={`inline-flex min-h-11 items-center gap-1 text-sm ${linkClass}`}>{t('Régler')}<ArrowRight size={14} aria-hidden /><span className="sr-only"> {o.label}</span></Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
