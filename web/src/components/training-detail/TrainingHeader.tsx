"use client";

import Link from 'next/link';
import { ArrowLeft, Archive, Copy, MoreHorizontal, Pause, Pencil, Play, RotateCcw, Zap } from 'lucide-react';
import { DropdownMenu } from '../ui/DropdownMenu';
import { Fact, primaryButton, secondaryButton } from '../automation-detail/parts';
import { dateParts } from '../automation-detail/automation-detail-model';
import { audienceSummary, cadencePhrase, modeSummary, zoneLabel } from '../programs/program-schedule';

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
  /** Why "Lancer maintenant" cannot be used right now (a campaign running, a proposal waiting), or null. */
  launchBlockedReason: string | null;
  suspended: boolean;
  pending: { pause: boolean; resume: boolean; duplicate: boolean; restore: boolean };
  onActivate: () => void;
  onPause: () => void;
  onResume: () => void;
  onRunNow: () => void;
  onSettings: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onRestore: () => void;
};

// The state is a word and a dot, followed by what it MEANS for the programme — not a badge to decode.
const STATE: Record<HeaderProgram['status'], { label: string; dot: string; text: string; meaning: string }> = {
  ACTIVE: { label: 'Actif', dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-300', meaning: 'Les cycles s’exécutent selon le calendrier.' },
  PAUSED: { label: 'En pause', dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300', meaning: 'Aucun cycle ne s’exécute tant qu’il reste en pause.' },
  DRAFT: { label: 'Brouillon', dot: 'bg-slate-400', text: 'text-slate-600 dark:text-slate-300', meaning: 'Pas encore activé : rien n’a été assigné.' },
  COMPLETED: { label: 'Terminé', dot: 'bg-slate-400', text: 'text-slate-600 dark:text-slate-300', meaning: 'Ce programme est terminé.' },
  ARCHIVED: { label: 'Archivé', dot: 'bg-slate-400', text: 'text-slate-600 dark:text-slate-300', meaning: 'Plus aucun cycle ne s’exécute. Vous pouvez le restaurer.' },
};

/**
 * The first thing read: which programme, in which state and what that state means, how it runs, for whom, when it last ran — and what can be done. Actions follow a hierarchy: the one that
 * moves a stopped programme forward (activate, resume) is solid; a running programme needs no push, so its actions are plain; the heavy ones (duplicate, archive) wait in the menu.
 */
export function TrainingHeader({ program, actions, listHref }: { program: HeaderProgram; actions: HeaderActions; listHref: string }) {
  const state = STATE[program.status];
  const live = ['ACTIVE', 'PAUSED', 'DRAFT'].includes(program.status);
  const { canOperate, canEdit, canCreate, canDelete, pending } = actions;
  const launchDisabled = Boolean(actions.launchBlockedReason);
  const mode = modeSummary(program.mode, 'TRAINING');
  const audience = audienceSummary(program);
  const last = program.lastRunAt ? dateParts(program.lastRunAt, program.timezone) : null;

  const menu = [
    ...(canOperate && live && program.status !== 'ACTIVE' ? [{ label: 'Lancer maintenant', icon: <Zap size={15} aria-hidden />, onClick: actions.onRunNow, disabled: launchDisabled, hint: actions.launchBlockedReason ?? 'Exécute un cycle tout de suite, sans toucher au calendrier.' }] : []),
    ...(canOperate && canCreate ? [{ label: pending.duplicate ? 'Duplication…' : 'Dupliquer', icon: <Copy size={15} aria-hidden />, onClick: actions.onDuplicate, disabled: pending.duplicate, hint: 'Crée une copie en brouillon, à vérifier avant de l’activer.' }] : []),
    ...(canOperate && canDelete && program.status === 'ARCHIVED' ? [{ label: 'Restaurer', icon: <RotateCcw size={15} aria-hidden />, onClick: actions.onRestore, disabled: pending.restore, hint: 'Revient en pause : reprenez-le quand vous voulez.' }] : []),
    ...(canOperate && canDelete && program.status !== 'ARCHIVED' ? ['separator' as const, { label: 'Archiver…', icon: <Archive size={15} aria-hidden />, onClick: actions.onArchive, danger: true, hint: 'Arrête le programme ; l’historique est conservé.' }] : []),
  ];

  return (
    <header className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 dark:border-slate-800 dark:bg-slate-900">
      <Link href={listHref} className="mb-4 inline-flex min-h-8 items-center gap-1.5 rounded-lg text-sm font-medium text-slate-500 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:text-slate-100"><ArrowLeft size={15} aria-hidden />Programmes de formation</Link>

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold tracking-tight text-slate-950 sm:text-[1.75rem] dark:text-slate-100">{program.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
            <span className={`inline-flex items-center gap-2 font-semibold ${state.text}`}><span aria-hidden className={`size-2 rounded-full ${state.dot}`} />{state.label}</span>
            <span className="text-slate-600 dark:text-slate-400">{actions.suspended && program.status === 'ACTIVE' ? 'Suspendu pour toute l’organisation : aucun cycle ne s’exécute.' : state.meaning}</span>
          </p>
          {program.description && <p className="mt-2 max-w-2xl text-sm leading-5 text-slate-600 dark:text-slate-400">{program.description}</p>}
        </div>

        {canOperate && (
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {program.status === 'DRAFT' && <button type="button" onClick={actions.onActivate} className={primaryButton}><Play size={15} aria-hidden />Vérifier et activer</button>}
            {program.status === 'PAUSED' && <button type="button" onClick={actions.onResume} disabled={pending.resume} className={primaryButton}><Play size={15} aria-hidden />{pending.resume ? 'Reprise…' : 'Reprendre'}</button>}
            {program.status === 'ACTIVE' && (
              <button type="button" onClick={actions.onRunNow} disabled={launchDisabled} title={actions.launchBlockedReason ?? undefined} className={secondaryButton}><Zap size={15} aria-hidden />Lancer maintenant</button>
            )}
            {program.status === 'ACTIVE' && <button type="button" onClick={actions.onPause} disabled={pending.pause} className={secondaryButton}><Pause size={15} aria-hidden />{pending.pause ? 'Mise en pause…' : 'Mettre en pause'}</button>}
            {canEdit && program.status !== 'ARCHIVED' && <button type="button" onClick={actions.onSettings} className={secondaryButton}><Pencil size={15} aria-hidden />Paramètres</button>}
            {menu.length > 0 && <DropdownMenu ariaLabel={`Autres actions pour ${program.name}`} items={menu} triggerClassName={`${secondaryButton} w-10 px-0`} trigger={<MoreHorizontal size={18} aria-hidden />} />}
          </div>
        )}
      </div>

      <dl className="mt-6 grid grid-cols-1 gap-x-8 gap-y-4 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800">
        <Fact label="Fréquence">{cadencePhrase(program)}<span className="block text-xs font-normal text-slate-500 dark:text-slate-400">{zoneLabel(program.timezone)}</span></Fact>
        <Fact label="Destinataires">{audience.who}<span className="block text-xs font-normal text-slate-500 dark:text-slate-400">{audience.count} aujourd’hui</span></Fact>
        <Fact label="Attribution">{mode.label}</Fact>
        <Fact label="Dernière exécution">{last ? <>{last.short}<span className="block text-xs font-normal text-slate-500 dark:text-slate-400">à {last.time}</span></> : <span className="font-normal text-slate-500 dark:text-slate-400">Pas encore exécuté</span>}</Fact>
      </dl>
    </header>
  );
}
