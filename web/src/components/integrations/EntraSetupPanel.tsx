'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { Check, ClipboardCopy, ExternalLink, KeyRound, Layers, Link2, Settings2, ShieldCheck, Users } from 'lucide-react';

const PORTAL = 'https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade';

const TONES = [
  { badge: 'bg-violet-600 ring-violet-100', card: 'border-violet-200', text: 'text-violet-700', bar: 'bg-violet-500' },
  { badge: 'bg-indigo-600 ring-indigo-100', card: 'border-indigo-200', text: 'text-indigo-700', bar: 'bg-indigo-500' },
  { badge: 'bg-fuchsia-600 ring-fuchsia-100', card: 'border-fuchsia-200', text: 'text-fuchsia-700', bar: 'bg-fuchsia-500' },
  { badge: 'bg-amber-500 ring-amber-100', card: 'border-amber-200', text: 'text-amber-700', bar: 'bg-amber-500' },
  { badge: 'bg-emerald-600 ring-emerald-100', card: 'border-emerald-200', text: 'text-emerald-700', bar: 'bg-emerald-500' },
] as const;

function Copyable({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the value stays visible */ }
  }
  return (
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 p-2 pl-3">
      <code className="min-w-0 flex-1 break-all font-mono text-xs text-slate-800 dark:text-slate-200">{value}</code>
      <button type="button" onClick={() => void copy()} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-sm hover:text-violet-700">
        {copied ? <Check size={13} aria-hidden /> : <ClipboardCopy size={13} aria-hidden />}{copied ? 'Copié' : 'Copier'}
      </button>
    </div>
  );
}

function Step({ index, tone, icon: Icon, title, done, onToggle, last, children }: {
  index: number; tone: (typeof TONES)[number]; icon: React.ComponentType<{ size?: number; className?: string }>; title: string; done: boolean; onToggle: () => void; last?: boolean; children: React.ReactNode;
}) {
  return (
    <li className="relative flex gap-4">
      <div className="flex flex-col items-center">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ring-4 ${tone.badge}`}>{done ? <Check size={16} aria-hidden /> : index}</span>
        {!last && <span aria-hidden className={`mt-2 w-0.5 flex-1 rounded-full ${tone.bar} opacity-40`} />}
      </div>
      <div className={`mb-5 w-full rounded-2xl border bg-white dark:bg-slate-900 p-5 shadow-sm transition ${done ? 'border-emerald-200' : tone.card} ${last ? 'mb-0' : ''}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-50 dark:bg-slate-800 ${tone.text}`}><Icon size={17} aria-hidden /></span>
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h4>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap text-xs font-semibold text-slate-600 dark:text-slate-400">
            <input type="checkbox" checked={done} onChange={onToggle} className="h-4 w-4 rounded accent-emerald-600" />
            Fait
          </label>
        </div>
        <div className="mt-3 space-y-2 text-sm leading-6 text-slate-600 dark:text-slate-400">{children}</div>
      </div>
    </li>
  );
}

/** Guided setup of the Humely application in Microsoft Entra, shown while the server has no Microsoft credentials yet. */
export function EntraSetupPanel({ redirectUri }: { redirectUri: string }) {
  const [done, setDone] = useState<boolean[]>([false, false, false, false, false]);
  const completed = done.filter(Boolean).length;
  const toggle = (i: number) => setDone((prev) => prev.map((value, index) => (index === i ? !value : value)));

  return (
    <div className="overflow-hidden rounded-3xl border border-amber-200 bg-white dark:bg-slate-900 shadow-sm">
      <header className="relative overflow-hidden bg-gradient-to-br from-sky-100 via-indigo-50 to-amber-50 px-6 pb-5 pt-6">
        <div aria-hidden className="pointer-events-none absolute -right-14 -top-14 h-48 w-48 rounded-full bg-amber-200/60 blur-3xl" />
        <div className="relative flex items-end gap-4">
          <Image src="/brand/mascot/mascot-wave-hq.png" alt="" width={274} height={356} unoptimized className="-mb-2 h-24 w-auto shrink-0 drop-shadow-lg" />
          <div className="min-w-0 pb-1">
            <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-indigo-700"><Settings2 size={13} aria-hidden />Configuration du serveur</p>
            <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">Relier Humely à Microsoft Entra</h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Une seule fois pour toute la plateforme. Cochez chaque étape au fur et à mesure.</p>
          </div>
        </div>
        <div className="relative mt-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400"><span>Progression</span><span>{completed} / {done.length}</span></div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/80 dark:bg-slate-900"><div className="h-full rounded-full bg-gradient-to-r from-violet-500 via-indigo-500 to-emerald-500 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${(completed / done.length) * 100}%` }} /></div>
        </div>
      </header>

      <ol className="px-6 py-6">
        <Step index={1} tone={TONES[0]} icon={Layers} title="Créer l’application" done={done[0]} onToggle={() => toggle(0)}>
          <p>Dans le <a href={PORTAL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-violet-700 underline">portail Microsoft Entra <ExternalLink size={12} aria-hidden /></a>, ouvrez <strong>Inscriptions d’applications → Nouvelle inscription</strong>.</p>
          <p>Nom : <strong>Humely Directory Sync</strong>. Types de comptes : <strong>Comptes dans un annuaire organisationnel quelconque (multilocataire)</strong>.</p>
        </Step>
        <Step index={2} tone={TONES[1]} icon={Link2} title="Déclarer l’adresse de retour" done={done[1]} onToggle={() => toggle(1)}>
          <p>Section <strong>Authentification → Ajouter une plateforme → Web</strong>, puis collez cette URI de redirection :</p>
          <Copyable value={redirectUri} />
        </Step>
        <Step index={3} tone={TONES[2]} icon={Users} title="Ajouter les permissions de lecture" done={done[2]} onToggle={() => toggle(2)}>
          <p><strong>Autorisations d’API → Ajouter → Microsoft Graph → Autorisations d’application</strong>, puis cochez :</p>
          <ul className="space-y-1 pl-1"><li><code className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs">User.Read.All</code> — lire les collaborateurs</li><li><code className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs">Organization.Read.All</code> — lire le nom de l’annuaire</li></ul>
          <p>Cliquez ensuite sur <strong>Accorder le consentement administrateur</strong>. Les deux lignes doivent passer en vert.</p>
        </Step>
        <Step index={4} tone={TONES[3]} icon={KeyRound} title="Créer le secret client" done={done[3]} onToggle={() => toggle(3)}>
          <p><strong>Certificats et secrets → Nouveau secret client</strong>. Copiez <strong>immédiatement</strong> la colonne « Valeur » : elle ne sera plus jamais affichée.</p>
          <p className="text-xs text-amber-800">Notez la date d’expiration. À l’échéance, les connexions échouent jusqu’au renouvellement.</p>
        </Step>
        <Step index={5} tone={TONES[4]} icon={ShieldCheck} title="Renseigner le serveur et le redémarrer" done={done[4]} onToggle={() => toggle(4)} last>
          <p>Dans <code className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs">api/.env</code>, ajoutez l’ID d’application et la valeur du secret, puis redémarrez l’API :</p>
          <pre className="overflow-x-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] leading-5 text-slate-100">{`MICROSOFT_CLIENT_ID=<ID d’application>
MICROSOFT_CLIENT_SECRET=<valeur du secret>`}</pre>
          <p>Cette fenêtre s’activera automatiquement dès que le serveur sera configuré.</p>
        </Step>
      </ol>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800 px-6 py-4">
        <p className="text-xs text-slate-500 dark:text-slate-400">Procédure détaillée, avec tous les liens et les erreurs courantes.</p>
        <Link href="/settings/organization/integrations/microsoft-guide" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-violet-200 hover:text-violet-700">Mode opératoire complet</Link>
      </footer>
    </div>
  );
}
