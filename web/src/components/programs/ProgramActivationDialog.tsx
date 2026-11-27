"use client";

import Link from 'next/link';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { Modal } from '../ui/Modal';
import type { Program } from './program-types';
import { audienceSummary, cadencePhrase, formatNextRun, modeSummary, zoneLabel } from './program-schedule';

// The same words as the creation wizard's recap (NewTrainingProgramDialog.tsx), so a setting is called the same thing where it is chosen and where it is checked.
const DEADLINE = (days: number | null) => (days ? `${days} jours pour la terminer` : 'Aucune échéance');
const REMINDER = (days: number | null) => (days ? `Relance après ${days} jours sans la terminer` : 'Aucune relance');

type Detail = Program & {
  weeklyCap: number;
  deadlineDays: number | null;
  reminderAfterDays: number | null;
  poolMode: 'MANUAL' | 'AUTO';
  trainingIds: string[];
  riskFocus: boolean;
  welcomeNewHires: boolean;
};
type NextRunPreview = { nextRunAt: string | null; blocked: boolean; reason?: string; audienceCount: number; willAssign?: number; byTraining?: Array<{ trainingId: string; title: string; count: number }> };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-0.5 py-3 sm:grid-cols-[11rem_minmax(0,1fr)]">
      <dt className="text-sm text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="min-w-0 text-sm font-medium text-slate-900 dark:text-slate-100">{children}</dd>
    </div>
  );
}

/**
 * "Vérifier et activer": what the programme will do, read from the saved programme and from the real preview of its first cycle (GET /:id and /:id/next-run — the same two
 * calls as the programme page), before anything starts. Nothing here is computed or invented; activating is the same POST as on the programme page.
 */
export function ProgramActivationDialog({ program, open, onClose, onActivate, pending, editHref }: { program: Program | null; open: boolean; onClose: () => void; onActivate: () => void; pending: boolean; editHref: string }) {
  const id = program?.id;
  const detail = useQuery<Detail>({ queryKey: ['awareness-program', id], queryFn: () => apiFetch(`/awareness-programs/${id}`), enabled: open && Boolean(id) });
  const preview = useQuery<NextRunPreview>({ queryKey: ['awareness-program-next-run', id], queryFn: () => apiFetch(`/awareness-programs/${id}/next-run`), enabled: open && Boolean(id) });
  const loading = detail.isLoading || preview.isLoading;
  const failed = detail.isError || preview.isError;
  const d = detail.data;
  const next = preview.data;
  const blocked = Boolean(next?.blocked);
  const zone = program?.timezone || 'Europe/Paris';
  const first = next?.nextRunAt ?? d?.startAt ?? program?.startAt ?? null;
  const firstWhen = first ? formatNextRun(first, zone, new Date()) : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Vérifier avant d’activer"
      description={program ? `« ${program.name} » ne fera rien tant que vous ne l’avez pas activé.` : undefined}
      width="lg"
      footer={<>
        <Link href={editHref} className="mr-auto inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-slate-600 underline-offset-2 hover:underline dark:text-slate-300">Modifier d’abord</Link>
        <button type="button" onClick={onClose} className="inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Annuler</button>
        <button type="button" onClick={onActivate} disabled={pending || loading || failed || blocked} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50">
          {pending && <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" />}{pending ? 'Activation…' : 'Activer le programme'}
        </button>
      </>}
    >
      {program && loading && <div role="status" className="space-y-3"><span className="sr-only">Chargement de la configuration…</span>{[0, 1, 2, 3].map((i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />)}</div>}
      {program && failed && <p role="alert" className="flex items-start gap-2 text-sm text-rose-700 dark:text-rose-300"><AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />La configuration n’a pas pu être chargée. Fermez cette fenêtre et réessayez dans un instant.</p>}
      {program && d && next && (
        <>
          <dl className="divide-y divide-slate-100 dark:divide-slate-800">
            <Row label="Nom">{d.name}</Row>
            <Row label="Fréquence">{cadencePhrase(d)} <span className="font-normal text-slate-500 dark:text-slate-400">· {zoneLabel(d.timezone)}</span></Row>
            <Row label="Destinataires">{audienceSummary(d).who} <span className="font-normal text-slate-500 dark:text-slate-400">· {audienceSummary(d).count} aujourd’hui</span></Row>
            <Row label="Attribution">{modeSummary(d.mode, 'TRAINING').label}<span className="block text-xs font-normal text-slate-500 dark:text-slate-400">{modeSummary(d.mode, 'TRAINING').hint}</span></Row>
            <Row label="Formations">{d.poolMode === 'AUTO' ? 'Choisies par Humely selon l’historique de chacun' : `${d.trainingIds.length} formation${d.trainingIds.length > 1 ? 's' : ''} sélectionnée${d.trainingIds.length > 1 ? 's' : ''}`}</Row>
            <Row label="Règles">
              <span className="block">Au plus {d.weeklyCap} formation{d.weeklyCap > 1 ? 's' : ''} par personne et par semaine, tous programmes confondus</span>
              <span className="block text-slate-600 dark:text-slate-300">{DEADLINE(d.deadlineDays)} · {REMINDER(d.reminderAfterDays)}</span>
              {d.riskFocus && <span className="block text-slate-600 dark:text-slate-300">Priorité aux personnes à risque élevé ou non mesurées</span>}
              {d.mode === 'AUTOMATIC' && d.welcomeNewHires && <span className="block text-slate-600 dark:text-slate-300">Nouvelles recrues accueillies sans attendre le prochain cycle</span>}
            </Row>
            <Row label="Première session">{firstWhen ? <>{firstWhen.dayLong} à {firstWhen.time} <span className="font-normal text-slate-500 dark:text-slate-400">· {firstWhen.relative} · {zoneLabel(zone)}</span></> : 'Dès l’activation'}</Row>
          </dl>

          {blocked
            ? <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3.5 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"><AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />{next.reason ?? 'Aucune formation ou aucune personne ne permet de lancer ce cycle.'} Corrigez la configuration avant d’activer.</p>
            : <p className="mt-4 rounded-xl bg-slate-50 p-3.5 text-sm leading-6 text-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
              {d.mode === 'AUTOMATIC'
                ? <>Au premier cycle, <strong>{next.willAssign ?? 0} formation{(next.willAssign ?? 0) > 1 ? 's' : ''}</strong> {(next.willAssign ?? 0) > 1 ? 'seraient assignées' : 'serait assignée'} sur {next.audienceCount} personne{next.audienceCount > 1 ? 's' : ''} concernée{next.audienceCount > 1 ? 's' : ''}.</>
                : <>Au premier cycle, <strong>{next.willAssign ?? 0} formation{(next.willAssign ?? 0) > 1 ? 's' : ''}</strong> {(next.willAssign ?? 0) > 1 ? 'vous seraient proposées' : 'vous serait proposée'} pour validation, sur {next.audienceCount} personne{next.audienceCount > 1 ? 's' : ''} concernée{next.audienceCount > 1 ? 's' : ''}.</>}
              {' '}<span className="text-slate-500 dark:text-slate-400">Aperçu calculé sur l’historique réel ; rien n’est envoyé avant l’activation.</span>
            </p>}
        </>
      )}
    </Modal>
  );
}
