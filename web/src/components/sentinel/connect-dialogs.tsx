"use client";

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Server, ShieldCheck } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { apiFetch } from '../../lib/api';
import { checkTenantId } from '../../lib/directory-connect';
import { errorMessage, type ConnectionList } from '../../lib/sentinel';
import { useSingleFire } from '../../lib/use-single-fire';
import { DirectoryIdentifierField } from '../integrations/DirectoryIdentifierField';
import { MicrosoftLogo } from '../integrations/provider-logos';
import { Modal } from '../ui/Modal';
import { buttonClass, inputClass, primaryButtonClass } from './ui';

const headingClass = 'text-sm font-semibold text-slate-950 dark:text-slate-100';
const noteClass = 'text-[13px] leading-5 text-slate-600 dark:text-slate-400';
const message = (cause: unknown) => (cause instanceof Error && cause.message ? cause.message : 'Connexion impossible. Réessayez.');

function Steps({ title, steps }: { title: string; steps: ReactNode[] }) {
  return (
    <div>
      <h4 className={headingClass}>{title}</h4>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-[13px] leading-5 text-slate-700 marker:font-semibold marker:text-slate-500 dark:text-slate-300">{steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
    </div>
  );
}

const FormError = ({ children }: { children: ReactNode }) => <p role="alert" className="rounded-xl bg-rose-50 p-3 text-[13px] leading-5 text-rose-900 dark:bg-rose-500/10 dark:text-rose-200">{children}</p>;

/** Microsoft 365: one thing to give (the tenant id), what will happen at Microsoft, and exactly what is asked for. Nothing is granted or stored before Microsoft's own pages. */
export function ConnectMicrosoftDialog({ open, onClose, list }: { open: boolean; onClose: () => void; list: ConnectionList }) {
  const [tenantId, setTenantId] = useState('');
  const [left, setLeft] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const check = checkTenantId(tenantId);
  const connect = useMutation({
    mutationFn: (id: string) => apiFetch<{ authorizationUrl: string }>('/sentinel/connections/microsoft', { method: 'POST', body: JSON.stringify({ tenantId: id }) }),
    onSuccess: ({ authorizationUrl }) => { setRedirecting(true); window.location.assign(authorizationUrl); },
  });
  // Back from Microsoft with the browser's Back button: the page is restored as it was, and the button must not stay on "Redirection…".
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => { if (event.persisted) setRedirecting(false); };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);
  const busy = redirecting || connect.isPending;
  const start = useSingleFire(() => { if (check.state === 'valid') connect.mutate(check.value); }, busy);
  const submit = () => {
    if (busy) return;
    setAttempted(true);
    if (check.state !== 'valid') { inputRef.current?.focus(); return; }
    start();
  };
  const close = () => { setTenantId(''); setLeft(false); setAttempted(false); connect.reset(); onClose(); };

  if (!list.microsoftConfigured) {
    return (
      <Modal open={open} onClose={close} variant="form" icon={<MicrosoftLogo size={18} />} title="Connecter Microsoft 365" footer={<button type="button" onClick={close} className={`${buttonClass} ml-auto`}>Fermer</button>}>
        <p className={noteClass}>{errorMessage('NOT_CONFIGURED')} L’équipe qui exploite Humely doit d’abord l’activer. La connexion d’un Active Directory n’en dépend pas.</p>
      </Modal>
    );
  }
  return (
    <Modal
      open={open} onClose={close} closeOnBackdrop={!tenantId} variant="form" width="xl" icon={<MicrosoftLogo size={18} />}
      title="Connecter Microsoft 365" description="Un annuaire Microsoft Entra, lu en lecture seule. Rien à installer."
      footer={<>
        <p className={`${noteClass} hidden sm:block`}>La suite se passe chez Microsoft.</p>
        <div className="flex gap-2 max-sm:w-full"><button type="button" onClick={close} disabled={busy} className={buttonClass}>Annuler</button><button type="button" onClick={submit} disabled={busy} className={`${primaryButtonClass} max-sm:grow`}>{busy ? 'Redirection vers Microsoft…' : <>Continuer vers Microsoft<ArrowRight size={15} aria-hidden /></>}</button></div>
      </>}
    >
      <div className="space-y-6">
        <div>
          <DirectoryIdentifierField provider="microsoft" value={tenantId} onChange={(value) => { setTenantId(value); connect.reset(); }} tenantCheck={check} domainCheck={{ state: 'empty' }} showErrors={attempted || left} attempted={attempted} disabled={busy} onSubmit={submit} onLeave={() => setLeft(true)} inputRef={inputRef} />
          {connect.isError && <div className="mt-3"><FormError>{message(connect.error)}</FormError></div>}
        </div>
        <Steps title="Ce qui va se passer" steps={[
          <>Chez Microsoft, un <strong>administrateur général</strong> ou <strong>administrateur de rôle privilégié</strong> de cet annuaire accorde l’accès.</>,
          'Il se connecte ensuite au même annuaire : Sentinel vérifie qu’il en est bien administrateur avant de relier quoi que ce soit.',
          'Vous revenez ici et la première collecte démarre. Chaque étape chez Microsoft expire au bout de 10 minutes.',
        ]} />
        <div>
          <h4 className={headingClass}>Accès demandé : {list.requiredPermissions.length} permissions, toutes en lecture</h4>
          <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
            {list.requiredPermissions.map((p) => <li key={p.permission} className="px-3.5 py-2.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{p.purpose}<code className="block font-mono text-xs text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">{p.permission}</code></li>)}
          </ul>
          <p className={`${noteClass} mt-3 flex items-start gap-2`}><ShieldCheck size={15} aria-hidden className="mt-0.5 shrink-0 text-emerald-600" />Ni mot de passe, ni contenu de messagerie, ni fichier. Si l’application recevait une permission d’écriture, Sentinel refuserait de l’utiliser.</p>
        </div>
        <p className={noteClass}><strong className="font-semibold text-slate-700 dark:text-slate-300">Licences :</strong> sans Entra ID P1, l’accès conditionnel et les dernières connexions ne sont pas lisibles ; sans P2, les rôles éligibles non plus. Les contrôles concernés s’affichent « non vérifiables ».</p>
      </div>
      <span className="sr-only" role="status">{busy ? 'Redirection vers Microsoft en cours' : ''}</span>
    </Modal>
  );
}

/** Active Directory: creating the connection only names a domain. The card then leads to the agent, which is what connects anything. */
export function ConnectAdDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (connectionId: string) => void }) {
  const client = useQueryClient();
  const formId = useId();
  const [label, setLabel] = useState('');
  const valid = label.trim().length >= 2;
  const close = () => { setLabel(''); create.reset(); onClose(); };
  const create = useMutation({
    mutationFn: () => apiFetch<{ id: string }>('/sentinel/connections/ad', { method: 'POST', body: JSON.stringify({ label: label.trim() }) }),
    onSuccess: ({ id }) => { onCreated(id); setLabel(''); onClose(); void client.invalidateQueries({ queryKey: ['sentinel'] }); },
  });
  const submit = useSingleFire(() => create.mutate(), create.isPending);
  return (
    <Modal
      open={open} onClose={close} variant="form" width="lg" icon={<Server size={18} />}
      title="Connecter un Active Directory" description="Un domaine local, lu par un agent installé chez vous."
      footer={<div className="ml-auto flex gap-2 max-sm:w-full"><button type="button" onClick={close} disabled={create.isPending} className={buttonClass}>Annuler</button><button type="submit" form={formId} disabled={!valid || create.isPending} className={`${primaryButtonClass} max-sm:grow`}>{create.isPending ? 'Création…' : 'Créer et préparer l’agent'}</button></div>}
    >
      <form id={formId} onSubmit={(e) => { e.preventDefault(); if (valid) submit(); }} className="space-y-6">
        <label className="block"><span className={headingClass}>Nom de la connexion</span><input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} placeholder="Domaine du siège" autoComplete="off" className={`${inputClass} mt-1.5`} /><span className={`${noteClass} mt-1 block`}>Provisoire : le nom réel du domaine le remplacera à la première collecte. Une connexion correspond à un seul domaine, pas à toute la forêt.</span></label>
        {create.isError && <FormError>{message(create.error)}</FormError>}
        <Steps title="Ensuite" steps={[
          'Vous générez un package d’installation pour un ou deux serveurs membres du domaine (Windows Server 2016 ou plus récent, 64 bits).',
          'Vous l’installez à la main ou avec votre outil : GPO, Intune, Configuration Manager, PDQ ou script.',
          'L’agent s’enrôle, lit l’annuaire et envoie la première collecte de lui-même.',
        ]} />
        <p className={`${noteClass} flex items-start gap-2`}><ShieldCheck size={15} aria-hidden className="mt-0.5 shrink-0 text-emerald-600" />HTTPS sortant seulement : aucun port entrant à ouvrir. Lecture seule, sans droits Domain Admin, et Humely ne peut envoyer aucune commande à l’agent.</p>
      </form>
    </Modal>
  );
}
