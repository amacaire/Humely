"use client";

import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Clock, Eye, MoreHorizontal, Octagon, Pause, Pencil, Play, RotateCcw, Trash2, XCircle } from 'lucide-react';
import { DropdownMenu } from '../ui/DropdownMenu';
import type { Program } from './program-types';
import { audienceSummary, cadencePhrase, formatNextRun, modeSummary, nextSend, zoneLabel, type NextSend } from './program-schedule';

const STATUS_LABEL: Record<'SIMULATION' | 'TRAINING', Record<string, string>> = {
  SIMULATION: { ACTIVE: 'Active', PAUSED: 'En pause', DRAFT: 'Brouillon', COMPLETED: 'Terminée', ARCHIVED: 'Archivée' },
  TRAINING: { ACTIVE: 'Actif', PAUSED: 'En pause', DRAFT: 'Brouillon', COMPLETED: 'Terminé', ARCHIVED: 'Archivé' },
};

// The state is said three ways, never by colour alone: its word, a dot of its colour, and the shape of the card (solid / quiet / dashed).
const CHIP: Record<string, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  PAUSED: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
  DRAFT: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
  COMPLETED: 'bg-blue-50 text-blue-800 ring-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/30',
  ARCHIVED: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700',
};
const CARD: Record<string, string> = {
  ACTIVE: 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900',
  PAUSED: 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60',
  DRAFT: 'border-dashed border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900',
  COMPLETED: 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900',
  ARCHIVED: 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60',
};

export function StatusChip({ status, kind }: { status: string; kind: 'SIMULATION' | 'TRAINING' }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${CHIP[status]}`}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />{STATUS_LABEL[kind][status]}
    </span>
  );
}

const BUTTON = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none dark:focus-visible:ring-offset-slate-900';
const FILLED = `${BUTTON} bg-violet-600 text-white hover:bg-violet-700`;
const OUTLINE = `${BUTTON} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800`;
const GHOST = `${BUTTON} text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800`;

/** One labelled fact of a programme: a small label above, the value below. */
function Fact({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

/** The "Prochaine exécution" fact: a date when one really is planned, otherwise the reason there is none — never an empty cell. */
function NextRunFact({ program, send, kind, now }: { program: Program; send: NextSend; kind: 'SIMULATION' | 'TRAINING'; now: Date }) {
  const training = kind === 'TRAINING';
  const zone = program.timezone || 'Europe/Paris';
  const strong = 'text-[15px] font-semibold leading-6';
  const small = 'text-xs leading-5 text-slate-500 dark:text-slate-400';
  if (program.status === 'ARCHIVED') return <><p className={`${strong} text-slate-500 dark:text-slate-400`}>{training ? 'Programme archivé' : 'Automatisation archivée'}</p><p className={small}>Aucune session planifiée</p></>;
  if (send.kind === 'scheduled' && program.nextRunAt) {
    const when = formatNextRun(program.nextRunAt, zone, now);
    return (
      <>
        <p className={`${strong} text-slate-950 dark:text-slate-50`}>{when.day} · <span className="whitespace-nowrap">{when.time}</span></p>
        <p className={small}>{when.relative} · {zoneLabel(zone)}{send.retest && <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-200" title="Le dernier résultat a déclenché une vérification rapprochée">Retest anticipé</span>}</p>
      </>
    );
  }
  if (send.kind === 'proposal' && program.pendingProposal) {
    const p = program.pendingProposal;
    return (
      <>
        <p className={`${strong} flex items-center gap-1.5 text-violet-700 dark:text-violet-300`}><Clock size={15} aria-hidden />Cycle à valider</p>
        <p className={`${small} ${p.trainingTitle ? 'truncate' : ''}`} title={p.reason ?? undefined}>{training ? `${p.trainingTitle ? `${p.trainingTitle} · ` : ''}${p.targetCount} personne${p.targetCount > 1 ? 's' : ''}` : (p.scenarioName ?? p.reason ?? 'Proposition en attente')}</p>
      </>
    );
  }
  if (send.kind === 'blocked') return <><p className={`${strong} flex items-center gap-1.5 text-rose-700 dark:text-rose-300`}><Octagon size={15} aria-hidden />Suspension générale</p><p className={small}>Aucune session tant que l’automatisation n’est pas reprise</p></>;
  if (send.kind === 'paused') return <><p className={`${strong} flex items-center gap-1.5 text-slate-700 dark:text-slate-300`}><Pause size={15} aria-hidden />{training ? 'Programme en pause' : 'Automatisation en pause'}</p><p className={small}>Aucune session planifiée</p></>;
  if (send.kind === 'draft') return <><p className={`${strong} text-slate-700 dark:text-slate-300`}>En attente d’activation</p><p className={small}>Aucune exécution programmée</p></>;
  return <p className={`${strong} text-slate-500`}>—</p>;
}

export type ProgramCardProps = {
  program: Program;
  kind: 'SIMULATION' | 'TRAINING';
  now: Date;
  automationPaused: boolean;
  detailHref: string;
  canOperate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  /** Selection mode of the page: a checkbox appears, to archive several at once. */
  selecting: boolean;
  selected: boolean;
  busy: boolean;
  /** Just changed state: a brief halo says which line moved. */
  flash: boolean;
  onToggleSelect: () => void;
  onPause: () => void;
  onResume: () => void;
  onActivate: () => void;
  onApprove: () => void;
  onDismiss: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onEdit: () => void;
  onOpen: () => void;
};

export function ProgramCard(props: ProgramCardProps) {
  const { program, kind, now, automationPaused, detailHref, canOperate, canEdit, canDelete, selecting, selected, busy, flash } = props;
  const training = kind === 'TRAINING';
  const send = nextSend({ ...program, hasPendingProposal: Boolean(program.pendingProposal) }, now, automationPaused);
  const audience = audienceSummary(program);
  const mode = modeSummary(program.mode, kind);
  const proposal = program.pendingProposal;
  const failed = program.status === 'ACTIVE' && program.lastRun?.status === 'FAILED';
  const titleId = `program-${program.id}`;

  // One main action per state, said with a verb; everything else is in the menu.
  let primary: React.ReactNode = null;
  if (proposal && canOperate) {
    primary = (<>
      <button type="button" onClick={props.onApprove} disabled={busy} className={FILLED}><CheckCircle2 size={15} aria-hidden />Valider le cycle…</button>
      <button type="button" onClick={props.onDismiss} disabled={busy} className={OUTLINE}><XCircle size={15} aria-hidden />Écarter</button>
    </>);
  } else if (proposal) primary = <Link href={detailHref} className={OUTLINE}>Voir la proposition</Link>;
  else if (program.status === 'ACTIVE' && canOperate) primary = <button type="button" onClick={props.onPause} disabled={busy} className={OUTLINE} aria-label={`Mettre en pause ${program.name}`}><Pause size={15} aria-hidden />Mettre en pause</button>;
  else if (program.status === 'PAUSED' && canOperate) primary = <button type="button" onClick={props.onResume} disabled={busy} className={FILLED} aria-label={`Reprendre ${program.name}`}><Play size={15} aria-hidden />Reprendre</button>;
  else if (program.status === 'DRAFT') primary = canOperate
    ? <button type="button" onClick={props.onActivate} disabled={busy} className={FILLED} aria-label={`Vérifier et activer ${program.name}`}>Vérifier et activer</button>
    : <Link href={detailHref} className={OUTLINE}>Voir le brouillon</Link>;
  else if (program.status === 'ARCHIVED' && canDelete) primary = <button type="button" onClick={props.onRestore} disabled={busy} className={OUTLINE} aria-label={`Restaurer ${program.name}`}><RotateCcw size={15} aria-hidden />Restaurer</button>;

  const menu = [
    ...(canEdit && training && program.status !== 'ARCHIVED' ? [{ label: 'Modifier', icon: <Pencil size={14} />, onClick: props.onEdit }] : []),
    { label: 'Voir le détail et l’historique', icon: <Eye size={14} />, onClick: props.onOpen },
    ...(canDelete && program.status !== 'ARCHIVED' ? (['separator', { label: 'Archiver', icon: <Trash2 size={14} />, onClick: props.onArchive, danger: true }] as const) : []),
  ];

  return (
    <li>
      <article aria-labelledby={titleId} className={`rounded-2xl border p-5 transition-colors motion-reduce:transition-none sm:p-6 ${CARD[program.status]} ${selected ? 'ring-2 ring-rose-300 dark:ring-rose-500/40' : proposal ? 'ring-1 ring-violet-300 dark:ring-violet-500/40' : ''} ${flash ? 'lx-halo' : ''}`}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            {selecting && <input type="checkbox" aria-label={`Sélectionner ${program.name}`} checked={selected} onChange={props.onToggleSelect} className="size-5 shrink-0 rounded accent-rose-600" />}
            <h2 id={titleId} className="min-w-0 break-words text-lg font-semibold leading-7 tracking-tight">
              <Link href={detailHref} className={`rounded outline-none hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:hover:text-violet-300 ${program.status === 'ACTIVE' || program.status === 'DRAFT' ? 'text-slate-950 dark:text-slate-50' : 'text-slate-700 dark:text-slate-300'}`}>{program.name}</Link>
            </h2>
            <StatusChip status={program.status} kind={kind} />
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
            {primary}
            <DropdownMenu ariaLabel={`Autres actions pour ${program.name}`} trigger={<MoreHorizontal size={18} aria-hidden />} items={menu} />
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:gap-x-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)]">
          <Fact label={training ? 'Prochaine session' : 'Prochaine campagne'} className="col-span-2 sm:col-span-3 lg:col-span-1">
            <NextRunFact program={program} send={send} kind={kind} now={now} />
          </Fact>
          <Fact label="Fréquence">
            <p className="text-[15px] font-medium leading-6 text-slate-900 dark:text-slate-100">{cadencePhrase(program)}</p>
            <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{zoneLabel(program.timezone)}</p>
          </Fact>
          <Fact label="Destinataires">
            <p className="text-[15px] font-medium leading-6 text-slate-900 dark:text-slate-100">{audience.who}</p>
            <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{audience.count}</p>
          </Fact>
          <Fact label={training ? 'Attribution' : 'Envoi'} className="col-span-2 sm:col-span-1">
            <p className="text-[15px] font-medium leading-6 text-slate-900 dark:text-slate-100">{mode.label}</p>
          </Fact>
        </dl>

        {failed && <p className="mt-4 flex flex-wrap items-center gap-x-1.5 text-sm font-medium text-rose-700 dark:text-rose-300"><AlertTriangle size={15} aria-hidden />La dernière exécution a échoué. <Link href={detailHref} className="underline underline-offset-2">Voir l’historique</Link></p>}

        {program.status === 'DRAFT' && !proposal && (
          <p className="mt-4 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm leading-6 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">Une étape reste à faire : vérifiez la configuration, puis activez {training ? 'le programme' : 'l’automatisation'}. Rien n’est {training ? 'assigné' : 'envoyé'} avant.</p>
        )}
      </article>
    </li>
  );
}
