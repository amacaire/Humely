"use client";

import Link from 'next/link';
import { ArrowRight, CheckCircle2, ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { CARD, SectionHeading, TONE } from './parts';
import { ACTION_TARGET, splitFindings, type Analysis, type Finding, type PositiveFact, type ReportAction } from './report-model';
import { factText, splitAction } from './wording';
import { useT } from '../../lib/i18n';

const VISIBLE_ACTIONS = 3;

/** The credentials finding is the one genuinely worrying signal of a simulation: it keeps its own icon and colour, so amber and red keep their meaning. */
const toneOfFinding = (f: Finding) => (f.id === 'credentials' ? TONE.alert : TONE.watch);

function Bullet({ tone, children, note }: { tone: (typeof TONE)[keyof typeof TONE]; children: React.ReactNode; note?: string }) {
  const Icon = tone.icon;
  return (
    <li className="flex items-start gap-3">
      <Icon size={17} aria-hidden className={`mt-1 shrink-0 ${tone.text}`} />
      <span className="min-w-0">
        <span className="text-[15px] leading-7 text-slate-800 dark:text-slate-100">{children}</span>
        {note && <span className="block text-sm leading-6 text-slate-500 dark:text-slate-400">{note}</span>}
      </span>
    </li>
  );
}

function ActionRow({ action, index, cta }: { action: ReportAction; index: number; cta: React.ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const id = useId();
  const { headline, how, flags } = splitAction(action.action);
  const row = (label: string, value: string) => <div key={label}><dt className="inline font-semibold text-slate-900 dark:text-slate-100">{label} : </dt><dd className="inline">{value}</dd></div>;
  return (
    <li className="flex gap-4 py-5 first:pt-0 last:pb-0">
      <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-950 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-950">{index + 1}</span>
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold leading-7 text-slate-950 dark:text-slate-50"><span className="sr-only">{t('Action {number} : ', { number: index + 1 })}</span>{headline}</p>
        <p className="mt-0.5 text-sm leading-6 text-slate-500 dark:text-slate-400">{t('Pourquoi : {figure}', { figure: action.figure })}</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1">
          {cta}
          <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)} className="inline-flex min-h-9 items-center gap-1 rounded text-sm font-medium text-slate-600 outline-none hover:text-slate-950 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-300 dark:hover:text-white">
            {t('Détails de l’action')}<ChevronDown size={15} aria-hidden className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
        {open && (
          <dl id={id} className="mt-3 space-y-2 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            {how && row(t('Comment'), how)}
            {flags && row(t('Signes d’alerte du scénario'), flags)}
            {row(t('Périmètre'), action.scope)}
            {row(t('Résultat attendu'), action.expected)}
            {row(t('Comment le vérifier'), action.measure)}
            {action.horizon && row(t('Échéance'), action.horizon)}
            {action.caveat && row(t('À savoir'), action.caveat)}
          </dl>
        )}
      </div>
    </li>
  );
}

/**
 * Questions two and three: what did we learn, and what now. Positives and points of vigilance come from the rules engine (same findings as the PDF), plus
 * plain facts the figures state. Actions are the engine's recommendations — each exists only because a figure of this report triggers it, and says which.
 */
export function Lessons({
  analysis, facts, canSeePeople, onSeePeople, groupsHref, reportButtonHref,
}: {
  analysis: Analysis;
  facts: PositiveFact[];
  canSeePeople: boolean;
  onSeePeople: () => void;
  groupsHref: string | null;
  reportButtonHref: string | null;
}) {
  const t = useT();
  const { positives, vigilance } = splitFindings(analysis.findings.filter((f) => f.id !== 'sample'));
  const insufficient = analysis.reliability === 'insufficient';
  const actions = analysis.actions;
  const shown = actions.slice(0, VISIBLE_ACTIONS);
  const more = actions.slice(VISIBLE_ACTIONS);
  const [showMore, setShowMore] = useState(false);

  const cta = (id: string) => {
    const target = ACTION_TARGET[id] ?? null;
    const style = 'inline-flex min-h-9 items-center gap-1.5 rounded text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300';
    if (target === 'people' && canSeePeople) return <button type="button" onClick={onSeePeople} className={style}>{t('Voir les personnes concernées')}<ArrowRight size={14} aria-hidden /></button>;
    if (target === 'groups' && groupsHref) return <a href={groupsHref} className={style}>{t('Voir les groupes')}<ArrowRight size={14} aria-hidden /></a>;
    if (target === 'report-button' && reportButtonHref) return <Link href={reportButtonHref} className={style}>{t('Configurer le bouton « Signaler »')}<ArrowRight size={14} aria-hidden /></Link>;
    return null;
  };

  return (
    <section id="enseignements" aria-labelledby="enseignements-title" className="scroll-mt-36">
      <SectionHeading id="enseignements-title" title={t('Ce qu’il faut en retenir')} description={t('Ce que cette campagne a montré, puis ce qu’il serait utile de faire. Chaque point s’appuie sur un chiffre du rapport.')} />

      <div className={`${CARD} grid md:grid-cols-2`}>
        <div className="p-6">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-50"><CheckCircle2 size={16} aria-hidden className={TONE.good.text} />{t('Ce qui fonctionne')}</h3>
          {facts.length + positives.length === 0 ? (
            <p className="mt-4 text-sm leading-6 text-slate-500 dark:text-slate-400">{insufficient ? t('Échantillon trop réduit pour dégager un point positif.') : t('Aucun point positif ne ressort de cette campagne au regard des repères de vigilance.')}</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {facts.map((f) => { const w = factText(t, f); return <Bullet key={f.id} tone={TONE.good} note={w.note}>{w.main}</Bullet>; })}
              {positives.map((f) => <Bullet key={f.id} tone={TONE.good}>{f.short ?? f.text}</Bullet>)}
            </ul>
          )}
        </div>
        <div className="border-t border-slate-100 p-6 md:border-l md:border-t-0 dark:border-slate-800">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-50"><TONE.watch.icon size={16} aria-hidden className={TONE.watch.text} />{t('Ce qui demande de l’attention')}</h3>
          {vigilance.length === 0 ? (
            <p className="mt-4 text-sm leading-6 text-slate-500 dark:text-slate-400">{insufficient ? t('Aucun constat n’est tiré d’un échantillon aussi réduit.') : t('Aucun indicateur ne dépasse les repères de vigilance.')}</p>
          ) : (
            <ul className="mt-4 space-y-4">{vigilance.map((f) => <Bullet key={f.id} tone={toneOfFinding(f)}>{f.short ?? f.text}</Bullet>)}</ul>
          )}
        </div>
      </div>

      <div className={`${CARD} mt-4 p-6`}>
        <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-50">{t('Que faire maintenant ?')}</h3>
        {actions.length === 0 ? (
          <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">{insufficient ? t('Aucune recommandation n’est formulée : l’échantillon est trop réduit.') : t('Aucune action prioritaire : aucun chiffre de cette campagne n’en déclenche.')}</p>
        ) : (
          <>
            <ol className="mt-5 divide-y divide-slate-100 dark:divide-slate-800">
              {shown.map((a, i) => <ActionRow key={a.id} action={a} index={i} cta={cta(a.id)} />)}
              {showMore && more.map((a, i) => <ActionRow key={a.id} action={a} index={VISIBLE_ACTIONS + i} cta={cta(a.id)} />)}
            </ol>
            {more.length > 0 && (
              <button type="button" aria-expanded={showMore} onClick={() => setShowMore((v) => !v)} className="mt-4 inline-flex min-h-9 items-center gap-1 rounded text-sm font-medium text-slate-600 outline-none hover:text-slate-950 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-300 dark:hover:text-white">
                {showMore ? t('Masquer les autres actions') : t('{count, plural, one {Voir # autre action} other {Voir les # autres actions}}', { count: more.length })}
                <ChevronDown size={15} aria-hidden className={`transition-transform duration-200 motion-reduce:transition-none ${showMore ? 'rotate-180' : ''}`} />
              </button>
            )}
            <p className="mt-5 text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Les effets attendus ne sont pas garantis et les échéances sont des suggestions.')}</p>
          </>
        )}
      </div>
    </section>
  );
}
