"use client";

import Link from 'next/link';
import { Eye } from 'lucide-react';
import { Fragment, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { tx, useT } from '../../../../lib/i18n';
import { useToast } from '../../../../lib/toast-context';
import type { ReportingMethod } from '../../../../lib/learning-types';

type Settings = { reportingMethod?: ReportingMethod; securityTeamContact?: string; reportInstructions?: string; primaryColor?: string; transparencyNote?: string };

const METHODS: Array<{ value: ReportingMethod | ''; label: string }> = [
  { value: '', label: tx('Non précisé (message générique)') },
  { value: 'REPORT_BUTTON', label: tx('Bouton « Signaler » de la messagerie') },
  { value: 'IT_SUPPORT', label: tx('Support informatique') },
  { value: 'FORWARD', label: tx('Transférer le message à une adresse') },
  { value: 'OTHER', label: tx('Autre (voir consignes)') },
];

/** Fills the `{name}` markers of a translated sentence with React nodes (a link): the sentence stays whole for translation. */
function rich(text: string, nodes: Record<string, ReactNode>): ReactNode[] {
  return text.split(/(\{\w+\})/).map((part, i) => {
    const marker = /^\{(\w+)\}$/.exec(part);
    return marker && marker[1] in nodes ? <Fragment key={i}>{nodes[marker[1]]}</Fragment> : part;
  });
}

const MIN_CONTRAST = 4.5;
function contrastWithWhite(hex: string) {
  const channel = (i: number) => {
    const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 1.05 / (0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2) + 0.05);
}

export default function LearningSettingsPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery<Settings>({ queryKey: ['learning-settings'], queryFn: () => apiFetch('/settings/learning') });
  // The security contact is the organisation's own (Paramètres → Général → Contacts): shown here, edited there.
  const { data: organization } = useQuery<{ name?: string; contacts?: { securityContact?: string } }>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me') });
  const [draft, setDraft] = useState<Settings | null>(null);
  const form = draft ?? data ?? {};
  const color = form.primaryColor ?? '';
  const ratio = /^#[0-9a-fA-F]{6}$/.test(color) ? contrastWithWhite(color) : null;
  const colorOk = color === '' || (ratio !== null && ratio >= MIN_CONTRAST);

  const save = useMutation({
    mutationFn: () => apiFetch<Settings>('/settings/learning', { method: 'PUT', body: JSON.stringify(form) }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['learning-settings'], saved);
      setDraft(null);
      toast.success(t('Réglages enregistrés.'));
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });
  const update = (patch: Settings) => setDraft({ ...form, ...patch });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Apprentissage après simulation')}</h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t('Ce que vos collaborateurs voient une fois la simulation révélée : comment signaler chez vous, et la couleur d’accent. Rien n’est inventé : sans réglage, un message générique est affiché.')}</p>
      </div>

      <section className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div>
          <label htmlFor="lx-method" className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Comment signaler un message suspect ?')}</label>
          <select id="lx-method" disabled={!canManage} value={form.reportingMethod ?? ''} onChange={(e) => update({ reportingMethod: (e.target.value || undefined) as ReportingMethod | undefined })} className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm">
            {METHODS.map((m) => <option key={m.value} value={m.value}>{t(m.label)}</option>)}
          </select>
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Contact de l’équipe sécurité')}</p>
          <p className="mt-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-700 dark:text-slate-300">{organization?.contacts?.securityContact || <span className="text-slate-400 dark:text-slate-500">{t('Aucun contact renseigné : rien n’est affiché.')}</span>}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{rich(t('Défini une fois pour toute l’organisation dans {link}. Affiché tel quel ; Humely n’ajoute jamais d’adresse de son propre chef.'), { link: <Link href="/settings/organization/general" className="font-semibold text-violet-700 hover:underline dark:text-violet-300">{t('Paramètres → Général → Contacts')}</Link> })}</p>
        </div>
        <div>
          <label htmlFor="lx-instructions" className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Consignes complémentaires')} <span className="font-normal text-slate-400 dark:text-slate-500">{t('(optionnel)')}</span></label>
          <textarea id="lx-instructions" disabled={!canManage} maxLength={300} rows={3} value={form.reportInstructions ?? ''} onChange={(e) => update({ reportInstructions: e.target.value || undefined })} className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
        </div>
        <div>
          <label htmlFor="lx-transparency" className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Ce que vous dites de l’usage des résultats')} <span className="font-normal text-slate-400 dark:text-slate-500">{t('(optionnel)')}</span></label>
          <textarea id="lx-transparency" disabled={!canManage} maxLength={300} rows={3} value={form.transparencyNote ?? ''} onChange={(e) => update({ transparencyNote: e.target.value || undefined })} placeholder={t('Ces exercices permettent à {name} de mesurer les réflexes face au phishing et d’adapter la sensibilisation. Selon sa politique, votre organisation peut consulter les résultats individuels.', { name: organization?.name ?? t('votre organisation') })} className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('Affiché en bas de la page vue après une simulation. Laissé vide, le texte ci-dessus s’applique. Il doit décrire votre usage réel des résultats : qui les consulte, et dans quel but.')}</p>
        </div>
        <div>
          <label htmlFor="lx-color" className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Couleur d’accent')} <span className="font-normal text-slate-400 dark:text-slate-500">{t('(optionnel)')}</span></label>
          <div className="mt-1.5 flex items-center gap-3">
            <input id="lx-color" type="color" disabled={!canManage} value={/^#[0-9a-fA-F]{6}$/.test(color) ? color : '#4f46e5'} onChange={(e) => update({ primaryColor: e.target.value })} className="h-10 w-14 rounded border border-slate-200 dark:border-slate-800" />
            <span className="rounded-lg px-3 py-1.5 text-sm font-semibold text-white" style={{ background: colorOk && color ? color : '#4f46e5' }}>{t('Aperçu du bouton')}</span>
            {color && <button type="button" onClick={() => update({ primaryColor: undefined })} className="text-xs font-semibold text-slate-500 dark:text-slate-400 underline">{t('Réinitialiser')}</button>}
          </div>
          {ratio !== null && (
            <p role="status" className={`mt-1.5 text-xs font-medium ${colorOk ? 'text-emerald-700' : 'text-rose-700'}`}>{colorOk ? t('Contraste suffisant avec le texte blanc ({ratio}:1).', { ratio: ratio.toFixed(1) }) : t('Contraste insuffisant ({ratio}:1, minimum {min}:1) : choisissez une couleur plus foncée.', { ratio: ratio.toFixed(1), min: MIN_CONTRAST })}</p>
          )}
        </div>
        {canManage && (
          <div className="flex justify-end">
            <button type="button" onClick={() => save.mutate()} disabled={!colorOk || save.isPending || draft === null} className="min-h-10 rounded-lg bg-slate-950 px-4 text-sm font-semibold text-white disabled:opacity-40">{t('Enregistrer')}</button>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Prévisualiser le parcours')}</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('Voyez ce qu’apprendrait une personne à partir de n’importe quel scénario, avec un rapport de qualité du contenu.')}</p>
          </div>
          <Link href="/learning-preview" className="flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><Eye size={13} />{t('Ouvrir')}</Link>
        </div>
      </section>
    </div>
  );
}
