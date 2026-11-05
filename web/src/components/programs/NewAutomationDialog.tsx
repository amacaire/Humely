"use client";

import Image from 'next/image';
import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, GraduationCap, Mail, Pencil, Repeat, ShieldCheck, Target, Users, X } from 'lucide-react';
import { browserTimeZone, isTimeZone, utcOffsetLabel, wallTimeInZoneToUtc, zoneCity } from '../../lib/geo';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { EmailRecipientsInput } from '../EmailRecipientsInput';
import { AudiencePicker, type AudienceValue } from './AudiencePicker';

const OBJECTIVES = [
  { value: 'REDUCE_CLICKS', label: 'Réduire les clics' },
  { value: 'IMPROVE_REPORTING', label: 'Améliorer le signalement' },
  { value: 'TEST_TEAM', label: 'Évaluer une équipe' },
  { value: 'RAISE_AWARENESS', label: 'Sensibilisation générale' },
];

const FREQUENCIES = [
  { value: 'WEEKLY', label: 'Chaque semaine' },
  { value: 'BIWEEKLY', label: 'Toutes les 2 semaines' },
  { value: 'MONTHLY', label: 'Chaque mois' },
  { value: 'QUARTERLY', label: 'Chaque trimestre' },
];

const TRAINING_OPTIONS = [
  { value: 'AFTER_INTERACTION', label: 'Après un clic ou une saisie' },
  { value: 'ALWAYS', label: 'Pour tous les destinataires' },
  { value: 'NONE', label: 'Aucune formation' },
];

function nextSessionDefault() {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  date.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:00`;
}

/** What the dialog needs to pre-fill an edit — the shape GET /awareness-programs/:id actually returns (a
 * superset of this). `status` decides whether scheduling fields are locked, same rule the API itself enforces. */
export type AutomationEditTarget = {
  id: string;
  name: string;
  description: string;
  objective: string;
  frequency: string;
  audienceType: 'ALL_EMPLOYEES' | 'GROUP' | 'SELECTION';
  groupId: string | null;
  groupIds: string[];
  employeeIds: string[];
  trainingStrategy: string;
  mode: 'MANUAL_APPROVAL' | 'AUTOMATIC';
  sendReportEmail: boolean;
  reportRecipients: string[];
  status: string;
};

type StepKey = 'info' | 'cadence' | 'audience' | 'training' | 'validation' | 'report' | 'recap';

const STEPS: { key: StepKey; title: string; hint: string; icon: typeof Target }[] = [
  { key: 'info', title: 'Informations', hint: 'Le nom et l’objectif de cette automatisation.', icon: Target },
  { key: 'cadence', title: 'Cadence', hint: 'À quelle fréquence, et à partir de quand.', icon: Repeat },
  { key: 'audience', title: 'Audience', hint: 'Qui est concerné par chaque cycle.', icon: Users },
  { key: 'training', title: 'Formation après simulation', hint: 'Que se passe-t-il après un clic.', icon: GraduationCap },
  { key: 'validation', title: 'Approbation', hint: 'Qui valide l’envoi de chaque campagne — manuellement, ou automatiquement.', icon: ShieldCheck },
  { key: 'report', title: 'Rapport par e-mail', hint: 'Qui reçoit le rapport PDF de chaque campagne, à la fin de sa période d’observation.', icon: Mail },
  { key: 'recap', title: 'Récapitulatif', hint: 'Vérifiez avant d’enregistrer.', icon: CheckCircle2 },
];

// Same chrome and class names as QuickStartDialog — this is deliberately its sibling, not a new visual language.
const inputClass = 'h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 disabled:cursor-not-allowed disabled:opacity-50';
const primaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 hover:bg-violet-500 disabled:opacity-50';
const secondaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:border-violet-200 hover:text-violet-700 disabled:opacity-50';
const cardChoiceClass = (active: boolean, disabled: boolean) => `rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 ${active ? 'border-violet-400 bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300' : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'} ${disabled ? 'hover:border-slate-200 dark:hover:border-slate-800' : ''}`;

function StepShell({ icon: Icon, title, hint, children }: { icon: typeof Target; title: string; hint: string; children: ReactNode }) {
  return (
    <section className="space-y-5">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-700"><Icon size={20} aria-hidden /></span>
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">{title}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function LockedNotice() {
  return (
    <p className="flex items-center gap-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 px-3.5 py-2.5 text-xs font-medium text-amber-700 dark:text-amber-400"><AlertTriangle size={13} className="shrink-0" aria-hidden />Mettez l’automatisation en pause pour modifier sa cadence, son audience ou sa formation après simulation.</p>
  );
}

function RecapRow({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">{label}</p>
        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{value}</p>
      </div>
      <button type="button" onClick={onEdit} className="flex shrink-0 items-center gap-1 text-xs font-semibold text-violet-600 hover:underline"><Pencil size={12} aria-hidden />Modifier</button>
    </div>
  );
}

const emptyAudience: AudienceValue = { type: 'ALL_EMPLOYEES', groupIds: [], employeeIds: [] };

/** A single-group legacy program (set by the old flat edit form, before this dialog existed) is just a
 * SELECTION of one group as far as AudiencePicker is concerned — it has no separate "GROUP" concept. */
function audienceFromProgram(program: AutomationEditTarget): AudienceValue {
  if (program.audienceType === 'SELECTION') return { type: 'SELECTION', groupIds: program.groupIds, employeeIds: program.employeeIds };
  if (program.audienceType === 'GROUP' && program.groupId) return { type: 'SELECTION', groupIds: [program.groupId], employeeIds: [] };
  return { type: 'ALL_EMPLOYEES', groupIds: [], employeeIds: [] };
}

/**
 * Creating OR editing a simulation automation — same step-by-step modal either way, the same visual language as
 * the "Démarrage rapide" dialog (QuickStartDialog), rather than a dedicated full page: it keeps the person in
 * the context of the list (or program) they were just looking at. Pass `program` to edit it in place (PATCH)
 * instead of creating a new one (POST); closing (✕ or Échap) simply abandons any unsaved change either way.
 */
export function NewAutomationDialog({ open, onClose, program }: { open: boolean; onClose: () => void; program?: AutomationEditTarget | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canAutomate = hasPermission('programs.automate');
  const isEdit = Boolean(program);
  const schedulingLocked = isEdit && program?.status === 'ACTIVE';

  const { data: organization } = useQuery<{ timezone: string }>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me'), enabled: open && !isEdit });
  // The date and hour typed are the ORGANISATION's (Paramètres → Général), not the browser's: the program then runs at that local hour.
  const orgZone = organization?.timezone && isTimeZone(organization.timezone) ? organization.timezone : (browserTimeZone() ?? 'Europe/Paris');

  // Lazy initializers, read straight from `program` — deliberately NOT synced via an effect. The caller only ever
  // mounts this dialog while `open` (see ProgramsView.tsx / the program detail page: `{open && <...>}`), so every
  // time it opens is a fresh mount, and a fresh mount is exactly when this should (re-)compute from the current
  // program. That also fixes a subtler bug a `useState(() => Date.now())` for `now` below would otherwise have had
  // under a "stays mounted, just hidden" model: it would only ever capture the page's very first load time, not
  // the moment this particular time this dialog was actually opened.
  const [name, setName] = useState(() => program?.name ?? '');
  const [description, setDescription] = useState(() => program?.description ?? '');
  const [objective, setObjective] = useState(() => program?.objective ?? 'RAISE_AWARENESS');
  const [frequency, setFrequency] = useState(() => program?.frequency ?? 'MONTHLY');
  const [startAtLocal, setStartAtLocal] = useState(nextSessionDefault);
  const [trainingStrategy, setTrainingStrategy] = useState(() => program?.trainingStrategy ?? 'AFTER_INTERACTION');
  const [mode, setMode] = useState<'MANUAL_APPROVAL' | 'AUTOMATIC'>(() => program?.mode ?? 'MANUAL_APPROVAL');
  const [acknowledged, setAcknowledged] = useState(false);
  const [audience, setAudience] = useState<AudienceValue>(() => (program ? audienceFromProgram(program) : emptyAudience));
  const [sendReportEmail, setSendReportEmail] = useState(() => program?.sendReportEmail ?? false);
  const [reportRecipients, setReportRecipients] = useState<string[]>(() => program?.reportRecipients ?? []);
  // Editing opens straight on the récapitulatif (see RecapRow's own "Modifier" links below) — the point of editing
  // an already-running automation is to change one setting, not to be walked back through the whole creation wizard.
  // All dots start reachable too, so the progress bar doubles as free navigation between settings.
  const [stepIndex, setStepIndex] = useState(() => (isEdit ? STEPS.length - 1 : 0));
  const [maxReached, setMaxReached] = useState(() => (isEdit ? STEPS.length - 1 : 0));
  const [now] = useState(() => Date.now());

  const close = () => onClose();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `close` is stable enough for a dialog lifecycle hook
  }, []);

  const create = useMutation({
    mutationFn: () =>
      apiFetch<{ id: string }>('/awareness-programs', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description,
          objective,
          frequency,
          startAt: wallTimeInZoneToUtc(startAtLocal, orgZone).toISOString(),
          timezone: orgZone,
          audienceType: audience.type,
          ...(audience.type === 'SELECTION' ? { groupIds: audience.groupIds, employeeIds: audience.employeeIds } : {}),
          trainingStrategy,
          mode,
          acknowledgedAutomation: acknowledged,
          sendReportEmail,
          reportRecipients: sendReportEmail ? reportRecipients : undefined,
        }),
      }),
    onSuccess: (created) => {
      toast.success('Automatisation créée — vérifiez l’aperçu avant de l’activer.');
      onClose();
      router.push(`/automatisation/${created.id}`);
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Création impossible'),
  });

  const update = useMutation({
    mutationFn: async () => {
      await apiFetch(`/awareness-programs/${program!.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          description,
          objective,
          ...(schedulingLocked ? {} : {
            frequency,
            audienceType: audience.type,
            ...(audience.type === 'SELECTION' ? { groupIds: audience.groupIds, employeeIds: audience.employeeIds } : {}),
            trainingStrategy,
          }),
          sendReportEmail,
          reportRecipients: sendReportEmail ? reportRecipients : [],
        }),
      });
      // Deliberately a second, separate call — the API keeps mode-switching behind its own endpoint and
      // permission (programs.automate), never a side effect of the generic PATCH above (see the controller's
      // own doc comment on POST :id/mode). Only fired when the step was actually touched.
      if (mode !== program!.mode) {
        await apiFetch(`/awareness-programs/${program!.id}/mode`, { method: 'POST', body: JSON.stringify({ mode, acknowledgedAutomation: mode === 'AUTOMATIC' ? acknowledged : true }) });
      }
    },
    onSuccess: () => {
      toast.success('Automatisation mise à jour.');
      void queryClient.invalidateQueries({ queryKey: ['awareness-program', program!.id] });
      void queryClient.invalidateQueries({ queryKey: ['awareness-programs'] });
      onClose();
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Mise à jour impossible'),
  });
  const save = isEdit ? update : create;

  if (!open) return null;

  const audienceReady = audience.type === 'ALL_EMPLOYEES' || audience.groupIds.length + audience.employeeIds.length > 0;
  // When editing without `programs.automate`, the step is read-only (see its render below) — nothing is being
  // proposed, so there is nothing to block navigation on, regardless of what `mode` happens to already be.
  const approvalLocked = isEdit && !canAutomate;
  const automationReady = approvalLocked || mode === 'MANUAL_APPROVAL' || acknowledged;
  const startDate = wallTimeInZoneToUtc(startAtLocal, orgZone);
  const startValid = isEdit || (!Number.isNaN(startDate.getTime()) && startDate.getTime() > now);
  const objectiveLabel = OBJECTIVES.find((o) => o.value === objective)?.label ?? '';
  const frequencyLabel = FREQUENCIES.find((f) => f.value === frequency)?.label ?? '';
  const trainingLabel = TRAINING_OPTIONS.find((o) => o.value === trainingStrategy)?.label ?? '';

  const stepValid: Record<StepKey, boolean> = {
    info: name.trim().length > 0,
    cadence: startValid,
    audience: audienceReady,
    training: true,
    validation: automationReady,
    report: !sendReportEmail || reportRecipients.length > 0,
    recap: true,
  };
  const stepError: Partial<Record<StepKey, string>> = {
    info: 'Donnez un nom à cette automatisation.',
    cadence: 'Choisissez une date et une heure dans le futur.',
    audience: 'Choisissez au moins un groupe ou une personne.',
    validation: 'Cochez la case pour confirmer l’envoi automatique.',
    report: 'Ajoutez au moins un destinataire, ou désactivez l’envoi du rapport.',
  };

  const last = STEPS.length - 1;
  const current = STEPS[stepIndex];
  const isLast = stepIndex === last;
  const goTo = (i: number) => { setStepIndex(i); setMaxReached((m) => Math.max(m, i)); };
  const next = () => stepValid[current.key] && goTo(Math.min(last, stepIndex + 1));
  const jump = (key: StepKey) => goTo(STEPS.findIndex((s) => s.key === key));

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="new-automation-title" className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white dark:bg-slate-900 shadow-2xl shadow-indigo-900/20">
        <header className="relative shrink-0 overflow-hidden bg-gradient-to-br from-violet-100 via-indigo-50 to-amber-50 px-7 pb-5 pt-6">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-amber-200/60 blur-3xl" />
          <button type="button" onClick={close} aria-label="Fermer" className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/80 dark:bg-slate-900 text-slate-500 dark:text-slate-400 shadow-sm outline-none hover:bg-white dark:hover:bg-slate-900 hover:text-slate-800 dark:hover:text-slate-200 focus-visible:ring-2 focus-visible:ring-violet-400">
            <X size={17} aria-hidden />
          </button>
          {/* Mascot right before the text (mirrored artwork: body turned toward the right, facing the text). It sits
             on the left, well clear of the ✕ button at the top right, so the header only needs its normal top
             padding — same as QuickStartDialog's own header. */}
          <div className="relative flex items-end gap-5">
            <Image src="/brand/mascot/mascot-automation-hq.png" alt="" width={896} height={1200} unoptimized className="-mb-2 h-28 w-auto shrink-0 drop-shadow-lg" />
            <div className="min-w-0 pb-1">
              <h2 id="new-automation-title" className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{isEdit ? 'Modifier l’automatisation' : 'Nouvelle automatisation'}</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{isEdit ? program?.name : 'Une campagne de phishing à chaque cycle, adaptée aux résultats observés.'}</p>
            </div>
          </div>
          <ol className="relative mt-5 flex gap-2" aria-label="Étapes">
            {STEPS.map((s, i) => {
              const active = i === stepIndex;
              const reachable = i <= maxReached;
              return (
                <li key={s.key} className="flex-1">
                  <button type="button" disabled={!reachable} onClick={() => goTo(i)} aria-current={active ? 'step' : undefined} className={`h-1.5 w-full rounded-full transition-colors ${active ? 'bg-violet-600' : i < stepIndex ? 'bg-violet-300' : 'bg-white/70 dark:bg-slate-900'} disabled:cursor-default`}>
                    <span className="sr-only">{s.title}{active ? ' (étape actuelle)' : i < stepIndex ? ' (complétée)' : ''}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </header>

        <div className="flex-1 overflow-y-auto px-7 py-6">
          {current.key === 'info' && (
            <StepShell icon={current.icon} title={current.title} hint={current.hint}>
              <div className="space-y-4">
                <div>
                  <label htmlFor="automation-name" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">Nom de l’automatisation</label>
                  <input id="automation-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Simulation mensuelle" autoFocus className={inputClass} />
                </div>
                <div>
                  <label htmlFor="automation-description" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">Description (facultatif)</label>
                  <textarea id="automation-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className={inputClass.replace('h-11', 'py-2.5')} />
                </div>
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">Objectif</p>
                  <div role="radiogroup" aria-label="Objectif" className="grid gap-2 sm:grid-cols-2">
                    {OBJECTIVES.map((o) => (
                      <button key={o.value} type="button" role="radio" aria-checked={objective === o.value} onClick={() => setObjective(o.value)} className={cardChoiceClass(objective === o.value, false)}>{o.label}</button>
                    ))}
                  </div>
                </div>
              </div>
            </StepShell>
          )}

          {current.key === 'cadence' && (
            <StepShell icon={current.icon} title={current.title} hint={current.hint}>
              <div className="space-y-4">
                {schedulingLocked && <LockedNotice />}
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">Fréquence des campagnes</p>
                  <div role="radiogroup" aria-label="Fréquence" className="grid gap-2 sm:grid-cols-2">
                    {FREQUENCIES.map((f) => (
                      <button key={f.value} type="button" role="radio" aria-checked={frequency === f.value} disabled={schedulingLocked} onClick={() => setFrequency(f.value)} className={cardChoiceClass(frequency === f.value, schedulingLocked)}>{f.label}</button>
                    ))}
                  </div>
                </div>
                {isEdit ? (
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">La prochaine campagne est recalculée automatiquement à la même heure que la précédente.</p>
                ) : (
                  <div>
                    <label htmlFor="automation-start" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">Première campagne</label>
                    <input id="automation-start" type="datetime-local" value={startAtLocal} onChange={(e) => setStartAtLocal(e.target.value)} aria-invalid={!startValid} className={`${inputClass} max-w-xs`} />
                    <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">Heure de {zoneCity(orgZone)} ({utcOffsetLabel(orgZone)}), le fuseau de l’organisation (Paramètres → Général). Les cycles suivants partent à la même heure locale.</p>
                    {!startValid && <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-amber-600"><AlertTriangle size={12} aria-hidden />La date doit être dans le futur.</p>}
                  </div>
                )}
              </div>
            </StepShell>
          )}

          {current.key === 'audience' && (
            <StepShell icon={current.icon} title={current.title} hint={current.hint}>
              <div className="space-y-4">
                {schedulingLocked && <LockedNotice />}
                <fieldset disabled={schedulingLocked} className={schedulingLocked ? 'opacity-50' : ''}>
                  <AudiencePicker value={audience} onChange={setAudience} />
                </fieldset>
                {audience.type === 'SELECTION' && !audienceReady && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-amber-600"><AlertTriangle size={12} aria-hidden />Choisissez au moins un groupe ou une personne.</p>
                )}
              </div>
            </StepShell>
          )}

          {current.key === 'training' && (
            <StepShell icon={current.icon} title={current.title} hint={current.hint}>
              <div className="space-y-5">
                {schedulingLocked && <LockedNotice />}
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">Formation après simulation</p>
                  <select value={trainingStrategy} disabled={schedulingLocked} onChange={(e) => setTrainingStrategy(e.target.value)} className={inputClass}>
                    {TRAINING_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
              </div>
            </StepShell>
          )}

          {current.key === 'validation' && (
            <StepShell icon={current.icon} title={current.title} hint={current.hint}>
              <div className="space-y-4">
                {approvalLocked ? (
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">Seul le propriétaire de l’organisation peut changer ce réglage. Validation actuelle : {mode === 'AUTOMATIC' ? 'automatique' : 'manuelle'}.</p>
                ) : (
                  <>
                    <div role="radiogroup" aria-label="Validation des campagnes" className="grid gap-2 sm:grid-cols-2">
                      <button type="button" role="radio" aria-checked={mode === 'MANUAL_APPROVAL'} onClick={() => setMode('MANUAL_APPROVAL')} className={cardChoiceClass(mode === 'MANUAL_APPROVAL', false)}>
                        <span className="block">Je valide chaque campagne avant l’envoi</span>
                        <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-400">Rien ne part sans votre accord.</span>
                      </button>
                      <button type="button" role="radio" aria-checked={mode === 'AUTOMATIC'} disabled={!canAutomate} onClick={() => setMode('AUTOMATIC')} className={cardChoiceClass(mode === 'AUTOMATIC', !canAutomate)} title={canAutomate ? undefined : 'Réservé au propriétaire de l’organisation'}>
                        <span className="block">Envoi automatique</span>
                        <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-400">{canAutomate ? 'Chaque campagne part sans intervention.' : 'Propriétaire uniquement.'}</span>
                      </button>
                    </div>
                    {mode === 'AUTOMATIC' && (
                      <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] font-medium text-amber-800">
                        <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} className="mt-0.5" />
                        <span>Je comprends que ce programme enverra des campagnes sans validation. Je peux le mettre en pause à tout moment.</span>
                      </label>
                    )}
                  </>
                )}
              </div>
            </StepShell>
          )}

          {current.key === 'report' && (
            <StepShell icon={current.icon} title={current.title} hint={current.hint}>
              <div className="space-y-4">
                <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                  <span>
                    <span className="block text-sm font-semibold text-slate-800 dark:text-slate-200">Envoyer le rapport par e-mail</span>
                    <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">Le rapport PDF de chaque campagne générée par cette automatisation partira automatiquement aux adresses ci-dessous à la fin de sa période d’observation (7 jours après son envoi par défaut), le temps que les destinataires réagissent.</span>
                  </span>
                  <input type="checkbox" checked={sendReportEmail} onChange={(e) => setSendReportEmail(e.target.checked)} className="h-5 w-5 shrink-0 accent-violet-600" />
                </label>
                {sendReportEmail && (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">Destinataires du rapport</p>
                    <EmailRecipientsInput value={reportRecipients} onChange={setReportRecipients} />
                    <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">{reportRecipients.length === 0 ? 'Aucun destinataire : ajoutez au moins une adresse.' : `${reportRecipients.length} destinataire${reportRecipients.length > 1 ? 's' : ''}.`}</p>
                  </div>
                )}
              </div>
            </StepShell>
          )}

          {current.key === 'recap' && (
            <StepShell icon={current.icon} title={current.title} hint={current.hint}>
              <div className="space-y-4">
                <dl className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                  <RecapRow label="Nom" value={name || '—'} onEdit={() => jump('info')} />
                  <RecapRow label="Objectif" value={objectiveLabel} onEdit={() => jump('info')} />
                  <RecapRow label="Cadence" value={frequencyLabel} onEdit={() => jump('cadence')} />
                  {!isEdit && <RecapRow label="Première campagne" value={startValid ? startDate.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : 'À corriger'} onEdit={() => jump('cadence')} />}
                  <RecapRow label="Audience" value={audience.type === 'ALL_EMPLOYEES' ? 'Tout le personnel' : `${audience.groupIds.length} groupe(s), ${audience.employeeIds.length} personne(s)`} onEdit={() => jump('audience')} />
                  <RecapRow label="Formation après simulation" value={trainingLabel} onEdit={() => jump('training')} />
                  <RecapRow label="Validation" value={mode === 'MANUAL_APPROVAL' ? 'Manuelle — chaque campagne validée avant l’envoi' : 'Automatique'} onEdit={() => jump('validation')} />
                  <RecapRow label="Rapport par e-mail" value={sendReportEmail ? `${reportRecipients.length} destinataire${reportRecipients.length > 1 ? 's' : ''}` : 'Non envoyé'} onEdit={() => jump('report')} />
                </dl>
                <p className="text-xs text-slate-400 dark:text-slate-500">{isEdit ? 'Les changements s’appliquent immédiatement.' : 'L’automatisation démarre en brouillon : vous pourrez vérifier l’aperçu de la première campagne avant qu’elle ne parte.'}</p>
              </div>
            </StepShell>
          )}
        </div>

        <footer className={`flex shrink-0 flex-wrap items-center gap-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800 px-7 py-4 ${isEdit && !isLast ? 'justify-end' : 'justify-between'}`}>
          {!(isEdit && !isLast) && (
            <button type="button" onClick={() => setStepIndex((i) => Math.max(0, i - 1))} disabled={stepIndex === 0} className={secondaryClass}>
              <ArrowLeft size={15} aria-hidden />Précédent
            </button>
          )}
          {isEdit && !isLast ? (
            <div className="text-right">
              <button type="button" onClick={() => stepValid[current.key] && goTo(last)} disabled={!stepValid[current.key]} className={primaryClass}>Retour au récapitulatif<ArrowRight size={15} aria-hidden /></button>
              {!stepValid[current.key] && <p className="mt-1.5 text-xs font-medium text-amber-600">{stepError[current.key]}</p>}
            </div>
          ) : !isLast ? (
            <div className="text-right">
              <button type="button" onClick={next} disabled={!stepValid[current.key]} className={primaryClass}>Suivant<ArrowRight size={15} aria-hidden /></button>
              {!stepValid[current.key] && <p className="mt-1.5 text-xs font-medium text-amber-600">{stepError[current.key]}</p>}
            </div>
          ) : (
            <button type="button" onClick={() => save.mutate()} disabled={save.isPending} className={primaryClass}>{save.isPending ? 'Enregistrement…' : isEdit ? 'Enregistrer les modifications' : 'Créer l’automatisation'}</button>
          )}
        </footer>
      </div>
    </div>
  );
}
