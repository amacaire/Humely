"use client";

import Link from 'next/link';
import { ArrowRight, ChevronDown, Clock, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { useId, useState } from 'react';
import { BEHAVIOR_LABEL, PRIORITY_META, type ActionItem } from '../../../lib/risk';
import { actionsOf, detectedText, observationAndReason, peopleText, siblingNote, splitVerification } from '../../../lib/risk-actions';
import { FOCUS } from '../risk-ui';

const PRIMARY = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500';
const SECONDARY = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800';

/** What the finding is ABOUT, said in words next to the people count — a behaviour, the measure itself, an outside fact or good news — never as one more badge. */
function kindText(item: ActionItem): string | null {
  if (item.nature === 'MEASURE') return 'Concerne la mesure, pas un comportement';
  if (item.nature === 'EXTERNAL') return 'Fait externe, hors du calcul de la maturité';
  if (item.nature === 'POSITIVE') return item.behavior ? BEHAVIOR_LABEL[item.behavior] : null;
  return item.behavior ? BEHAVIOR_LABEL[item.behavior] : null;
}

const ACCENT = { BEHAVIOR: 'before:bg-transparent', MEASURE: 'before:bg-sky-300 dark:before:bg-sky-500', EXTERNAL: 'before:bg-indigo-400 dark:before:bg-indigo-400', POSITIVE: 'before:bg-emerald-400 dark:before:bg-emerald-500' } as const;

function Label({ children }: { children: React.ReactNode }) {
  return <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">{children}</p>;
}

/** Today → what to look at → when it is resolved: the INITIAL observation and the FUTURE result, side by side, so a recommendation reads as something that can be checked. */
function VerificationFlow({ item, people, positive }: { item: ActionItem; people: ReturnType<typeof peopleText>; positive: boolean }) {
  const { indicator, resolution } = splitVerification(item.howToKnow);
  const steps = [
    { key: 'now', label: positive ? 'Constat actuel' : 'Aujourd’hui', body: people ? <><span className="text-lg font-bold tabular-nums text-slate-950 dark:text-white">{people.short}</span><span className="ml-1.5 text-xs text-slate-600 dark:text-slate-400">{positive ? 'concernée' : 'concernées'}</span></> : <span className="text-xs text-slate-600 dark:text-slate-400">Constat en cours</span> },
    { key: 'watch', label: 'À observer', body: <span className="text-[13px] leading-5 text-slate-800 dark:text-slate-200">{indicator}</span> },
    ...(resolution ? [{ key: 'done', label: positive ? 'Cela change quand' : 'Résolu quand', body: <span className="text-[13px] leading-5 text-slate-800 dark:text-slate-200">{resolution.replace(/^Le constat se résout quand\s*/i, '').replace(/^Le constat disparaît (si|quand)\s*/i, '').replace(/^Il disparaît (si|quand)\s*/i, '').replace(/^./, (c) => c.toUpperCase())}</span> }] : []),
  ];
  return (
    <div>
      <Label>Comment vérifier</Label>
      <ol className="mt-2.5 grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(0,1fr))]">
        {steps.map((step, i) => (
          <li key={step.key} className="relative flex gap-3 md:block">
            <span aria-hidden className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white text-[10px] font-bold text-slate-600 md:absolute md:-top-0.5 md:left-0 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300">{i + 1}</span>
            <div className="min-w-0 md:pl-7">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{step.label}</p>
              <div className="mt-0.5">{step.body}</div>
            </div>
            {i < steps.length - 1 && <ArrowRight size={14} aria-hidden className="absolute -right-3 top-1.5 hidden text-slate-400 md:block" />}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** « Ignorer 30 jours » is the quietest control on the row, and it asks first: it sets the finding aside, it does NOT resolve it. */
function IgnoreControl({ title, onConfirm, busy }: { title: string; onConfirm: () => void; busy: boolean }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} aria-label={`Ignorer « ${title} » pendant 30 jours`} className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 ${FOCUS}`}><Clock size={12} aria-hidden />Ignorer 30 jours</button>
    );
  }
  return (
    <div role="group" aria-label="Confirmer la mise en pause" className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/30 dark:bg-amber-500/10">
      <p className="text-xs leading-5 text-amber-950 dark:text-amber-100">Mettre cette action de côté pendant 30 jours ? Elle ne sera <strong className="font-semibold">pas marquée comme résolue</strong> et reviendra si les chiffres la justifient encore.</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button type="button" onClick={onConfirm} disabled={busy} className={`inline-flex min-h-9 items-center rounded-lg bg-amber-900 px-3 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60 dark:bg-amber-500 dark:text-amber-950 dark:hover:bg-amber-400 ${FOCUS}`}>{busy ? 'Un instant…' : 'Ignorer 30 jours'}</button>
        <button type="button" onClick={() => setAsking(false)} disabled={busy} className={`inline-flex min-h-9 items-center rounded-lg px-3 text-xs font-semibold text-amber-950 hover:bg-amber-100 dark:text-amber-100 dark:hover:bg-amber-500/20 ${FOCUS}`}>Annuler</button>
      </div>
    </div>
  );
}

type Props = {
  item: ActionItem;
  /** Position in the list (to-do actions only). */
  rank?: number;
  all: ActionItem[];
  minGroupSize: number;
  expanded: boolean;
  onToggle: () => void;
  canDismiss: boolean;
  dismissing: boolean;
  onDismiss: (recommendationId: string) => void;
};

/**
 * One action. Collapsed: what it is, how urgent, who is concerned, the observation in a line and THE button. Expanded: the observation and the reason, the expected
 * effect (never guaranteed), how to check it worked, and the action zone with the buttons ranked from primary to quiet. Good news (nature POSITIVE) has the same
 * anatomy with a softer tone, no priority chip and no alarm.
 */
export function ActionRow({ item, rank, all, minGroupSize, expanded, onToggle, canDismiss, dismissing, onDismiss }: Props) {
  const regionId = useId();
  const positive = item.nature === 'POSITIVE';
  const meta = PRIORITY_META[item.priority.band];
  const PriorityIcon = meta.icon;
  const people = peopleText(item, minGroupSize);
  const detected = detectedText(item.createdAt);
  const { observed, why } = observationAndReason(item, minGroupSize);
  const actions = actionsOf(item);
  const note = siblingNote(item, all);
  const kind = kindText(item);

  return (
    <li className={`relative before:absolute before:inset-y-3 before:left-0 before:w-[3px] before:rounded-r-full ${ACCENT[item.nature]}`}>
      <div className="grid gap-x-5 gap-y-2 px-5 py-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400">
            {rank !== undefined && <span aria-hidden className="w-4 text-sm font-bold tabular-nums text-slate-400 dark:text-slate-500">{rank}</span>}
            {positive
              ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30"><Sparkles size={11} aria-hidden />Bonne nouvelle</span>
              : <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${meta.chip}`}><PriorityIcon size={11} aria-hidden /><span className="sr-only">Priorité </span>{meta.label}</span>}
            {people && <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300"><Users size={12} aria-hidden /><span className="sr-only">Personnes concernées : </span>{people.short}</span>}
            {kind && <span>{kind}</span>}
            {item.source === 'COMBINATION' && <span className="inline-flex items-center gap-1" title="Déclenchée par plusieurs signaux observés ensemble chez les mêmes personnes"><ShieldCheck size={12} aria-hidden />Plusieurs signaux</span>}
            {detected && <span className="text-slate-500 dark:text-slate-400">{detected}</span>}
          </div>

          <h4 className="mt-1.5 text-base font-bold tracking-tight text-slate-950 dark:text-slate-100">
            <button type="button" onClick={onToggle} aria-expanded={expanded} aria-controls={regionId} className={`group -mx-1 inline-flex items-center gap-2 rounded px-1 text-left ${FOCUS}`}>
              {item.title}
              <ChevronDown size={16} aria-hidden className={`shrink-0 text-slate-400 transition-transform duration-200 group-hover:text-slate-700 motion-reduce:transition-none dark:group-hover:text-slate-200 ${expanded ? 'rotate-180' : ''}`} />
            </button>
          </h4>
          {!expanded && <p className="mt-1 line-clamp-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{observed}</p>}
        </div>

        {!expanded && (
          <div className="md:pt-6">
            <Link href={actions.primary.href} className={`${positive || item.priority.band === 'LOW' ? SECONDARY : PRIMARY} w-full md:w-auto ${FOCUS}`}>{actions.primary.label}<ArrowRight size={13} aria-hidden /></Link>
          </div>
        )}
      </div>

      {/* The detail rides a grid-rows transition (no height measuring); `inert` keeps a collapsed detail out of the tab order and away from screen readers. */}
      <div id={regionId} className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`} {...(expanded ? {} : { inert: true })}>
        <div className="min-h-0 overflow-hidden">
          <div className="grid gap-x-8 gap-y-5 px-5 pb-5 sm:px-6 md:grid-cols-[minmax(0,1fr)_20.5rem]">
            <div className="min-w-0 space-y-4">
              <div>
                <Label>Ce qui a été observé</Label>
                <p className="mt-1 text-[15px] font-medium leading-6 text-slate-900 dark:text-slate-100">{observed}</p>
              </div>
              {why && (
                <div>
                  <Label>{positive ? 'Pourquoi c’est une bonne nouvelle' : 'Pourquoi c’est important'}</Label>
                  <p className="mt-1 text-[13px] leading-6 text-slate-700 dark:text-slate-300">{why}</p>
                </div>
              )}
              {item.expectedOutcome && (
                <div>
                  <Label>Effet attendu, non garanti</Label>
                  <p className="mt-1 text-[13px] leading-6 text-slate-700 dark:text-slate-300">{item.expectedOutcome}</p>
                </div>
              )}
              {note && <p className="border-l-2 border-slate-200 pl-3 text-xs leading-5 text-slate-600 dark:border-slate-700 dark:text-slate-400">{note}</p>}
            </div>

            <aside aria-label="Passer à l’action" className="space-y-3 self-start rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
              <Link href={actions.primary.href} className={`${positive ? SECONDARY : PRIMARY} w-full ${FOCUS}`}>{actions.primary.label}<ArrowRight size={13} aria-hidden /></Link>
              {actions.primary.hint && <p className="-mt-1 text-[11px] leading-4 text-slate-600 dark:text-slate-400">{actions.primary.hint}</p>}
              {actions.secondary && <Link href={actions.secondary.href} className={`${SECONDARY} w-full ${FOCUS}`}>{actions.secondary.label}</Link>}
              {actions.review && <Link href={actions.review.href} className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-1 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300 ${FOCUS}`}><Users size={12} aria-hidden />{actions.review.label}</Link>}
              {canDismiss && item.recommendationId && (
                <div className="border-t border-slate-200 pt-2 dark:border-slate-700"><IgnoreControl title={item.title} busy={dismissing} onConfirm={() => onDismiss(item.recommendationId as string)} /></div>
              )}
            </aside>

            <div className="border-t border-slate-100 pt-4 md:col-span-2 dark:border-slate-800">
              <VerificationFlow item={item} people={people} positive={positive} />
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}
