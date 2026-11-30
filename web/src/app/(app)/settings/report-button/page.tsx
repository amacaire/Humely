"use client";

import Link from 'next/link';
import { AlertTriangle, ArrowRight, CheckCircle2, ExternalLink, Info, KeyRound, Lock, Mail, RefreshCw, X } from 'lucide-react';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useLocale, useT } from '../../../../lib/i18n';
import { reportDigest, type ReportSource } from '../../../../lib/integrations-status';
import { useToast } from '../../../../lib/toast-context';
import { ConfirmActionDialog } from '../../../../components/campaigns/ConfirmActionDialog';
import { MicrosoftLogo } from '../../../../components/integrations/provider-logos';
import { CopyFile } from '../../../../components/simulations/CopyFile';
import { CopyLine } from '../../../../components/simulations/CopyLine';
import { ReportFlow } from '../../../../components/simulations/ReportFlow';
import { focusRing, panel, quietButton } from '../../../../components/ui/button-styles';

/** GET /report-button/installation: the manifest URL carries the organisation's key; the key alone is for the Gmail script. */
type Installation = { reportKey: string; manifestUrl: string; apiUrl: string; createdAt: string };
/** GET /report-button/gmail-addon: the two files of the Gmail add-on with the API address and the key filled in (404 where this server does not carry them). */
type GmailAddon = { files: Array<{ name: string; content: string }> };
/** GET /report-button/reports (real reports only — a simulation reported with the button is a campaign event, not listed here). */
type RealReport = { id: string; source: ReportSource; createdAt: string };
type Mailbox = 'outlook' | 'gmail';

/** Puts a link, or other nodes, where a sentence says {name}: the whole sentence stays one translatable text. */
function rich(text: string, nodes: Record<string, ReactNode>): ReactNode[] {
  return text.split(/(\{\w+\})/).map((part, i) => {
    const marker = /^\{(\w+)\}$/.exec(part);
    return marker && marker[1] in nodes ? <Fragment key={i}>{nodes[marker[1]]}</Fragment> : part;
  });
}

const code = 'rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] text-slate-900 dark:bg-slate-800 dark:text-slate-100';
const extLink = `inline-flex items-center gap-1.5 rounded text-sm font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300 ${focusRing}`;

/** One numbered step of an installation: the number, what to do, and — when there is something to copy — what to copy, right under it. */
function InstallStep({ n, title, children }: { n: number; title: ReactNode; children?: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[13px] font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">{n}</span>
      <div className="min-w-0 flex-1 space-y-3">
        <p className="text-sm leading-6 text-slate-800 dark:text-slate-200">{title}</p>
        {children}
      </div>
    </li>
  );
}

/**
 * Configuration › Simulations › Bouton « Signaler »: a guided deployment. What the button does, how to install it in Outlook or in Gmail (everything to paste is a copy away, the secret key
 * is only ever shown by its ends), how to check that it works (from the reports Humely really received), and the organisation's key — the one thing here that is sensitive. Humely
 * cannot know whether the button is installed on anyone's mailbox: the page says so and shows only what it has really received.
 */
export default function ReportButtonSettingsPage() {
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const [rotating, setRotating] = useState(false);
  const [rotatedAt, setRotatedAt] = useState<string | null>(null);
  // Which mailbox's instructions are shown. A search result that points into the other one switches to it first.
  const [mailbox, setMailbox] = useState<Mailbox>(() => (typeof window !== 'undefined' && window.location.hash === '#report-gmail' ? 'gmail' : 'outlook'));
  useEffect(() => {
    const onReveal = (event: Event) => {
      const id = (event as CustomEvent<{ id: string }>).detail?.id;
      if (id === 'report-gmail') setMailbox('gmail');
      else if (id === 'report-outlook') setMailbox('outlook');
    };
    window.addEventListener('settings:reveal', onReveal);
    return () => window.removeEventListener('settings:reveal', onReveal);
  }, []);

  const { data: installation, isError } = useQuery<Installation>({ queryKey: ['report-button', 'installation'], queryFn: () => apiFetch('/report-button/installation') });
  const canSeeReports = hasPermission('reports.view');
  const reports = useQuery<RealReport[]>({ queryKey: ['report-button', 'reports'], queryFn: () => apiFetch('/report-button/reports'), enabled: canSeeReports, retry: false, staleTime: 30_000 });
  // The Gmail files carry the key: asked for only when the Gmail instructions are open.
  const gmail = useQuery<GmailAddon>({ queryKey: ['report-button', 'gmail-addon'], queryFn: () => apiFetch('/report-button/gmail-addon'), enabled: mailbox === 'gmail', retry: false, staleTime: 0, gcTime: 0 });
  const rotate = useMutation({
    mutationFn: () => apiFetch<Installation>('/report-button/installation/rotate', { method: 'POST' }),
    onSuccess: (next) => {
      queryClient.setQueryData(['report-button', 'installation'], next);
      void queryClient.invalidateQueries({ queryKey: ['report-button', 'gmail-addon'] });
      setRotating(false);
      setRotatedAt(next.createdAt);
      toast.success(t('Nouvelle clé créée.'));
    },
    onError: (cause) => { setRotating(false); toast.error(cause instanceof Error ? cause.message : t('Action impossible')); },
  });

  const digest = reportDigest(reports.data ?? []);
  const viaButton = (reports.data ?? []).filter((r) => r.source === 'OUTLOOK' || r.source === 'GMAIL').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const last = viaButton[0];
  const dateOf = (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' });
  const https = installation ? installation.apiUrl.startsWith('https://') : null;
  const mailboxes: Array<{ id: Mailbox; label: string; sub: string; mark: ReactNode }> = [
    { id: 'outlook', label: 'Outlook', sub: 'Microsoft 365', mark: <MicrosoftLogo size={22} /> },
    { id: 'gmail', label: 'Gmail', sub: 'Google Workspace', mark: <Mail size={22} aria-hidden className="text-slate-700 dark:text-slate-200" /> },
  ];

  return (
    <div className="space-y-10">
      {isError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">{t('La clé de votre organisation n’a pas pu être chargée. Rechargez la page.')}</p>}

      {rotatedAt && (
        <div role="status" className="hub-reveal flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 dark:border-amber-500/30 dark:bg-amber-500/10">
          <AlertTriangle size={18} aria-hidden className="mt-0.5 shrink-0 text-amber-700 dark:text-amber-300" />
          <div className="min-w-0 flex-1 text-sm leading-6 text-amber-950 dark:text-amber-100">
            <p className="font-semibold">{t('Nouvelle clé créée : mettez à jour le bouton dans Outlook et dans Gmail.')}</p>
            <p>{t('Tant que ce n’est pas fait, les boutons déjà installés ne transmettent plus les signalements de vrai message suspect.')}</p>
            <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
              <button type="button" onClick={() => { setMailbox('outlook'); document.getElementById('report-install')?.scrollIntoView({ behavior: 'smooth' }); }} className={`rounded font-semibold underline ${focusRing}`}>{t('Mettre à jour Outlook')}</button>
              <button type="button" onClick={() => { setMailbox('gmail'); document.getElementById('report-install')?.scrollIntoView({ behavior: 'smooth' }); }} className={`rounded font-semibold underline ${focusRing}`}>{t('Mettre à jour Gmail')}</button>
            </p>
          </div>
          <button type="button" onClick={() => setRotatedAt(null)} aria-label={t('Fermer ce message')} className={`-m-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-black/5 ${focusRing}`}><X size={16} aria-hidden /></button>
        </div>
      )}

      <section aria-labelledby="report-why" className="space-y-5">
        <div>
          <h2 id="report-why" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('À quoi sert ce bouton')}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Un bouton natif dans Outlook ou Gmail permet à vos employés de signaler un email suspect en un clic — sans avoir à cliquer dessus au préalable.')}</p>
        </div>
        <div className={`${panel} p-5 sm:p-6`}><ReportFlow /></div>
      </section>

      <section id="report-install" aria-labelledby="report-install-title" className="scroll-mt-28 space-y-5">
        <div>
          <h2 id="report-install-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('Installer le bouton')}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Choisissez la messagerie de votre organisation. L’installation se fait une fois, pour tous les collaborateurs concernés.')}</p>
        </div>

        <div role="tablist" aria-label={t('Votre messagerie')} className="grid gap-3 sm:grid-cols-2">
          {mailboxes.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              id={`tab-${m.id}`}
              aria-selected={mailbox === m.id}
              aria-controls={`report-${m.id}`}
              tabIndex={mailbox === m.id ? 0 : -1}
              onClick={() => setMailbox(m.id)}
              onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const next = mailbox === 'outlook' ? 'gmail' : 'outlook'; setMailbox(next); document.getElementById(`tab-${next}`)?.focus(); } }}
              className={`flex items-center gap-4 rounded-2xl border px-5 py-4 text-left transition-colors motion-reduce:transition-none ${focusRing} focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 ${mailbox === m.id ? 'border-violet-500 bg-violet-50/50 ring-1 ring-violet-500 dark:bg-violet-500/10' : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600'}`}
            >
              <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">{m.mark}</span>
              <span><span className="block text-base font-semibold text-slate-950 dark:text-slate-100">{m.label}</span><span className="block text-sm text-slate-600 dark:text-slate-400">{m.sub}</span></span>
            </button>
          ))}
        </div>

        <div id="report-outlook" role="tabpanel" aria-labelledby="tab-outlook" hidden={mailbox !== 'outlook'} className={`${panel} p-5 sm:p-6`}>
          <ol className="space-y-6">
            <InstallStep n={1} title={rich(t('Ouvrez le {admin} → Paramètres → Applications intégrées → Charger une application personnalisée.'), { admin: <strong className="font-semibold">{t("centre d'administration Microsoft 365")}</strong> })} />
            <InstallStep n={2} title={t('Collez l’URL du manifeste ci-dessous.')}>
              <CopyLine label={t('URL du manifeste Outlook')} value={installation?.manifestUrl ?? ''} sensitive={false} disabled={!installation} />
              <p className="flex items-start gap-2 text-[13px] leading-5 text-slate-700 dark:text-slate-300"><Lock size={14} aria-hidden className="mt-0.5 shrink-0 text-slate-500 dark:text-slate-400" />{t('Elle contient la clé de votre organisation : ne la partagez pas en dehors de l’administration.')}</p>
            </InstallStep>
            <InstallStep n={3} title={t('Choisissez les utilisateurs concernés : le bouton apparaît dans le ruban de lecture de leurs messages.')} />
          </ol>
          <a href="https://learn.microsoft.com/fr-fr/microsoft-365/admin/manage/manage-deployment-of-add-ins" target="_blank" rel="noreferrer" className={`${extLink} mt-6`}>{t('Guide de déploiement centralisé Microsoft')} <ExternalLink size={13} aria-hidden /></a>
        </div>

        <div id="report-gmail" role="tabpanel" aria-labelledby="tab-gmail" hidden={mailbox !== 'gmail'} className={`${panel} p-5 sm:p-6`}>
          {gmail.isLoading ? <div role="status" className="h-40 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">{t('Préparation des fichiers…')}</span></div> : gmail.data ? (
            <ol className="space-y-6">
              <InstallStep n={1} title={rich(t('Créez un projet sur {site}.'), { site: <a href="https://script.google.com" target="_blank" rel="noreferrer" className="font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">script.google.com</a> })} />
              <InstallStep n={2} title={rich(t('Copiez-y les deux fichiers ci-dessous : l’adresse de votre API et la clé de votre organisation y sont déjà inscrites. Pour le premier, activez « Afficher le fichier manifeste {file} » dans les paramètres du projet.'), { file: <code className={code}>appsscript.json</code> })}>
                <div className="space-y-3">{gmail.data.files.map((f) => <CopyFile key={f.name} name={f.name} content={f.content} secret={installation?.reportKey} />)}</div>
                <p className="flex items-start gap-2 text-[13px] leading-5 text-slate-700 dark:text-slate-300"><Lock size={14} aria-hidden className="mt-0.5 shrink-0 text-slate-500 dark:text-slate-400" />{t('Le fichier Code.gs contient la clé de votre organisation : ne le partagez pas en dehors de l’administration.')}</p>
              </InstallStep>
              <InstallStep n={3} title={t('Déployez-le comme module complémentaire Gmail : Déployer → Nouveau déploiement → Module complémentaire.')} />
              <InstallStep n={4} title={t('Installez-le pour tout le domaine depuis l’admin Google Workspace, ou individuellement pour un premier test.')} />
            </ol>
          ) : (
            <div>
              <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700 dark:bg-slate-800/50 dark:text-slate-300"><Info size={16} aria-hidden className="mt-1 shrink-0" />{t('Les fichiers prêts à coller ne sont pas disponibles sur ce serveur : suivez les étapes ci-dessous, avec les deux valeurs à renseigner vous-même.')}</p>
              <ol className="mt-5 space-y-6">
                <InstallStep n={1} title={rich(t('Le module Gmail est un script Google Apps Script fourni dans le dépôt technique ({path}). Créez un projet sur {site} et copiez-y {manifest} et {code}.'), {
                  path: <code className={code}>integrations/gmail-addon/</code>,
                  site: <a href="https://script.google.com" target="_blank" rel="noreferrer" className="font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">script.google.com</a>,
                  manifest: <code className={code}>appsscript.json</code>,
                  code: <code className={code}>Code.gs</code>,
                })} />
                <InstallStep n={2} title={rich(t("Remplacez {placeholder} par votre URL d'API."), { placeholder: <code className={code}>REPLACE_WITH_YOUR_HUMELY_API_URL</code> })}><CopyLine label={t('URL de l’API Humely')} value={installation?.apiUrl ?? ''} disabled={!installation} /></InstallStep>
                <InstallStep n={3} title={rich(t('Remplacez {placeholder} par la clé de votre organisation.'), { placeholder: <code className={code}>REPLACE_WITH_YOUR_REPORT_KEY</code> })}><CopyLine label={t('Clé de votre organisation')} value={installation?.reportKey ?? ''} sensitive disabled={!installation} /></InstallStep>
                <InstallStep n={4} title={t("Déployez comme module complémentaire Gmail et installez-le pour tout le domaine depuis l'admin Google Workspace (ou individuellement pour un premier test).")} />
              </ol>
            </div>
          )}
          <a href="https://developers.google.com/apps-script/add-ons/how-tos/publish-gmail-add-on" target="_blank" rel="noreferrer" className={`${extLink} mt-6`}>{t('Guide de publication Google Workspace Add-on')} <ExternalLink size={13} aria-hidden /></a>
        </div>

        {https !== null && (
          <p className={`flex items-start gap-2.5 text-sm leading-6 ${https ? 'text-slate-700 dark:text-slate-300' : 'text-amber-900 dark:text-amber-200'}`}>
            {https ? <CheckCircle2 size={16} aria-hidden className="mt-1 shrink-0 text-emerald-600 dark:text-emerald-300" /> : <AlertTriangle size={16} aria-hidden className="mt-1 shrink-0" />}
            <span>{https
              ? t('L’adresse de l’API donnée aux intégrations est en HTTPS. Humely ne peut pas vérifier d’ici qu’elle est joignable depuis Internet : c’est nécessaire pour que le bouton fonctionne.')
              : t('L’adresse de l’API donnée aux intégrations ({url}) n’est pas en HTTPS : Outlook et Gmail l’exigent en production. Elle doit aussi être joignable depuis Internet.', { url: installation?.apiUrl ?? '' })}</span>
          </p>
        )}
      </section>

      <section aria-labelledby="report-check" className="space-y-5">
        <div>
          <h2 id="report-check" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('Vérifier que ça fonctionne')}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Humely ne peut pas savoir si le bouton est installé sur un poste : seul un signalement reçu le confirme.')}</p>
        </div>
        <div className={`${panel} grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]`}>
          <ol className="space-y-5">
            <InstallStep n={1} title={t('Installez le bouton pour un utilisateur de test, ou pour vous.')} />
            <InstallStep n={2} title={t('Dans sa messagerie, ouvrez un message qui n’est pas une simulation, puis cliquez sur « Signaler ».')} />
            <InstallStep n={3} title={rich(t('Le signalement apparaît dans {link}.'), { link: <Link href="/phishing-reports" className={`inline-flex items-center gap-1 rounded font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300 ${focusRing}`}>{t('Signalements')}<ArrowRight size={13} aria-hidden /></Link> })} />
          </ol>
          {canSeeReports && (
            <div role="status" className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Reçu par le bouton')}</p>
              {reports.isLoading ? <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{t('Recherche du dernier signalement…')}</p> : last ? (
                <dl className="mt-2 space-y-2 text-sm">
                  <div><dt className="text-xs text-slate-600 dark:text-slate-400">{t('Dernier signalement')}</dt><dd className="font-semibold text-slate-950 dark:text-slate-100">{dateOf(last.createdAt)}</dd></div>
                  <div><dt className="text-xs text-slate-600 dark:text-slate-400">{t('Messagerie')}</dt><dd className="font-semibold text-slate-950 dark:text-slate-100">{last.source === 'OUTLOOK' ? 'Outlook' : 'Gmail'}</dd></div>
                  <div><dt className="text-xs text-slate-600 dark:text-slate-400">{t('Signalements reçus')}</dt><dd className="font-semibold text-slate-950 dark:text-slate-100">{digest.outlook + digest.gmail} <span className="font-normal text-slate-600 dark:text-slate-400">(Outlook {digest.outlook} · Gmail {digest.gmail})</span></dd></div>
                </dl>
              ) : <p className="mt-1 text-sm leading-6 text-slate-800 dark:text-slate-200">{t('Aucun signalement n’est encore arrivé par le bouton.')}</p>}
            </div>
          )}
        </div>
      </section>

      <section id="report-key" aria-labelledby="report-key-title" className="scroll-mt-28 space-y-5">
        <div>
          <h2 id="report-key-title" className="flex items-center gap-2 text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100"><KeyRound size={18} aria-hidden className="text-slate-600 dark:text-slate-300" />{t('Une clé propre à votre organisation')}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Le lien du manifeste Outlook et le script Gmail contiennent la clé de votre organisation : c’est elle qui rattache un signalement de vrai phishing à votre organisation.')}</p>
        </div>
        <div className={`${panel} divide-y divide-slate-100 dark:divide-slate-800`}>
          <div className="space-y-3 px-5 py-5 sm:px-6">
            <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Pourquoi elle compte')}</p>
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6 text-slate-700 dark:text-slate-300">
              <li>{t('Sans elle, n’importe qui pourrait déposer de faux signalements au nom de vos collaborateurs.')}</li>
              <li>{t('Un bouton installé sans cette clé ne transmet plus les signalements de vrai message suspect (les simulations restent reconnues) : réinstallez-le avec les informations ci-dessus.')}</li>
            </ul>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-6">
            <div className="min-w-0 max-w-md">
              <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Créer une nouvelle clé')}</p>
              <p className="text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('À faire si la clé actuelle a pu circuler hors de votre organisation. L’ancienne cesse de fonctionner aussitôt.')}</p>
              {installation?.createdAt && <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t('Clé actuelle créée le {date}', { date: new Date(installation.createdAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>}
            </div>
            <button type="button" onClick={() => setRotating(true)} disabled={!installation} className={`${quietButton} border-rose-200 text-rose-800 hover:bg-rose-50 dark:border-rose-500/40 dark:text-rose-200 dark:hover:bg-rose-500/10`}><RefreshCw size={16} aria-hidden />{t('Créer une nouvelle clé')}</button>
          </div>
        </div>
      </section>

      {rotating && (
        <ConfirmActionDialog
          tone="danger"
          title={t('Créer une nouvelle clé ?')}
          description={t('À faire si la clé actuelle a pu circuler hors de votre organisation.')}
          details={[
            t('L’ancienne clé est invalidée immédiatement.'),
            t('Les boutons installés avec l’ancienne clé ne transmettent plus les signalements de vrai message suspect ; les simulations restent reconnues.'),
            t('Vous devrez remplacer l’URL du manifeste Outlook et recopier les fichiers Gmail.'),
            t('L’action est enregistrée dans le journal d’audit.'),
          ]}
          confirmLabel={t('Créer une nouvelle clé')}
          pending={rotate.isPending}
          onCancel={() => setRotating(false)}
          onConfirm={() => rotate.mutate()}
        />
      )}
    </div>
  );
}
