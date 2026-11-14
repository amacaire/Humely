"use client";

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, ListChecks, Pencil, Search, Shuffle, X } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { AudiencePicker, asList, type AudienceValue } from './AudiencePicker';
import type { ProgramPreset } from '../../lib/program-presets';

type Course = { id: string; title: string; status: string; publishedVersionId: string | null };

const FREQUENCIES = [
  { value: 'WEEKLY', label: 'Chaque semaine' },
  { value: 'BIWEEKLY', label: 'Toutes les 2 semaines' },
  { value: 'MONTHLY', label: 'Chaque mois' },
  { value: 'QUARTERLY', label: 'Chaque trimestre' },
];

const STRATEGIES = [
  { value: 'FIXED', label: 'Même formation pour tous — la première de votre liste' },
  { value: 'ROTATION', label: 'Rotation — la formation suivante à chaque cycle' },
  { value: 'RANDOM', label: 'Aléatoire — tirée au hasard, sans répéter la précédente' },
];

// Only a FAILED course is ever proposed again (training-selection.ts: a course passed at 50 % or more never comes back).
const COOLDOWNS = [
  { value: 30, label: '30 jours' },
  { value: 60, label: '60 jours' },
  { value: 90, label: '90 jours' },
  { value: 180, label: '6 mois' },
];

const WEEKLY_CAPS = [
  { value: 1, label: '1 formation' },
  { value: 2, label: '2 formations' },
  { value: 3, label: '3 formations' },
];

const DEADLINES = [
  { value: 0, label: 'Aucune échéance' },
  { value: 7, label: '7 jours pour la terminer' },
  { value: 14, label: '14 jours pour la terminer' },
  { value: 30, label: '30 jours pour la terminer' },
];

const REMINDERS = [
  { value: 0, label: 'Jamais — aucune relance' },
  { value: 3, label: 'Après 3 jours sans la terminer' },
  { value: 7, label: 'Après 7 jours sans la terminer' },
  { value: 14, label: 'Après 14 jours sans la terminer' },
  { value: 30, label: 'Après 30 jours sans la terminer' },
];

function nextSessionDefault() {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  date.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:00`;
}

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

type StepKey = 'info' | 'cadence' | 'audience' | 'courses' | 'rules' | 'validation' | 'recap';

const STEPS: { key: StepKey; label: string; title: string; hint: string }[] = [
  { key: 'info', label: 'Nom', title: 'Nom du programme', hint: 'Pour le retrouver dans la liste des programmes.' },
  { key: 'cadence', label: 'Cadence', title: 'Cadence', hint: 'À quelle fréquence un cycle a lieu, et quand commence le premier. Les envois partent pendant les heures d’envoi de l’organisation (Paramètres → Général) : un cycle prévu en dehors attend leur ouverture.' },
  { key: 'audience', label: 'Audience', title: 'Audience', hint: 'Qui peut recevoir une formation à chaque cycle.' },
  { key: 'courses', label: 'Formations', title: 'Formations', hint: 'Parmi quelles formations choisir, et dans quel ordre.' },
  { key: 'rules', label: 'Règles', title: 'Règles', hint: 'Combien, en combien de temps, et que faire après un échec.' },
  { key: 'validation', label: 'Validation', title: 'Validation de chaque cycle', hint: 'Qui décide que les formations d’un cycle sont assignées.' },
  { key: 'recap', label: 'Récap', title: 'Récapitulatif', hint: 'Vérifiez avant d’enregistrer.' },
];

// Same chrome as NewAutomationDialog (its sibling for the other product area) and QuickStartDialog — one visual language.
const inputClass = 'h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 disabled:cursor-not-allowed disabled:opacity-50';
const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300';
const primaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500';
const secondaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40';
const cardChoiceClass = (active: boolean, disabled: boolean) => `rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 ${active ? 'border-violet-400 bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300' : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'} ${disabled ? 'hover:border-slate-200 dark:hover:border-slate-800' : ''}`;

/** One step: its title (focused when the step opens, so a screen reader announces it) and what it is for. */
function StepShell({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="space-y-5" aria-labelledby="program-step-title">
      <div>
        <h3 id="program-step-title" tabIndex={-1} className="text-base font-semibold text-slate-950 outline-none dark:text-slate-100">{title}</h3>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{hint}</p>
      </div>
      {children}
    </section>
  );
}

function LockedNotice() {
  return (
    <p className="flex items-center gap-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 px-3.5 py-2.5 text-xs font-medium text-amber-700 dark:text-amber-400"><AlertTriangle size={13} className="shrink-0" aria-hidden />Mettez le programme en pause pour modifier sa cadence, son audience ou ses règles d’envoi.</p>
  );
}

function RecapRow({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{value}</p>
      </div>
      <button type="button" onClick={onEdit} aria-label={`Modifier : ${label}`} className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300 dark:hover:bg-violet-500/10"><Pencil size={12} aria-hidden />Modifier</button>
    </div>
  );
}

const emptyAudience: AudienceValue = { type: 'ALL_EMPLOYEES', groupIds: [], employeeIds: [] };

/** A single-group legacy program (set by the old flat edit form, before this dialog existed) is just a
 * SELECTION of one group as far as AudiencePicker is concerned — it has no separate "GROUP" concept. */
function audienceFromProgram(program: TrainingProgramEditTarget): AudienceValue {
  if (program.audienceType === 'SELECTION') return { type: 'SELECTION', groupIds: program.groupIds, employeeIds: program.employeeIds };
  if (program.audienceType === 'GROUP' && program.groupId) return { type: 'SELECTION', groupIds: [program.groupId], employeeIds: [] };
  return { type: 'ALL_EMPLOYEES', groupIds: [], employeeIds: [] };
}

/**
 * Creating OR editing a training program — the Académie's counterpart to NewAutomationDialog, same step-by-step
 * modal either way instead of the old full page (/programs/new?kind=training, now a redirect — see that route's
 * own doc comment). Pass `program` to edit it in place (PATCH) instead of creating a new one (POST).
 */
/** The name is already taken by another live programme of this organisation (same rule as the API: case and spaces ignored). */
function nameTakenBy(list: Array<{ id: string; name: string; status: string }> | undefined, name: string, exceptId?: string) {
  const normalize = (v: string) => v.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
  const wanted = normalize(name);
  if (!wanted || !list) return false;
  return list.some((p) => p.status !== 'ARCHIVED' && p.id !== exceptId && normalize(p.name) === wanted);
}

export function NewTrainingProgramDialog({ open, onClose, program, preset }: { open: boolean; onClose: () => void; program?: TrainingProgramEditTarget | null; preset?: ProgramPreset | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canAutomate = hasPermission('programs.automate');
  const isEdit = Boolean(program);
  const schedulingLocked = isEdit && program?.status === 'ACTIVE';

  const { data: courseRaw } = useQuery<unknown>({ queryKey: ['training', 'program-picker'], queryFn: () => apiFetch('/training?limit=100'), enabled: open });
  const courses = asList<Course>(courseRaw).filter((c) => c.status === 'PUBLISHED' && c.publishedVersionId);

  // Lazy initializers, read straight from `program` — deliberately NOT synced via an effect. The caller only ever
  // mounts this dialog while `open` (see ProgramsView.tsx / the program detail page: `{open && <...>}`), so every
  // time it opens is a fresh mount, and a fresh mount is exactly when this should (re-)compute from the current
  // program. That also fixes a subtler bug a `useState(() => Date.now())` for `now` below would otherwise have had
  // under a "stays mounted, just hidden" model: it would only ever capture the page's very first load time, not
  // the moment this particular time this dialog was actually opened.
  const [name, setName] = useState(() => program?.name ?? preset?.name ?? '');
  // The live programmes of the organisation, to refuse a name already in use before the server does.
  const { data: existingPrograms } = useQuery<Array<{ id: string; name: string; status: string }>>({ queryKey: ['awareness-programs'], queryFn: () => apiFetch('/awareness-programs'), enabled: open });
  const duplicateName = nameTakenBy(existingPrograms, name, program?.id);
  const [description, setDescription] = useState(() => program?.description ?? preset?.description ?? '');
  const [frequency, setFrequency] = useState(() => program?.frequency ?? 'MONTHLY');
  const [startAtLocal, setStartAtLocal] = useState(nextSessionDefault);
  const [audience, setAudience] = useState<AudienceValue>(() => (program ? audienceFromProgram(program) : preset?.employeeIds.length ? { type: 'SELECTION', groupIds: [], employeeIds: preset.employeeIds } : emptyAudience));
  const [poolMode, setPoolMode] = useState<'MANUAL' | 'AUTO'>(() => program?.poolMode ?? 'MANUAL');
  const [trainingIds, setTrainingIds] = useState<string[]>(() => program?.trainingIds ?? []);
  const [selectionStrategy, setSelectionStrategy] = useState(() => program?.selectionStrategy ?? 'ROTATION');
  const [cooldownDays, setCooldownDays] = useState(() => program?.cooldownDays ?? 60);
  const [weeklyCap, setWeeklyCap] = useState(() => program?.weeklyCap ?? 1);
  const [reminderAfterDays, setReminderAfterDays] = useState(() => program?.reminderAfterDays ?? 0);
  const [deadlineDays, setDeadlineDays] = useState(() => program?.deadlineDays ?? 0);
  const [welcomeNewHires, setWelcomeNewHires] = useState(() => program?.welcomeNewHires ?? false);
  const [riskFocus, setRiskFocus] = useState(() => program?.riskFocus ?? preset?.riskFocus ?? false);
  const [mode, setMode] = useState<'MANUAL_APPROVAL' | 'AUTOMATIC'>(() => program?.mode ?? 'MANUAL_APPROVAL');
  const [acknowledged, setAcknowledged] = useState(false);
  // Editing opens straight on the récapitulatif (see RecapRow's own "Modifier" links below) — the point of editing
  // an already-running program is to change one setting, not to be walked back through the whole creation wizard.
  // All dots start reachable too, so the progress bar doubles as free navigation between settings.
  const [stepIndex, setStepIndex] = useState(() => (isEdit ? STEPS.length - 1 : 0));
  const [maxReached, setMaxReached] = useState(() => (isEdit ? STEPS.length - 1 : 0));
  const [now] = useState(() => Date.now());
  const [attempted, setAttempted] = useState<StepKey | null>(null);
  const [courseSearch, setCourseSearch] = useState('');

  // Leaving with something entered is confirmed first — Échap or ✕ used to drop every choice at once, without a word.
  const snapshot = JSON.stringify([name, description, frequency, startAtLocal, audience, poolMode, trainingIds, selectionStrategy, cooldownDays, weeklyCap, reminderAfterDays, deadlineDays, welcomeNewHires, riskFocus, mode]);
  const [initialSnapshot] = useState(snapshot);
  const dirty = snapshot !== initialSnapshot;
  const [confirmClose, setConfirmClose] = useState(false);
  const requestClose = () => (dirty ? setConfirmClose(true) : onClose());
  const escape = useRef<() => boolean>(() => false);
  useEffect(() => { escape.current = () => { if (confirmClose) return false; requestClose(); return true; }; });
  // Capture phase: handled here, the keystroke goes no further (the confirmation it opens would otherwise receive it and close).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && escape.current()) e.stopPropagation(); };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // Focus: onto each step's title when the step opens (announced by screen readers); Tab stays inside the dialog.
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) document.getElementById('program-step-title')?.focus();
  }, [open, stepIndex]);
  useEffect(() => {
    if (!open || confirmClose) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !panelRef.current) return;
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]'));
      if (items.length === 0) return;
      const first = items[0];
      const lastItem = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || !panelRef.current.contains(document.activeElement))) { event.preventDefault(); lastItem.focus(); }
      else if (!event.shiftKey && document.activeElement === lastItem) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, confirmClose]);

  const create = useMutation({
    mutationFn: () =>
      apiFetch<{ id: string }>('/awareness-programs', {
        method: 'POST',
        body: JSON.stringify({
          kind: 'TRAINING',
          name,
          description,
          frequency,
          startAt: new Date(startAtLocal).toISOString(),
          audienceType: audience.type,
          ...(audience.type === 'SELECTION' ? { groupIds: audience.groupIds, employeeIds: audience.employeeIds } : {}),
          poolMode,
          ...(poolMode === 'MANUAL' ? { trainingIds, selectionStrategy } : {}),
          cooldownDays,
          weeklyCap,
          reminderAfterDays: reminderAfterDays > 0 ? reminderAfterDays : null,
          deadlineDays: deadlineDays > 0 ? deadlineDays : null,
          welcomeNewHires: mode === 'AUTOMATIC' && welcomeNewHires,
          riskFocus,
          mode,
          acknowledgedAutomation: acknowledged,
        }),
      }),
    onSuccess: (created) => {
      toast.success('Programme créé en brouillon : rien n’est envoyé tant que vous ne l’avez pas activé.');
      onClose();
      router.push(`/programs/${created.id}`);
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
            poolMode,
            ...(poolMode === 'MANUAL' ? { trainingIds, selectionStrategy } : {}),
            cooldownDays,
            weeklyCap,
            reminderAfterDays: reminderAfterDays > 0 ? reminderAfterDays : null,
            deadlineDays: deadlineDays > 0 ? deadlineDays : null,
            riskFocus,
          }),
          welcomeNewHires: mode === 'AUTOMATIC' && welcomeNewHires,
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
      toast.success('Programme mis à jour.');
      void queryClient.invalidateQueries({ queryKey: ['awareness-program', program!.id] });
      void queryClient.invalidateQueries({ queryKey: ['awareness-programs'] });
      onClose();
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Mise à jour impossible'),
  });
  const save = isEdit ? update : create;

  if (!open) return null;

  const audienceReady = audience.type === 'ALL_EMPLOYEES' || audience.groupIds.length + audience.employeeIds.length > 0;
  const poolReady = poolMode === 'AUTO' ? courses.length > 0 : trainingIds.length > 0;
  // When editing without `programs.automate`, the step is read-only (see its render below) — nothing is being
  // proposed, so there is nothing to block navigation on, regardless of what `mode` happens to already be.
  const approvalLocked = isEdit && !canAutomate;
  const automationReady = approvalLocked || mode === 'MANUAL_APPROVAL' || acknowledged;
  const startDate = new Date(startAtLocal);
  const startValid = isEdit || (!Number.isNaN(startDate.getTime()) && startDate.getTime() > now);
  const frequencyLabel = FREQUENCIES.find((f) => f.value === frequency)?.label ?? '';
  const strategyLabel = STRATEGIES.find((s) => s.value === selectionStrategy)?.label ?? '';
  const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
  const poolLabel = poolMode === 'AUTO' ? `Au hasard parmi les ${plural(courses.length, 'formation publiée', 'formations publiées')}` : trainingIds.map((id, i) => `${i + 1}. ${courses.find((c) => c.id === id)?.title ?? 'Formation'}`).join(' · ') || 'Aucune';
  const audienceLabel = audience.type === 'ALL_EMPLOYEES' ? 'Toute l’organisation' : [audience.groupIds.length > 0 && plural(audience.groupIds.length, 'groupe', 'groupes'), audience.employeeIds.length > 0 && plural(audience.employeeIds.length, 'personne', 'personnes')].filter(Boolean).join(' et ');
  const term = courseSearch.trim().toLocaleLowerCase('fr');
  const shownCourses = term ? courses.filter((c) => c.title.toLocaleLowerCase('fr').includes(term) || trainingIds.includes(c.id)) : courses;

  const stepValid: Record<StepKey, boolean> = {
    info: name.trim().length > 0 && !duplicateName,
    cadence: startValid,
    audience: audienceReady,
    courses: poolReady,
    rules: true,
    validation: automationReady,
    recap: true,
  };
  const stepError: Partial<Record<StepKey, string>> = {
    info: duplicateName ? 'Un programme porte déjà ce nom. Choisissez-en un autre.' : 'Donnez un nom à ce programme.',
    cadence: 'Choisissez une date et une heure dans le futur.',
    audience: 'Choisissez au moins un groupe ou une personne.',
    courses: poolMode === 'MANUAL' ? 'Choisissez au moins une formation.' : 'Aucune formation publiée pour le moment.',
    validation: 'Cochez la case pour confirmer l’assignation automatique.',
  };

  const last = STEPS.length - 1;
  const current = STEPS[stepIndex];
  const isLast = stepIndex === last;
  const goTo = (i: number) => { setAttempted(null); setStepIndex(i); setMaxReached((m) => Math.max(m, i)); };
  // "Suivant" is never a dead greyed button: pressed too early, it says what is missing (and only then).
  const next = () => { if (!stepValid[current.key]) { setAttempted(current.key); return; } goTo(Math.min(last, stepIndex + 1)); };
  const backToRecap = () => { if (!stepValid[current.key]) { setAttempted(current.key); return; } goTo(last); };
  const jump = (key: StepKey) => goTo(STEPS.findIndex((s) => s.key === key));
  const showError = attempted === current.key && !stepValid[current.key];

  return (
    <div className="fixed inset-0 z-[100] flex items-stretch justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:p-4">
      {/* A full screen on a phone, a window from sm up — always the same size whatever the step: only its content scrolls. */}
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="new-training-program-title" className="flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl shadow-slate-900/20 sm:h-[min(720px,92vh)] sm:max-w-3xl sm:rounded-3xl dark:bg-slate-900 dark:shadow-black/40">
        <header className="shrink-0 border-b border-slate-100 px-5 pb-4 pt-5 sm:px-7 dark:border-slate-800">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="new-training-program-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{isEdit ? 'Modifier le programme' : 'Nouveau programme de formation'}</h2>
              <p className="mt-0.5 line-clamp-2 text-sm text-slate-500 sm:line-clamp-1 dark:text-slate-400">{isEdit ? program?.name : 'Des formations assignées à cadence régulière, choisies pour chacun selon ses résultats.'}</p>
            </div>
            <button type="button" onClick={requestClose} aria-label="Fermer" className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 outline-none hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200">
              <X size={17} aria-hidden />
            </button>
          </div>
          {/* Every step named from the start; a reached step can be revisited. */}
          <ol className="mt-4 flex items-center gap-1 sm:gap-1.5" aria-label="Étapes">
            {STEPS.map((s, i) => {
              const active = i === stepIndex;
              const reachable = i <= maxReached;
              const done = !active && reachable && i !== last && stepValid[s.key];
              return (
                <li key={s.key} className={`flex items-center gap-1 sm:gap-1.5 ${i < last ? 'flex-auto' : 'shrink-0'}`}>
                  <button type="button" disabled={!reachable || active} onClick={() => goTo(i)} aria-current={active ? 'step' : undefined}
                    className="group flex shrink-0 items-center gap-1.5 rounded-lg py-1 pr-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-default">
                    <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ${active ? 'bg-violet-600 text-white' : done ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200' : 'border border-slate-200 text-slate-400 dark:border-slate-700 dark:text-slate-500'}`}>
                      {done ? <Check size={12} /> : i + 1}
                    </span>
                    {/* Below md only the numbers show: the step's title is right underneath. The name stays for screen readers. */}
                    <span className={`sr-only whitespace-nowrap text-xs font-medium md:not-sr-only ${active ? 'text-slate-950 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'} ${reachable && !active ? 'group-hover:text-violet-700 dark:group-hover:text-violet-300' : ''}`}>
                      {s.label}<span className="sr-only">{active ? ' (étape actuelle)' : done ? ' (complétée)' : ''}</span>
                    </span>
                  </button>
                  {i < last && <span aria-hidden className={`h-px min-w-2 flex-1 ${i < stepIndex ? 'bg-violet-300 dark:bg-violet-500/50' : 'bg-slate-200 dark:bg-slate-700'}`} />}
                </li>
              );
            })}
          </ol>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-7">
          {current.key === 'info' && (
            <StepShell title={current.title} hint={current.hint}>
              <div className="space-y-4">
                <div>
                  <label htmlFor="program-name" className={labelClass}>Nom <span className="font-normal text-slate-500 dark:text-slate-400">(obligatoire)</span></label>
                  <input id="program-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="Ex. Formation mensuelle équipe Finance" aria-invalid={showError && !name.trim()} className={inputClass} />
                </div>
                <div>
                  <label htmlFor="program-description" className={labelClass}>Description <span className="font-normal text-slate-500 dark:text-slate-400">(facultative, pour votre équipe)</span></label>
                  <textarea id="program-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className={inputClass.replace('h-11', 'py-2.5')} />
                </div>
              </div>
            </StepShell>
          )}

          {current.key === 'cadence' && (
            <StepShell title={current.title} hint={current.hint}>
              <div className="space-y-4">
                {schedulingLocked && <LockedNotice />}
                <div>
                  <p className={labelClass}>Un cycle</p>
                  <div role="radiogroup" aria-label="Fréquence" className="grid gap-2 sm:grid-cols-2">
                    {FREQUENCIES.map((f) => (
                      <button key={f.value} type="button" role="radio" aria-checked={frequency === f.value} disabled={schedulingLocked} onClick={() => setFrequency(f.value)} className={cardChoiceClass(frequency === f.value, schedulingLocked)}>{f.label}</button>
                    ))}
                  </div>
                </div>
                {isEdit ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">Le prochain cycle est recalculé à la même heure que le précédent.</p>
                ) : (
                  <div>
                    <label htmlFor="program-start" className={labelClass}>Premier cycle</label>
                    <input id="program-start" type="datetime-local" value={startAtLocal} onChange={(e) => setStartAtLocal(e.target.value)} aria-invalid={!startValid} className={`${inputClass} max-w-xs`} />
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">Heure de votre navigateur. Les cycles suivants ont lieu à la même heure. Le programme est créé en brouillon : ce premier cycle n’a lieu que s’il est activé avant ; activé plus tard, il démarre au cycle suivant de la cadence.</p>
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
                <p className="text-xs text-slate-500 dark:text-slate-400">Une personne reçoit au plus le nombre de formations par semaine fixé dans les règles — jamais une formation qu’elle a déjà réussie.</p>
              </div>
            </StepShell>
          )}

          {current.key === 'courses' && (
            <StepShell title={current.title} hint={current.hint}>
              <div className="space-y-4">
                {schedulingLocked && <LockedNotice />}
                <fieldset disabled={schedulingLocked} className={`space-y-4 ${schedulingLocked ? 'opacity-50' : ''}`}>
                  <div role="radiogroup" aria-label="Mode de choix des formations" className="grid gap-3 sm:grid-cols-2">
                    {([
                      { key: 'MANUAL', icon: ListChecks, title: 'Je choisis les formations', text: 'Cochez la liste exacte, dans l’ordre de votre choix.' },
                      { key: 'AUTO', icon: Shuffle, title: 'Humely choisit', text: 'Au hasard parmi toutes les formations publiées, y compris celles de Humely.' },
                    ] as const).map((option) => {
                      const active = poolMode === option.key;
                      const Icon = option.icon;
                      return (
                        <button key={option.key} type="button" role="radio" aria-checked={active} disabled={schedulingLocked} onClick={() => setPoolMode(option.key)} className={`flex items-start gap-3 rounded-xl border p-4 text-left transition disabled:cursor-not-allowed ${active ? 'border-violet-400 bg-violet-50/60 ring-1 ring-violet-200 dark:border-violet-500/60 dark:bg-violet-500/10 dark:ring-violet-500/30' : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                          <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${active ? 'bg-violet-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}><Icon size={15} aria-hidden /></span>
                          <span className="min-w-0">
                            <span className={`block text-sm font-semibold ${active ? 'text-violet-800 dark:text-violet-200' : 'text-slate-800 dark:text-slate-200'}`}>{option.title}</span>
                            <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{option.text}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {poolMode === 'MANUAL' && (
                    <>
                      <div>
                        <label htmlFor="program-strategy" className={labelClass}>À chaque cycle, chaque personne reçoit</label>
                        <select id="program-strategy" value={selectionStrategy} disabled={schedulingLocked} onChange={(e) => setSelectionStrategy(e.target.value)} className={inputClass}>
                          {STRATEGIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                        </select>
                      </div>
                      {courses.length === 0 && (
                        <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400"><AlertTriangle size={12} aria-hidden />Aucune formation publiée. Publiez-en une dans la bibliothèque pour pouvoir l’ajouter.</p>
                      )}
                      {courses.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Formations du programme <span className="font-normal text-slate-500 dark:text-slate-400">— l’ordre de sélection compte ({plural(trainingIds.length, 'choisie', 'choisies')})</span></p>
                          {courses.length > 8 && (
                            <div className="relative w-full sm:w-56">
                              <Search size={14} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                              <input type="search" value={courseSearch} onChange={(e) => setCourseSearch(e.target.value)} placeholder="Filtrer…" aria-label="Filtrer les formations" className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2 text-sm outline-none focus:border-violet-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
                            </div>
                          )}
                        </div>
                      )}
                      <div className="grid gap-2 sm:grid-cols-2">
                        {shownCourses.map((c) => {
                          const position = trainingIds.indexOf(c.id);
                          const selected = position >= 0;
                          return (
                            <button key={c.id} type="button" aria-pressed={selected} disabled={schedulingLocked} onClick={() => setTrainingIds((cur) => (selected ? cur.filter((x) => x !== c.id) : [...cur, c.id]))} className={`flex min-h-12 items-center gap-3 rounded-xl border p-3 text-left transition disabled:cursor-not-allowed ${selected ? 'border-violet-300 bg-violet-50/60 dark:border-violet-500/60 dark:bg-violet-500/10' : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${selected ? 'bg-violet-600 text-white' : 'border border-slate-300 dark:border-slate-700 text-transparent'}`}>{selected ? position + 1 : ''}</span>
                              <span className={`text-sm font-medium ${selected ? 'text-violet-800 dark:text-violet-200' : 'text-slate-700 dark:text-slate-300'}`}>{c.title}</span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}

                  {poolMode === 'AUTO' && (
                    <p className="rounded-xl bg-slate-50 dark:bg-slate-800 px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {courses.length > 0
                        ? <>À chaque cycle, chaque personne reçoit une formation tirée au hasard parmi les <strong>{courses.length}</strong> publiées, sans répéter la précédente. Une formation échouée passe avant toute nouvelle, et une formation réussie n’est jamais reproposée.</>
                        : <span className="flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400"><AlertTriangle size={12} aria-hidden />Aucune formation publiée pour le moment.</span>}
                    </p>
                  )}
                </fieldset>
                {!isEdit && stepValid.info && stepValid.cadence && stepValid.audience && stepValid.courses && (
                  <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-3 dark:border-violet-500/30 dark:bg-violet-500/10">
                    <p className="text-xs text-slate-700 dark:text-slate-300">Les réglages par défaut conviennent à la plupart des programmes : validation par vous à chaque cycle, une formation par personne et par semaine, une formation échouée reproposée après 60 jours.</p>
                    <button type="button" onClick={() => goTo(last)} className="mt-2 inline-flex min-h-9 items-center rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500">Utiliser les réglages par défaut et passer au récapitulatif</button>
                  </div>
                )}
              </div>
            </StepShell>
          )}

          {current.key === 'rules' && (
            <StepShell title={current.title} hint={current.hint}>
              <div className="space-y-4">
                {schedulingLocked && <LockedNotice />}
                <fieldset disabled={schedulingLocked} className={`space-y-4 ${schedulingLocked ? 'opacity-50' : ''}`}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="program-cooldown" className={labelClass}>Reproposer une formation échouée après</label>
                      <select id="program-cooldown" value={cooldownDays} onChange={(e) => setCooldownDays(Number(e.target.value))} className={inputClass}>
                        {COOLDOWNS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="program-cap" className={labelClass}>Maximum par personne et par semaine, tous programmes confondus</label>
                      <select id="program-cap" value={weeklyCap} onChange={(e) => setWeeklyCap(Number(e.target.value))} className={inputClass}>
                        {WEEKLY_CAPS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="program-deadline" className={labelClass}>Échéance</label>
                    <select id="program-deadline" value={deadlineDays} onChange={(e) => { const next = Number(e.target.value); setDeadlineDays(next); if (next > 0 && reminderAfterDays >= next) setReminderAfterDays(0); }} className={inputClass}>
                      {DEADLINES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="program-reminder" className={labelClass}>Relance si non terminée</label>
                    {deadlineDays > 0 && <p className="mb-1.5 text-xs text-slate-500 dark:text-slate-400">La relance part avant l’échéance ({deadlineDays} jours) : seuls les délais plus courts sont proposés.</p>}
                    <select id="program-reminder" value={reminderAfterDays} onChange={(e) => setReminderAfterDays(Number(e.target.value))} className={inputClass}>
                      {REMINDERS.map((r) => <option key={r.value} value={r.value} disabled={deadlineDays > 0 && r.value > 0 && r.value >= deadlineDays}>{r.label}</option>)}
                    </select>
                  </div>
                  <label className="flex items-start gap-2 rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-700 dark:border-slate-800 dark:text-slate-300">
                    <input type="checkbox" checked={riskFocus} onChange={(e) => setRiskFocus(e.target.checked)} className="mt-0.5" />
                    <span>Cibler les personnes à risque<span className="mt-0.5 block font-normal text-slate-500 dark:text-slate-400">Chaque cycle va aux personnes dont le niveau de risque humain est élevé, et à celles qui ne sont pas encore mesurées. Les autres ne reçoivent rien ce cycle. Le niveau de chacun n’est pas affiché ici.</span></span>
                  </label>
                </fieldset>
                <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">Une formation réussie (50 % ou plus, ou terminée sans quiz) n’est jamais reproposée. Une formation échouée revient après le délai choisi, trois tentatives au plus. La relance envoie un nouveau lien, une seule fois.</p>
              </div>
            </StepShell>
          )}

          {current.key === 'validation' && (
            <StepShell title={current.title} hint={current.hint}>
              <div className="space-y-4">
                {approvalLocked ? (
                  <p className="text-sm text-slate-600 dark:text-slate-400">Validation actuelle : <strong className="text-slate-900 dark:text-slate-100">{mode === 'AUTOMATIC' ? 'automatique' : 'par vous, à chaque cycle'}</strong>. Seul le propriétaire de l’organisation peut changer ce réglage.</p>
                ) : (
                  <>
                    <div role="radiogroup" aria-label="Validation des cycles" className="grid gap-2 sm:grid-cols-2">
                      <button type="button" role="radio" aria-checked={mode === 'MANUAL_APPROVAL'} onClick={() => setMode('MANUAL_APPROVAL')} className={cardChoiceClass(mode === 'MANUAL_APPROVAL', false)}>
                        <span className="block">Je valide chaque cycle</span>
                        <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-400">Chaque cycle vous est proposé (qui reçoit quelle formation). Rien n’est assigné ni envoyé sans votre accord.</span>
                      </button>
                      <button type="button" role="radio" aria-checked={mode === 'AUTOMATIC'} disabled={!canAutomate} onClick={() => setMode('AUTOMATIC')} className={cardChoiceClass(mode === 'AUTOMATIC', !canAutomate)} title={canAutomate ? undefined : 'Réservé au propriétaire de l’organisation'}>
                        <span className="block">Assignation automatique</span>
                        <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-400">{canAutomate ? 'Chaque cycle assigne les formations et envoie les invitations sans intervention.' : 'Réservé au propriétaire de l’organisation.'}</span>
                      </button>
                    </div>
                    {mode === 'AUTOMATIC' && (
                      <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                        <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} className="mt-0.5" />
                        <span>Je comprends que ce programme assignera des formations sans validation. Je peux le mettre en pause à tout moment.</span>
                      </label>
                    )}
                    {mode === 'AUTOMATIC' && (
                      <label className="flex items-start gap-2 rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-700 dark:border-slate-800 dark:text-slate-300">
                        <input type="checkbox" checked={welcomeNewHires} onChange={(e) => setWelcomeNewHires(e.target.checked)} className="mt-0.5" />
                        <span>Accueillir les nouvelles recrues<span className="mt-0.5 block font-normal text-slate-500 dark:text-slate-400">Quelqu’un qui rejoint l’audience après la création du programme reçoit sa première formation sans attendre le prochain cycle.</span></span>
                      </label>
                    )}
                  </>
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
                  {!isEdit && <RecapRow label="Premier cycle" value={startValid ? startDate.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : 'À corriger'} onEdit={() => jump('cadence')} />}
                  <RecapRow label="Audience" value={audienceLabel} onEdit={() => jump('audience')} />
                  <RecapRow label="Formations" value={poolLabel} onEdit={() => jump('courses')} />
                  {poolMode === 'MANUAL' && <RecapRow label="Stratégie de sélection" value={strategyLabel} onEdit={() => jump('courses')} />}
                  <RecapRow label="Formation échouée reproposée après" value={COOLDOWNS.find((d) => d.value === cooldownDays)?.label ?? '—'} onEdit={() => jump('rules')} />
                  <RecapRow label="Maximum par personne et par semaine" value={WEEKLY_CAPS.find((c) => c.value === weeklyCap)?.label ?? '—'} onEdit={() => jump('rules')} />
                  <RecapRow label="Échéance" value={DEADLINES.find((d) => d.value === deadlineDays)?.label ?? '—'} onEdit={() => jump('rules')} />
                  <RecapRow label="Relance" value={REMINDERS.find((r) => r.value === reminderAfterDays)?.label ?? '—'} onEdit={() => jump('rules')} />
                  {riskFocus && <RecapRow label="Ciblage" value="Personnes à risque élevé ou non mesurées" onEdit={() => jump('rules')} />}
                  {mode === 'AUTOMATIC' && welcomeNewHires && <RecapRow label="Nouvelles recrues" value="Accueillies sans attendre le prochain cycle" onEdit={() => jump('validation')} />}
                  <RecapRow label="Validation" value={mode === 'MANUAL_APPROVAL' ? 'Par vous — chaque cycle proposé avant toute assignation' : 'Automatique — assignation et invitations sans validation'} onEdit={() => jump('validation')} />
                </dl>
                <p className="text-sm text-slate-600 dark:text-slate-400">{isEdit ? 'Les changements s’appliquent dès l’enregistrement.' : 'Le programme est créé en brouillon : rien n’est assigné ni envoyé. Sa page montre ensuite l’aperçu du premier cycle, à vérifier avant de l’activer.'}</p>
              </div>
            </StepShell>
          )}
        </div>

        <footer className="shrink-0 border-t border-slate-100 bg-white px-5 py-4 sm:px-7 dark:border-slate-800 dark:bg-slate-900">
          {showError && <p role="alert" className="mb-3 text-right text-xs font-medium text-rose-600 dark:text-rose-400">{stepError[current.key]}</p>}
          <div className="flex items-center justify-between gap-3">
            {isEdit && !isLast ? <span /> : (
              <button type="button" onClick={() => goTo(Math.max(0, stepIndex - 1))} disabled={stepIndex === 0} className={secondaryClass}>
                <ArrowLeft size={15} aria-hidden />Précédent
              </button>
            )}
            {isEdit && !isLast ? (
              <button type="button" onClick={backToRecap} className={primaryClass}>Retour au récapitulatif<ArrowRight size={15} aria-hidden /></button>
            ) : !isLast ? (
              <button type="button" onClick={next} className={primaryClass}>Suivant<ArrowRight size={15} aria-hidden /></button>
            ) : (
              <button type="button" onClick={() => save.mutate()} disabled={save.isPending} className={primaryClass}>{save.isPending ? 'Enregistrement…' : isEdit ? 'Enregistrer les modifications' : 'Créer le brouillon'}</button>
            )}
          </div>
        </footer>
      </div>
      <ConfirmDialog
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        onConfirm={() => { setConfirmClose(false); onClose(); }}
        title={isEdit ? 'Abandonner les modifications ?' : 'Abandonner ce programme ?'}
        description={isEdit ? 'Rien n’a encore été enregistré.' : 'Rien n’a encore été créé.'}
        consequences={['Les choix faits dans cet assistant seront perdus.']}
        confirmLabel="Abandonner"
        tone="warning"
        layer="top"
      />
    </div>
  );
}
