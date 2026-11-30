"use client";

import Link from 'next/link';
import { Eye, Lock } from 'lucide-react';
import { Fragment, useId, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { DEFAULT_ACCENT, MIN_CONTRAST, PALETTE, contrastWithWhite, isHex, normaliseHex } from '../../../../lib/accent-color';
import { useAuth } from '../../../../lib/auth-context';
import { tx, useLocale, useT } from '../../../../lib/i18n';
import { UI, isLocale } from '../../../../lib/learning-i18n';
import { useToast } from '../../../../lib/toast-context';
import type { ReportingMethod } from '../../../../lib/learning-types';
import { LearnerPreview } from '../../../../components/settings/LearnerPreview';
import { SaveBar } from '../../../../components/settings/SaveBar';
import { Drawer } from '../../../../components/ui/Drawer';
import { Field, inputClass } from '../../../../components/ui/FormField';
import { focusRing, quietButton } from '../../../../components/ui/button-styles';
import { FormBlock, FormPanel } from '../../../../components/simulations/FormBlocks';

type Settings = { reportingMethod?: ReportingMethod; securityTeamContact?: string; reportInstructions?: string; primaryColor?: string; transparencyNote?: string };

const METHODS: Array<{ value: ReportingMethod | ''; label: string }> = [
  { value: '', label: tx('Non précisé (message générique)') },
  { value: 'REPORT_BUTTON', label: tx('Bouton « Signaler » de la messagerie') },
  { value: 'IT_SUPPORT', label: tx('Support informatique') },
  { value: 'FORWARD', label: tx('Transférer le message à une adresse') },
  { value: 'OTHER', label: tx('Autre (voir consignes)') },
];
const MAX = 300;

/** Fills the `{name}` markers of a translated sentence with React nodes (a link): the sentence stays whole for translation. */
function rich(text: string, nodes: Record<string, ReactNode>): ReactNode[] {
  return text.split(/(\{\w+\})/).map((part, i) => {
    const marker = /^\{(\w+)\}$/.exec(part);
    return marker && marker[1] in nodes ? <Fragment key={i}>{nodes[marker[1]]}</Fragment> : part;
  });
}

/** A discreet counter that says how much room is left, and turns amber near the limit (the words say it too). */
function Counter({ id, length }: { id: string; length: number }) {
  const t = useT();
  const near = length >= MAX - 30;
  return <span id={id} aria-live={near ? 'polite' : 'off'} className={`text-xs tabular-nums ${near ? 'font-semibold text-amber-800 dark:text-amber-300' : 'text-slate-500 dark:text-slate-400'}`}>{length >= MAX ? t('{count} / {max} : limite atteinte', { count: length, max: MAX }) : `${length} / ${MAX}`}</span>;
}

/**
 * Configuration › Simulations › Après une simulation: what a collaborator reads once a simulation is revealed — how to report at their organisation, who to contact, a note on the use
 * of the results, the colour of the action — with a live preview of exactly that page beside the form. The preview follows the form and says when it is not saved. Nothing is invented:
 * without a setting, a generic message is shown.
 */
export default function LearningSettingsPage() {
  const t = useT();
  const locale = useLocale();
  const ui = UI[isLocale(locale) ? locale : 'fr'];
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const idBase = useId();
  const { data } = useQuery<Settings>({ queryKey: ['learning-settings'], queryFn: () => apiFetch('/settings/learning') });
  // The security contact is the organisation's own (Configuration → Organisation → Contacts): shown here, edited there.
  const { data: organization } = useQuery<{ name?: string; contacts?: { securityContact?: string } }>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me') });
  const [draft, setDraft] = useState<Settings | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [hexText, setHexText] = useState<string | null>(null);
  const form = draft ?? data ?? {};
  const color = form.primaryColor ?? '';
  const ratio = isHex(color) ? contrastWithWhite(color) : null;
  const colorOk = color === '' || (ratio !== null && ratio >= MIN_CONTRAST);
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(data ?? {});
  const security = organization?.contacts?.securityContact;
  const hexShown = hexText ?? color;
  const hexInvalid = hexShown !== '' && normaliseHex(hexShown) === null;

  const save = useMutation({
    mutationFn: () => apiFetch<Settings>('/settings/learning', { method: 'PUT', body: JSON.stringify(form) }),
    onSuccess: (saved) => { queryClient.setQueryData(['learning-settings'], saved); setDraft(null); setHexText(null); toast.success(t('Réglages enregistrés.')); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });
  const update = (patch: Settings) => setDraft({ ...form, ...patch });
  const setColor = (hex: string | undefined) => { setHexText(null); update({ primaryColor: hex }); };
  const preview = <LearnerPreview method={form.reportingMethod} contact={security} instructions={form.reportInstructions} color={color || undefined} note={form.transparencyNote} organizationName={organization?.name} saved={!dirty} />;

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-sm leading-6 text-slate-700 dark:text-slate-300">{t('Personnalisez ce que vos collaborateurs lisent une fois la simulation révélée. Sans réglage de votre part, un message générique est affiché : rien n’est inventé.')}</p>

      <div className="@container">
        <button type="button" onClick={() => setPreviewOpen(true)} className={`${quietButton} mb-4 w-full justify-center @[46rem]:hidden`}><Eye size={16} aria-hidden />{t('Voir l’aperçu')}</button>
        <div className="grid items-start gap-6 @[46rem]:grid-cols-[minmax(0,1fr)_20.5rem]">
          <div className="min-w-0 space-y-6">
            <FormPanel>
              <FormBlock id="lx-reporting" title={t('Comment signaler')} description={t('Ce que le collaborateur apprend sur la façon de signaler chez vous.')}>
                <div className="space-y-5">
                  <Field id="lx-method" label={t('Comment signaler un message suspect ?')} hint={form.reportingMethod ? t('Le collaborateur lira : « {method} ».', { method: ui.reportingMethod[form.reportingMethod] }) : t('Sans précision, un message générique est affiché.')}>
                    <select id="lx-method" disabled={!canManage} value={form.reportingMethod ?? ''} onChange={(e) => update({ reportingMethod: (e.target.value || undefined) as ReportingMethod | undefined })} aria-describedby="lx-method-hint" className={inputClass()}>
                      {METHODS.map((m) => <option key={m.value} value={m.value}>{t(m.label)}</option>)}
                    </select>
                  </Field>

                  <div id="lx-contact">
                    <p className="mb-1.5 text-[13px] font-medium text-slate-700 dark:text-slate-200">{t('Contact de l’équipe sécurité')}</p>
                    <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 dark:border-slate-700 dark:bg-slate-800/50">
                      <Lock size={15} aria-hidden className="mt-1 shrink-0 text-slate-500 dark:text-slate-400" />
                      <div className="min-w-0 text-sm leading-6">
                        {security ? <p className="break-all font-semibold text-slate-950 dark:text-slate-100">{security}</p> : <p className="text-slate-700 dark:text-slate-300">{t('Aucun contact renseigné : le collaborateur ne voit aucune adresse.')}</p>}
                        <p className="text-[13px] text-slate-600 dark:text-slate-400">{rich(t('Défini une fois pour toute l’organisation dans {link}. Affiché tel quel ; Humely n’ajoute jamais d’adresse de son propre chef.'), { link: <Link href="/settings/organization/general#org-security-contact" className={`rounded font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300 ${focusRing}`}>{t('Organisation › Contacts')}</Link> })}</p>
                      </div>
                    </div>
                  </div>

                  <Field id="lx-instructions" label={t('Consigne complémentaire')} optional hint={t('Une ou deux phrases : à qui écrire, que faire du message. Elle est affichée telle quelle au collaborateur.')}>
                    <textarea id="lx-instructions" disabled={!canManage} maxLength={MAX} rows={3} value={form.reportInstructions ?? ''} onChange={(e) => update({ reportInstructions: e.target.value || undefined })} aria-describedby={`lx-instructions-hint ${idBase}-c1`} className={`${inputClass()} h-auto py-2.5`} />
                    <div className="mt-1 text-right"><Counter id={`${idBase}-c1`} length={(form.reportInstructions ?? '').length} /></div>
                  </Field>
                </div>
              </FormBlock>

              <FormBlock id="lx-information" title={t('Information des collaborateurs')} description={t('Ce que vous dites de l’usage des résultats.')}>
                <div className="space-y-4">
                  <Field id="lx-transparency" label={t('Ce que vous dites de l’usage des résultats')} optional hint={t('Affiché en bas de la page vue après une simulation. Laissé vide, le texte standard s’applique.')}>
                    <textarea id="lx-transparency" disabled={!canManage} maxLength={MAX} rows={4} value={form.transparencyNote ?? ''} onChange={(e) => update({ transparencyNote: e.target.value || undefined })} placeholder={t('Ces exercices permettent à {name} de mesurer les réflexes face au phishing et d’adapter la sensibilisation. Selon sa politique, votre organisation peut consulter les résultats individuels.', { name: organization?.name ?? t('votre organisation') })} aria-describedby={`lx-transparency-hint ${idBase}-c2`} className={`${inputClass()} h-auto py-2.5`} />
                    <div className="mt-1 text-right"><Counter id={`${idBase}-c2`} length={(form.transparencyNote ?? '').length} /></div>
                  </Field>
                  <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm dark:bg-slate-800/50">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{t('Soyez clair et honnête sur…')}</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 leading-6 text-slate-700 dark:text-slate-300">
                      <li>{t('pourquoi ces simulations sont réalisées ;')}</li>
                      <li>{t('qui peut consulter les résultats individuels ;')}</li>
                      <li>{t('dans quel but ils sont utilisés.')}</li>
                    </ul>
                    <p className="mt-1.5 text-[13px] text-slate-600 dark:text-slate-400">{t('Décrivez votre pratique réelle : Humely n’ajoute aucune promesse à votre place.')}</p>
                  </div>
                  <p className="text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Sans texte de votre part, le collaborateur lit : « {text} »', { text: ui.footer })}</p>
                </div>
              </FormBlock>

              <FormBlock id="lx-appearance" title={t('Apparence')} description={t('La couleur du bouton d’action de la page.')}>
                <div className="space-y-4">
                  <div id="lx-color" role="radiogroup" aria-label={t('Couleur d’accent')} className="flex flex-wrap items-center gap-2.5">
                    {PALETTE.map((c) => (
                      <button key={c.hex} type="button" role="radio" aria-checked={color === c.hex} aria-label={t(c.name)} title={t(c.name)} disabled={!canManage} onClick={() => setColor(c.hex)} className={`relative h-9 w-9 rounded-full border border-black/10 ${focusRing} focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 ${color === c.hex ? 'ring-2 ring-slate-950 ring-offset-2 dark:ring-white dark:ring-offset-slate-900' : ''}`} style={{ background: c.hex }}>
                        {color === c.hex && <span aria-hidden className="absolute inset-0 flex items-center justify-center text-white">✓</span>}
                      </button>
                    ))}
                    <label className={`relative inline-flex h-9 cursor-pointer items-center rounded-full border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-800 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${!canManage ? 'opacity-60' : ''}`}>
                      {t('Autre couleur')}
                      <input type="color" disabled={!canManage} value={isHex(color) ? color : DEFAULT_ACCENT} onChange={(e) => setColor(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                    </label>
                  </div>
                  <Field id="lx-hex" label={t('Code couleur')} optional error={hexInvalid ? t('Saisissez un code couleur, par exemple #4f46e5.') : null} hint={t('Laissé vide, la couleur par défaut est utilisée.')}>
                    <div className="flex max-w-xs items-center gap-2">
                      <input id="lx-hex" value={hexShown} disabled={!canManage} spellCheck={false} autoComplete="off" onChange={(e) => { const text = e.target.value; setHexText(text); const hex = normaliseHex(text); if (hex) update({ primaryColor: hex }); else if (text.trim() === '') { setHexText(null); update({ primaryColor: undefined }); } }} aria-invalid={hexInvalid} aria-describedby={hexInvalid ? 'lx-hex-error' : 'lx-hex-hint'} placeholder="#4f46e5" className={`${inputClass({ invalid: hexInvalid })} font-mono`} />
                      {color && <button type="button" onClick={() => setColor(undefined)} className={`${quietButton} shrink-0`}>{t('Réinitialiser')}</button>}
                    </div>
                  </Field>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-white" style={{ background: colorOk && color ? color : DEFAULT_ACCENT }}>{ui.seeSummary}</span>
                    {ratio !== null && <p role="status" className={`text-sm font-medium ${colorOk ? 'text-emerald-800 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>{colorOk ? t('Contraste suffisant avec le texte blanc ({ratio}:1).', { ratio: ratio.toFixed(1) }) : t('Contraste insuffisant ({ratio}:1) : choisissez une couleur plus foncée.', { ratio: ratio.toFixed(1) })}</p>}
                  </div>
                </div>
              </FormBlock>
            </FormPanel>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="min-w-0 max-w-md">
                <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Voir le parcours complet')}</p>
                <p className="text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('L’aperçu à côté ne montre que ces réglages. Le parcours complet, avec la leçon et le quiz, se prévisualise à part : il ne dépend pas d’eux.')}</p>
              </div>
              <Link href="/learning-preview" className={quietButton}><Eye size={16} aria-hidden />{t('Prévisualiser le parcours complet')}</Link>
            </div>
          </div>

          <aside aria-label={t('Aperçu en direct')} className="hidden space-y-3 @[46rem]:sticky @[46rem]:top-24 @[46rem]:block">
            {preview}
            <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">{dirty ? t('Cet aperçu suit votre formulaire : rien n’est enregistré tant que vous n’avez pas cliqué sur « Enregistrer ».') : t('Cet aperçu montre ce qui est enregistré. Il se met à jour dès que vous modifiez un réglage.')}</p>
          </aside>
        </div>
      </div>

      <Drawer open={previewOpen} onClose={() => setPreviewOpen(false)} title={t('Aperçu en direct')} subtitle={dirty ? t('Suit votre formulaire : non enregistré') : t('Ce qui est enregistré')}>{previewOpen && preview}</Drawer>

      {canManage && <SaveBar dirty={dirty} saving={save.isPending} error={colorOk ? null : t('Choisissez une couleur plus foncée : le contraste est insuffisant.')} summary={[t('Après une simulation')]} onSave={() => save.mutate()} onCancel={() => { setDraft(null); setHexText(null); }} />}
    </div>
  );
}
