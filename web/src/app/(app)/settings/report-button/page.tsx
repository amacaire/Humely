"use client";

import Link from 'next/link';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { getApiOrigin } from '../../../../lib/api';
import { useToast } from '../../../../lib/toast-context';
import { HelpLink } from '../../../../components/help/HelpLink';

function CopyableUrl({ url }: { url: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Copie impossible — sélectionnez le lien manuellement.');
    }
  }

  return (
    <div className="mt-2 flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 py-2">
      <code className="min-w-0 flex-1 truncate text-xs text-slate-700 dark:text-slate-300">{url}</code>
      <button onClick={copy} className="shrink-0 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300" title="Copier">
        {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
      </button>
    </div>
  );
}

export default function ReportButtonSettingsPage() {
  const apiOrigin = getApiOrigin();
  const manifestUrl = `${apiOrigin}/addins/outlook/manifest.xml`;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Bouton « Signaler »</h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Un bouton natif dans Outlook ou Gmail permet à vos employés de signaler un email suspect en un clic —
          sans avoir à cliquer dessus au préalable. S&apos;il s&apos;agit d&apos;une simulation Humely, ils reçoivent
          une confirmation immédiate ; sinon, le signalement remonte dans l&apos;onglet{' '}
          <Link href="/phishing-reports" className="font-medium text-violet-600 underline">Signalements</Link>.
        </p>
        <p className="mt-2"><HelpLink slug="bouton-signaler" label="Guide : installer le bouton « Signaler »" /></p>
      </div>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Outlook (Microsoft 365)</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Depuis le <strong>centre d&apos;administration Microsoft 365</strong> → Paramètres → Applications intégrées →
          Charger une application personnalisée, collez l&apos;URL du manifeste ci-dessous. Le bouton apparaît alors
          dans le ruban de lecture de tous les employés de votre organisation.
        </p>
        <CopyableUrl url={manifestUrl} />
        <a
          href="https://learn.microsoft.com/fr-fr/microsoft-365/admin/manage/manage-deployment-of-add-ins"
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-violet-600 hover:underline"
        >
          Guide de déploiement centralisé Microsoft <ExternalLink size={12} />
        </a>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Gmail (Google Workspace)</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Le module Gmail est un script Google Apps Script fourni dans le dépôt technique
          (<code className="rounded bg-slate-100 dark:bg-slate-800 px-1 py-0.5 text-[11px]">integrations/gmail-addon/</code>). Votre
          administrateur Workspace doit :
        </p>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-slate-600 dark:text-slate-400">
          <li>Créer un projet sur <a href="https://script.google.com" target="_blank" rel="noreferrer" className="text-violet-600 underline">script.google.com</a> et y copier <code className="rounded bg-slate-100 dark:bg-slate-800 px-1 py-0.5 text-[11px]">appsscript.json</code> et <code className="rounded bg-slate-100 dark:bg-slate-800 px-1 py-0.5 text-[11px]">Code.gs</code>.</li>
          <li>Remplacer <code className="rounded bg-slate-100 dark:bg-slate-800 px-1 py-0.5 text-[11px]">REPLACE_WITH_YOUR_HUMELY_API_URL</code> par votre URL d&apos;API ci-dessous.</li>
          <li>Déployer comme module complémentaire Gmail et l&apos;installer pour tout le domaine depuis l&apos;admin Google Workspace (ou individuellement pour un premier test).</li>
        </ol>
        <CopyableUrl url={apiOrigin} />
        <a
          href="https://developers.google.com/apps-script/add-ons/how-tos/publish-gmail-add-on"
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-violet-600 hover:underline"
        >
          Guide de publication Google Workspace Add-on <ExternalLink size={12} />
        </a>
      </section>

      <p className="text-xs text-slate-400 dark:text-slate-500">
        Ces deux intégrations nécessitent que votre instance Humely soit accessible en HTTPS depuis Internet pour
        fonctionner en production.
      </p>
    </div>
  );
}
