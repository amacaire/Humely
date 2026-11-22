"use client";

import { Lock } from 'lucide-react';
import { formatDateIn } from '../../lib/format-locale';
import { tx, useLocale, useT } from '../../lib/i18n';
import { periodOf, type SharedReport } from './shared-model';

const DIFFICULTY: Record<string, string> = { EASY: tx('facile'), MEDIUM: tx('moyenne'), HARD: tx('élevée'), EXPERT: tx('experte') };

function Item({ label, children, note }: { label: string; children: React.ReactNode; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="mt-1 text-[15px] font-semibold leading-6 text-slate-950">{children}</dd>
      {note && <dd className="mt-0.5 text-sm leading-5 text-slate-500">{note}</dd>}
    </div>
  );
}

/**
 * What a stranger to Humely needs before any figure: what this document is, which campaign, when, for how many people, with which lure — and that nothing in it
 * designates anyone. Written for someone who has never run a phishing simulation.
 */
export function SharedCover({ report }: { report: SharedReport }) {
  const t = useT();
  const locale = useLocale();
  const { campaign, organization, results } = report;
  const day = (d: Date) => formatDateIn(d, { day: 'numeric', month: 'long', year: 'numeric' }, locale);
  const period = periodOf(campaign);
  const difficulty = campaign.scenario?.difficulty ? DIFFICULTY[campaign.scenario.difficulty] : null;

  return (
    <section aria-labelledby="titre-rapport">
      <p className="text-sm font-semibold text-violet-700">{t('Rapport de simulation de phishing')}</p>
      <h1 id="titre-rapport" className="mt-2 break-words text-3xl font-bold leading-tight tracking-tight text-slate-950 sm:text-4xl sm:leading-[1.15]">{campaign.name}</h1>
      <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600">
        {t('Une simulation de phishing envoie un faux message d’hameçonnage aux collaborateurs d’une organisation pour mesurer leurs réflexes, sans aucun risque réel. Ce rapport en présente les résultats.')}
      </p>

      <dl className="mt-6 grid gap-x-8 gap-y-4 border-t border-slate-200/80 pt-5 sm:grid-cols-2 lg:grid-cols-4">
        <Item label={t('Organisation')}>
          <span className="flex items-center gap-2.5">
            {organization.logoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- a stored data: URL, never a remote host next/image would need to be configured for.
              <img src={organization.logoDataUrl} alt="" className="h-7 w-7 shrink-0 rounded-md object-contain" />
            ) : (
              <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-violet-600 text-xs font-bold text-white">{organization.name.charAt(0).toUpperCase()}</span>
            )}
            <span className="min-w-0 break-words">{organization.name}</span>
          </span>
        </Item>
        <Item
          label={t('Période')}
          note={campaign.observationDays ? t('Réactions observées pendant {count, plural, one {# jour} other {# jours}}', { count: campaign.observationDays }) : undefined}
        >
          {period.kind === 'range' ? (day(period.from!) === day(period.to!) ? t('Le {date}', { date: day(period.from!) }) : t('Du {from} au {to}', { from: day(period.from!), to: day(period.to!) })) : period.kind === 'since' ? t('Depuis le {date}', { date: day(period.from!) }) : t('Non communiquée')}
        </Item>
        <Item label={t('Collaborateurs')}>
          {results ? t('{count, plural, one {# collaborateur a reçu le message} other {# collaborateurs ont reçu le message}}', { count: results.sent }) : t('Non communiqué')}
        </Item>
        <Item
          label={t('Scénario du faux message')}
          note={campaign.scenario ? [campaign.scenario.category, difficulty ? t('difficulté {level}', { level: difficulty }) : null].filter(Boolean).join(' · ') : undefined}
        >
          {campaign.scenario?.name ?? t('Non communiqué')}
        </Item>
      </dl>

      <p className="mt-5 flex flex-wrap items-start gap-x-2 gap-y-1 text-sm leading-6 text-slate-500">
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700"><Lock size={14} aria-hidden />{t('Résultats agrégés')}</span>
        <span>{t('Aucun nom, aucune adresse e-mail, aucune donnée individuelle ne figure dans ce rapport.')}</span>
        <span aria-hidden className="hidden text-slate-400 sm:inline">·</span>
        <span>{t('Résultats arrêtés au {date}', { date: day(new Date(report.generatedAt)) })}</span>
      </p>
    </section>
  );
}
