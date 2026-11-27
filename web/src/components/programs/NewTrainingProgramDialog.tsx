"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Rocket, X } from 'lucide-react';
import { browserTimeZone, isTimeZone, nowInZoneForInput, utcOffsetLabel, wallTimeInZoneToUtc, zoneCity } from '../../lib/geo';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { primaryClass, secondaryClass } from '../campaign-wizard/ui';
import { recipientsOf, type WizardEmployee, type WizardGroup } from '../campaign-wizard/wizard-model';
import { defaultFirstCampaign } from '../automation-wizard/automation-model';
import { SuccessPanel, type Done } from '../automation-wizard/SuccessPanel';
import { StepName } from '../training-wizard/StepName';
import { StepCadence } from '../training-wizard/StepCadence';
import { StepWho } from '../training-wizard/StepWho';
import { StepCourses } from '../training-wizard/StepCourses';
import { StepRules } from '../training-wizard/StepRules';
import { StepApproval } from '../training-wizard/StepApproval';
import { StepRecap, type RecapProblem, type RecapRow } from '../training-wizard/StepRecap';
import { MobileProgress, WizardRail, type RailStep } from '../training-wizard/WizardRail';
import {
  DEFAULTS, ISSUE_TEXT, acknowledgementRequired, clockLabel, STEP_ORDER, capLabel, clockNow, collectIssues, coursesPhrase, cooldownLabel, deadlineLabel, firstBlockedStep, frequencyOf, moveItem, nameTakenBy, plural, recapSentences,
  reminderAfterDeadlineChange, reminderLabel, selectable, strategyOf, type Course, type Frequency, type IssueCode, type StepKey,
} from '../training-wizard/training-model';
import { asList, type AudienceValue } from './AudiencePicker';
import type { ProgramPreset } from '../../lib/program-presets';

/** What the dialog needs to pre-fill an edit — the shape GET /awareness-programs/:id actually returns (a
 * superset of this). `status` decides whether scheduling fields are locked, same rule the API itself enforces. */
export type TrainingProgramEditTarget = {
  id: string;
  name: string;
  description: string;
  frequency: string;
  audienceType: 'ALL_EMPLOYEES' | 'GROUP' | 'SELECTION';
  groupId: string | null;
  groupIds: string[];
  employeeIds: string[];
  poolMode: 'MANUAL' | 'AUTO';
  trainingIds: string[];
  selectionStrategy: string;
  cooldownDays: number;
  weeklyCap: number;
  deadlineDays: number | null;
  reminderAfterDays: number | null;
  welcomeNewHires?: boolean;
  riskFocus?: boolean;
  mode: 'MANUAL_APPROVAL' | 'AUTOMATIC';
  status: string;
};

// `label`: the short name in the rail; `title`: the question the step answers; `hint`: why it is asked.
const STEPS: { key: StepKey; label: string; title: string; hint: string }[] = [
  { key: 'name', label: 'Nom', title: 'Comment s’appelle ce programme ?', hint: 'Un nom clair, pour le retrouver facilement.' },
  { key: 'cadence', label: 'Cadence', title: 'À quel rythme assigner des formations ?', hint: 'Humely prépare un cycle à chaque échéance. Choisissez la fréquence, et la date du premier.' },
  { key: 'audience', label: 'Audience', title: 'Qui est concerné ?', hint: 'Toute l’organisation, ou une sélection de groupes et de personnes.' },
  { key: 'courses', label: 'Formations', title: 'Quelles formations peut-on assigner ?', hint: 'Pour chaque personne, le programme choisit parmi ces formations.' },
  { key: 'rules', label: 'Règles', title: 'Quelles limites appliquer ?', hint: 'Ces règles évitent de submerger les collaborateurs et fixent le délai pour terminer.' },
  { key: 'approval', label: 'Validation', title: 'Qui déclenche l’attribution à chaque cycle ?', hint: 'Vous, après avoir vérifié la liste — ou le programme, tout seul.' },
  { key: 'recap', label: 'Récap', title: 'Vérifiez votre programme', hint: 'Dernier coup d’œil avant de créer : chaque ligne se modifie d’un clic.' },
];

/** A single-group legacy program (set by the old flat edit form, before this dialog existed) is just a
 * SELECTION of one group as far as the picker is concerned — it has no separate "GROUP" concept. */
function audienceFromProgram(program: TrainingProgramEditTarget): AudienceValue {
  if (program.audienceType === 'SELECTION') return { type: 'SELECTION', groupIds: program.groupIds, employeeIds: program.employeeIds };
  if (program.audienceType === 'GROUP' && program.groupId) return { type: 'SELECTION', groupIds: [program.groupId], employeeIds: [] };
  return { type: 'ALL_EMPLOYEES', groupIds: [], employeeIds: [] };
}

const emptyAudience: AudienceValue = { type: 'ALL_EMPLOYEES', groupIds: [], employeeIds: [] };

/**
 * Creating OR editing a training programme — seven short steps in one window: the name, the rhythm, who, which courses, the limits, who decides, the review. A rail on the left says where
 * you are and what each step holds; each step asks one question and explains what its answer changes. Nothing is validated before it is asked for (a field never scolds early), nothing is
 * lost when going back, and the review lists what still blocks creation with a way to fix it. Creating is one operation from the person's side: a draft to check first, or the existing
 * activation right after. Pass `program` to edit it in place (PATCH) instead of creating one (POST); editing opens on the review. Closing (✕ or Échap) asks first once something was changed.
 */
export function NewTrainingProgramDialog({ open, onClose, program, preset }: { open: boolean; onClose: () => void; program?: TrainingProgramEditTarget | null; preset?: ProgramPreset | null }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canAutomate = hasPermission('programs.automate');
  const canActivate = hasPermission('programs.activate');
  const isEdit = Boolean(program);
  const schedulingLocked = isEdit && program?.status === 'ACTIVE';
  // Editing without `programs.automate`: the approval mode is read-only — nothing is being proposed, so there is nothing to confirm.
  const approvalLocked = isEdit && !canAutomate;

  const { data: organization } = useQuery<{ timezone: string }>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me'), enabled: open && !isEdit });
  // The date and hour typed are the ORGANISATION's (Paramètres → Général), not the browser's: the server takes the recurring hour from the first cycle in that zone.
  const orgZone = organization?.timezone && isTimeZone(organization.timezone) ? organization.timezone : (browserTimeZone() ?? 'Europe/Paris');

  // Lazy initializers, read straight from `program` — a fresh mount is exactly when this should be computed (the callers only mount the dialog while open).
  const [name, setName] = useState(() => program?.name ?? preset?.name ?? '');
  const [nameTouched, setNameTouched] = useState(false);
  const [description, setDescription] = useState(() => program?.description ?? preset?.description ?? '');
  const [frequency, setFrequency] = useState<Frequency>(() => (frequencyOf(program?.frequency ?? '')?.value ?? 'MONTHLY'));
  const [startAt, setStartAt] = useState<string | null>(null);
  const [audience, setAudience] = useState<AudienceValue>(() => (program ? audienceFromProgram(program) : preset?.employeeIds.length ? { type: 'SELECTION', groupIds: [], employeeIds: preset.employeeIds } : preset?.groupIds.length ? { type: 'SELECTION', groupIds: preset.groupIds, employeeIds: [] } : emptyAudience));
  const [riskFocus, setRiskFocus] = useState(() => program?.riskFocus ?? preset?.riskFocus ?? false);
  const [poolMode, setPoolMode] = useState<'MANUAL' | 'AUTO'>(() => program?.poolMode ?? 'MANUAL');
  const [trainingIds, setTrainingIds] = useState<string[]>(() => program?.trainingIds ?? []);
  const [strategy, setStrategy] = useState(() => program?.selectionStrategy ?? 'ROTATION');
  const [cap, setCap] = useState(() => program?.weeklyCap ?? DEFAULTS.cap);
  const [cooldown, setCooldown] = useState(() => program?.cooldownDays ?? DEFAULTS.cooldown);
  const [deadline, setDeadline] = useState(() => program?.deadlineDays ?? DEFAULTS.deadline);
  const [reminder, setReminder] = useState(() => program?.reminderAfterDays ?? DEFAULTS.reminder);
  const [reminderCleared, setReminderCleared] = useState(false);
  const [mode, setMode] = useState<'MANUAL_APPROVAL' | 'AUTOMATIC'>(() => program?.mode ?? 'MANUAL_APPROVAL');
  const [acknowledged, setAcknowledged] = useState(false);
  const [welcomeNewHires, setWelcomeNewHires] = useState(() => program?.welcomeNewHires ?? false);
  // Creation only: keep it as a draft to check the preview first, or switch it on right away (still one operation for the person).
  const [activation, setActivation] = useState<'DRAFT' | 'ACTIVATE'>('DRAFT');
  const last = STEPS.length - 1;
  const [stepIndex, setStepIndex] = useState(() => (isEdit ? last : 0));
  const [maxReached, setMaxReached] = useState(() => (isEdit ? last : 0));
  // Steps where "Suivant" was pressed with something missing: only then does an incomplete field say what it needs.
  const [attempted, setAttempted] = useState<Partial<Record<StepKey, boolean>>>({});
  const [done, setDone] = useState<Done | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  // "Now", kept in state (never read while rendering) and refreshed while the dialog stays open: a date valid when typed and past ten minutes later is caught.
  const [nowMs, setNowMs] = useState(clockNow);
  const [openedMs] = useState(clockNow);
  useEffect(() => {
    const id = setInterval(() => setNowMs(clockNow()), 30_000);
    return () => clearInterval(id);
  }, []);

  const { data: existingPrograms } = useQuery<Array<{ id: string; name: string; status: string }>>({ queryKey: ['awareness-programs'], queryFn: () => apiFetch('/awareness-programs'), enabled: open });
  const coursesQuery = useQuery<unknown>({ queryKey: ['training', 'program-picker'], queryFn: () => apiFetch('/training?limit=100'), enabled: open });
  const courses: Course[] = useMemo(() => selectable(asList<Course>(coursesQuery.data)), [coursesQuery.data]);
  const employeesQuery = useQuery<unknown>({ queryKey: ['employees-list'], queryFn: () => apiFetch('/employees?status=ACTIVE'), enabled: open });
  const groupsQuery = useQuery<WizardGroup[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups'), enabled: open });
  const employees = useMemo(() => asList<WizardEmployee>(employeesQuery.data), [employeesQuery.data]);
  const groups = groupsQuery.data ?? [];
  const view = recipientsOf(employees, groups, audience.groupIds, audience.employeeIds);

  const duplicateName = nameTakenBy(existingPrograms, name, program?.id);
  const startValue = startAt ?? defaultFirstCampaign(nowInZoneForInput(orgZone, new Date(openedMs)));
  const startMs = startValue ? wallTimeInZoneToUtc(startValue, orgZone).getTime() : null;
  const startUtcMs = startMs !== null && Number.isFinite(startMs) ? startMs : null;
  const startHuman = startUtcMs !== null && startUtcMs > nowMs ? `${new Date(startUtcMs).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short', timeZone: orgZone })} (heure de ${zoneCity(orgZone)})` : null;
  // The explicit acknowledgement is asked when a programme becomes (or is created) automatic; editing one that already is leaves it alone.
  const ackRequired = acknowledgementRequired(mode, program?.mode ?? null);
  const issues = collectIssues({
    isEdit, name, nameTaken: duplicateName, startUtcMs, nowMs, audienceType: audience.type, selectionCount: audience.groupIds.length + audience.employeeIds.length,
    poolMode, chosenCourses: trainingIds.length, publishedCourses: coursesQuery.isSuccess ? courses.length : 1, deadline, reminder, mode, acknowledged, approvalLocked: approvalLocked || !ackRequired,
  });
  const has = (code: IssueCode) => issues.some((i) => i.code === code);
  const stepIssues = (key: StepKey) => issues.filter((i) => i.step === key);

  // Creating is one operation from the person's side; "activate" is the existing POST .../activate right after, so every rule of activation (status, audience reaching someone) applies
  // unchanged. If it is refused, the programme exists as a draft — said in the dialog, with the reason.
  const create = useMutation({
    mutationFn: async (): Promise<Done> => {
      const created = await apiFetch<{ id: string; name: string }>('/awareness-programs', {
        method: 'POST',
        body: JSON.stringify({
          kind: 'TRAINING',
          name: name.trim(),
          description,
          frequency,
          startAt: new Date(startUtcMs ?? clockNow()).toISOString(),
          timezone: orgZone,
          audienceType: audience.type,
          ...(audience.type === 'SELECTION' ? { groupIds: audience.groupIds, employeeIds: audience.employeeIds } : {}),
          poolMode,
          ...(poolMode === 'MANUAL' ? { trainingIds, selectionStrategy: strategy } : {}),
          cooldownDays: cooldown,
          weeklyCap: cap,
          reminderAfterDays: reminder > 0 ? reminder : null,
          deadlineDays: deadline > 0 ? deadline : null,
          welcomeNewHires: mode === 'AUTOMATIC' && welcomeNewHires,
          riskFocus,
          mode,
          acknowledgedAutomation: acknowledged,
        }),
      });
      const base = { id: created.id, name: created.name, firstHuman: startHuman, subject: 'programme' as const, href: `/programs/${created.id}` };
      if (activation !== 'ACTIVATE' || !canActivate) return { ...base, outcome: 'draft', reason: null };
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
          name: name.trim(),
          description,
          ...(schedulingLocked ? {} : {
            frequency,
            audienceType: audience.type,
            ...(audience.type === 'SELECTION' ? { groupIds: audience.groupIds, employeeIds: audience.employeeIds } : {}),
            poolMode,
            ...(poolMode === 'MANUAL' ? { trainingIds, selectionStrategy: strategy } : {}),
            cooldownDays: cooldown,
            weeklyCap: cap,
            reminderAfterDays: reminder > 0 ? reminder : null,
            deadlineDays: deadline > 0 ? deadline : null,
            riskFocus,
          }),
          welcomeNewHires: mode === 'AUTOMATIC' && welcomeNewHires,
        }),
      });
      // Deliberately a second, separate call — the API keeps mode-switching behind its own endpoint and permission (programs.automate), never a side effect of the generic PATCH above
      // (see the controller's own doc comment on POST :id/mode). Only fired when the setting was actually changed.
      if (mode !== program!.mode) {
        await apiFetch(`/awareness-programs/${program!.id}/mode`, { method: 'POST', body: JSON.stringify({ mode, acknowledgedAutomation: mode === 'AUTOMATIC' ? acknowledged : true }) });
      }
    },
    onSuccess: () => {
      toast.success('Programme mis à jour.');
      void queryClient.invalidateQueries({ queryKey: ['awareness-program', program!.id] });
      void queryClient.invalidateQueries({ queryKey: ['awareness-programs'] });
      onClose();
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Mise à jour impossible'),
  });
  const save = isEdit ? update : create;

  // Leaving: a changed setup is confirmed first. Editing compares with what is stored (opening a setting and closing it changes nothing); creating, with an empty form.
  const changed = program
    ? name.trim() !== program.name.trim() || description !== program.description || frequency !== program.frequency || mode !== program.mode || poolMode !== program.poolMode || strategy !== program.selectionStrategy
      || cap !== program.weeklyCap || cooldown !== program.cooldownDays || deadline !== (program.deadlineDays ?? 0) || reminder !== (program.reminderAfterDays ?? 0) || riskFocus !== Boolean(program.riskFocus)
      || welcomeNewHires !== Boolean(program.welcomeNewHires) || trainingIds.join() !== program.trainingIds.join() || JSON.stringify(audience) !== JSON.stringify(audienceFromProgram(program))
    : maxReached > 0 || name.trim() !== (preset?.name ?? '') || description !== (preset?.description ?? '') || startAt !== null || frequency !== 'MONTHLY' || audience.type !== 'ALL_EMPLOYEES' || trainingIds.length > 0 || mode !== 'MANUAL_APPROVAL';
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
  const backToRecap = () => { if (stepIssues(current.key).length > 0) attempt(current.key); else goTo(last); };
  const jump = (key: StepKey) => { setAttempted((a) => ({ ...a, [key]: true })); goTo(STEP_ORDER.indexOf(key)); };
  // Saving (and above all activating) re-checks EVERY step: the rail lets a person go back and break an earlier one.
  const submit = () => {
    if (sending.current) return;
    // The date was valid when typed: it is judged again at the moment of validating.
    const stale = !isEdit && startUtcMs !== null && startUtcMs <= clockNow();
    if (stale || issues.length > 0) {
      setNowMs(clockNow());
      setNameTouched(true);
      setAttempted((a) => ({ ...a, recap: true }));
      problemsRef.current?.focus();
      return;
    }
    sending.current = true;
    save.mutate(undefined, { onSettled: () => { sending.current = false; } });
  };
  const activating = !isEdit && canActivate && activation === 'ACTIVATE';

  const toggleCourse = (id: string) => setTrainingIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const toggleIn = (setter: (fn: (c: string[]) => string[]) => void) => (id: string) => setter((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const setGroupIds = (fn: (c: string[]) => string[]) => setAudience((a) => ({ ...a, groupIds: fn(a.groupIds) }));
  const setEmployeeIds = (fn: (c: string[]) => string[]) => setAudience((a) => ({ ...a, employeeIds: fn(a.employeeIds) }));
  const changeDeadline = (value: number) => {
    const kept = reminderAfterDeadlineChange(value, reminder);
    setReminderCleared(kept !== reminder);
    setDeadline(value);
    setReminder(kept);
  };

  // ---- what the rail and the review say ----
  const people = (n: number) => plural(n, 'personne', 'personnes');
  const frequencyInfo = frequencyOf(frequency);
  const groupNames = groups.filter((g) => audience.groupIds.includes(g.id)).map((g) => g.name);
  const handPicked = audience.employeeIds.filter((id) => !view.viaGroup.has(id) && employees.some((e) => e.id === id)).length;
  const chosenTitles = trainingIds.map((id) => courses.find((c) => c.id === id)?.title ?? 'Formation');
  const audienceValue = audience.type === 'ALL_EMPLOYEES' ? 'Tout le personnel' : view.total === 0 ? 'Aucune personne choisie' : people(view.total);
  const poolValue = poolMode === 'AUTO' ? `Humely choisit · ${plural(courses.length, 'formation publiée', 'formations publiées')}` : plural(trainingIds.length, 'formation choisie', 'formations choisies');
  const summaries: Record<StepKey, string | null> = {
    name: name.trim() || null,
    cadence: `${frequencyInfo?.label ?? ''}${!isEdit && startHuman ? ` · ${new Date(startUtcMs!).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: orgZone })}` : ''}`,
    audience: audience.type === 'ALL_EMPLOYEES' ? `Tout le personnel${employees.length > 0 ? ` · ${employees.length}` : ''}` : view.total > 0 ? people(view.total) : null,
    courses: poolMode === 'AUTO' ? 'Humely choisit' : trainingIds.length > 0 ? plural(trainingIds.length, 'formation', 'formations') : null,
    rules: `${cap} par semaine · ${cooldown === 180 ? '6 mois' : `${cooldown} j`}`,
    approval: mode === 'AUTOMATIC' ? 'Automatique' : 'Vous validez',
    recap: null,
  };
  const railSteps: RailStep[] = STEPS.map((s, i) => {
    const visited = i <= maxReached;
    const broken = stepIssues(s.key).length > 0;
    const state: RailStep['state'] = i === stepIndex ? 'current' : visited && broken ? 'error' : visited && i !== last ? 'done' : 'todo';
    return { key: s.key, label: s.label, summary: visited && !broken ? summaries[s.key] : null, state, reachable: visited };
  });

  const recapRows: RecapRow[] = [
    { label: 'Programme', value: name.trim() || 'Sans nom', detail: description.trim() ? (description.trim().length > 140 ? `${description.trim().slice(0, 139)}…` : description.trim()) : undefined, step: 'name' },
    { label: 'Cadence', value: frequencyInfo?.label ?? '', detail: isEdit ? undefined : startHuman ? `Premier cycle : ${startHuman}` : 'Date du premier cycle à choisir', step: 'cadence' },
    {
      label: 'Audience',
      value: audienceValue,
      detail: [
        audience.type === 'ALL_EMPLOYEES' && employees.length > 0 ? `${plural(employees.length, 'personne active', 'personnes actives')} aujourd’hui` : null,
        groupNames.length > 0 ? `Groupes : ${groupNames.join(', ')}` : null,
        handPicked > 0 ? `${handPicked} ${handPicked > 1 ? 'personnes choisies' : 'personne choisie'} à la main` : null,
        riskFocus ? 'Limité aux personnes à risque élevé ou non mesurées' : null,
      ].filter(Boolean).join(' · ') || undefined,
      step: 'audience',
    },
    {
      label: 'Formations',
      value: poolValue,
      detail: poolMode === 'MANUAL' ? [chosenTitles.map((t, i) => `${i + 1}. ${t}`).join(' · '), trainingIds.length > 1 ? strategyOf(strategy)?.title : null].filter(Boolean).join(' — ') || undefined : 'Tirée au hasard pour chaque personne, sans répéter la précédente',
      step: 'courses',
    },
    { label: 'Règles', value: `${capLabel(cap)} par personne et par semaine au plus`, detail: `Reproposition d’une formation échouée après ${cooldownLabel(cooldown)} · ${deadlineLabel(deadline)} · ${reminderLabel(reminder)}`, step: 'rules' },
    { label: 'Validation', value: mode === 'MANUAL_APPROVAL' ? 'Validation avant chaque cycle' : 'Attribution automatique', detail: mode === 'MANUAL_APPROVAL' ? 'Chaque cycle vous est proposé : rien n’est assigné sans votre accord.' : welcomeNewHires ? 'Sans validation. Les nouvelles recrues sont accueillies sans attendre le prochain cycle.' : 'Les formations sont assignées et les invitations envoyées sans validation.', step: 'approval' },
  ];
  const recapProblems: RecapProblem[] = issues.map((i) => ({ code: i.code, text: ISSUE_TEXT[i.code], step: i.step }));
  const sentences = recapSentences({
    isEdit,
    every: frequencyInfo?.every ?? '',
    time: !isEdit && startUtcMs !== null && startUtcMs > nowMs ? clockLabel(startUtcMs, orgZone) : null,
    city: zoneCity(orgZone),
    who: audience.type === 'ALL_EMPLOYEES' ? (employees.length > 0 ? `${people(employees.length)} (toute l’organisation)` : 'toute l’organisation') : people(view.total),
    riskFocus,
    courses: coursesPhrase(poolMode, chosenTitles, courses.length),
    mode,
  });
  const consequence = isEdit
    ? 'Les changements s’appliquent dès l’enregistrement.'
    : activating
      ? `${mode === 'AUTOMATIC' ? 'Chaque cycle assignera les formations sans validation de votre part, à partir de la première date.' : 'Un cycle vous sera proposé à chaque échéance : rien n’est assigné sans votre accord.'} Vous pourrez mettre le programme en pause à tout moment.`
      : 'Rien ne démarre : le programme est enregistré en brouillon. Sa page montre l’aperçu du premier cycle, à vérifier avant de l’activer.';

  const nameError = has('name-taken') ? 'Un programme porte déjà ce nom. Choisissez-en un autre.' : has('name-missing') && (nameTouched || attempted.name || attempted.recap) ? 'Donnez un nom à ce programme pour continuer.' : undefined;
  const nextStep = STEPS[Math.min(last, stepIndex + 1)];
  const fromPickStep = !isEdit && stepIndex === STEP_ORDER.indexOf('courses') && issues.length === 0;

  return (
    <div className="fixed inset-0 z-[100] flex items-stretch justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:p-4">
      {/* A full screen on a phone, a window from sm up — the same frame as the automation and campaign forms; on md and up a rail of steps sits beside the content. */}
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="new-training-program-title" className="flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl shadow-slate-900/20 sm:h-[min(50rem,94vh)] sm:max-w-5xl sm:rounded-3xl dark:bg-slate-900 dark:shadow-black/40">
        <header className="shrink-0 border-b border-slate-100 px-5 py-4 sm:px-8 dark:border-slate-800">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="new-training-program-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{isEdit ? 'Modifier le programme' : 'Nouveau programme de formation'}</h2>
              <p className={`mt-0.5 text-sm text-slate-500 dark:text-slate-400 ${isEdit ? 'truncate' : 'max-sm:hidden'}`}>
                {isEdit ? program?.name : done ? 'Terminé' : 'Des formations assignées à cadence régulière, choisies pour chacun selon ses résultats.'}
              </p>
            </div>
            <button type="button" onClick={requestClose} aria-label="Fermer" className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 outline-none hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200">
              <X size={18} aria-hidden />
            </button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          {!done && <WizardRail steps={railSteps} onGo={goTo} label={`Étape ${stepIndex + 1} sur ${STEPS.length}`} />}
          <div className="flex min-w-0 flex-1 flex-col">
            {/* The body keeps one height for every step (the window does not jump between steps); a step taller than it scrolls inside. */}
            <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8 sm:py-7">
              {done ? (
                <SuccessPanel done={done} onClose={onClose} />
              ) : (
                <>
                  <MobileProgress steps={railSteps} index={stepIndex} />
                  <section aria-labelledby="wizard-step-title" className="space-y-6">
                    <div>
                      <h3 id="wizard-step-title" tabIndex={-1} className="text-xl font-semibold tracking-tight text-slate-950 outline-none dark:text-slate-100">{current.title}</h3>
                      <p className="mt-1 text-[15px] leading-6 text-slate-500 dark:text-slate-400">{isEdit && current.key === 'recap' ? 'Chaque ligne se modifie d’un clic ; les changements s’appliquent dès l’enregistrement.' : current.hint}</p>
                    </div>

                    {current.key === 'name' && <StepName name={name} onName={(v) => { setName(v); setNameTouched(true); }} nameError={nameError} description={description} onDescription={setDescription} onEnter={isEdit ? backToRecap : next} />}

                    {current.key === 'cadence' && (
                      <StepCadence
                        frequency={frequency}
                        onFrequency={setFrequency}
                        locked={schedulingLocked}
                        isEdit={isEdit}
                        startAt={startValue}
                        onStartAt={(value) => { setStartAt(value); setNowMs(clockNow()); }}
                        minDate={nowInZoneForInput(orgZone)}
                        zoneLabel={`${zoneCity(orgZone)} (${utcOffsetLabel(orgZone)})`}
                        startHuman={startHuman}
                        issues={stepIssues('cadence').map((i) => i.code).filter((code) => code === 'start-past' || attempted.cadence)}
                      />
                    )}

                    {current.key === 'audience' && (
                      <StepWho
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
                        onToggleGroup={toggleIn(setGroupIds)}
                        onToggleEmployee={toggleIn(setEmployeeIds)}
                        onSelectEmployees={(ids) => setEmployeeIds((c) => [...new Set([...c, ...ids])])}
                        onClearEmployees={() => setEmployeeIds(() => [])}
                        riskFocus={riskFocus}
                        onRiskFocus={setRiskFocus}
                      />
                    )}

                    {current.key === 'courses' && (
                      <>
                        <StepCourses
                          courses={courses}
                          loading={coursesQuery.isLoading}
                          failed={coursesQuery.isError}
                          onRetry={() => { void coursesQuery.refetch(); }}
                          poolMode={poolMode}
                          onPoolMode={setPoolMode}
                          trainingIds={trainingIds}
                          onToggle={toggleCourse}
                          onMove={(id, direction) => setTrainingIds((cur) => moveItem(cur, id, direction))}
                          onClear={() => setTrainingIds([])}
                          strategy={strategy}
                          onStrategy={setStrategy}
                          locked={schedulingLocked}
                          issue={attempted.courses ? (has('pool-empty') ? 'pool-empty' : has('pool-no-course') ? 'pool-no-course' : null) : null}
                        />
                        {fromPickStep && (
                          <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-4 dark:border-violet-500/30 dark:bg-violet-500/10">
                            <p className="text-sm leading-5 text-slate-700 dark:text-slate-200">Les réglages par défaut conviennent à la plupart des programmes : validation par vous à chaque cycle, une formation par personne et par semaine, une formation échouée reproposée après 60 jours.</p>
                            <button type="button" onClick={() => goTo(last)} className="mt-3 inline-flex min-h-10 items-center rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white outline-none hover:bg-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2">Garder les réglages par défaut et passer au récapitulatif</button>
                          </div>
                        )}
                      </>
                    )}

                    {current.key === 'rules' && <StepRules cap={cap} onCap={setCap} cooldown={cooldown} onCooldown={setCooldown} deadline={deadline} onDeadline={changeDeadline} reminder={reminder} onReminder={(v) => { setReminder(v); setReminderCleared(false); }} locked={schedulingLocked} reminderCleared={reminderCleared} />}

                    {current.key === 'approval' && <StepApproval mode={mode} onMode={setMode} canAutomate={canAutomate} approvalLocked={approvalLocked} ackRequired={ackRequired} acknowledged={acknowledged} onAcknowledged={setAcknowledged} welcomeNewHires={welcomeNewHires} onWelcomeNewHires={setWelcomeNewHires} showMissing={Boolean(attempted.approval) && has('acknowledge-missing')} />}

                    {current.key === 'recap' && (
                      <StepRecap
                        sentences={sentences}
                        rows={recapRows}
                        problems={recapProblems}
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
                </>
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
                  {isLast && activating && startHuman && (
                    <p className={`hidden min-w-0 flex-1 text-sm leading-5 sm:block ${mode === 'AUTOMATIC' ? 'font-medium text-amber-800 dark:text-amber-300' : 'text-slate-600 dark:text-slate-300'}`}>Le premier cycle aura lieu le {startHuman}.</p>
                  )}
                  {isEdit && !isLast ? (
                    <button type="button" onClick={backToRecap} className={`${primaryClass} whitespace-nowrap max-sm:flex-1`}>Retour au récapitulatif<ArrowRight size={16} aria-hidden /></button>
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
        </div>
      </div>

      <ConfirmDialog
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        onConfirm={() => { setConfirmClose(false); onClose(); }}
        title={isEdit ? 'Abandonner les modifications ?' : 'Abandonner ce programme ?'}
        description={isEdit ? 'Le programme reste tel qu’il est enregistré.' : 'Rien n’a encore été créé.'}
        consequences={[isEdit ? 'Les changements faits dans cet assistant seront perdus.' : 'Les choix faits dans cet assistant seront perdus.']}
        confirmLabel="Abandonner"
        tone="warning"
        layer="top"
      />
    </div>
  );
}
