"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, Rocket, X } from 'lucide-react';
import { browserTimeZone, isTimeZone, nowInZoneForInput, utcOffsetLabel, wallTimeInZoneToUtc, zoneCity } from '../../lib/geo';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { primaryClass, secondaryClass } from '../campaign-wizard/ui';
import { recipientsOf, type WizardEmployee, type WizardGroup } from '../campaign-wizard/wizard-model';
import { clockNow, collectIssues, defaultFirstCampaign, firstBlockedStep, frequencyOf, nameTakenBy, STEP_ORDER, suggestedName, TRAINING_OPTIONS, type Frequency, type IssueCode, type StepKey } from '../automation-wizard/automation-model';
import { StepRhythm } from '../automation-wizard/StepRhythm';
import { StepAudience } from '../automation-wizard/StepAudience';
import { StepBehaviour } from '../automation-wizard/StepBehaviour';
import { StepReview, type ReviewProblem, type ReviewRow } from '../automation-wizard/StepReview';
import { SuccessPanel, type Done } from '../automation-wizard/SuccessPanel';
import { asList, type AudienceValue } from './AudiencePicker';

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

// `label`: the short name in the stepper; `title`: the question the step answers; `hint`: why it is asked.
const STEPS: { key: StepKey; label: string; title: string; hint: string }[] = [
  { key: 'rhythm', label: 'Rythme', title: 'Quand envoyer les campagnes ?', hint: 'Humely prépare une campagne à chaque cycle. Choisissez la fréquence, et la date de la première.' },
  { key: 'audience', label: 'Audience', title: 'Qui reçoit les campagnes ?', hint: 'Toute l’organisation, ou une sélection de groupes et de personnes.' },
  { key: 'behaviour', label: 'Fonctionnement', title: 'Comment se déroule chaque campagne ?', hint: 'Qui valide l’envoi, ce qui suit un clic, et le rapport.' },
  { key: 'review', label: 'Vérification', title: 'Vérifiez et nommez votre automatisation', hint: 'Dernier coup d’œil avant de valider : chaque ligne se modifie d’un clic.' },
];

/** A single-group legacy program (set by the old flat edit form, before this dialog existed) is just a
 * SELECTION of one group as far as the picker is concerned — it has no separate "GROUP" concept. */
function audienceFromProgram(program: AutomationEditTarget): AudienceValue {
  if (program.audienceType === 'SELECTION') return { type: 'SELECTION', groupIds: program.groupIds, employeeIds: program.employeeIds };
  if (program.audienceType === 'GROUP' && program.groupId) return { type: 'SELECTION', groupIds: [program.groupId], employeeIds: [] };
  return { type: 'ALL_EMPLOYEES', groupIds: [], employeeIds: [] };
}

const emptyAudience: AudienceValue = { type: 'ALL_EMPLOYEES', groupIds: [], employeeIds: [] };

/**
 * Creating OR editing a simulation automation — a four-step modal (rhythm, audience, how it unfolds, review), the same family as the campaign form: it keeps the person in the
 * context of the list (or programme) they were just looking at. The name is proposed and asked last, where the whole setup can be read; a created automation is told in the dialog
 * itself, with the way to its page. Pass `program` to edit it in place (PATCH) instead of creating a new one (POST); editing opens on the review — the point is to change one setting,
 * not to be walked back through the whole creation. Closing (✕ or Échap) abandons any unsaved change, after a confirmation once something was changed.
 */
export function NewAutomationDialog({ open, onClose, program }: { open: boolean; onClose: () => void; program?: AutomationEditTarget | null }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canAutomate = hasPermission('programs.automate');
  const canActivate = hasPermission('programs.activate');
  // E-mailing the PDF reports anywhere is an export: it takes the right to export reports (the server refuses it otherwise).
  const canMailReport = hasPermission('reports.export');
  const isEdit = Boolean(program);
  const schedulingLocked = isEdit && program?.status === 'ACTIVE';
  // Editing without `programs.automate`: the approval mode is read-only — nothing is being proposed, so there is nothing to confirm.
  const approvalLocked = isEdit && !canAutomate;

  const { data: organization } = useQuery<{ timezone: string }>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me'), enabled: open && !isEdit });
  // The date and hour typed are the ORGANISATION's (Paramètres → Général), not the browser's: the programme then runs at that local hour.
  const orgZone = organization?.timezone && isTimeZone(organization.timezone) ? organization.timezone : (browserTimeZone() ?? 'Europe/Paris');

  // Lazy initializers, read straight from `program` — a fresh mount is exactly when this should be computed (the callers only mount the dialog while open).
  // null = "not touched yet": the name and the first date are proposed until the person chooses one.
  const [name, setName] = useState<string | null>(() => program?.name ?? null);
  const [nameTouched, setNameTouched] = useState(false);
  const [description, setDescription] = useState(() => program?.description ?? '');
  const [frequency, setFrequency] = useState<Frequency>(() => (frequencyOf(program?.frequency ?? '')?.value ?? 'MONTHLY'));
  const [startAt, setStartAt] = useState<string | null>(null);
  const [trainingStrategy, setTrainingStrategy] = useState(() => (program?.trainingStrategy === 'ALWAYS' ? 'AFTER_INTERACTION' : program?.trainingStrategy) ?? 'AFTER_INTERACTION'); // « Pour tous » never did anything different from after a click: removed
  const [mode, setMode] = useState<'MANUAL_APPROVAL' | 'AUTOMATIC'>(() => program?.mode ?? 'MANUAL_APPROVAL');
  const [acknowledged, setAcknowledged] = useState(false);
  // Creation only: keep it as a draft to check the preview first, or switch it on right away (still one operation for the person).
  const [activation, setActivation] = useState<'DRAFT' | 'ACTIVATE'>('DRAFT');
  const [audience, setAudience] = useState<AudienceValue>(() => (program ? audienceFromProgram(program) : emptyAudience));
  const [sendReportEmail, setSendReportEmail] = useState(() => program?.sendReportEmail ?? false);
  const [reportRecipients, setReportRecipients] = useState<string[]>(() => program?.reportRecipients ?? []);
  const last = STEPS.length - 1;
  const [stepIndex, setStepIndex] = useState(() => (isEdit ? last : 0));
  const [maxReached, setMaxReached] = useState(() => (isEdit ? last : 0));
  // Steps where "Suivant" was pressed with something missing: only then does an incomplete field say what it needs (a field never scolds before it was asked for).
  const [attempted, setAttempted] = useState<Partial<Record<StepKey, boolean>>>({});
  const [done, setDone] = useState<Done | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  // "Now", kept in state (never read while rendering) and refreshed while the dialog stays open: a date that was valid when typed and is past ten minutes later is caught.
  const [nowMs, setNowMs] = useState(clockNow);
  const [openedMs] = useState(clockNow);
  useEffect(() => {
    const id = setInterval(() => setNowMs(clockNow()), 30_000);
    return () => clearInterval(id);
  }, []);

  // The live programmes of the organisation, to refuse a name already in use before the server does.
  const { data: existingPrograms } = useQuery<Array<{ id: string; name: string; status: string }>>({ queryKey: ['awareness-programs'], queryFn: () => apiFetch('/awareness-programs'), enabled: open });
  const employeesQuery = useQuery<unknown>({ queryKey: ['employees-list'], queryFn: () => apiFetch('/employees?status=ACTIVE'), enabled: open });
  const groupsQuery = useQuery<WizardGroup[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups'), enabled: open });
  const employees = useMemo(() => asList<WizardEmployee>(employeesQuery.data), [employeesQuery.data]);
  const groups = groupsQuery.data ?? [];
  const view = recipientsOf(employees, groups, audience.groupIds, audience.employeeIds);

  const displayName = name ?? suggestedName(frequency);
  const duplicateName = nameTakenBy(existingPrograms, displayName, program?.id);
  const startValue = startAt ?? defaultFirstCampaign(nowInZoneForInput(orgZone, new Date(openedMs)));
  const startMs = startValue ? wallTimeInZoneToUtc(startValue, orgZone).getTime() : null;
  const startUtcMs = startMs !== null && Number.isFinite(startMs) ? startMs : null;
  const startHuman = startUtcMs !== null && startUtcMs > nowMs ? `${new Date(startUtcMs).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short', timeZone: orgZone })} (heure de ${zoneCity(orgZone)})` : null;
  const reportOn = canMailReport && sendReportEmail;
  const issues = collectIssues({
    isEdit, name: displayName, nameTaken: duplicateName, startUtcMs, nowMs, audienceType: audience.type, selectionCount: audience.groupIds.length + audience.employeeIds.length,
    mode, acknowledged, approvalLocked, reportOn, reportRecipients: reportRecipients.length,
  });
  const has = (code: IssueCode) => issues.some((i) => i.code === code);
  const stepIssues = (key: StepKey) => issues.filter((i) => i.step === key);

  // Creating is one operation from the person's side; "activate" is the existing POST .../activate right after, so every rule of
  // activation (status, audience reaching someone) applies unchanged. If it is refused, the automation exists as a draft.
  const create = useMutation({
    mutationFn: async (): Promise<Done> => {
      const created = await apiFetch<{ id: string; name: string }>('/awareness-programs', {
        method: 'POST',
        body: JSON.stringify({
          name: displayName.trim(),
          description,
          frequency,
          startAt: new Date(startUtcMs ?? clockNow()).toISOString(),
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
      const base = { id: created.id, name: created.name, firstHuman: startHuman };
      if (activation !== 'ACTIVATE') return { ...base, outcome: 'draft', reason: null };
      try {
        await apiFetch(`/awareness-programs/${created.id}/activate`, { method: 'POST' });
        return { ...base, outcome: 'activated', reason: null };
      } catch (cause) {
        return { ...base, outcome: 'activation-failed', reason: cause instanceof Error ? cause.message : 'Activation impossible' };
      }
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['awareness-programs'] });
      setDone(result);
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Création impossible'),
  });

  const update = useMutation({
    mutationFn: async () => {
      await apiFetch(`/awareness-programs/${program!.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: displayName.trim(),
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
      // own doc comment on POST :id/mode). Only fired when the setting was actually changed.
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

  // Leaving: a changed setup is confirmed first. Editing compares with what is stored (opening a setting and closing it again changes nothing); creating, with an empty form.
  const changed = program
    ? displayName.trim() !== program.name.trim() || description !== program.description || frequency !== program.frequency || trainingStrategy !== program.trainingStrategy || mode !== program.mode
      || sendReportEmail !== program.sendReportEmail || reportRecipients.join() !== program.reportRecipients.join() || JSON.stringify(audience) !== JSON.stringify(audienceFromProgram(program))
    : maxReached > 0 || name !== null || description !== '' || startAt !== null || frequency !== 'MONTHLY' || audience.type !== 'ALL_EMPLOYEES' || sendReportEmail;
  const dirty = !done && changed;
  const requestClose = () => (dirty ? setConfirmClose(true) : onClose());
  // Returns whether the dialog handled the key (the confirmation above it was not open).
  const escape = useRef<() => boolean>(() => false);
  useEffect(() => { escape.current = () => { if (confirmClose) return false; requestClose(); return true; }; });
  // Capture phase on window: this runs BEFORE the confirmation's own Escape handler, so it still sees it open and steps aside.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && escape.current()) e.stopPropagation(); };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // Focus: onto each step's title when the step changes (a screen reader announces it); Tab stays inside the dialog while the confirmation is closed.
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const problemsRef = useRef<HTMLDivElement>(null);
  // A double click lands twice before the button has re-rendered as disabled: this guard is synchronous, so one validation is one request.
  const sending = useRef(false);
  useEffect(() => {
    if (!open) return;
    document.getElementById('wizard-step-title')?.focus();
    bodyRef.current?.scrollTo({ top: 0 });
  }, [open, stepIndex, done]);
  useEffect(() => {
    if (!open || confirmClose) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !panelRef.current) return;
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex="0"]'));
      if (items.length === 0) return;
      const first = items[0];
      const lastItem = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || !panelRef.current.contains(document.activeElement))) { event.preventDefault(); lastItem.focus(); }
      else if (!event.shiftKey && document.activeElement === lastItem) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, confirmClose]);

  if (!open) return null;

  const current = STEPS[stepIndex];
  const isLast = stepIndex === last;
  const goTo = (i: number) => { setStepIndex(i); setMaxReached((m) => Math.max(m, i)); };
  // "Suivant" is never a dead greyed button: pressed too early, it shows what is missing, in the step, at the field.
  const attempt = (key: StepKey) => {
    setAttempted((a) => ({ ...a, [key]: true }));
    requestAnimationFrame(() => bodyRef.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'nearest' }));
  };
  const next = () => { if (stepIssues(current.key).length > 0) attempt(current.key); else goTo(Math.min(last, stepIndex + 1)); };
  const backToReview = () => { if (stepIssues(current.key).length > 0) attempt(current.key); else goTo(last); };
  const jump = (key: StepKey) => { setAttempted((a) => ({ ...a, [key]: true })); goTo(STEP_ORDER.indexOf(key)); };
  // Saving (and above all activating) re-checks EVERY step: the stepper lets a person go back and break an earlier one.
  const submit = () => {
    if (sending.current) return;
    // The date was valid when typed: it is judged again at the moment of validating.
    const stale = !isEdit && startUtcMs !== null && startUtcMs <= clockNow();
    if (stale || issues.length > 0) {
      setNowMs(clockNow());
      setNameTouched(true);
      setAttempted((a) => ({ ...a, review: true }));
      const target = firstBlockedStep(issues) ?? 'rhythm';
      if (target !== 'review') problemsRef.current?.focus();
      return;
    }
    sending.current = true;
    save.mutate(undefined, { onSettled: () => { sending.current = false; } });
  };
  const activating = !isEdit && activation === 'ACTIVATE';

  const issueText = (code: IssueCode): string => {
    switch (code) {
      case 'start-missing': return 'Choisissez la date et l’heure de la première campagne.';
      case 'start-past': return 'La date de la première campagne est déjà passée.';
      case 'audience-empty': return 'Choisissez au moins un groupe ou une personne.';
      case 'acknowledge-missing': return 'Confirmez l’envoi automatique (case à cocher).';
      case 'report-recipients-missing': return 'Ajoutez une adresse pour le rapport, ou désactivez-le.';
      case 'name-missing': return 'Donnez un nom à l’automatisation.';
      case 'name-taken': return 'Une automatisation porte déjà ce nom.';
    }
  };
  const reviewProblems: ReviewProblem[] = issues.filter((i) => i.step !== 'review').map((i) => ({ code: i.code, text: issueText(i.code), step: i.step }));
  const nameError = has('name-taken') ? 'Une automatisation porte déjà ce nom. Choisissez-en un autre.' : has('name-missing') && (nameTouched || attempted.review) ? 'Donnez un nom à cette automatisation pour la valider.' : undefined;

  const toggle = (setter: (fn: (c: string[]) => string[]) => void) => (id: string) => setter((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const setGroupIds = (fn: (c: string[]) => string[]) => setAudience((a) => ({ ...a, groupIds: fn(a.groupIds) }));
  const setEmployeeIds = (fn: (c: string[]) => string[]) => setAudience((a) => ({ ...a, employeeIds: fn(a.employeeIds) }));

  const groupNames = groups.filter((g) => audience.groupIds.includes(g.id)).map((g) => g.name);
  const handPicked = audience.employeeIds.filter((id) => !view.viaGroup.has(id) && employees.some((e) => e.id === id)).length;
  const people = (n: number) => `${n} ${n > 1 ? 'personnes' : 'personne'}`;
  const trainingLabel = TRAINING_OPTIONS.find((o) => o.value === trainingStrategy)?.label;
  const reviewRows: ReviewRow[] = [
    { label: 'Rythme', value: frequencyOf(frequency)?.label ?? '', detail: isEdit ? undefined : startHuman ? `Première campagne : ${startHuman}` : 'Date de la première campagne à choisir', step: 'rhythm' },
    audience.type === 'ALL_EMPLOYEES'
      ? { label: 'Audience', value: 'Tout le personnel', detail: employees.length > 0 ? `${people(employees.length)} actives aujourd’hui` : undefined, step: 'audience' }
      : {
        label: 'Audience',
        value: view.total === 0 ? 'Aucune personne choisie' : people(view.total),
        detail: [groupNames.length > 0 ? `Groupes : ${groupNames.join(', ')}` : null, handPicked > 0 ? `${handPicked} ${handPicked > 1 ? 'personnes choisies' : 'personne choisie'} à la main` : null].filter(Boolean).join(' · ') || undefined,
        step: 'audience',
      },
    { label: 'Validation des envois', value: mode === 'MANUAL_APPROVAL' ? 'Vous validez chaque campagne' : 'Envoi automatique, sans validation', step: 'behaviour' },
    { label: 'Formation après simulation', value: trainingStrategy === 'NONE' ? 'Aucune formation' : `Proposée ${trainingLabel?.charAt(0).toLowerCase()}${trainingLabel?.slice(1)}`, step: 'behaviour' },
    { label: 'Rapport par e-mail', value: reportOn ? `Envoyé à ${reportRecipients.length} ${reportRecipients.length > 1 ? 'adresses' : 'adresse'}` : 'Pas de rapport par e-mail', step: 'behaviour' },
  ];
  const consequence = isEdit
    ? 'Les changements s’appliquent immédiatement.'
    : activating
      ? `${mode === 'AUTOMATIC' ? 'Chaque campagne partira sans validation de votre part, à partir de la première date.' : 'Une proposition de campagne vous sera soumise à chaque cycle : rien ne part sans votre accord.'} Vous pourrez mettre l’automatisation en pause à tout moment.`
      : 'Rien ne démarre : l’automatisation est enregistrée en brouillon. Vous l’activerez après avoir vérifié l’aperçu de la première campagne.';

  const nextStep = STEPS[Math.min(last, stepIndex + 1)];
  const progressLabel = `Étape ${stepIndex + 1} sur ${STEPS.length}`;

  return (
    <div className="fixed inset-0 z-[100] flex items-stretch justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:p-4">
      {/* A full screen on a phone, a window from sm up — the same frame as the campaign form. */}
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="new-automation-title" className="flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl shadow-slate-900/20 sm:h-[min(50rem,94vh)] sm:max-w-3xl sm:rounded-3xl dark:bg-slate-900 dark:shadow-black/40">
        <header className="shrink-0 border-b border-slate-100 px-5 pb-4 pt-5 sm:px-8 dark:border-slate-800">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="new-automation-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{isEdit ? 'Modifier l’automatisation' : 'Nouvelle automatisation'}</h2>
              <p className={`mt-0.5 text-sm text-slate-500 dark:text-slate-400 ${isEdit ? 'truncate' : 'max-sm:hidden'}`}>
                {isEdit ? program?.name : done ? 'Terminé' : 'Quatre étapes courtes : le rythme, l’audience, le fonctionnement, la vérification.'}
              </p>
            </div>
            <button type="button" onClick={requestClose} aria-label="Fermer" className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 outline-none hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200">
              <X size={18} aria-hidden />
            </button>
          </div>

          {!done && (
            <>
              {/* A phone: where you are in words, and a bar that fills as you go. From sm up: every step named, a reached one can be revisited. */}
              <div className="mt-4 sm:hidden">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{progressLabel} <span className="font-normal text-slate-500 dark:text-slate-400">· {current.label}</span></p>
                <div aria-hidden className="mt-2 flex gap-1.5">{STEPS.map((s, i) => <span key={s.key} className={`h-1.5 flex-1 rounded-full ${i <= stepIndex ? 'bg-violet-600' : 'bg-slate-200 dark:bg-slate-700'}`} />)}</div>
              </div>
              <ol className="mt-4 hidden items-center gap-2 sm:flex" aria-label={progressLabel}>
                {STEPS.map((s, i) => {
                  const active = i === stepIndex;
                  const complete = i < stepIndex || (i <= maxReached && !active && stepIssues(s.key).length === 0);
                  const reachable = i <= maxReached;
                  return (
                    <li key={s.key} className={`flex items-center gap-2 ${i < last ? 'flex-auto' : 'shrink-0'}`}>
                      <button type="button" disabled={!reachable || active} onClick={() => goTo(i)} aria-current={active ? 'step' : undefined} className="group flex shrink-0 items-center gap-2.5 rounded-lg py-1 pr-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-default">
                        <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${active ? 'bg-violet-600 text-white' : complete ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200' : 'border border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400'}`}>
                          {complete && !active ? <Check size={14} /> : i + 1}
                        </span>
                        <span className={`whitespace-nowrap text-sm font-medium ${active ? 'text-slate-950 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'} ${reachable && !active ? 'group-hover:text-violet-700 dark:group-hover:text-violet-300' : ''}`}>
                          {s.label}<span className="sr-only">{active ? ' (étape actuelle)' : complete ? ' (complétée)' : ''}</span>
                        </span>
                      </button>
                      {i < last && <span aria-hidden className={`h-px min-w-3 flex-1 ${i < stepIndex ? 'bg-violet-300 dark:bg-violet-500/50' : 'bg-slate-200 dark:bg-slate-700'}`} />}
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </header>

        {/* The body keeps one height for every step (the window does not jump between steps); a step taller than it scrolls inside. */}
        <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8 sm:py-7">
          {done ? (
            <SuccessPanel done={done} onClose={onClose} />
          ) : (
            <section aria-labelledby="wizard-step-title" className="space-y-6">
              <div>
                <h3 id="wizard-step-title" tabIndex={-1} className="text-xl font-semibold tracking-tight text-slate-950 outline-none dark:text-slate-100">{current.title}</h3>
                <p className="mt-1 text-[15px] leading-6 text-slate-500 dark:text-slate-400">{isEdit && current.key === 'review' ? 'Chaque ligne se modifie d’un clic ; les changements s’appliquent dès l’enregistrement.' : current.hint}</p>
              </div>

              {current.key === 'rhythm' && (
                <StepRhythm
                  frequency={frequency}
                  onFrequency={setFrequency}
                  locked={schedulingLocked}
                  isEdit={isEdit}
                  startAt={startValue}
                  onStartAt={(value) => { setStartAt(value); setNowMs(clockNow()); }}
                  minDate={nowInZoneForInput(orgZone)}
                  zoneLabel={`${zoneCity(orgZone)} (${utcOffsetLabel(orgZone)})`}
                  startHuman={startHuman}
                  issues={stepIssues('rhythm').map((i) => i.code).filter((code) => code === 'start-past' || attempted.rhythm)}
                />
              )}

              {current.key === 'audience' && (
                <StepAudience
                  audienceType={audience.type}
                  onAudienceType={(type) => setAudience((a) => ({ ...a, type }))}
                  locked={schedulingLocked}
                  employees={employees}
                  groups={groups}
                  loading={employeesQuery.isLoading}
                  failed={employeesQuery.isError}
                  onRetry={() => { void employeesQuery.refetch(); }}
                  groupIds={audience.groupIds}
                  employeeIds={audience.employeeIds}
                  view={view}
                  showMissing={Boolean(attempted.audience) && has('audience-empty')}
                  onToggleGroup={toggle(setGroupIds)}
                  onToggleEmployee={toggle(setEmployeeIds)}
                  onSelectEmployees={(ids) => setEmployeeIds((c) => [...new Set([...c, ...ids])])}
                  onClearEmployees={() => setEmployeeIds(() => [])}
                />
              )}

              {current.key === 'behaviour' && (
                <StepBehaviour
                  mode={mode}
                  onMode={setMode}
                  canAutomate={canAutomate}
                  approvalLocked={approvalLocked}
                  acknowledged={acknowledged}
                  onAcknowledged={setAcknowledged}
                  trainingStrategy={trainingStrategy}
                  onTraining={setTrainingStrategy}
                  locked={schedulingLocked}
                  canMailReport={canMailReport}
                  sendReportEmail={sendReportEmail}
                  onSendReportEmail={setSendReportEmail}
                  reportRecipients={reportRecipients}
                  onReportRecipients={setReportRecipients}
                  issues={stepIssues('behaviour').map((i) => i.code)}
                  attempted={Boolean(attempted.behaviour)}
                />
              )}

              {current.key === 'review' && (
                <StepReview
                  name={displayName}
                  onName={(value) => { setName(value); setNameTouched(true); }}
                  nameError={nameError}
                  description={description}
                  onDescription={setDescription}
                  rows={reviewRows}
                  problems={reviewProblems}
                  onEdit={jump}
                  problemsRef={problemsRef}
                  activation={isEdit ? null : activation}
                  onActivation={setActivation}
                  canActivate={canActivate}
                  consequence={consequence}
                  consequenceTone={activating && mode === 'AUTOMATIC' ? 'warning' : 'neutral'}
                />
              )}
            </section>
          )}
        </div>

        {!done && (
          <footer className="shrink-0 border-t border-slate-100 bg-white px-5 py-4 sm:px-8 dark:border-slate-800 dark:bg-slate-900">
            <div className={`flex items-center gap-3 ${isEdit && !isLast ? 'justify-end' : 'justify-between'}`}>
              {!(isEdit && !isLast) && (
                <button type="button" onClick={() => goTo(Math.max(0, stepIndex - 1))} disabled={stepIndex === 0} className={`${secondaryClass} max-sm:px-3.5`}>
                  <ArrowLeft size={16} aria-hidden /><span className="max-sm:sr-only">Précédent</span>
                </button>
              )}
              {/* On the last step what the button will do is said right beside it, not only further up the page. */}
              {isLast && activating && (
                <p className={`hidden min-w-0 flex-1 text-sm leading-5 sm:block ${mode === 'AUTOMATIC' ? 'font-medium text-amber-800 dark:text-amber-300' : 'text-slate-600 dark:text-slate-300'}`}>
                  {startHuman ? `La première campagne partira le ${startHuman}.` : null}
                </p>
              )}
              {isEdit && !isLast ? (
                <button type="button" onClick={backToReview} className={`${primaryClass} whitespace-nowrap max-sm:flex-1`}>Retour à la vérification<ArrowRight size={16} aria-hidden /></button>
              ) : !isLast ? (
                <button type="button" onClick={next} className={`${primaryClass} whitespace-nowrap max-sm:flex-1`}>Suivant : {nextStep.label}<ArrowRight size={16} aria-hidden /></button>
              ) : (
                <button type="button" onClick={submit} disabled={save.isPending} className={`${primaryClass} whitespace-nowrap max-sm:flex-1`}>
                  {activating && !save.isPending && <Rocket size={16} aria-hidden />}
                  {save.isPending ? (activating ? 'Activation…' : 'Enregistrement…') : isEdit ? 'Enregistrer les modifications' : activating ? 'Créer et activer' : 'Créer en brouillon'}
                </button>
              )}
            </div>
          </footer>
        )}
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
