"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, ArrowRight, BookOpen, Check, Eye, Library, Pencil, Sparkles, Users, X } from 'lucide-react';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { apiFetch, isSmtpNotConfigured } from '../../lib/api';
import { browserTimeZone, isTimeZone, nowInZoneForInput, utcOffsetLabel, wallTimeInZoneToUtc, zoneCity } from '../../lib/geo';
import { useToast } from '../../lib/toast-context';
import { TemplateLibraryPicker, type PickedItem } from '../TemplateLibraryPicker';
import { TemplatePreview } from '../TemplatePreview';
import { EmailRecipientsInput } from '../EmailRecipientsInput';
import { DIFFICULTY } from '../library/library-meta';
import type { LibraryDifficulty } from '../../lib/learning-types';
import { AudienceSection, type WizardEmployee, type WizardGroup } from './AudienceSection';

type Training = { id: string; title: string; isSystem: boolean };
type Mode = 'LIBRARY' | 'CUSTOM';
type PreviewData = { title: string; html: string; subject?: string };
type ScenarioMeta = { landingPageTemplateId: string | null; difficulty: string; category: string };

const OBJECTIVES = [
  { value: 'REDUCE_CLICKS', label: 'Réduire les clics', hint: 'Mesurer et faire baisser le taux de clic.' },
  { value: 'IMPROVE_REPORTING', label: 'Améliorer le signalement', hint: 'Encourager à signaler les messages suspects.' },
  { value: 'TEST_TEAM', label: 'Tester une équipe', hint: 'Évaluer la vigilance d’un groupe précis.' },
  { value: 'RAISE_AWARENESS', label: 'Sensibiliser', hint: 'Faire découvrir les e-mails frauduleux.' },
];


type StepKey = 'content' | 'audience' | 'details' | 'options' | 'recap';

// `label`: the short name the stepper shows, so the whole path is visible from the first step.
const STEPS: { key: StepKey; label: string; title: string; hint: string }[] = [
  { key: 'content', label: 'Contenu', title: 'Contenu de la simulation', hint: 'Le plus rapide : un modèle Humely complet. Vous pouvez aussi composer avec vos propres e-mails et pages.' },
  { key: 'audience', label: 'Audience', title: 'Audience', hint: 'Choisissez des groupes, des personnes, ou les deux.' },
  { key: 'details', label: 'Nom et objectif', title: 'Nom et objectif', hint: 'Comment identifier cette campagne, et ce qu’elle doit mesurer.' },
  { key: 'options', label: 'Options', title: 'Options', hint: 'Facultatif : une formation proposée aux personnes qui cliquent, et le moment de l’envoi.' },
  { key: 'recap', label: 'Récapitulatif', title: 'Récapitulatif', hint: 'Vérifiez avant de créer : chaque ligne se modifie d’un clic.' },
];

// Same chrome as NewAutomationDialog/NewTrainingProgramDialog — one visual language across every multi-step dialog.
const inputClass = 'h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 disabled:cursor-not-allowed disabled:opacity-50';
const primaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 hover:bg-violet-500 disabled:opacity-50';
const secondaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:border-violet-200 hover:text-violet-700 dark:hover:border-violet-500/40 dark:hover:text-violet-300 disabled:opacity-40';
const cardChoiceClass = (active: boolean) => `rounded-xl border p-4 text-left outline-offset-2 transition focus-visible:outline-2 focus-visible:outline-violet-500 ${active ? 'border-violet-400 bg-violet-50 dark:bg-violet-500/15' : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'}`;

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

/** One selectable piece of content (e-mail, landing page): what is chosen, and the actions on it. */
function PickRow({ label, required, item, note, emptyLabel, onPick, onPreview, onClear, previewPending }: { label: string; required?: boolean; item: PickedItem | null; note?: string; emptyLabel: string; onPick: () => void; onPreview?: () => void; onClear?: () => void; previewPending?: boolean }) {
  const btn = 'flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400 outline-offset-2 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-50';
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}{required && <span className="text-rose-500"> *</span>}</p>
      {item ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 text-sm font-semibold text-slate-900 dark:text-slate-100">{item.name}{note && <span className="ml-2 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">{note}</span>}</p>
          <div className="flex gap-2">
            {onPreview && <button type="button" onClick={onPreview} disabled={previewPending} className={btn}><Eye size={12} aria-hidden />Aperçu</button>}
            <button type="button" onClick={onPick} className={btn}><Pencil size={12} aria-hidden />Changer</button>
            {onClear && <button type="button" onClick={onClear} aria-label={`Retirer : ${label}`} className={btn}><X size={12} aria-hidden /></button>}
          </div>
        </div>
      ) : (
        <button type="button" onClick={onPick} className="mt-2 flex min-h-10 items-center gap-2 rounded-lg bg-slate-950 px-4 text-xs font-semibold text-white outline-offset-2 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 dark:bg-violet-600 dark:hover:bg-violet-500">{emptyLabel}</button>
      )}
    </div>
  );
}

function PreviewDialog({ preview, onClose }: { preview: PreviewData; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[102] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={preview.title}>
      <button type="button" aria-label="Fermer l’aperçu" onClick={onClose} className="absolute inset-0 cursor-default bg-black/40" />
      <div className="relative max-h-[90vh] w-full max-w-3xl overflow-auto rounded-2xl bg-white dark:bg-slate-900 p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="font-semibold text-slate-900 dark:text-slate-100">{preview.title}</h3>
          <button type="button" onClick={onClose} aria-label="Fermer" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-300"><X size={16} aria-hidden /></button>
        </div>
        <TemplatePreview html={preview.html} subject={preview.subject} />
      </div>
    </div>
  );
}

export type NewCampaignPreset = { scenarioId?: string; scenarioName?: string; landingId?: string; groupId?: string };

/**
 * Creating a campaign — step-by-step modal, the same visual language as NewAutomationDialog/NewTrainingProgramDialog
 * rather than the old dedicated full page (/campaigns/new, now a redirect — see that route's own doc comment): it
 * keeps the person in the context of the campaigns list they were just looking at. Closing (✕ or Échap) simply
 * abandons any unsaved choice.
 */
export function NewCampaignDialog({ open, onClose, preset }: { open: boolean; onClose: () => void; preset?: NewCampaignPreset }) {
  const router = useRouter();
  const toast = useToast();

  const [mode, setMode] = useState<Mode>('LIBRARY');
  const [scenario, setScenario] = useState<PickedItem | null>(() => (preset?.scenarioId ? { id: preset.scenarioId, name: preset.scenarioName ?? '' } : null));
  const [emailTemplate, setEmailTemplate] = useState<PickedItem | null>(null);
  // null = follow the template's own page; 'NONE' = explicitly no page; an item = the person's own choice.
  const [landingOverride, setLandingOverride] = useState<PickedItem | 'NONE' | null>(() => (preset?.scenarioId && preset.landingId ? { id: preset.landingId, name: `Page de destination — ${preset.scenarioName ?? ''}` } : null));
  const [name, setName] = useState<string | null>(null);
  const [objective, setObjective] = useState('REDUCE_CLICKS');
  const [trainingId, setTrainingId] = useState('');
  const [groupIds, setGroupIds] = useState<string[]>(() => (preset?.groupId ? [preset.groupId] : []));
  const [employeeIds, setEmployeeIds] = useState<string[]>([]);
  const [scheduleMode, setScheduleMode] = useState<'DRAFT' | 'SCHEDULED'>('DRAFT');
  const [scheduledAt, setScheduledAt] = useState('');
  const [sendReportEmail, setSendReportEmail] = useState(false);
  const [reportRecipients, setReportRecipients] = useState<string[]>([]);
  const [pickers, setPickers] = useState({ scenario: false, email: false, page: false });
  const [preview, setPreview] = useState<PreviewData | null>(null);
  // Date and hour typed in the ORGANISATION's time zone (Paramètres → Général), shown as such — not the device's.
  const { data: organization } = useQuery<{ timezone: string }>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me'), enabled: open });
  const orgZone = organization?.timezone && isTimeZone(organization.timezone) ? organization.timezone : (browserTimeZone() ?? 'Europe/Paris');
  const minDate = nowInZoneForInput(orgZone);
  const [monthLabel] = useState(() => new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }));
  const [stepIndex, setStepIndex] = useState(0);
  const [maxReached, setMaxReached] = useState(0);
  const [now] = useState(() => Date.now());


  const employeesQuery = useQuery<{ data: WizardEmployee[] }>({ queryKey: ['employees-list'], queryFn: () => apiFetch('/employees'), enabled: open });
  const groupsQuery = useQuery<WizardGroup[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups'), enabled: open });
  const trainingQuery = useQuery<Training[]>({ queryKey: ['training'], queryFn: () => apiFetch('/training'), enabled: open });
  const scenarioMeta = useQuery<ScenarioMeta>({ queryKey: ['scenario-meta', scenario?.id], queryFn: () => apiFetch(`/scenarios/${scenario!.id}`), enabled: open && mode === 'LIBRARY' && Boolean(scenario), retry: false });
  const bundledId = mode === 'LIBRARY' ? scenarioMeta.data?.landingPageTemplateId ?? null : null;
  const bundledPage = useQuery<{ id: string; name: string }>({ queryKey: ['page-template', bundledId], queryFn: () => apiFetch(`/page-templates/${bundledId}`), enabled: open && Boolean(bundledId), retry: false });
  const { data: smtpConfig, isError: smtpUnknown } = useQuery<{ host: string } | null>({ queryKey: ['smtp-config'], queryFn: () => apiFetch('/settings/smtp'), enabled: open });

  const employees = employeesQuery.data?.data ?? [];
  const groups = groupsQuery.data ?? [];
  const trainings = trainingQuery.data ?? [];
  const smtpMissing = smtpConfig !== undefined && !smtpUnknown && !smtpConfig?.host;

  // The landing page follows the template unless the person decided otherwise.
  const bundledLanding: PickedItem | null = bundledPage.data ? { id: bundledPage.data.id, name: bundledPage.data.name } : null;
  const landing: PickedItem | null = landingOverride === 'NONE' ? null : landingOverride ?? (mode === 'LIBRARY' ? bundledLanding : null);
  const landingIsBundled = landingOverride === null && Boolean(landing);

  const contentName = mode === 'LIBRARY' ? scenario?.name : emailTemplate?.name;
  const displayName = name ?? (contentName ? `${contentName} — ${monthLabel}` : '');
  const groupTotal = groups.filter((g) => groupIds.includes(g.id)).reduce((sum, g) => sum + g.memberCount, 0);
  const recipientEstimate = groupTotal + employeeIds.length;
  const mixed = groupIds.length > 0 && employeeIds.length > 0;

  const openPreview = (result: PreviewData) => setPreview(result);
  const previewEmail = useMutation({
    mutationFn: async (): Promise<PreviewData> => {
      // Renders the STORED body (GET .../:id/preview) — never re-sanitized through the draft-content endpoint,
      // which would strip a system template's own <style> (see EmailTemplatesService.renderPreview).
      if (emailTemplate) {
        return { title: `E-mail — ${emailTemplate.name}`, ...(await apiFetch<{ html: string; subject?: string }>(`/email-templates/${emailTemplate.id}/preview`)) };
      }
      if (scenario) {
        const s = await apiFetch<{ subject: string; bodyHtml: string }>(`/scenarios/${scenario.id}`);
        return { title: `E-mail — ${scenario.name}`, ...(await apiFetch<{ html: string; subject?: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType: 'HTML', body: s.bodyHtml, subject: s.subject, templateKind: 'EMAIL' }) })) };
      }
      throw new Error('Aucun e-mail à prévisualiser.');
    },
    onSuccess: openPreview,
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Prévisualisation impossible'),
  });
  const previewLanding = useMutation({
    mutationFn: async (): Promise<PreviewData> => {
      if (!landing) throw new Error('Aucune page à prévisualiser.');
      return { title: `Page — ${landing.name}`, ...(await apiFetch<{ html: string }>(`/page-templates/${landing.id}/preview`)) };
    },
    onSuccess: openPreview,
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Prévisualisation impossible'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ id: string; name: string }>('/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          name: displayName.trim(),
          objective,
          scenarioId: mode === 'LIBRARY' ? scenario?.id : undefined,
          emailTemplateId: emailTemplate?.id,
          landingPageTemplateId: landing?.id,
          trainingId: trainingId || undefined,
          employeeIds,
          groupIds,
          scheduledAt: scheduleMode === 'SCHEDULED' && scheduledAt ? wallTimeInZoneToUtc(scheduledAt, orgZone).toISOString() : undefined,
          sendReportEmail,
          reportRecipients: sendReportEmail ? reportRecipients : undefined,
        }),
      }),
    onSuccess: (created) => {
      toast.success(`Campagne « ${created.name} » créée.`);
      onClose();
      router.push(`/campaigns/${created.id}`);
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Création impossible', isSmtpNotConfigured(cause) ? { label: 'Configurer le SMTP', href: '/settings/smtp' } : undefined),
  });

  // Leaving: a started campaign is confirmed first — Échap and ✕ used to drop every choice at once. The layers above the
  // wizard (template pickers, previews, this confirmation) close themselves first and never close the wizard with them.
  const [confirmClose, setConfirmClose] = useState(false);
  const [attempted, setAttempted] = useState<StepKey | null>(null);
  const nestedOpen = pickers.scenario || pickers.email || pickers.page || preview !== null || confirmClose;
  const dirty = maxReached > 0 || name !== null || employeeIds.length > 0 || groupIds.some((id) => id !== preset?.groupId) || emailTemplate !== null || mode !== 'LIBRARY' || (scenario !== null && scenario.id !== preset?.scenarioId);
  const requestClose = () => (dirty ? setConfirmClose(true) : onClose());
  // Returns whether the wizard handled the key (no layer above it was open).
  const escape = useRef<() => boolean>(() => false);
  useEffect(() => { escape.current = () => { if (nestedOpen) return false; requestClose(); return true; }; });
  // Capture phase on window: this runs BEFORE the layers' own Escape handlers, so it still sees them open and steps aside.
  // (Run after them, it would find the preview or the confirmation already closed by React and close the whole wizard.)
  useEffect(() => {
    // Handled here, the key goes no further: otherwise the confirmation it opens would receive this very keystroke and close.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && escape.current()) e.stopPropagation(); };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // Focus: into the dialog when it opens, onto each step's title when the step changes; Tab stays inside the dialog
  // while no layer is open above it.
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    document.getElementById('wizard-step-title')?.focus();
  }, [open, stepIndex]);
  useEffect(() => {
    if (!open || nestedOpen) return;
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
  }, [open, nestedOpen]);

  const toggle = (setter: (fn: (c: string[]) => string[]) => void) => (id: string) => setter((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const setPicker = (key: keyof typeof pickers, isOpen: boolean) => setPickers((p) => ({ ...p, [key]: isOpen }));
  const difficulty = scenarioMeta.data ? DIFFICULTY[scenarioMeta.data.difficulty as LibraryDifficulty] : undefined;

  if (!open) return null;

  const contentReady = mode === 'LIBRARY' ? Boolean(scenario) : Boolean(emailTemplate);
  const scheduleReady = scheduleMode === 'DRAFT' || (Boolean(scheduledAt) && wallTimeInZoneToUtc(scheduledAt, orgZone).getTime() > now);
  const reportReady = !sendReportEmail || reportRecipients.length > 0;

  const stepValid: Record<StepKey, boolean> = {
    content: contentReady,
    audience: recipientEstimate > 0,
    details: displayName.trim().length > 0,
    options: scheduleReady && reportReady,
    recap: true,
  };
  const stepError: Partial<Record<StepKey, string>> = {
    content: mode === 'LIBRARY' ? 'Choisissez un modèle de la bibliothèque.' : 'Choisissez un modèle d’e-mail.',
    audience: 'Sélectionnez au moins un employé ou un groupe.',
    details: 'Donnez un nom à la campagne.',
    options: !scheduleReady ? 'Choisissez une date et une heure dans le futur.' : 'Ajoutez au moins un destinataire du rapport, ou désactivez son envoi.',
  };

  const last = STEPS.length - 1;
  const current = STEPS[stepIndex];
  const isLast = stepIndex === last;
  const goTo = (i: number) => { setAttempted(null); setStepIndex(i); setMaxReached((m) => Math.max(m, i)); };
  // "Suivant" is never a dead greyed button: pressed too early, it says what is missing (and only then).
  const next = () => { if (!stepValid[current.key]) { setAttempted(current.key); return; } goTo(Math.min(last, stepIndex + 1)); };
  const jump = (key: StepKey) => goTo(STEPS.findIndex((s) => s.key === key));
  const showError = attempted === current.key && !stepValid[current.key];

  const objectiveLabel = OBJECTIVES.find((o) => o.value === objective)?.label ?? '';
  const trainingLabel = trainings.find((t) => t.id === trainingId)?.title;

  return (
    <div className="fixed inset-0 z-[100] flex items-stretch justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:p-4">
      {/* A full screen on a phone, a window from sm up. */}
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="new-campaign-title" className="flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl shadow-slate-900/20 sm:h-auto sm:max-h-[92vh] sm:max-w-3xl sm:rounded-3xl dark:bg-slate-900 dark:shadow-black/40">
        <header className="shrink-0 border-b border-slate-100 px-5 pb-4 pt-5 sm:px-7 dark:border-slate-800">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="new-campaign-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">Nouvelle campagne</h2>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Choisissez un contenu, une audience, puis lancez votre simulation.</p>
            </div>
            <button type="button" onClick={requestClose} aria-label="Fermer" className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 outline-none hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200">
              <X size={17} aria-hidden />
            </button>
          </div>
          {/* Every step named from the start; a reached step can be revisited. */}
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
                    {/* Below sm only the numbers show: the step's title is right underneath. The name stays for screen readers. */}
                    <span className={`sr-only whitespace-nowrap text-xs font-medium sm:not-sr-only ${active ? 'text-slate-950 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'} ${reachable && !active ? 'group-hover:text-violet-700 dark:group-hover:text-violet-300' : ''}`}>
                      {s.label}<span className="sr-only">{active ? ' (étape actuelle)' : done ? ' (complétée)' : ''}</span>
                    </span>
                  </button>
                  {i < last && <span aria-hidden className={`h-px min-w-3 flex-1 ${i < stepIndex ? 'bg-violet-300 dark:bg-violet-500/50' : 'bg-slate-200 dark:bg-slate-700'}`} />}
                </li>
              );
            })}
          </ol>
        </header>

        {smtpMissing && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-amber-900 sm:px-7 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
            <span className="flex items-center gap-2 text-xs font-medium"><AlertTriangle size={13} className="shrink-0" aria-hidden />Le serveur d’envoi (SMTP) n’est pas configuré — la campagne ne pourra envoyer aucun e-mail.</span>
            <Link href="/settings/smtp" target="_blank" className="shrink-0 text-xs font-semibold underline-offset-2 hover:underline">Configurer</Link>
          </div>
        )}

        {/* A fixed height, not just flex-1: without it the dialog shrink-wraps to each step's own content height,
            so a short step (e.g. "Nom et objectif") visibly shrinks the whole window next to a longer one (e.g.
            "Options") — jarring when stepping back and forth. A step taller than this scrolls internally instead
            of growing the dialog, which is what keeps every step exactly the same size. No shrink-0 here (unlike
            the header/footer, which do have it): on a short viewport this is the one allowed to give up space so
            max-h-[92vh] on the dialog still works rather than pushing the footer off-screen. */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:h-[32rem] sm:flex-none sm:px-7">
          {current.key === 'content' && (
            <StepShell title={current.title} hint={current.hint}>
              <div className="space-y-4">
                <div role="radiogroup" aria-label="Type de contenu" className="grid gap-3 sm:grid-cols-2">
                  {([['LIBRARY', 'Modèle Humely', 'E-mail, page de destination et parcours d’apprentissage, prêts à l’emploi.', Library], ['CUSTOM', 'Composer moi-même', 'Partez de vos modèles d’e-mail et, si vous le souhaitez, de votre page.', Sparkles]] as const).map(([value, title, text, Icon]) => (
                    <button key={value} type="button" role="radio" aria-checked={mode === value} onClick={() => setMode(value)} className={cardChoiceClass(mode === value)}>
                      <Icon size={18} className="text-violet-600" aria-hidden />
                      <p className="mt-2 text-sm font-bold text-slate-900 dark:text-slate-100">{title}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{text}</p>
                    </button>
                  ))}
                </div>

                {mode === 'LIBRARY' ? (
                  <>
                    <PickRow label="Modèle" required item={scenario} emptyLabel="Choisir dans la bibliothèque" onPick={() => setPicker('scenario', true)} onPreview={() => previewEmail.mutate()} previewPending={previewEmail.isPending} note={difficulty?.label} />
                    {scenario && (
                      <>
                        <PickRow label="Page de destination" item={landing} note={landingIsBundled ? 'incluse dans le modèle' : undefined} emptyLabel="Ajouter une page de destination" onPick={() => setPicker('page', true)} onPreview={() => previewLanding.mutate()} previewPending={previewLanding.isPending} onClear={landing ? () => setLandingOverride('NONE') : undefined} />
                        <details className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 px-4 py-3 text-xs">
                          <summary className="cursor-pointer font-semibold text-slate-600 dark:text-slate-400">Personnaliser l’e-mail</summary>
                          <div className="mt-3"><PickRow label="Remplacer l’e-mail du modèle par le vôtre" item={emailTemplate} emptyLabel="Choisir un modèle d’e-mail" onPick={() => setPicker('email', true)} onPreview={() => previewEmail.mutate()} previewPending={previewEmail.isPending} onClear={() => setEmailTemplate(null)} /></div>
                        </details>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <PickRow label="Modèle d’e-mail" required item={emailTemplate} emptyLabel="Choisir un modèle d’e-mail" onPick={() => setPicker('email', true)} onPreview={() => previewEmail.mutate()} previewPending={previewEmail.isPending} />
                    <PickRow label="Page de destination" item={landing} emptyLabel="Choisir une page de destination" onPick={() => setPicker('page', true)} onPreview={() => previewLanding.mutate()} previewPending={previewLanding.isPending} onClear={landing ? () => setLandingOverride('NONE') : undefined} />
                  </>
                )}
                <p className="flex items-start gap-1.5 text-[11px] leading-4 text-slate-500 dark:text-slate-400"><BookOpen size={12} aria-hidden className="mt-0.5 shrink-0" />La page de destination s’affiche juste après le clic, avant la révélation pédagogique. Tout formulaire y est neutralisé.</p>
              </div>
            </StepShell>
          )}

          {current.key === 'audience' && (
            <StepShell title={current.title} hint={current.hint}>
              <div className="space-y-4">
                {/* The running total sits above the lists (it used to fall below the fold, under the people list). */}
                <p aria-live="polite" className="flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                  <Users size={15} aria-hidden className="mt-0.5 shrink-0 text-slate-400" />
                  <span><span className="font-semibold text-slate-900 dark:text-slate-100">{recipientEstimate === 0 ? 'Aucun destinataire pour l’instant' : `${mixed ? 'Jusqu’à ' : ''}${recipientEstimate} destinataire${recipientEstimate > 1 ? 's' : ''}`}</span>{mixed && <span className="text-slate-500 dark:text-slate-400"> — une personne présente dans un groupe et sélectionnée individuellement n’est comptée qu’une fois.</span>}</span>
                </p>
                <AudienceSection employees={employees} groups={groups} groupIds={groupIds} employeeIds={employeeIds} onToggleGroup={toggle(setGroupIds)} onToggleEmployee={toggle(setEmployeeIds)} onSelectEmployees={(ids) => setEmployeeIds((c) => [...new Set([...c, ...ids])])} onClearEmployees={() => setEmployeeIds([])} />
              </div>
            </StepShell>
          )}

          {current.key === 'details' && (
            <StepShell title={current.title} hint={current.hint}>
              <div className="space-y-4">
                <div>
                  <label htmlFor="campaign-name" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">Nom de la campagne <span className="text-rose-500">*</span></label>
                  <input id="campaign-name" value={displayName} onChange={(e) => setName(e.target.value)} placeholder="Ex. Simulation de rentrée" aria-invalid={!displayName.trim()} autoFocus className={inputClass} />
                </div>
                <div>
                  <p id="objective-label" className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">Objectif</p>
                  <div role="radiogroup" aria-labelledby="objective-label" className="grid gap-2 sm:grid-cols-2">
                    {OBJECTIVES.map((o) => (
                      <button key={o.value} type="button" role="radio" aria-checked={objective === o.value} onClick={() => setObjective(o.value)} className={`rounded-xl border px-3.5 py-2.5 text-left outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 ${objective === o.value ? 'border-violet-400 bg-violet-50 dark:bg-violet-500/15' : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'}`}>
                        <span className={`block text-xs font-semibold ${objective === o.value ? 'text-violet-700 dark:text-violet-300' : 'text-slate-800 dark:text-slate-200'}`}>{o.label}</span>
                        <span className="mt-0.5 block text-[11px] leading-4 text-slate-500 dark:text-slate-400">{o.hint}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </StepShell>
          )}

          {current.key === 'options' && (
            <StepShell title={current.title} hint={current.hint}>
              <div className="space-y-5">
                <div>
                  <label htmlFor="campaign-training" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">Formation associée</label>
                  <select id="campaign-training" value={trainingId} onChange={(e) => setTrainingId(e.target.value)} className={inputClass}>
                    <option value="">Aucune formation</option>
                    {trainings.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                  </select>
                  <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">Proposée aux personnes qui cliquent sur le lien simulé.</p>
                </div>

                <div>
                  <p id="schedule-label" className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">Envoi</p>
                  <div role="radiogroup" aria-labelledby="schedule-label" className="grid gap-2 sm:grid-cols-2">
                    {([['DRAFT', 'Créer un brouillon', 'Vous lancerez la campagne vous-même.'], ['SCHEDULED', 'Programmer l’envoi', 'Lancement automatique à la date choisie.']] as const).map(([value, title, text]) => (
                      <button key={value} type="button" role="radio" aria-checked={scheduleMode === value} onClick={() => setScheduleMode(value)} className={`rounded-xl border px-3.5 py-2.5 text-left outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 ${scheduleMode === value ? 'border-violet-400 bg-violet-50 dark:bg-violet-500/15' : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'}`}>
                        <span className={`block text-xs font-semibold ${scheduleMode === value ? 'text-violet-700 dark:text-violet-300' : 'text-slate-800 dark:text-slate-200'}`}>{title}</span>
                        <span className="mt-0.5 block text-[11px] leading-4 text-slate-500 dark:text-slate-400">{text}</span>
                      </button>
                    ))}
                  </div>
                  {scheduleMode === 'SCHEDULED' && (
                    <div className="mt-3">
                      <label htmlFor="campaign-date" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">Date et heure — heure de {zoneCity(orgZone)} ({utcOffsetLabel(orgZone)})</label>
                      <input id="campaign-date" type="datetime-local" min={minDate} value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className={`${inputClass} max-w-xs`} />
                    </div>
                  )}
                </div>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                  <span>
                    <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">Envoyer le rapport par e-mail</span>
                    <span className="mt-0.5 block text-[11px] leading-4 text-slate-500 dark:text-slate-400">Le rapport PDF partira automatiquement aux adresses ci-dessous à la fin de la période d’observation (7 jours après l’envoi par défaut), le temps que les destinataires réagissent : envoyé plus tôt, il montrerait presque 0 % de clic.</span>
                  </span>
                  <input type="checkbox" checked={sendReportEmail} onChange={(e) => setSendReportEmail(e.target.checked)} className="h-5 w-5 shrink-0 accent-violet-600" />
                </label>
                {sendReportEmail && (
                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">Destinataires du rapport</span>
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
                  <RecapRow label={mode === 'LIBRARY' ? 'Modèle' : 'E-mail'} value={(mode === 'LIBRARY' ? scenario?.name : emailTemplate?.name) ?? 'À choisir'} onEdit={() => jump('content')} />
                  <RecapRow label="Page de destination" value={landing?.name ?? 'Aucune'} onEdit={() => jump('content')} />
                  <RecapRow label="Audience" value={recipientEstimate === 0 ? 'Aucun destinataire' : `${mixed ? 'Jusqu’à ' : ''}${recipientEstimate} personne${recipientEstimate > 1 ? 's' : ''}`} onEdit={() => jump('audience')} />
                  <RecapRow label="Nom" value={displayName.trim() || 'À renseigner'} onEdit={() => jump('details')} />
                  <RecapRow label="Objectif" value={objectiveLabel} onEdit={() => jump('details')} />
                  <RecapRow label="Formation" value={trainingLabel ?? 'Aucune'} onEdit={() => jump('options')} />
                  <RecapRow label="Envoi" value={scheduleMode === 'DRAFT' ? 'Brouillon, à lancer vous-même' : scheduledAt ? `${wallTimeInZoneToUtc(scheduledAt, orgZone).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short', timeZone: orgZone })} (heure de ${zoneCity(orgZone)})` : 'Date à choisir'} onEdit={() => jump('options')} />
                  <RecapRow label="Rapport par e-mail" value={sendReportEmail ? `${reportRecipients.length} destinataire${reportRecipients.length > 1 ? 's' : ''}` : 'Non envoyé'} onEdit={() => jump('options')} />
                </dl>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {scheduleMode === 'SCHEDULED'
                    ? 'La campagne partira automatiquement à la date choisie. Comme un envoi lancé manuellement, elle ne pourra pas être rappelée une fois partie.'
                    : 'La campagne démarre en brouillon : vous la lancerez vous-même quand vous serez prêt.'}
                </p>
              </div>
            </StepShell>
          )}
        </div>

        <footer className="shrink-0 border-t border-slate-100 bg-white px-5 py-4 sm:px-7 dark:border-slate-800 dark:bg-slate-900">
          {showError && <p role="alert" className="mb-3 text-right text-xs font-medium text-rose-600 dark:text-rose-400">{stepError[current.key]}</p>}
          <div className="flex items-center justify-between gap-3">
            <button type="button" onClick={() => goTo(Math.max(0, stepIndex - 1))} disabled={stepIndex === 0} className={secondaryClass}>
              <ArrowLeft size={15} aria-hidden />Précédent
            </button>
            {!isLast ? (
              <button type="button" onClick={next} className={primaryClass}>Suivant<ArrowRight size={15} aria-hidden /></button>
            ) : (
              <button type="button" onClick={() => createMutation.mutate()} disabled={createMutation.isPending || smtpMissing} title={smtpMissing ? 'Configurez le serveur SMTP avant de créer la campagne' : undefined} className={primaryClass}>{createMutation.isPending ? 'Création…' : scheduleMode === 'SCHEDULED' ? 'Programmer la campagne' : 'Créer le brouillon'}</button>
            )}
          </div>
        </footer>
      </div>

      <TemplateLibraryPicker kind="scenario" scope="library" open={pickers.scenario} onClose={() => setPicker('scenario', false)} onSelect={(item) => { setScenario(item); setLandingOverride(null); setPicker('scenario', false); }} />
      <TemplateLibraryPicker kind="email-template" scope="all" open={pickers.email} onClose={() => setPicker('email', false)} onSelect={(item) => { setEmailTemplate(item); setPicker('email', false); }} />
      <TemplateLibraryPicker kind="page-template" scope="all" open={pickers.page} onClose={() => setPicker('page', false)} onSelect={(item) => { setLandingOverride(item); setPicker('page', false); }} />
      {preview && <PreviewDialog preview={preview} onClose={() => setPreview(null)} />}
      <ConfirmDialog
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        onConfirm={() => { setConfirmClose(false); onClose(); }}
        title="Abandonner cette campagne ?"
        description="Rien n’a encore été créé."
        consequences={['Les choix faits dans cet assistant (contenu, audience, nom, options) seront perdus.']}
        confirmLabel="Abandonner"
        tone="warning"
        layer="top"
      />
    </div>
  );
}
