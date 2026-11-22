"use client";

import Link from 'next/link';
import { ArrowLeft, Archive, Copy, MoreHorizontal, Pause, Pencil, Play, RotateCcw, Zap } from 'lucide-react';
import { DropdownMenu } from '../ui/DropdownMenu';
import { audienceText, cadenceText } from '../programs/program-schedule';
import { Fact, Notice, primaryButton, secondaryButton } from './parts';
import { dateParts } from './automation-detail-model';

export type HeaderProgram = {
  name: string;
  description: string;
  status: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ARCHIVED';
  mode: 'MANUAL_APPROVAL' | 'AUTOMATIC';
  frequency: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'QUARTERLY';
  timezone: string;
  runHour?: number | null;
  audienceType: 'ALL_EMPLOYEES' | 'GROUP' | 'SELECTION';
  groupName: string | null;
  audienceCount: number;
  lastRunAt: string | null;
};

export type HeaderActions = {
  canOperate: boolean;
  canEdit: boolean;
  canCreate: boolean;
  canDelete: boolean;
  /** Why "Lancer maintenant" is not available right now (a campaign already running, a proposal waiting), or null. */
  launchBlockedReason: string | null;
  pending: { activate: boolean; pause: boolean; resume: boolean; duplicate: boolean; restore: boolean };
  onActivate: () => void;
  onPause: () => void;
  onResume: () => void;
  onRunNow: () => void;
  onSettings: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onRestore: () => void;
};

const STATUS: Record<HeaderProgram['status'], { label: string; dot: string; text: string }> = {
  ACTIVE: { label: 'Active', dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-300' },
  PAUSED: { label: 'En pause', dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300' },
  DRAFT: { label: 'Brouillon', dot: 'bg-slate-400', text: 'text-slate-600 dark:text-slate-300' },
  COMPLETED: { label: 'Terminée', dot: 'bg-slate-400', text: 'text-slate-600 dark:text-slate-300' },
  ARCHIVED: { label: 'Archivée', dot: 'bg-slate-400', text: 'text-slate-600 dark:text-slate-300' },
};

/**
 * The first thing read: what this automation is (name, state, how it runs, for whom, when it last ran) and what can be done with it. State and facts are sentences and a plain list —
 * not a row of badges. Actions follow a hierarchy: the one that moves the automation forward (activate, resume, or launch now) is solid; the others are outlined; the rare or heavy
 * ones (duplicate, archive) wait in the menu, the sensitive one last and in red.
 */
export function AutomationHeader({ program, actions, listHref }: { program: HeaderProgram; actions: HeaderActions; listHref: string }) {
  const status = STATUS[program.status];
  const live = ['ACTIVE', 'PAUSED', 'DRAFT'].includes(program.status);
  const { canOperate, canEdit, canCreate, canDelete, pending } = actions;
  const canLaunch = canOperate && live;
  const launchDisabled = Boolean(actions.launchBlockedReason);
  // Launching is the main action of a running automation, unless it cannot be right now: then it steps back to a plain, explained button.
  const launchPrimary = program.status === 'ACTIVE' && !launchDisabled;

  const menu = [
    ...(canLaunch && program.status !== 'ACTIVE' ? [{ label: 'Lancer maintenant', icon: <Zap size={15} aria-hidden />, onClick: actions.onRunNow, disabled: launchDisabled, hint: actions.launchBlockedReason ?? undefined }] : []),
    ...(canOperate && canCreate ? [{ label: pending.duplicate ? 'Duplication…' : 'Dupliquer', icon: <Copy size={15} aria-hidden />, onClick: actions.onDuplicate, disabled: pending.duplicate, hint: 'Crée une copie en brouillon' }] : []),
    ...(canOperate && canDelete && program.status === 'ARCHIVED' ? [{ label: 'Restaurer', icon: <RotateCcw size={15} aria-hidden />, onClick: actions.onRestore, disabled: pending.restore, hint: 'Revient en pause' }] : []),
    ...(canOperate && canDelete && program.status !== 'ARCHIVED' ? ['separator' as const, { label: 'Archiver…', icon: <Archive size={15} aria-hidden />, onClick: actions.onArchive, danger: true, hint: 'Arrête définitivement l’automatisation' }] : []),
  ];

  const last = program.lastRunAt ? dateParts(program.lastRunAt, program.timezone).short : null;

  return (
    <header className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 dark:border-slate-800 dark:bg-slate-900">
      <Link href={listHref} className="mb-4 inline-flex min-h-8 items-center gap-1.5 rounded-lg text-sm font-medium text-slate-500 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:text-slate-100"><ArrowLeft size={15} aria-hidden />Automatisation</Link>

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold tracking-tight text-slate-950 sm:text-[1.75rem] dark:text-slate-100">{program.name}</h1>
          <p className={`mt-2 inline-flex items-center gap-2 text-sm font-semibold ${status.text}`}><span aria-hidden className={`h-2 w-2 rounded-full ${status.dot}`} />{status.label}</p>
          {program.description && <p className="mt-2 max-w-2xl text-sm leading-5 text-slate-600 dark:text-slate-400">{program.description}</p>}
        </div>

        {canOperate && (
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {program.status === 'DRAFT' && <button type="button" onClick={actions.onActivate} disabled={pending.activate} className={primaryButton}><Play size={15} aria-hidden />{pending.activate ? 'Activation…' : 'Activer'}</button>}
            {program.status === 'PAUSED' && <button type="button" onClick={actions.onResume} disabled={pending.resume} className={primaryButton}><Play size={15} aria-hidden />{pending.resume ? 'Reprise…' : 'Reprendre'}</button>}
            {program.status === 'ACTIVE' && canLaunch && (
              <button type="button" onClick={actions.onRunNow} disabled={launchDisabled} title={actions.launchBlockedReason ?? undefined} className={launchPrimary ? primaryButton : secondaryButton}><Zap size={15} aria-hidden />Lancer maintenant</button>
            )}
            {program.status === 'ACTIVE' && <button type="button" onClick={actions.onPause} disabled={pending.pause} className={secondaryButton}><Pause size={15} aria-hidden />{pending.pause ? 'Mise en pause…' : 'Mettre en pause'}</button>}
            {canEdit && <button type="button" onClick={actions.onSettings} className={secondaryButton}><Pencil size={15} aria-hidden />Paramètres</button>}
            {menu.length > 0 && (
              <DropdownMenu
                ariaLabel={`Autres actions pour ${program.name}`}
                items={menu}
                triggerClassName={`${secondaryButton} w-10 px-0`}
                trigger={<MoreHorizontal size={18} aria-hidden />}
              />
            )}
          </div>
        )}
      </div>

      <dl className="mt-6 grid grid-cols-1 gap-x-8 gap-y-4 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800">
        <Fact label="Fréquence">{cadenceText({ frequency: program.frequency, runHour: program.runHour, timezone: program.timezone })}</Fact>
        <Fact label="Audience">{audienceText({ audienceType: program.audienceType, groupName: program.groupName, audienceCount: program.audienceCount })}</Fact>
        <Fact label="Envoi">{program.mode === 'AUTOMATIC' ? 'Automatique, sans validation' : 'Après votre validation'}</Fact>
        <Fact label="Dernière exécution">{last ?? <span className="font-normal text-slate-500 dark:text-slate-400">Pas encore exécutée</span>}</Fact>
      </dl>
    </header>
  );
}

/** What a stopped or suspended automation means, in one sentence each — the behaviour the system really has: a paused automation sends nothing, a suspended organisation prepares nothing. */
export function StatusNotices({ status, suspended, lastRunFailure }: { status: HeaderProgram['status']; suspended: { by: string | null; since: string | null } | null; lastRunFailure: string | null }) {
  return (
    <>
      {status === 'PAUSED' && (
        <Notice tone="warning" title="Automatisation en pause">Aucune campagne n’est préparée ni envoyée tant qu’elle reste en pause. Reprenez-la pour relancer le calendrier.</Notice>
      )}
      {status === 'ARCHIVED' && <Notice tone="neutral" title="Automatisation archivée">Plus aucune campagne n’est générée. Vous pouvez la restaurer : elle reviendra en pause.</Notice>}
      {suspended && status === 'ACTIVE' && (
        <Notice tone="warning" title="Toutes les automatisations sont suspendues">
          {suspended.by ? `Suspension décidée par ${suspended.by}` : 'Suspension décidée pour toute l’organisation'}{suspended.since ? ` le ${suspended.since}` : ''}. Aucune nouvelle campagne n’est préparée tant qu’elle dure ; elle se lève depuis la page <Link href="/automatisation" className="font-semibold underline underline-offset-2">Automatisation</Link>.
        </Notice>
      )}
      {lastRunFailure && (
        <Notice tone="danger" role="alert" title="La dernière exécution a échoué">{lastRunFailure} L’historique ci-dessous donne le détail ; « Lancer maintenant » permet de réessayer.</Notice>
      )}
    </>
  );
}
