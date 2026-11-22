"use client";

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, Rocket, X } from 'lucide-react';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { apiFetch, isSmtpNotConfigured } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { campaignRecipientLimit } from '../../lib/commercial/entitlements';
import { useEntitlements } from '../../lib/entitlements';
import { browserTimeZone, isTimeZone, nowInZoneForInput, utcOffsetLabel, wallTimeInZoneToUtc, zoneCity } from '../../lib/geo';
import { tr, tx, useLocale, useT } from '../../lib/i18n';
import { useToast } from '../../lib/toast-context';
import { TemplateLibraryPicker, type PickedItem } from '../TemplateLibraryPicker';
import { TemplatePreview } from '../TemplatePreview';
import { DIFFICULTY } from '../library/library-meta';
import type { LibraryDifficulty } from '../../lib/learning-types';
import { StepRecipients } from './StepRecipients';
import { StepReview, type ReviewProblem, type ReviewRow } from './StepReview';
import { StepSending } from './StepSending';
import { StepSimulation, type ScenarioInfo } from './StepSimulation';
import { SuccessPanel, type Done } from './SuccessPanel';
import { primaryClass, secondaryClass } from './ui';
import { clockNow, collectIssues, firstBlockedStep, outcomeOf, recipientsOf, STEP_ORDER, suggestedName, type IssueCode, type Outcome, type ScheduleMode, type StepKey, type WizardEmployee, type WizardGroup } from './wizard-model';

type Training = { id: string; title: string; isSystem: boolean };
type Mode = 'LIBRARY' | 'CUSTOM';
type PreviewData = { title: string; html: string; subject?: string };
type ScenarioMeta = { landingPageTemplateId: string | null; difficulty: string; category: string; subject?: string; senderName?: string };

// `label`: the short name the stepper shows, so the whole path is visible from the first step. `title`/`hint`: the question the step answers, and one line to answer it.
const STEPS: { key: StepKey; label: string; title: string; hint: string }[] = [
  { key: 'simulation', label: tx('Simulation'), title: tx('Quel message vos collaborateurs vont-ils recevoir ?'), hint: tx('Choisissez un scénario prêt à l’emploi, ou composez la simulation avec vos propres modèles.') },
  { key: 'recipients', label: tx('Destinataires'), title: tx('Qui recevra la simulation ?'), hint: tx('Choisissez des groupes, des personnes, ou les deux : chaque personne ne reçoit le message qu’une fois.') },
  { key: 'sending', label: tx('Envoi'), title: tx('Quand l’envoyer ?'), hint: tx('Vous pouvez la préparer maintenant et la lancer plus tard.') },
  { key: 'review', label: tx('Vérification'), title: tx('Vérifiez et nommez votre campagne'), hint: tx('Dernier coup d’œil avant de valider : chaque ligne se modifie d’un clic.') },
];

function PreviewDialog({ preview, onClose }: { preview: PreviewData; onClose: () => void }) {
  const t = useT();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[102] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={preview.title}>
      <button type="button" aria-label={t('Fermer l’aperçu')} onClick={onClose} className="absolute inset-0 cursor-default bg-black/40" />
      <div className="relative max-h-[90vh] w-full max-w-3xl overflow-auto rounded-2xl bg-white p-6 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="font-semibold text-slate-900 dark:text-slate-100">{preview.title}</h3>
          <button type="button" onClick={onClose} aria-label={t('Fermer')} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"><X size={16} aria-hidden /></button>
        </div>
        <TemplatePreview html={preview.html} subject={preview.subject} />
      </div>
    </div>
  );
}

export type NewCampaignPreset = { scenarioId?: string; scenarioName?: string; landingId?: string; groupId?: string };

/** What the dialog reports back once it has saved: enough for the list to refresh and show the campaign where it now lives. */
export type CampaignSaved = { id: string; name: string; outcome: Outcome; edited: boolean };

/** The stored setup of a draft (GET /campaigns/:id/edit), used to prefill the dialog in edit mode. */
type EditSetup = {
  id: string; name: string;
  scenarioId: string | null; scenarioName: string | null;
  emailTemplateId: string | null; emailTemplateName: string | null;
  landingPageTemplateId: string | null; landingPageTemplateName: string | null;
  trainingId: string | null; employeeIds: string[];
  sendReportEmail: boolean; reportRecipients: string[];
};

/** The launch step failed AFTER the campaign was saved: it exists (as a draft), so the caller must not offer to "create" it again. */
class LaunchFailedError extends Error {
  constructor(readonly saved: { id: string; name: string }, readonly reason: unknown) { super(reason instanceof Error ? reason.message : tr('Lancement impossible')); }
}

/**
 * Creating a campaign — a four-step modal (simulation, recipients, sending, review), the same family as NewAutomationDialog/NewTrainingProgramDialog: it keeps the person in the
 * context of the campaigns list they were just looking at. The name is proposed and asked last, where the whole setup can be read; a campaign that is saved is told in the
 * dialog itself (not in a notification), with the way to its page. Closing (✕ or Échap) abandons any unsaved choice — after a confirmation once something was chosen.
 */
function CampaignWizard({ open, onClose, preset, initial, onSaved }: { open: boolean; onClose: () => void; preset?: NewCampaignPreset; initial?: EditSetup; onSaved?: (saved: CampaignSaved) => void }) {
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canLaunch = hasPermission('campaigns.launch');
  // E-mailing the PDF report anywhere is an export: it takes the right to export reports (the server refuses it otherwise).
  const canMailReport = hasPermission('reports.export');
  const editing = Boolean(initial);
  const { data: entitlements } = useEntitlements();
  // The trial caps a campaign's recipients: said when the people are chosen, not at the last click.
  const recipientLimit = entitlements ? campaignRecipientLimit(entitlements.phase) : null;

  // Editing a draft starts from what is stored: the content kind follows what the draft has (a scenario → the library path, else its own e-mail).
  const [mode, setMode] = useState<Mode>(() => (initial && !initial.scenarioId ? 'CUSTOM' : 'LIBRARY'));
  const [scenario, setScenario] = useState<PickedItem | null>(() => (initial?.scenarioId ? { id: initial.scenarioId, name: initial.scenarioName ?? '' } : preset?.scenarioId ? { id: preset.scenarioId, name: preset.scenarioName ?? '' } : null));
  const [emailTemplate, setEmailTemplate] = useState<PickedItem | null>(() => (initial?.emailTemplateId ? { id: initial.emailTemplateId, name: initial.emailTemplateName ?? '' } : null));
  // null = follow the scenario's own page; 'NONE' = explicitly no page; an item = the person's own choice.
  // A stored draft always has its page resolved already, so it is kept as an explicit choice (or 'NONE').
  const [landingOverride, setLandingOverride] = useState<PickedItem | 'NONE' | null>(() => (initial ? (initial.landingPageTemplateId ? { id: initial.landingPageTemplateId, name: initial.landingPageTemplateName ?? '' } : 'NONE') : preset?.scenarioId && preset.landingId ? { id: preset.landingId, name: t('Page de destination — {name}', { name: preset.scenarioName ?? '' }) } : null));
  const [name, setName] = useState<string | null>(() => initial?.name ?? null);
  const [nameTouched, setNameTouched] = useState(false);
  const [trainingId, setTrainingId] = useState(() => initial?.trainingId ?? '');
  const [groupIds, setGroupIds] = useState<string[]>(() => (preset?.groupId ? [preset.groupId] : []));
  const [employeeIds, setEmployeeIds] = useState<string[]>(() => initial?.employeeIds ?? []);
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('DRAFT');
  const [scheduledAt, setScheduledAt] = useState('');
  const [sendReportEmail, setSendReportEmail] = useState(() => initial?.sendReportEmail ?? false);
  const [reportRecipients, setReportRecipients] = useState<string[]>(() => initial?.reportRecipients ?? []);
  const [pickers, setPickers] = useState({ scenario: false, email: false, page: false });
  const [preview, setPreview] = useState<PreviewData | null>(null);
  // Date and hour typed in the ORGANISATION's time zone (Paramètres → Général), shown as such — not the device's.
  const { data: organization } = useQuery<{ timezone: string }>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me'), enabled: open });
  const orgZone = organization?.timezone && isTimeZone(organization.timezone) ? organization.timezone : (browserTimeZone() ?? 'Europe/Paris');
  const minDate = nowInZoneForInput(orgZone);
  const [monthLabel] = useState(() => new Date().toLocaleDateString(locale, { month: 'long', year: 'numeric' }));
  const [stepIndex, setStepIndex] = useState(0);
  const [maxReached, setMaxReached] = useState(0);
  // Steps where "Suivant" was pressed with something missing: only then does an incomplete field say what it needs (a field never scolds before it was asked for).
  const [attempted, setAttempted] = useState<Partial<Record<StepKey, boolean>>>({});
  const [done, setDone] = useState<Done | null>(null);
  // "Now", for judging whether a chosen date is still in the future: kept in state (never read while rendering) and refreshed while the dialog stays open, so a date
  // that was valid when typed and is past ten minutes later is caught — the frozen value it replaces never was.
  const [nowMs, setNowMs] = useState(clockNow);
  useEffect(() => {
    const id = setInterval(() => setNowMs(clockNow()), 30_000);
    return () => clearInterval(id);
  }, []);

  const employeesQuery = useQuery<{ data: WizardEmployee[] }>({ queryKey: ['employees-list'], queryFn: () => apiFetch('/employees?status=ACTIVE'), enabled: open });
  const groupsQuery = useQuery<WizardGroup[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups'), enabled: open });
  const trainingQuery = useQuery<Training[]>({ queryKey: ['training'], queryFn: () => apiFetch('/training'), enabled: open });
  const scenarioMeta = useQuery<ScenarioMeta>({ queryKey: ['scenario-meta', scenario?.id], queryFn: () => apiFetch(`/scenarios/${scenario!.id}`), enabled: open && mode === 'LIBRARY' && Boolean(scenario), retry: false });
  const bundledId = mode === 'LIBRARY' ? scenarioMeta.data?.landingPageTemplateId ?? null : null;
  const bundledPage = useQuery<{ id: string; name: string }>({ queryKey: ['page-template', bundledId], queryFn: () => apiFetch(`/page-templates/${bundledId}`), enabled: open && Boolean(bundledId), retry: false });
  // No SMTP server configured: the API answers 200 with an EMPTY body, which `response.json()` refuses. That is an answer ("none"), not a failure to read it — otherwise
  // the wizard would take "missing" for "unknown" and never warn. A real failure (network, 5xx) stays unknown, and never counts as missing.
  const { data: smtpConfig, isError: smtpUnknown } = useQuery<{ host: string } | null>({
    queryKey: ['smtp-config'],
    queryFn: async () => { try { return await apiFetch<{ host: string } | null>('/settings/smtp'); } catch (cause) { if (cause instanceof SyntaxError) return null; throw cause; } },
    enabled: open,
  });

  const employees = employeesQuery.data?.data ?? [];
  const groups = groupsQuery.data ?? [];
  const trainings = trainingQuery.data ?? [];
  const smtpMissing = smtpConfig !== undefined && !smtpUnknown && !smtpConfig?.host;

  // The landing page follows the scenario unless the person decided otherwise.
  const bundledLanding: PickedItem | null = bundledPage.data ? { id: bundledPage.data.id, name: bundledPage.data.name } : null;
  const landing: PickedItem | null = landingOverride === 'NONE' ? null : landingOverride ?? (mode === 'LIBRARY' ? bundledLanding : null);
  const landingIsBundled = landingOverride === null && Boolean(landing);

  const contentName = mode === 'LIBRARY' ? scenario?.name : emailTemplate?.name;
  const displayName = name ?? suggestedName(contentName, monthLabel);
  const view = recipientsOf(employees, groups, groupIds, employeeIds);
  const scenarioInfo: ScenarioInfo | null = scenarioMeta.data ? { difficulty: scenarioMeta.data.difficulty, category: scenarioMeta.data.category, subject: scenarioMeta.data.subject, senderName: scenarioMeta.data.senderName } : null;
  const difficulty = scenarioMeta.data ? DIFFICULTY[scenarioMeta.data.difficulty as LibraryDifficulty] : undefined;

  const scheduledMs = scheduledAt ? wallTimeInZoneToUtc(scheduledAt, orgZone).getTime() : null;
  const scheduledUtcMs = scheduledMs !== null && Number.isFinite(scheduledMs) ? scheduledMs : null;
  const issues = collectIssues({
    mode, hasScenario: Boolean(scenario), hasEmailTemplate: Boolean(emailTemplate), recipientCount: view.total, recipientLimit, name: displayName,
    scheduleMode, scheduledUtcMs, nowMs, sendReportEmail: canMailReport && sendReportEmail, reportRecipients: reportRecipients.length, smtpMissing,
  });
  const has = (code: IssueCode) => issues.some((i) => i.code === code);
  const scheduledHuman = scheduledUtcMs !== null && scheduledUtcMs > nowMs ? t('{date} (heure de {city})', { date: new Date(scheduledUtcMs).toLocaleString(locale, { dateStyle: 'full', timeStyle: 'short', timeZone: orgZone }), city: zoneCity(orgZone) }) : null;

  const openPreview = (result: PreviewData) => setPreview(result);
  const previewEmail = useMutation({
    mutationFn: async (): Promise<PreviewData> => {
      // Renders the STORED body (GET .../:id/preview) — never re-sanitized through the draft-content endpoint,
      // which would strip a system template's own <style> (see EmailTemplatesService.renderPreview).
      if (emailTemplate) {
        return { title: t('E-mail — {name}', { name: emailTemplate.name }), ...(await apiFetch<{ html: string; subject?: string }>(`/email-templates/${emailTemplate.id}/preview`)) };
      }
      if (scenario) {
        const s = await apiFetch<{ subject: string; bodyHtml: string }>(`/scenarios/${scenario.id}`);
        return { title: t('E-mail — {name}', { name: scenario.name }), ...(await apiFetch<{ html: string; subject?: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType: 'HTML', body: s.bodyHtml, subject: s.subject, templateKind: 'EMAIL' }) })) };
      }
      throw new Error(t('Aucun e-mail à prévisualiser.'));
    },
    onSuccess: openPreview,
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Prévisualisation impossible')),
  });
  const previewLanding = useMutation({
    mutationFn: async (): Promise<PreviewData> => {
      if (!landing) throw new Error(t('Aucune page à prévisualiser.'));
      return { title: t('Page — {name}', { name: landing.name }), ...(await apiFetch<{ html: string }>(`/page-templates/${landing.id}/preview`)) };
    },
    onSuccess: openPreview,
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Prévisualisation impossible')),
  });

  // One operation from the person's side: save (create, or update the draft in place — never a second campaign), then launch if asked.
  // The launch is the existing POST /campaigns/:id/launch, so every launch rule (SMTP, recipients, status) applies unchanged.
  const saveMutation = useMutation({
    mutationFn: async (): Promise<Done> => {
      const body = JSON.stringify({
        name: displayName.trim(),
        scenarioId: mode === 'LIBRARY' ? scenario?.id : undefined,
        emailTemplateId: emailTemplate?.id,
        landingPageTemplateId: landing?.id,
        trainingId: trainingId || undefined,
        employeeIds,
        groupIds,
        scheduledAt: scheduleMode === 'SCHEDULED' && scheduledUtcMs !== null ? new Date(scheduledUtcMs).toISOString() : undefined,
        sendReportEmail: canMailReport ? sendReportEmail : false,
        reportRecipients: canMailReport && sendReportEmail ? reportRecipients : undefined,
      });
      const saved = initial
        ? await apiFetch<{ id: string; name: string }>(`/campaigns/${initial.id}`, { method: 'PATCH', body })
        : await apiFetch<{ id: string; name: string }>('/campaigns', { method: 'POST', body });
      if (scheduleMode === 'NOW') {
        try {
          await apiFetch(`/campaigns/${saved.id}/launch`, { method: 'POST' });
        } catch (cause) {
          throw new LaunchFailedError(saved, cause);
        }
      }
      return { kind: 'saved', id: saved.id, name: saved.name, outcome: outcomeOf(scheduleMode), edited: editing, recipients: view.total, when: scheduleMode === 'SCHEDULED' ? scheduledHuman : null };
    },
    onSuccess: (result) => {
      if (result.kind === 'saved') onSaved?.({ id: result.id, name: result.name, outcome: result.outcome, edited: result.edited });
      setDone(result);
    },
    onError: (cause) => {
      // Saved but not launched: it now exists as a draft, so the wizard must not offer to create it again — it says so, with the way to its page.
      if (cause instanceof LaunchFailedError) {
        onSaved?.({ id: cause.saved.id, name: cause.saved.name, outcome: 'draft', edited: editing });
        setDone({ kind: 'launch-failed', id: cause.saved.id, name: cause.saved.name, reason: cause.message, smtp: isSmtpNotConfigured(cause.reason) });
        return;
      }
      toast.error(cause instanceof Error ? cause.message : editing ? t('Modification impossible') : t('Création impossible'), isSmtpNotConfigured(cause) ? { label: t('Configurer le SMTP'), href: '/settings/smtp' } : undefined);
    },
  });

  // Leaving: a started campaign is confirmed first — Échap and ✕ used to drop every choice at once. The layers above the
  // wizard (template pickers, previews, this confirmation) close themselves first and never close the wizard with them.
  const [confirmClose, setConfirmClose] = useState(false);
  const nestedOpen = pickers.scenario || pickers.email || pickers.page || preview !== null || confirmClose;
  const dirty = !done && (initial ? maxReached > 0 || name !== initial.name : maxReached > 0 || name !== null || employeeIds.length > 0 || groupIds.some((id) => id !== preset?.groupId) || emailTemplate !== null || mode !== 'LIBRARY' || (scenario !== null && scenario.id !== preset?.scenarioId));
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
  const bodyRef = useRef<HTMLDivElement>(null);
  const problemsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    document.getElementById('wizard-step-title')?.focus();
    bodyRef.current?.scrollTo({ top: 0 });
  }, [open, stepIndex, done]);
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

  if (!open) return null;

  const last = STEPS.length - 1;
  const current = STEPS[stepIndex];
  const isLast = stepIndex === last;
  const goTo = (i: number) => { setStepIndex(i); setMaxReached((m) => Math.max(m, i)); };
  const stepIssues = (key: StepKey) => issues.filter((i) => i.step === key);
  // "Suivant" is never a dead greyed button: pressed too early, it shows what is missing, in the step, at the field.
  const next = () => {
    if (stepIssues(current.key).length > 0) {
      setAttempted((a) => ({ ...a, [current.key]: true }));
      requestAnimationFrame(() => bodyRef.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'nearest' }));
      return;
    }
    goTo(Math.min(last, stepIndex + 1));
  };
  const jump = (key: StepKey) => { setAttempted((a) => ({ ...a, [key]: true })); goTo(STEP_ORDER.indexOf(key)); };

  const issueText = (code: IssueCode): string => {
    switch (code) {
      case 'content-missing': return mode === 'LIBRARY' ? t('Choisissez un scénario.') : t('Choisissez un modèle d’e-mail.');
      case 'recipients-missing': return t('Choisissez au moins un groupe ou une personne.');
      case 'recipients-over-limit': return t('Vous avez choisi plus de destinataires que l’essai n’en autorise ({limit} au plus).', { limit: recipientLimit ?? 0 });
      case 'date-missing': return t('Choisissez la date et l’heure d’envoi.');
      case 'date-past': return t('La date d’envoi est déjà passée.');
      case 'report-recipients-missing': return t('Ajoutez une adresse pour le rapport, ou désactivez-le.');
      case 'smtp-missing': return t('Le serveur d’envoi (SMTP) n’est pas configuré : enregistrez en brouillon, ou configurez-le.');
      case 'name-missing': return t('Donnez un nom à la campagne.');
    }
  };
  const reviewProblems: ReviewProblem[] = issues.filter((i) => i.code !== 'name-missing').map((i) => ({ code: i.code, text: issueText(i.code), step: i.step }));
  const submit = () => {
    // The date was valid when chosen: it is judged again at the moment of validating.
    if (scheduleMode === 'SCHEDULED' && scheduledUtcMs !== null && scheduledUtcMs <= clockNow()) {
      setNowMs(clockNow());
      setAttempted((a) => ({ ...a, review: true }));
      return;
    }
    if (issues.length > 0) {
      setAttempted((a) => ({ ...a, review: true }));
      setNameTouched(true);
      const target = firstBlockedStep(issues);
      if (target && target !== 'review') problemsRef.current?.focus();
      return;
    }
    saveMutation.mutate();
  };

  // Which messages a step shows, and when: what the person caused shows at once (a date in the past, too many recipients); what is merely not filled yet waits for "Suivant".
  const sendingCodes = stepIssues('sending').map((i) => i.code).filter((code) => code === 'date-past' || attempted.sending);
  const recipientsIssue = has('recipients-over-limit') ? 'recipients-over-limit' : has('recipients-missing') && attempted.recipients ? 'recipients-missing' : null;

  const groupNames = groups.filter((g) => groupIds.includes(g.id)).map((g) => g.name);
  const handPicked = employeeIds.filter((id) => !view.viaGroup.has(id) && employees.some((e) => e.id === id)).length;
  const trainingLabel = trainings.find((tn) => tn.id === trainingId)?.title;
  const reportOn = canMailReport && sendReportEmail;
  const reviewRows: ReviewRow[] = [
    {
      label: mode === 'LIBRARY' ? t('Message') : t('Modèle d’e-mail'),
      value: (mode === 'LIBRARY' ? scenario?.name : emailTemplate?.name) ?? t('À choisir'),
      detail: mode === 'LIBRARY' ? [scenarioMeta.data?.category, difficulty ? t('difficulté : {level}', { level: t(difficulty.label).toLowerCase() }) : null, emailTemplate ? t('e-mail remplacé : {name}', { name: emailTemplate.name }) : null].filter(Boolean).join(' · ') || undefined : undefined,
      step: 'simulation',
    },
    { label: t('Page de simulation'), value: landing?.name ?? t('Aucune page'), detail: landing ? undefined : t('Le clic mène directement à la page pédagogique.'), step: 'simulation' },
    {
      label: t('Destinataires'),
      value: view.total === 0 ? t('Aucun destinataire') : t('{count, plural, one {# personne} other {# personnes}}', { count: view.total }),
      detail: [groupNames.length > 0 ? t('Groupes : {names}', { names: groupNames.join(', ') }) : null, handPicked > 0 ? t('{count, plural, one {# personne choisie à la main} other {# personnes choisies à la main}}', { count: handPicked }) : null].filter(Boolean).join(' · ') || undefined,
      step: 'recipients',
    },
    {
      label: t('Envoi'),
      value: scheduleMode === 'DRAFT' ? t('Brouillon, à lancer vous-même') : scheduleMode === 'NOW' ? t('Lancement immédiat') : scheduledHuman ?? t('Date à choisir'),
      step: 'sending',
    },
    {
      label: t('Suivi après la simulation'),
      value: [trainingLabel ? t('Formation : {title}', { title: trainingLabel }) : null, reportOn ? t('rapport envoyé à {count, plural, one {# adresse} other {# adresses}}', { count: reportRecipients.length }) : null].filter(Boolean).join(' · ') || t('Aucun suivi supplémentaire'),
      step: 'sending',
    },
  ];
  const consequence = scheduleMode === 'NOW'
    ? <><span className="font-semibold">{t('{count, plural, one {# personne recevra le message} other {# personnes recevront le message}} dès la validation.', { count: view.total })}</span> {t('Un envoi lancé ne peut pas être rappelé.')}</>
    : scheduleMode === 'SCHEDULED'
      ? t('La campagne partira automatiquement à la date choisie. Comme un envoi lancé manuellement, elle ne pourra pas être rappelée une fois partie.')
      : editing ? t('Rien n’est envoyé. Le brouillon est mis à jour : vous le lancerez quand vous serez prêt.') : t('Rien n’est envoyé. La campagne est enregistrée en brouillon : vous la lancerez quand vous serez prêt.');

  const nextStep = STEPS[Math.min(last, stepIndex + 1)];
  const progressLabel = t('Étape {current} sur {total}', { current: stepIndex + 1, total: STEPS.length });

  return (
    <div className="fixed inset-0 z-[100] flex items-stretch justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:p-4">
      {/* A full screen on a phone, a window from sm up. */}
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="new-campaign-title" className="flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl shadow-slate-900/20 sm:h-[min(50rem,94vh)] sm:max-w-3xl sm:rounded-3xl dark:bg-slate-900 dark:shadow-black/40">
        <header className="shrink-0 border-b border-slate-100 px-5 pb-4 pt-5 sm:px-8 dark:border-slate-800">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="new-campaign-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{editing ? t('Modifier la campagne') : t('Nouvelle campagne')}</h2>
              <p className={`mt-0.5 text-sm text-slate-500 dark:text-slate-400 ${editing ? 'truncate' : 'max-sm:hidden'}`}>
                {editing ? t('Brouillon « {name} » — vos changements remplacent le brouillon existant.', { name: initial?.name ?? '' }) : done ? t('Terminé') : t('Quatre étapes courtes : le message, les destinataires, l’envoi, la vérification.')}
              </p>
            </div>
            <button type="button" onClick={requestClose} aria-label={t('Fermer')} className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 outline-none hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200">
              <X size={18} aria-hidden />
            </button>
          </div>

          {!done && (
            <>
              {/* A phone: where you are in words, and a bar that fills as you go. From sm up: every step named, a reached one can be revisited. */}
              <div className="mt-4 sm:hidden">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{progressLabel} <span className="font-normal text-slate-500 dark:text-slate-400">· {t(current.label)}</span></p>
                <div aria-hidden className="mt-2 flex gap-1.5">{STEPS.map((s, i) => <span key={s.key} className={`h-1.5 flex-1 rounded-full ${i <= stepIndex ? 'bg-violet-600' : 'bg-slate-200 dark:bg-slate-700'}`} />)}</div>
              </div>
              <ol className="mt-4 hidden items-center gap-2 sm:flex" aria-label={progressLabel}>
                {STEPS.map((s, i) => {
                  const active = i === stepIndex;
                  const complete = i < stepIndex || (i <= maxReached && !active && !stepIssues(s.key).length);
                  const reachable = i <= maxReached;
                  return (
                    <li key={s.key} className={`flex items-center gap-2 ${i < last ? 'flex-auto' : 'shrink-0'}`}>
                      <button type="button" disabled={!reachable || active} onClick={() => goTo(i)} aria-current={active ? 'step' : undefined} className="group flex shrink-0 items-center gap-2.5 rounded-lg py-1 pr-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-default">
                        <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${active ? 'bg-violet-600 text-white' : complete ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200' : 'border border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400'}`}>
                          {complete && !active ? <Check size={14} /> : i + 1}
                        </span>
                        <span className={`whitespace-nowrap text-sm font-medium ${active ? 'text-slate-950 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'} ${reachable && !active ? 'group-hover:text-violet-700 dark:group-hover:text-violet-300' : ''}`}>
                          {t(s.label)}<span className="sr-only">{active ? ` ${t('(étape actuelle)')}` : complete ? ` ${t('(complétée)')}` : ''}</span>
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
                <h3 id="wizard-step-title" tabIndex={-1} className="text-xl font-semibold tracking-tight text-slate-950 outline-none dark:text-slate-100">{t(current.title)}</h3>
                <p className="mt-1 text-[15px] leading-6 text-slate-500 dark:text-slate-400">{t(current.hint)}</p>
              </div>

              {current.key === 'simulation' && (
                <StepSimulation
                  mode={mode}
                  onMode={setMode}
                  scenario={scenario}
                  scenarioInfo={scenarioInfo}
                  emailTemplate={emailTemplate}
                  landing={landing}
                  landingIsBundled={landingIsBundled}
                  showIssue={Boolean(attempted.simulation) && has('content-missing')}
                  onPick={(kind) => setPicker(kind, true)}
                  onPreviewEmail={() => previewEmail.mutate()}
                  onPreviewLanding={() => previewLanding.mutate()}
                  previewPending={{ email: previewEmail.isPending, landing: previewLanding.isPending }}
                  onClearLanding={() => setLandingOverride('NONE')}
                  onClearEmail={() => setEmailTemplate(null)}
                />
              )}

              {current.key === 'recipients' && (
                <StepRecipients
                  employees={employees}
                  groups={groups}
                  loading={employeesQuery.isLoading}
                  failed={employeesQuery.isError}
                  onRetry={() => { void employeesQuery.refetch(); }}
                  groupIds={groupIds}
                  employeeIds={employeeIds}
                  view={view}
                  limit={recipientLimit}
                  issue={recipientsIssue}
                  onToggleGroup={toggle(setGroupIds)}
                  onToggleEmployee={toggle(setEmployeeIds)}
                  onSelectEmployees={(ids) => setEmployeeIds((c) => [...new Set([...c, ...ids])])}
                  onClearEmployees={() => setEmployeeIds([])}
                />
              )}

              {current.key === 'sending' && (
                <StepSending
                  editing={editing}
                  canLaunch={canLaunch}
                  scheduleMode={scheduleMode}
                  onScheduleMode={setScheduleMode}
                  scheduledAt={scheduledAt}
                  onScheduledAt={(value) => { setScheduledAt(value); setNowMs(clockNow()); }}
                  minDate={minDate}
                  zoneLabel={`${zoneCity(orgZone)} (${utcOffsetLabel(orgZone)})`}
                  scheduledHuman={scheduledHuman}
                  issues={sendingCodes}
                  smtpMissing={smtpMissing}
                  trainings={trainings}
                  trainingId={trainingId}
                  onTraining={setTrainingId}
                  canMailReport={canMailReport}
                  sendReportEmail={sendReportEmail}
                  onSendReportEmail={setSendReportEmail}
                  reportRecipients={reportRecipients}
                  onReportRecipients={setReportRecipients}
                />
              )}

              {current.key === 'review' && (
                <StepReview
                  name={displayName}
                  onName={(value) => { setName(value); setNameTouched(true); }}
                  nameError={has('name-missing') && (nameTouched || Boolean(attempted.review))}
                  rows={reviewRows}
                  problems={reviewProblems}
                  onEdit={jump}
                  consequence={consequence}
                  consequenceTone={scheduleMode === 'NOW' ? 'warning' : 'neutral'}
                  problemsRef={problemsRef}
                />
              )}
            </section>
          )}
        </div>

        {!done && (
          <footer className="shrink-0 border-t border-slate-100 bg-white px-5 py-4 sm:px-8 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3">
              <button type="button" onClick={() => goTo(Math.max(0, stepIndex - 1))} disabled={stepIndex === 0} className={`${secondaryClass} max-sm:px-3.5`}>
                <ArrowLeft size={16} aria-hidden /><span className="max-sm:sr-only">{t('Précédent')}</span>
              </button>
              {/* On the last step what the button will do is said right beside it, not only further up the page. */}
              {isLast && scheduleMode !== 'DRAFT' && (
                <p className={`hidden min-w-0 flex-1 text-sm leading-5 sm:block ${scheduleMode === 'NOW' ? 'font-medium text-amber-800 dark:text-amber-300' : 'text-slate-600 dark:text-slate-300'}`}>
                  {scheduleMode === 'NOW' ? t('Les e-mails partent dès la validation.') : scheduledHuman ? t('Les e-mails partiront le {date}.', { date: scheduledHuman }) : null}
                </p>
              )}
              {!isLast ? (
                <button type="button" onClick={next} className={`${primaryClass} whitespace-nowrap max-sm:flex-1`}>{t('Suivant : {step}', { step: t(nextStep.label) })}<ArrowRight size={16} aria-hidden /></button>
              ) : (
                <button type="button" onClick={submit} disabled={saveMutation.isPending} className={`${primaryClass} whitespace-nowrap max-sm:flex-1`}>
                  {scheduleMode === 'NOW' && <Rocket size={16} aria-hidden />}
                  {saveMutation.isPending ? (scheduleMode === 'NOW' ? t('Lancement…') : t('Enregistrement…')) : scheduleMode === 'NOW' ? (editing ? t('Enregistrer et lancer') : t('Créer et lancer')) : scheduleMode === 'SCHEDULED' ? (editing ? t('Enregistrer et programmer') : t('Programmer la campagne')) : editing ? t('Enregistrer les modifications') : t('Créer le brouillon')}
                </button>
              )}
            </div>
          </footer>
        )}
      </div>

      <TemplateLibraryPicker kind="scenario" scope="library" open={pickers.scenario} onClose={() => setPicker('scenario', false)} onSelect={(item) => { setScenario(item); setLandingOverride(null); setPicker('scenario', false); }} />
      <TemplateLibraryPicker kind="email-template" scope="all" open={pickers.email} onClose={() => setPicker('email', false)} onSelect={(item) => { setEmailTemplate(item); setPicker('email', false); }} />
      <TemplateLibraryPicker kind="page-template" scope="all" open={pickers.page} onClose={() => setPicker('page', false)} onSelect={(item) => { setLandingOverride(item); setPicker('page', false); }} />
      {preview && <PreviewDialog preview={preview} onClose={() => setPreview(null)} />}
      <ConfirmDialog
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        onConfirm={() => { setConfirmClose(false); onClose(); }}
        title={editing ? t('Abandonner les modifications ?') : t('Abandonner cette campagne ?')}
        description={editing ? t('Le brouillon reste tel qu’il est enregistré.') : t('Rien n’a encore été créé.')}
        consequences={[editing ? t('Les changements faits dans cet assistant seront perdus.') : t('Les choix faits dans cet assistant (message, destinataires, envoi) seront perdus.')]}
        confirmLabel={t('Abandonner')}
        tone="warning"
        layer="top"
      />
    </div>
  );
}

/**
 * Creating a campaign, or editing a DRAFT (pass `campaignId`): same modal either way. In edit mode the stored setup is
 * fetched first and the wizard only mounts once it is there, so every field starts prefilled instead of flashing empty.
 */
export function NewCampaignDialog({ open, onClose, preset, campaignId, onSaved }: { open: boolean; onClose: () => void; preset?: NewCampaignPreset; campaignId?: string; onSaved?: (saved: CampaignSaved) => void }) {
  const t = useT();
  const setup = useQuery<EditSetup>({ queryKey: ['campaign-edit', campaignId], queryFn: () => apiFetch(`/campaigns/${campaignId}/edit`), enabled: open && Boolean(campaignId), gcTime: 0, retry: false });
  if (!open) return null;
  if (campaignId && !setup.data) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
        <div role={setup.isError ? 'alert' : 'status'} className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl dark:bg-slate-900">
          {setup.isError ? (
            <>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{setup.error instanceof Error ? setup.error.message : t('Impossible de charger la campagne.')}</p>
              <button type="button" onClick={onClose} className={`${secondaryClass} mt-4`}>{t('Fermer')}</button>
            </>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t('Chargement du brouillon…')}</p>
          )}
        </div>
      </div>
    );
  }
  return <CampaignWizard open={open} onClose={onClose} preset={preset} initial={setup.data} onSaved={onSaved} />;
}
