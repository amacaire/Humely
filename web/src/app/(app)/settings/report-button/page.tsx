"use client";

import Link from 'next/link';
import { Check, Copy, ExternalLink, KeyRound, RefreshCw } from 'lucide-react';
import { Fragment, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { ConfirmActionDialog } from '../../../../components/campaigns/ConfirmActionDialog';
import { useT } from '../../../../lib/i18n';
import { useToast } from '../../../../lib/toast-context';
import { HelpLink } from '../../../../components/help/HelpLink';

/** Fills the `{name}` markers of a translated sentence with React nodes (a link, a <code>): the sentence stays whole for translation. */
function rich(text: string, nodes: Record<string, ReactNode>): ReactNode[] {
  return text.split(/(\{\w+\})/).map((part, i) => {
    const marker = /^\{(\w+)\}$/.exec(part);
    return marker && marker[1] in nodes ? <Fragment key={i}>{nodes[marker[1]]}</Fragment> : part;
  });
}

/** GET /report-button/installation: the manifest URL carries the organisation's key; the key alone is for the Gmail script. */
type Installation = { reportKey: string; manifestUrl: string; apiUrl: string; createdAt: string };

function CopyableUrl({ url }: { url: string }) {
  const t = useT();
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t('Copie impossible — sélectionnez le lien manuellement.'));
    }
  }

  return (
    <div className="mt-2 flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 py-2">
      <code className="min-w-0 flex-1 truncate text-xs text-slate-700 dark:text-slate-300">{url}</code>
      <button onClick={copy} className="shrink-0 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300" title={t('Copier')}>
        {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
      </button>
    </div>
  );
}

export default function ReportButtonSettingsPage() {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [rotating, setRotating] = useState(false);
  const { data: installation, isError } = useQuery<Installation>({ queryKey: ['report-button', 'installation'], queryFn: () => apiFetch('/report-button/installation') });
  const rotate = useMutation({
    mutationFn: () => apiFetch<Installation>('/report-button/installation/rotate', { method: 'POST' }),
    onSuccess: (next) => {
      queryClient.setQueryData(['report-button', 'installation'], next);
      setRotating(false);
      toast.success(t('Nouvelle clé créée : mettez à jour le bouton dans Outlook et dans Gmail.'));
    },
    onError: (cause) => { setRotating(false); toast.error(cause instanceof Error ? cause.message : t('Action impossible')); },
  });
  const manifestUrl = installation?.manifestUrl ?? '…';
  const apiOrigin = installation?.apiUrl ?? '…';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Bouton « Signaler »')}</h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          {rich(t("Un bouton natif dans Outlook ou Gmail permet à vos employés de signaler un email suspect en un clic — sans avoir à cliquer dessus au préalable. S'il s'agit d'une simulation Humely, ils reçoivent une confirmation immédiate ; sinon, le signalement remonte dans l'onglet {link}."), {
            link: <Link href="/phishing-reports" className="font-medium text-violet-600 underline">{t('Signalements')}</Link>,
          })}
        </p>
        <p className="mt-2"><HelpLink slug="bouton-signaler" label={t('Guide : installer le bouton « Signaler »')} /></p>
      </div>

      {isError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{t('La clé de votre organisation n’a pas pu être chargée. Rechargez la page.')}</p>}

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
        <p className="flex items-center gap-2 font-semibold"><KeyRound size={15} aria-hidden />{t('Une clé propre à votre organisation')}</p>
        <p className="mt-1">{t('Le lien du manifeste Outlook et le script Gmail contiennent la clé de votre organisation : c’est elle qui rattache un signalement de vrai phishing à votre organisation. Un bouton installé sans cette clé ne transmet plus ces signalements (les simulations restent reconnues) : réinstallez-le avec les informations ci-dessous.')}</p>
        <button type="button" onClick={() => setRotating(true)} disabled={!installation} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-500/40 dark:bg-transparent dark:text-amber-200"><RefreshCw size={13} aria-hidden />{t('Créer une nouvelle clé')}</button>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Outlook (Microsoft 365)</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {rich(t("Depuis le {admin} → Paramètres → Applications intégrées → Charger une application personnalisée, collez l'URL du manifeste ci-dessous. Le bouton apparaît alors dans le ruban de lecture de tous les employés de votre organisation."), {
            admin: <strong>{t("centre d'administration Microsoft 365")}</strong>,
          })}
        </p>
        <CopyableUrl url={manifestUrl} />
        <a
          href="https://learn.microsoft.com/fr-fr/microsoft-365/admin/manage/manage-deployment-of-add-ins"
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-violet-600 hover:underline"
        >
          {t('Guide de déploiement centralisé Microsoft')} <ExternalLink size={12} />
        </a>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Gmail (Google Workspace)</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {rich(t('Le module Gmail est un script Google Apps Script fourni dans le dépôt technique ({path}). Votre administrateur Workspace doit :'), {
            path: <code className="rounded bg-slate-100 dark:bg-slate-800 px-1 py-0.5 text-[11px]">integrations/gmail-addon/</code>,
          })}
        </p>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-slate-600 dark:text-slate-400">
          <li>{rich(t('Créer un projet sur {site} et y copier {manifest} et {code}.'), {
            site: <a href="https://script.google.com" target="_blank" rel="noreferrer" className="text-violet-600 underline">script.google.com</a>,
            manifest: <code className="rounded bg-slate-100 dark:bg-slate-800 px-1 py-0.5 text-[11px]">appsscript.json</code>,
            code: <code className="rounded bg-slate-100 dark:bg-slate-800 px-1 py-0.5 text-[11px]">Code.gs</code>,
          })}</li>
          <li>{rich(t("Remplacer {placeholder} par votre URL d'API ci-dessous."), {
            placeholder: <code className="rounded bg-slate-100 dark:bg-slate-800 px-1 py-0.5 text-[11px]">REPLACE_WITH_YOUR_HUMELY_API_URL</code>,
          })}</li>
          <li>{rich(t('Remplacer {placeholder} par la clé de votre organisation ci-dessous.'), {
            placeholder: <code className="rounded bg-slate-100 dark:bg-slate-800 px-1 py-0.5 text-[11px]">REPLACE_WITH_YOUR_REPORT_KEY</code>,
          })}</li>
          <li>{t("Déployer comme module complémentaire Gmail et l'installer pour tout le domaine depuis l'admin Google Workspace (ou individuellement pour un premier test).")}</li>
        </ol>
        <CopyableUrl url={apiOrigin} />
        <CopyableUrl url={installation?.reportKey ?? '…'} />
        <a
          href="https://developers.google.com/apps-script/add-ons/how-tos/publish-gmail-add-on"
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-violet-600 hover:underline"
        >
          {t('Guide de publication Google Workspace Add-on')} <ExternalLink size={12} />
        </a>
      </section>

      {rotating && (
        <ConfirmActionDialog
          tone="danger"
          title={t('Créer une nouvelle clé ?')}
          description={t('À faire si la clé actuelle a pu circuler hors de votre organisation.')}
          details={[t('Les boutons installés avec l’ancienne clé ne transmettent plus les signalements de vrai phishing.'), t('Mettez ensuite à jour le manifeste Outlook et le script Gmail.')]}
          confirmLabel={t('Créer une nouvelle clé')}
          pending={rotate.isPending}
          onCancel={() => setRotating(false)}
          onConfirm={() => rotate.mutate()}
        />
      )}

      <p className="text-xs text-slate-400 dark:text-slate-500">
        {t('Ces deux intégrations nécessitent que votre instance Humely soit accessible en HTTPS depuis Internet pour fonctionner en production.')}
      </p>
    </div>
  );
}
