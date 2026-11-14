"use client";

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, FileEdit, Pencil, Rocket, X } from 'lucide-react';
import { browserTimeZone, isTimeZone, utcOffsetLabel, wallTimeInZoneToUtc, zoneCity } from '../../lib/geo';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmailRecipientsInput } from '../EmailRecipientsInput';
import { AudiencePicker, type AudienceValue } from './AudiencePicker';

const FREQUENCIES = [
  { value: 'WEEKLY', label: 'Chaque semaine' },
  { value: 'BIWEEKLY', label: 'Toutes les 2 semaines' },
  { value: 'MONTHLY', label: 'Chaque mois' },
  { value: 'QUARTERLY', label: 'Chaque trimestre' },
];

const TRAINING_OPTIONS = [
  { value: 'AFTER_INTERACTION', label: 'Après un clic ou une saisie' },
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

// `label`: the short name the stepper shows for the current step; the others are numbered (the full title is read by screen readers).
const STEPS: { key: StepKey; label: string; title: string; hint: string }[] = [
  { key: 'info', label: 'Informations', title: 'Informations', hint: 'Comment identifier cette automatisation dans la liste.' },
  { key: 'cadence', label: 'Cadence', title: 'Cadence', hint: 'À quelle fréquence, et à partir de quand. Les envois partent pendant les heures d’envoi de l’organisation (Paramètres → Général).' },
  { key: 'audience', label: 'Audience', title: 'Audience', hint: 'Qui est concerné par chaque cycle.' },
  { key: 'training', label: 'Formation', title: 'Formation après simulation', hint: 'Que se passe-t-il après un clic.' },
  { key: 'validation', label: 'Approbation', title: 'Approbation', hint: 'Qui valide l’envoi de chaque campagne — manuellement, ou automatiquement.' },
  { key: 'report', label: 'Rapport', title: 'Rapport par e-mail', hint: 'Qui reçoit le rapport PDF de chaque campagne, à la fin de sa période d’observation.' },
  { key: 'recap', label: 'Récapitulatif', title: 'Récapitulatif', hint: 'Vérifiez avant de valider : chaque ligne se modifie d’un clic.' },
];

// Same chrome as NewCampaignDialog (campaign-wizard) — one visual language across every multi-step dialog.
const inputClass = 'h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 disabled:cursor-not-allowed disabled:opacity-50';
const primaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 hover:bg-violet-500 disabled:opacity-50';
const secondaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:border-violet-200 hover:text-violet-700 dark:hover:border-violet-500/40 dark:hover:text-violet-300 disabled:opacity-40';
const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400';
const cardChoiceClass = (active: boolean, disabled: boolean) => `rounded-xl border px-3.5 py-3 text-left text-sm font-semibold outline-offset-2 transition focus-visible:outline-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 ${active ? 'border-violet-400 bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300' : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'} ${disabled ? 'hover:border-slate-200 dark:hover:border-slate-800' : ''}`;

/** One step: its title (focused when the step opens, so a screen reader announces it) and what it is for. */
function StepShell({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="space-y-5" aria-labelledby="wizard-step-title">
      <div>
        <h3 id="wizard-step-title" tabIndex={-1} className="text-base font-semibold text-slate-950 outline-none dark:text-slate-100">{title}</h3>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{hint}</p>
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
        <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</dt>
        <dd className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{value}</dd>
      </div>
      <button type="button" onClick={onEdit} aria-label={`Modifier : ${label}`} className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300 dark:hover:bg-violet-500/10"><Pencil size={12} aria-hidden />Modifier</button>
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
/** The name is already taken by another live programme of this organisation (same rule as the API: case and spaces ignored). */
function nameTakenBy(list: Array<{ id: string; name: string; status: string }> | undefined, name: string, exceptId?: string) {
  const normalize = (v: string) => v.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
  const wanted = normalize(name);
  if (!wanted || !list) return false;
  return list.some((p) => p.status !== 'ARCHIVED' && p.id !== exceptId && normalize(p.name) === wanted);
}

export function NewAutomationDialog({ open, onClose, program }: { open: boolean; onClose: () => void; program?: AutomationEditTarget | null }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canAutomate = hasPermission('programs.automate');
  const canActivate = hasPermission('programs.activate');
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
  // The live programmes of the organisation, to refuse a name already in use before the server does.
  const { data: existingPrograms } = useQuery<Array<{ id: string; name: string; status: string }>>({ queryKey: ['awareness-programs'], queryFn: () => apiFetch('/awareness-programs'), enabled: open });
  const duplicateName = nameTakenBy(existingPrograms, name, program?.id);
  const [description, setDescription] = useState(() => program?.description ?? '');
  const [frequency, setFrequency] = useState(() => program?.frequency ?? 'MONTHLY');
  const [startAtLocal, setStartAtLocal] = useState(nextSessionDefault);
  const [trainingStrategy, setTrainingStrategy] = useState(() => (program?.trainingStrategy === 'ALWAYS' ? 'AFTER_INTERACTION' : program?.trainingStrategy) ?? 'AFTER_INTERACTION'); // « Pour tous » never did anything different from after a click: removed
  const [mode, setMode] = useState<'MANUAL_APPROVAL' | 'AUTOMATIC'>(() => program?.mode ?? 'MANUAL_APPROVAL');
  const [acknowledged, setAcknowledged] = useState(false);
  // Creation only: keep it as a draft to check the preview first, or switch it on right away (still one operation for the person).
  const [activation, setActivation] = useState<'DRAFT' | 'ACTIVATE'>('DRAFT');
  const [attempted, setAttempted] = useState<StepKey | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [audience, setAudience] = useState<AudienceValue>(() => (program ? audienceFromProgram(program) : emptyAudience));
  const [sendReportEmail, setSendReportEmail] = useState(() => program?.sendReportEmail ?? false);
  const [reportRecipients, setReportRecipients] = useState<string[]>(() => program?.reportRecipients ?? []);
  // Editing opens straight on the récapitulatif (see RecapRow's own "Modifier" links below) — the point of editing
  // an already-running automation is to change one setting, not to be walked back through the whole creation wizard.
  // All dots start reachable too, so the progress bar doubles as free navigation between settings.
  const [stepIndex, setStepIndex] = useState(() => (isEdit ? STEPS.length - 1 : 0));
  const [maxReached, setMaxReached] = useState(() => (isEdit ? STEPS.length - 1 : 0));
  const [now] = useState(() => Date.now());

  // Leaving a started automation is confirmed first; the confirmation closes itself on Échap (Modal), so this handler steps aside while it is open.
  const dirty = isEdit ? maxReached !== STEPS.length - 1 || stepIndex !== STEPS.length - 1 : name.trim() !== '' || maxReached > 0;
  const requestClose = () => (dirty ? setConfirmClose(true) : onClose());
  const escape = useRef<() => void>(() => {});
  useEffect(() => { escape.current = () => { if (!confirmClose) requestClose(); }; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') escape.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Focus onto each step's title when the step changes, so a screen reader announces it.
  useEffect(() => { if (open) document.getElementById('wizard-step-title')?.focus(); }, [open, stepIndex]);

  // Creating is one operation from the person's side; "activate" is the existing POST .../activate right after, so every rule of
  // activation (status, audience reaching someone) applies unchanged. If it is refused, the automation exists as a draft.
  const create = useMutation({
    mutationFn: async (): Promise<{ id: string; name: string; activated: boolean; activationError: string | null }> => {
      const created = await apiFetch<{ id: string; name: string }>('/awareness-programs', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description,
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
      });
      if (activation !== 'ACTIVATE') return { ...created, activated: false, activationError: null };
      try {
        await apiFetch(`/awareness-programs/${created.id}/activate`, { method: 'POST' });
        return { ...created, activated: true, activationError: null };
      } catch (cause) {
        return { ...created, activated: false, activationError: cause instanceof Error ? cause.message : 'Activation impossible' };
      }
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['awareness-programs'] });
      if (created.activationError) toast.error(`« ${created.name} » est enregistrée en brouillon, mais l’activation a échoué : ${created.activationError}`);
      else if (created.activated) toast.success(`Automatisation « ${created.name} » activée.`);
      else toast.success(`Automatisation « ${created.name} » créée en brouillon — vérifiez-la avant de l’activer.`);
      onClose();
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
  const frequencyLabel = FREQUENCIES.find((f) => f.value === frequency)?.label ?? '';
  const trainingLabel = TRAINING_OPTIONS.find((o) => o.value === trainingStrategy)?.label ?? '';

  const stepValid: Record<StepKey, boolean> = {
    info: name.trim().length > 0 && !duplicateName,
    cadence: startValid,
    audience: audienceReady,
    training: true,
    validation: automationReady,
    report: !sendReportEmail || reportRecipients.length > 0,
    recap: true,
  };
  const stepError: Partial<Record<StepKey, string>> = {
    info: duplicateName ? 'Une automatisation porte déjà ce nom. Choisissez-en un autre.' : 'Donnez un nom à cette automatisation.',
    cadence: 'Choisissez une date et une heure dans le futur.',
    audience: 'Choisissez au moins un groupe ou une personne.',
    validation: 'Cochez la case pour confirmer l’envoi automatique.',
    report: 'Ajoutez au moins un destinataire, ou désactivez l’envoi du rapport.',
  };

  const last = STEPS.length - 1;
  const current = STEPS[stepIndex];
  const isLast = stepIndex === last;
  const goTo = (i: number) => { setAttempted(null); setStepIndex(i); setMaxReached((m) => Math.max(m, i)); };
  // "Suivant" is never a dead greyed button: pressed too early, it says what is missing (and only then).
  const next = () => { if (!stepValid[current.key]) { setAttempted(current.key); return; } goTo(Math.min(last, stepIndex + 1)); };
  const jump = (key: StepKey) => goTo(STEPS.findIndex((s) => s.key === key));
  const showError = attempted === current.key && !stepValid[current.key];
  // Saving (and above all activating) re-checks EVERY step: the stepper lets a person go back and break an earlier one.
  const submit = () => {
    const broken = STEPS.find((s) => !stepValid[s.key]);
    if (broken) { setStepIndex(STEPS.indexOf(broken)); setAttempted(broken.key); return; }
    save.mutate();
  };
  const activating = !isEdit && activation === 'ACTIVATE';

  return (
    <div className="fixed inset-0 z-[100] flex items-stretch justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:p-4">
      {/* A full screen on a phone, a window from sm up. */}
      <div role="dialog" aria-modal="true" aria-labelledby="new-automation-title" className="flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl shadow-slate-900/20 sm:h-auto sm:max-h-[92vh] sm:max-w-3xl sm:rounded-3xl dark:bg-slate-900 dark:shadow-black/40">
        <header className="shrink-0 border-b border-slate-100 px-5 pb-4 pt-5 sm:px-7 dark:border-slate-800">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="new-automation-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{isEdit ? 'Modifier l’automatisation' : 'Nouvelle automatisation'}</h2>
              <p className="mt-0.5 truncate text-sm text-slate-500 dark:text-slate-400">{isEdit ? program?.name : 'Une campagne de phishing à chaque cycle, adaptée aux résultats observés.'}</p>
            </div>
            <button type="button" onClick={requestClose} aria-label="Fermer" className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 outline-none hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200">
              <X size={17} aria-hidden />
            </button>
          </div>
          {/* Numbered steps; only the current one shows its name (seven names would not fit), the others are read by screen readers. A reached step can be revisited. */}
          <ol className="mt-4 flex items-center gap-1.5 sm:gap-2" aria-label="Étapes">
            {STEPS.map((s, i) => {
              const active = i === stepIndex;
              const done = i < stepIndex || (i <= maxReached && !active && stepValid[s.key]);
              const reachable = i <= maxReached;
              return (
                <li key={s.key} className={`flex items-center gap-1.5 sm:gap-2 ${i < last ? 'flex-auto' : 'shrink-0'}`}>
                  <button type="button" disabled={!reachable || active} onClick={() => goTo(i)} aria-current={active ? 'step' : undefined}
                    className="group flex shrink-0 items-center gap-2 rounded-lg py-1 pr-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-default">
                    <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ${active ? 'bg-violet-600 text-white' : done ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200' : 'border border-slate-200 text-slate-400 dark:border-slate-700 dark:text-slate-500'}`}>
                      {done && !active ? <Check size={12} /> : i + 1}
                    </span>
                    <span className={active ? 'whitespace-nowrap text-xs font-medium text-slate-950 dark:text-slate-100' : 'sr-only'}>
                      {s.label}<span className="sr-only">{active ? ' (étape actuelle)' : done ? ' (complétée)' : ''}</span>
                    </span>
                  </button>
                  {i < last && <span aria-hidden className={`h-px min-w-2 flex-1 ${i < stepIndex ? 'bg-violet-300 dark:bg-violet-500/50' : 'bg-slate-200 dark:bg-slate-700'}`} />}
                </li>
              );
            })}
          </ol>
        </header>

        {/* A FIXED height from sm up (same as the campaign dialog): every step is exactly the same size, and a taller one scrolls inside
            instead of resizing the window. Below sm the dialog is full screen and this area simply fills it. */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:h-[32rem] sm:flex-initial sm:px-7">
          {current.key === 'info' && (
            <StepShell title={current.title} hint={current.hint}>
              <div className="space-y-4">
                <div>
                  <label htmlFor="automation-name" className={labelClass}>Nom de l’automatisation <span className="text-rose-500">*</span></label>
                  <input id="automation-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Simulation mensuelle" autoFocus className={inputClass} />
                </div>
                <div>
                  <label htmlFor="automation-description" className={labelClass}>Description (facultatif)</label>
                  <textarea id="automation-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={inputClass.replace('h-11', 'py-2.5')} />
                </div>
              </div>
            </StepShell>
          )}

          {current.key === 'cadence' && (
            <StepShell title={current.title} hint={current.hint}>
              <div className="space-y-4">
                {schedulingLocked && <LockedNotice />}
                <div>
                  <p className={labelClass}>Fréquence des campagnes</p>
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
                    <label htmlFor="automation-start" className={labelClass}>Première campagne</label>
                    <input id="automation-start" type="datetime-local" value={startAtLocal} onChange={(e) => setStartAtLocal(e.target.value)} aria-invalid={!startValid} className={`${inputClass} max-w-xs`} />
                    <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">Heure de {zoneCity(orgZone)} ({utcOffsetLabel(orgZone)}), le fuseau de l’organisation (Paramètres → Général). Les cycles suivants partent à la même heure locale.</p>
                    {!startValid && <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-amber-600"><AlertTriangle size={12} aria-hidden />La date doit être dans le futur.</p>}
                  </div>
                )}
              </div>
            </StepShell>
          )}

          {current.key === 'audience' && (
            <StepShell title={current.title} hint={current.hint}>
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
            <StepShell title={current.title} hint={current.hint}>
              <div className="space-y-5">
                {schedulingLocked && <LockedNotice />}
                <div>
                  <p className={labelClass}>Formation après simulation</p>
                  <select value={trainingStrategy} disabled={schedulingLocked} onChange={(e) => setTrainingStrategy(e.target.value)} className={inputClass}>
                    {TRAINING_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
              </div>
            </StepShell>
          )}

          {current.key === 'validation' && (
            <StepShell title={current.title} hint={current.hint}>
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
            <StepShell title={current.title} hint={current.hint}>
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
                    <p className={labelClass}>Destinataires du rapport</p>
                    <EmailRecipientsInput value={reportRecipients} onChange={setReportRecipients} />
                    <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">{reportRecipients.length === 0 ? 'Aucun destinataire : ajoutez au moins une adresse.' : `${reportRecipients.length} destinataire${reportRecipients.length > 1 ? 's' : ''}.`}</p>
                  </div>
                )}
              </div>
            </StepShell>
          )}

          {current.key === 'recap' && (
            <StepShell title={current.title} hint={current.hint}>
              <div className="space-y-4">
                <dl className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                  <RecapRow label="Nom" value={name || '—'} onEdit={() => jump('info')} />
                                    <RecapRow label="Cadence" value={frequencyLabel} onEdit={() => jump('cadence')} />
                  {!isEdit && <RecapRow label="Première campagne" value={startValid ? startDate.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : 'À corriger'} onEdit={() => jump('cadence')} />}
                  <RecapRow label="Audience" value={audience.type === 'ALL_EMPLOYEES' ? 'Tout le personnel' : `${audience.groupIds.length} groupe(s), ${audience.employeeIds.length} personne(s)`} onEdit={() => jump('audience')} />
                  <RecapRow label="Formation après simulation" value={trainingLabel} onEdit={() => jump('training')} />
                  <RecapRow label="Validation" value={mode === 'MANUAL_APPROVAL' ? 'Manuelle — chaque campagne validée avant l’envoi' : 'Automatique'} onEdit={() => jump('validation')} />
                  <RecapRow label="Rapport par e-mail" value={sendReportEmail ? `${reportRecipients.length} destinataire${reportRecipients.length > 1 ? 's' : ''}` : 'Non envoyé'} onEdit={() => jump('report')} />
                </dl>
                {isEdit ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">Les changements s’appliquent immédiatement.</p>
                ) : (
                  <div>
                    <p id="activation-label" className={labelClass}>Après la création</p>
                    <div role="radiogroup" aria-labelledby="activation-label" className={`grid gap-2 ${canActivate ? 'sm:grid-cols-2' : ''}`}>
                      {([
                        ['DRAFT', 'Enregistrer en brouillon', 'Vérifiez l’aperçu de la première campagne avant de l’activer.', FileEdit],
                        ...(canActivate ? [['ACTIVATE', 'Créer et activer', 'Les cycles démarrent à la date choisie, sans autre étape.', Rocket] as const] : []),
                      ] as const).map(([value, title, text, Icon]) => (
                        <button key={value} type="button" role="radio" aria-checked={activation === value} onClick={() => setActivation(value)} className={cardChoiceClass(activation === value, false)}>
                          <Icon size={16} aria-hidden className={activation === value ? 'text-violet-600 dark:text-violet-300' : 'text-slate-400'} />
                          <span className="mt-1.5 block">{title}</span>
                          <span className="mt-0.5 block text-[11px] font-normal leading-4 text-slate-500 dark:text-slate-400">{text}</span>
                        </button>
                      ))}
                    </div>
                    {activating && (
                      <p role="note" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
                        <Rocket size={14} aria-hidden className="mt-0.5 shrink-0" />
                        <span>{mode === 'AUTOMATIC' ? 'Chaque campagne partira sans validation de votre part, à partir de la première date.' : 'Une proposition de campagne vous sera soumise à chaque cycle : rien ne part sans votre accord.'} Vous pourrez mettre l’automatisation en pause à tout moment.</span>
                      </p>
                    )}
                  </div>
                )}
              </div>
            </StepShell>
          )}
        </div>

        <footer className="shrink-0 border-t border-slate-100 bg-white px-5 py-4 sm:px-7 dark:border-slate-800 dark:bg-slate-900">
          {showError && <p role="alert" className="mb-3 text-right text-xs font-medium text-rose-600 dark:text-rose-400">{stepError[current.key]}</p>}
          <div className={`flex items-center gap-3 ${isEdit && !isLast ? 'justify-end' : 'justify-between'}`}>
            {!(isEdit && !isLast) && (
              <button type="button" onClick={() => goTo(Math.max(0, stepIndex - 1))} disabled={stepIndex === 0} className={secondaryClass}>
                <ArrowLeft size={15} aria-hidden />Précédent
              </button>
            )}
            {isEdit && !isLast ? (
              <button type="button" onClick={() => (stepValid[current.key] ? goTo(last) : setAttempted(current.key))} className={primaryClass}>Retour au récapitulatif<ArrowRight size={15} aria-hidden /></button>
            ) : !isLast ? (
              <button type="button" onClick={next} className={primaryClass}>Suivant<ArrowRight size={15} aria-hidden /></button>
            ) : (
              <button type="button" onClick={submit} disabled={save.isPending} className={primaryClass}>
                {activating && !save.isPending && <Rocket size={15} aria-hidden />}
                {save.isPending ? (activating ? 'Activation…' : 'Enregistrement…') : isEdit ? 'Enregistrer les modifications' : activating ? 'Créer et activer' : 'Créer en brouillon'}
              </button>
            )}
          </div>
        </footer>
      </div>

      <ConfirmDialog
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        onConfirm={() => { setConfirmClose(false); onClose(); }}
        title={isEdit ? 'Abandonner les modifications ?' : 'Abandonner cette automatisation ?'}
        description={isEdit ? 'L’automatisation reste telle qu’elle est enregistrée.' : 'Rien n’a encore été créé.'}
        consequences={[isEdit ? 'Les changements faits dans cet assistant seront perdus.' : 'Les choix faits dans cet assistant seront perdus.']}
        confirmLabel="Abandonner"
        tone="warning"
        layer="top"
      />
    </div>
  );
}
