'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Check, ClipboardCopy, ExternalLink, KeyRound, Layers, Link2, Settings2, ShieldCheck, Users } from 'lucide-react';
import { useT } from '../../lib/i18n';

const PORTAL = 'https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade';

const TONE = { badge: 'bg-violet-600 ring-violet-100 dark:ring-violet-500/20', card: 'border-slate-200 dark:border-slate-800', text: 'text-violet-700 dark:text-violet-300', bar: 'bg-violet-500' } as const;

function Copyable({ value }: { value: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the value stays visible */ }
  }
  return (
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 p-2 pl-3">
      <code className="min-w-0 flex-1 break-all font-mono text-xs text-slate-800 dark:text-slate-200">{value}</code>
      <button type="button" onClick={() => void copy()} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-sm hover:text-violet-700">
        {copied ? <Check size={13} aria-hidden /> : <ClipboardCopy size={13} aria-hidden />}{copied ? t('Copié') : t('Copier')}
      </button>
    </div>
  );
}

function Step({ index, icon: Icon, title, done, onToggle, last, children }: {
  index: number; icon: React.ComponentType<{ size?: number; className?: string }>; title: string; done: boolean; onToggle: () => void; last?: boolean; children: React.ReactNode;
}) {
  const t = useT();
  return (
    <li className="relative flex gap-3 sm:gap-4">
      <div className="flex flex-col items-center">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ring-4 ${TONE.badge}`}>{done ? <Check size={16} aria-hidden /> : index}</span>
        {!last && <span aria-hidden className={`mt-2 w-0.5 flex-1 rounded-full ${TONE.bar} opacity-40`} />}
      </div>
      <div className={`mb-4 w-full min-w-0 rounded-xl border bg-white p-4 transition dark:bg-slate-900 ${done ? 'border-emerald-300 dark:border-emerald-500/40' : TONE.card} ${last ? 'mb-0' : ''}`}>
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 items-center gap-3">
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 dark:bg-violet-500/15 ${TONE.text}`}><Icon size={17} aria-hidden /></span>
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h4>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap text-xs font-semibold text-slate-600 dark:text-slate-400">
            <input type="checkbox" checked={done} onChange={onToggle} className="h-4 w-4 rounded accent-emerald-600" />
            {t('Fait')}
          </label>
        </div>
        <div className="mt-3 space-y-2 text-sm leading-6 text-slate-600 dark:text-slate-400">{children}</div>
      </div>
    </li>
  );
}

/** Guided setup of the Humely application in Microsoft Entra, shown while the server has no Microsoft credentials yet. */
export function EntraSetupPanel({ redirectUri }: { redirectUri: string }) {
  const t = useT();
  const [done, setDone] = useState<boolean[]>([false, false, false, false, false]);
  const completed = done.filter(Boolean).length;
  const toggle = (i: number) => setDone((prev) => prev.map((value, index) => (index === i ? !value : value)));

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <header className="border-b border-slate-100 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/60">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300"><Settings2 size={12} aria-hidden />{t('Configuration du serveur')}</p>
        <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">{t('Relier Humely à Microsoft Entra')}</h3>
        <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Une seule fois pour toute la plateforme. Cochez chaque étape au fur et à mesure.')}</p>
        <div className="mt-3">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400"><span>{t('Progression')}</span><span>{completed} / {done.length}</span></div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><div className="h-full rounded-full bg-violet-600 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${(completed / done.length) * 100}%` }} /></div>
        </div>
      </header>

      <ol className="p-5">
        <Step index={1} icon={Layers} title={t('Créer l’application')} done={done[0]} onToggle={() => toggle(0)}>
          <p>{t('Dans le')} <a href={PORTAL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-violet-700 underline dark:text-violet-300">{t('portail Microsoft Entra')} <ExternalLink size={12} aria-hidden /></a>, {t('ouvrez')} <strong>{t('Inscriptions d’applications → Nouvelle inscription')}</strong>.</p>
          <p>{t('Nom :')} <strong>Humely Directory Sync</strong>. {t('Types de comptes :')} <strong>{t('Comptes dans un annuaire organisationnel quelconque (multilocataire)')}</strong>.</p>
        </Step>
        <Step index={2} icon={Link2} title={t('Déclarer l’adresse de retour')} done={done[1]} onToggle={() => toggle(1)}>
          <p>{t('Section')} <strong>{t('Authentification → Ajouter une plateforme → Web')}</strong>{t(', puis collez cette URI de redirection :')}</p>
          <Copyable value={redirectUri} />
        </Step>
        <Step index={3} icon={Users} title={t('Ajouter les permissions de lecture')} done={done[2]} onToggle={() => toggle(2)}>
          <p><strong>{t('Autorisations d’API → Ajouter → Microsoft Graph → Autorisations d’application')}</strong>{t(', puis cochez :')}</p>
          <ul className="space-y-1 pl-1"><li><code className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs">User.Read.All</code> — {t('lire les collaborateurs')}</li><li><code className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs">Organization.Read.All</code> — {t('lire le nom de l’annuaire')}</li></ul>
          <p>{t('Cliquez ensuite sur')} <strong>{t('Accorder le consentement administrateur')}</strong>. {t('Les deux lignes doivent passer en vert.')}</p>
        </Step>
        <Step index={4} icon={KeyRound} title={t('Créer le secret client')} done={done[3]} onToggle={() => toggle(3)}>
          <p><strong>{t('Certificats et secrets → Nouveau secret client')}</strong>. {t('Copiez immédiatement la colonne « Valeur » : elle ne sera plus jamais affichée.')}</p>
          <p className="text-xs text-amber-800 dark:text-amber-300">{t('Notez la date d’expiration. À l’échéance, les connexions échouent jusqu’au renouvellement.')}</p>
        </Step>
        <Step index={5} icon={ShieldCheck} title={t('Renseigner le serveur et le redémarrer')} done={done[4]} onToggle={() => toggle(4)} last>
          <p>{t('Dans')} <code className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs">api/.env</code>{t(', ajoutez l’ID d’application et la valeur du secret, puis redémarrez l’API :')}</p>
          <pre className="overflow-x-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] leading-5 text-slate-100">{`MICROSOFT_CLIENT_ID=<${t('ID d’application')}>
MICROSOFT_CLIENT_SECRET=<${t('valeur du secret')}>`}</pre>
          <p>{t('Cette fenêtre s’activera automatiquement dès que le serveur sera configuré.')}</p>
        </Step>
      </ol>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/60">
        <p className="text-xs text-slate-500 dark:text-slate-400">{t('Procédure détaillée, avec tous les liens et les erreurs courantes.')}</p>
        <Link href="/settings/organization/integrations/microsoft-guide" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-violet-200 hover:text-violet-700">{t('Mode opératoire complet')}</Link>
      </footer>
    </div>
  );
}
