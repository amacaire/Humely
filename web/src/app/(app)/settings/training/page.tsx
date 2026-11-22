"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Bell, GraduationCap, Timer, Trophy } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../../../lib/auth-context';
import { useT } from '../../../../lib/i18n';
import { apiFetch } from '../../../../lib/api';
import { REMINDER_FREQUENCY_OPTIONS, trainingSettingsApi, type TrainingSettings } from '../../../../lib/training-settings';
import { useToast } from '../../../../lib/toast-context';
import { HelpLink } from '../../../../components/help/HelpLink';

type Course = { id: string; title: string; status: string; publishedVersionId: string | null };
function asCourseList(value: unknown): Course[] {
  return Array.isArray(value) ? (value as Course[]) : [];
}

const inputCls = 'min-h-10 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100 disabled:opacity-60';

export default function TrainingSettingsPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ['training-settings'], queryFn: trainingSettingsApi.get });
  const { data: courseRaw } = useQuery<unknown>({ queryKey: ['training', 'mandatory-picker'], queryFn: () => apiFetch('/training?limit=200') });
  const courses = asCourseList(courseRaw).filter((c) => c.status === 'PUBLISHED' && c.publishedVersionId);
  const [draft, setDraft] = useState<TrainingSettings | null>(null);
  const form = draft ?? data;

  const save = useMutation({
    mutationFn: (settings: TrainingSettings) => trainingSettingsApi.save(settings),
    onSuccess: (saved) => {
      queryClient.setQueryData(['training-settings'], saved);
      setDraft(null);
      toast.success(t('Réglages enregistrés.'));
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });

  const reach = useQuery<{ optedOut: number }>({ queryKey: ['training', 'reminder-reach'], queryFn: () => trainingSettingsApi.reminderReach(), enabled: canManage });
  const remindNow = useMutation({
    mutationFn: () => trainingSettingsApi.remindNow(),
    onSuccess: ({ sent, optedOut }) => toast.success(`${sent > 0 ? t('{count, plural, one {Rappel envoyé à # personne.} other {Rappel envoyé à # personnes.}}', { count: sent }) : t('Personne n’a de formation à relancer pour le moment (au moins 7 jours d’ancienneté, assignation manuelle).')}${optedOut > 0 ? ` ${t('{count, plural, one {# personne a désactivé ses rappels et n’en reçoit pas.} other {# personnes ont désactivé ses rappels et n’en reçoit pas.}}', { count: optedOut })}` : ''}`),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Envoi impossible')),
  });

  if (!form) return <div role="status" className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">{t('Chargement…')}</span></div>;
  const set = (patch: Partial<TrainingSettings>) => setDraft({ ...form, ...patch });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Paramètres de formation')}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{t('Note de réussite minimale, délai de lecture, rappels et formations obligatoires à l’embauche.')}</p>
        <p className="mt-2"><HelpLink slug="assigner-formation" label={t('Guide : assigner une formation')} /></p>
      </div>

      <section className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"><Trophy size={15} className="text-violet-600" aria-hidden />{t('Note de réussite minimale')}</p>
        <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Si une personne obtient un score inférieur au pourcentage choisi, elle doit recommencer le cours — sans limite de tentatives.')}</p>
        <label className="flex items-center justify-between gap-4">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('Activer un pourcentage minimum de réussite')}</span>
          <input type="checkbox" role="switch" checked={form.minPassingScoreEnabled} disabled={!canManage} onChange={(e) => set({ minPassingScoreEnabled: e.target.checked })} className="h-5 w-9 shrink-0 accent-violet-600" />
        </label>
        {form.minPassingScoreEnabled && (
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Pourcentage minimum de réussite')}</span>
            <div className="flex items-center gap-2">
              <input type="number" min={1} max={100} value={form.minPassingScore} disabled={!canManage} onChange={(e) => set({ minPassingScore: Math.min(100, Math.max(1, Number(e.target.value) || 1)) })} className={`${inputCls} max-w-[120px]`} />
              <span className="text-sm text-slate-500 dark:text-slate-400">%</span>
            </div>
          </label>
        )}
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"><Timer size={15} className="text-violet-600" aria-hidden />{t('Délai d’attente pour les diapositives de cours')}</p>
        <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Délai minimum avant que le bouton « Suivant » ne s’active sur une diapositive — un plancher appliqué à tous les cours ; une diapositive dont l’auteur a déjà fixé un délai plus long garde son propre délai.')}</p>
        <label className="flex items-center justify-between gap-4">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('Exiger un délai minimum pour lire le matériel de cours')}</span>
          <input type="checkbox" role="switch" checked={form.minSlideDwellEnabled} disabled={!canManage} onChange={(e) => set({ minSlideDwellEnabled: e.target.checked })} className="h-5 w-9 shrink-0 accent-violet-600" />
        </label>
        {form.minSlideDwellEnabled && (
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Délai minimum (secondes)')}</span>
            <div className="flex items-center gap-2">
              <input type="number" min={1} max={600} value={form.minSlideDwellSeconds} disabled={!canManage} onChange={(e) => set({ minSlideDwellSeconds: Math.min(600, Math.max(1, Number(e.target.value) || 1)) })} className={`${inputCls} max-w-[120px]`} />
              <span className="text-sm text-slate-500 dark:text-slate-400">{t('secondes')}</span>
            </div>
          </label>
        )}
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"><Bell size={15} className="text-violet-600" aria-hidden />{t('Rappels de cours')}</p>
        <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Ne concerne que les formations assignées manuellement (celles gérées par un programme de sensibilisation ont déjà leur propre rappel). Les rappels, automatiques ou ponctuels, ne sont envoyés qu’aux personnes inscrites depuis 7 jours ou plus.')}</p>
        <label className="flex items-center justify-between gap-4">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('Envoyer des rappels automatiques')}</span>
          <input type="checkbox" role="switch" checked={form.reminderEnabled} disabled={!canManage} onChange={(e) => set({ reminderEnabled: e.target.checked })} className="h-5 w-9 shrink-0 accent-violet-600" />
        </label>
        {form.reminderEnabled && (
          <label className="block max-w-xs">
            <span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Fréquence')}</span>
            <select value={form.reminderFrequencyDays} disabled={!canManage} onChange={(e) => set({ reminderFrequencyDays: Number(e.target.value) })} className={inputCls}>
              {REMINDER_FREQUENCY_OPTIONS.map((days) => <option key={days} value={days}>{t('{days, plural, one {Tous les # jour} other {Tous les # jours}}', { days })}</option>)}
            </select>
          </label>
        )}
        {(reach.data?.optedOut ?? 0) > 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{t('{count, plural, one {# personne a désactivé ses rappels depuis Mon espace : les relances ne lui parviennent pas.} other {# personnes ont désactivé ses rappels depuis Mon espace : les relances ne lui parviennent pas.}} La fiche de chaque personne l’indique.', { count: reach.data!.optedOut })}</p>}
        <div>
          <button type="button" disabled={!canManage || remindNow.isPending} onClick={() => remindNow.mutate()} className="min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50">{remindNow.isPending ? t('Envoi…') : t('Envoyer un rappel unique maintenant')}</button>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"><GraduationCap size={15} className="text-violet-600" aria-hidden />{t('Cours obligatoires')}</p>
        <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Ces cours sont assignés instantanément à tout nouvel employé ajouté à votre compte (création manuelle ou import CSV).')}</p>
        {courses.length === 0 ? (
          <p className="flex items-center gap-1.5 text-xs font-medium text-amber-600"><AlertTriangle size={12} aria-hidden />{t('Aucun cours publié pour le moment.')}</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {courses.map((c) => {
              const selected = form.mandatoryCourseIds.includes(c.id);
              return (
                <button key={c.id} type="button" aria-pressed={selected} disabled={!canManage} onClick={() => set({ mandatoryCourseIds: selected ? form.mandatoryCourseIds.filter((id) => id !== c.id) : [...form.mandatoryCourseIds, c.id] })} className={`flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs font-semibold transition disabled:cursor-not-allowed ${selected ? 'border-violet-300 bg-violet-50/60 text-violet-800' : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                  <input type="checkbox" checked={selected} readOnly tabIndex={-1} className="accent-violet-600" />
                  {c.title}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {canManage ? (
        <div className="flex items-center gap-3">
          <button type="button" disabled={!draft || save.isPending} onClick={() => draft && save.mutate(draft)} className="min-h-11 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-offset-2 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-40">{save.isPending ? t('Enregistrement…') : t('Enregistrer')}</button>
          {draft && <button type="button" onClick={() => setDraft(null)} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">{t('Annuler')}</button>}
        </div>
      ) : <p className="text-xs text-slate-500 dark:text-slate-400">{t('Vous n’avez pas la permission de modifier ces réglages.')}</p>}
    </div>
  );
}
