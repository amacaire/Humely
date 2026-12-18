"use client";

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Ban, Check, ChevronDown, Copy, Download, FileJson, HardDrive, Info, KeyRound, MoreHorizontal, PackageCheck, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { DropdownMenu } from '../ui/DropdownMenu';
import { Modal } from '../ui/Modal';
import { apiDownload, apiFetch, saveBlob } from '../../lib/api';
import { dateTime, errorMessage, type Connection } from '../../lib/sentinel';
import {
  agentFleetStatus, AGENT_EXE, ago, DEPLOYMENT_LIMITS, DEPLOYMENT_MODES, defaultDraft, draftBody, draftErrors, FLEET_META, fleetSummary, formatBytes, freePlaces, isDailyAgent,
  INSTALLER_UNAVAILABLE, installerOffer, KEY_STATE_META, MODE_META, PACKAGE_FOLDER, revocationLabel, sha256Hex, sortFleet, TTL_CHOICES, UNINSTALL_COMMAND, updateAvailable,
  type Agent, type AgentRelease, type DeploymentDraft, type DeploymentMode, type EnrollmentKey, type FleetStatus, type ReleaseFile,
} from '../../lib/sentinel-agents';
import type { Tone } from '../../lib/sentinel-connections';
import { useToast } from '../../lib/toast-context';
import { surface } from '../training-report/report-parts';
import { menuTrigger, StateChip } from './connection-parts';
import { buttonClass, inputClass, primaryButtonClass, useErr } from './ui';

const labelClass = 'font-semibold text-slate-900 dark:text-slate-100';
const helpClass = 'mt-1 block text-xs text-slate-500 dark:text-slate-400';

/** A command to run on a Windows machine, with a copy button that says when it worked. */
export function CopyCommand({ command, label = 'Copier la commande' }: { command: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  const copy = () => navigator.clipboard.writeText(command).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => toast.error('Copie impossible : sélectionnez le texte à la main.'));
  return (
    <div className="mt-1.5 flex items-start gap-2">
      <pre className="min-w-0 grow overflow-x-auto whitespace-pre rounded-xl bg-slate-100 p-3 font-mono text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">{command}</pre>
      <button type="button" aria-label={label} title={label} onClick={() => void copy()} className={`${buttonClass} shrink-0 px-2.5`}>{copied ? <Check size={15} aria-hidden className="text-emerald-600" /> : <Copy size={15} aria-hidden />}</button>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Deployment wizard

type Output = 'installer' | 'package' | 'file';
type Generated = { output: Output; fileName: string; size: number; label: string; maxUses: number; ttlHours: number; expiresAt: string | null; keyId: string | null; startedAt: number };

export function DeployAgentWizard({ connection, release, open, onClose }: { connection: Connection; release: AgentRelease | undefined; open: boolean; onClose: () => void }) {
  const client = useQueryClient();
  const onError = useErr();
  const [step, setStep] = useState<'mode' | 'settings' | 'done'>('mode');
  const [draft, setDraft] = useState<DeploymentDraft>(() => defaultDraft('GPO', new Date()));
  const [output, setOutput] = useState<Output | null>(null);
  const [touched, setTouched] = useState(false);
  const [generated, setGenerated] = useState<Generated | null>(null);
  const releaseReady = release?.available === true;
  const installer = installerOffer(release);
  const installerReady = installer?.available === true;
  // The person's choice when it is still possible, otherwise the best output this server can build.
  const effectiveOutput: Output = output === 'installer' && installerReady ? 'installer' : output === 'package' && releaseReady ? 'package' : output === 'file' ? 'file' : installerReady ? 'installer' : releaseReady ? 'package' : 'file';
  const errors = draftErrors(draft);
  const places = freePlaces(connection.agents);

  const generate = useMutation({
    mutationFn: async (): Promise<Generated> => {
      const startedAt = Date.now();
      const body = JSON.stringify(draftBody(draft));
      if (effectiveOutput === 'installer') {
        const { blob, fileName } = await apiDownload(`/sentinel/connections/${connection.id}/deployment-installer`, { method: 'POST', body });
        const name = fileName ?? (installer?.available ? installer.name : 'HumelySentinelSetup.exe');
        saveBlob(blob, name);
        return { output: 'installer', fileName: name, size: blob.size, label: draft.label.trim(), maxUses: draft.maxUses, ttlHours: draft.ttlHours, expiresAt: null, keyId: null, startedAt };
      }
      if (effectiveOutput === 'package') {
        const { blob, fileName } = await apiDownload(`/sentinel/connections/${connection.id}/deployment-package`, { method: 'POST', body });
        const name = fileName ?? `${PACKAGE_FOLDER}.zip`;
        saveBlob(blob, name);
        return { output: 'package', fileName: name, size: blob.size, label: draft.label.trim(), maxUses: draft.maxUses, ttlHours: draft.ttlHours, expiresAt: null, keyId: null, startedAt };
      }
      const issued = await apiFetch<{ keyId: string; expiresAt: string; maxUses: number; deployment: Record<string, unknown> }>(`/sentinel/connections/${connection.id}/enrollment-keys`, { method: 'POST', body });
      const blob = new Blob([`${JSON.stringify(issued.deployment, null, 2)}\n`], { type: 'application/json' });
      saveBlob(blob, 'humely-deployment.json');
      return { output: 'file', fileName: 'humely-deployment.json', size: blob.size, label: draft.label.trim(), maxUses: issued.maxUses, ttlHours: draft.ttlHours, expiresAt: issued.expiresAt, keyId: issued.keyId, startedAt };
    },
    onSuccess: (result) => { setGenerated(result); setStep('done'); void client.invalidateQueries({ queryKey: ['sentinel', 'connections'] }); },
    onError,
  });

  const close = () => {
    setStep('mode'); setGenerated(null); setTouched(false); setOutput(null); setDraft(defaultDraft('GPO', new Date()));
    onClose();
  };
  const chooseMode = (mode: DeploymentMode) => setDraft((current) => ({ ...defaultDraft(mode, new Date()), runAs: current.runAs, gmsaAccount: current.gmsaAccount }));

  // The key made by this wizard, once the list shows it: its real expiry, its uses, and the agents it enrolled.
  const key: EnrollmentKey | undefined = generated
    ? (connection.enrollmentKeys ?? []).find((k) => (generated.keyId ? k.id === generated.keyId : k.label === generated.label && Date.parse(k.createdAt) >= generated.startedAt - 60_000))
    : undefined;
  const enrolled = key ? connection.agents.filter((agent) => agent.enrollmentKeyId === key.id && agent.status !== 'REVOKED') : [];

  const footer = step === 'mode' ? (
    <><button type="button" onClick={close} className={buttonClass}>Annuler</button><button type="button" onClick={() => setStep('settings')} className={primaryButtonClass}>Continuer</button></>
  ) : step === 'settings' ? (
    <>
      <button type="button" onClick={() => setStep('mode')} className={buttonClass}>Retour</button>
      <button type="button" disabled={generate.isPending} onClick={() => { setTouched(true); if (Object.keys(errors).length === 0) generate.mutate(); }} className={primaryButtonClass}>
        {effectiveOutput === 'file' ? <FileJson size={15} aria-hidden /> : <Download size={15} aria-hidden />}
        {generate.isPending ? 'Génération…' : effectiveOutput === 'installer' ? 'Générer et télécharger l’installateur' : effectiveOutput === 'package' ? 'Générer et télécharger le package' : 'Générer le fichier de déploiement'}
      </button>
    </>
  ) : <button type="button" onClick={close} className={primaryButtonClass}>Terminé</button>;

  return (
    <Modal open={open} onClose={close} closeOnBackdrop={false} width="xl" title="Déployer un agent Active Directory" description={`${connection.label}${connection.domainName ? ` · ${connection.domainName}` : ''} · étape ${step === 'mode' ? 1 : step === 'settings' ? 2 : 3} sur 3`} footer={footer}>
      {step === 'mode' && (
        <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
          <p>Humely génère pour vous <strong>un installateur Windows unique (.exe)</strong>, déjà configuré pour votre organisation : un double-clic, ou une installation silencieuse par GPO, Intune, SCCM ou PDQ. Aucun Node.js ni autre logiciel à installer ; l’agent lit l’annuaire en lecture seule et n’ouvre aucun port entrant.</p>
          <p className="flex items-start gap-2 rounded-xl bg-violet-50 p-3 text-violet-950 dark:bg-violet-500/10 dark:text-violet-100"><Info size={15} aria-hidden className="mt-0.5 shrink-0" /><span><strong>Une ou deux machines par domaine suffisent</strong> (un poste ou un serveur membre du domaine, allumé le plus souvent possible) : depuis n’importe laquelle, l’agent lit tout l’annuaire. L’installer sur tous les postes n’apporte rien, et Humely refuse au-delà de {DEPLOYMENT_LIMITS.liveAgentsPerConnection} agents par connexion : une machine refusée est remise dans son état d’origine.</span></p>
          <fieldset>
            <legend className={labelClass}>Comment allez-vous le déployer ?</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {DEPLOYMENT_MODES.map((mode) => (
                <label key={mode} className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${draft.mode === mode ? 'border-violet-500 bg-violet-50/60 ring-1 ring-violet-500 dark:bg-violet-500/10' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50'}`}>
                  <input type="radio" name="deployment-mode" value={mode} checked={draft.mode === mode} onChange={() => chooseMode(mode)} data-autofocus={draft.mode === mode || undefined} className="mt-1 h-4 w-4 shrink-0 accent-violet-700" />
                  <span><span className={labelClass}>{MODE_META[mode].label}</span><span className={helpClass}>{MODE_META[mode].summary}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      )}

      {step === 'settings' && (
        <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
          {!releaseReady && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Aucune version vérifiée de l’agent n’est publiée sur ce serveur : ni l’installateur ni le package ne peuvent être générés. Prévenez le support Humely ; en attendant, seul le fichier de déploiement, à placer à côté des fichiers de l’agent déjà en votre possession, est disponible.</p>}
          {places === 0 && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Cette connexion a déjà {DEPLOYMENT_LIMITS.liveAgentsPerConnection} agents actifs : Humely refusera tout nouvel enrôlement. Révoquez un agent inutile d’abord (la réinstallation d’une machine déjà enrôlée remplace son agent sans place supplémentaire).</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2"><span className={labelClass}>Nom du déploiement</span><input value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} maxLength={120} className={`${inputClass} mt-1`} aria-invalid={touched && Boolean(errors.label)} />{touched && errors.label ? <span className="mt-1 block text-xs text-rose-700 dark:text-rose-300">{errors.label}</span> : <span className={helpClass}>Pour le retrouver dans la liste des jetons et dans le journal d’audit.</span>}</label>
            <label className="block"><span className={labelClass}>Nombre de machines</span><input type="number" min={1} max={DEPLOYMENT_LIMITS.maxUsesPerKey} value={draft.maxUses} onChange={(e) => setDraft({ ...draft, maxUses: Number(e.target.value) })} className={`${inputClass} mt-1`} aria-invalid={touched && Boolean(errors.maxUses)} />{touched && errors.maxUses ? <span className="mt-1 block text-xs text-rose-700 dark:text-rose-300">{errors.maxUses}</span> : <span className={helpClass}>Le jeton n’enrôle pas plus de machines (2 recommandées : la seconde prend le relais). {places} place{places > 1 ? 's' : ''} libre{places > 1 ? 's' : ''} sur cette connexion.</span>}</label>
            <label className="block"><span className={labelClass}>Validité du jeton</span><select value={draft.ttlHours} onChange={(e) => setDraft({ ...draft, ttlHours: Number(e.target.value) })} className={`${inputClass} mt-1`}>{TTL_CHOICES.map((c) => <option key={c.hours} value={c.hours}>{c.label}</option>)}</select><span className={helpClass}>Au-delà, le fichier téléchargé ne peut plus enrôler de machine ; celles déjà enrôlées gardent leur identité.</span></label>
          </div>
          <fieldset>
            <legend className={labelClass}>Compte d’exécution de l’agent</legend>
            <div className="mt-1.5 space-y-2">
              <label className="flex items-start gap-2"><input type="radio" name="run-as" checked={draft.runAs === 'NetworkService'} onChange={() => setDraft({ ...draft, runAs: 'NetworkService' })} className="mt-1 accent-violet-700" /><span><span className="font-medium text-slate-900 dark:text-slate-100">Compte ordinateur (NETWORK SERVICE)</span><span className={helpClass}>Rien à préparer : l’agent lit l’annuaire avec le compte ordinateur de la machine, qui en a le droit par défaut. Ni SYSTEM, ni administrateur.</span></span></label>
              <label className="flex items-start gap-2"><input type="radio" name="run-as" checked={draft.runAs === 'gMSA'} onChange={() => setDraft({ ...draft, runAs: 'gMSA' })} className="mt-1 accent-violet-700" /><span><span className="font-medium text-slate-900 dark:text-slate-100">Compte de service géré (gMSA)</span><span className={helpClass}>Recommandé sur un serveur partagé : identité dédiée, mot de passe géré par l’AD, aucun groupe privilégié. Il doit exister et avoir le droit « Ouvrir une session en tant que tâche » (décrit dans le README du package .zip).</span></span></label>
              {draft.runAs === 'gMSA' && <label className="block pl-6"><span className="sr-only">Compte gMSA</span><input value={draft.gmsaAccount} onChange={(e) => setDraft({ ...draft, gmsaAccount: e.target.value })} placeholder="CORP\svc-humely$" spellCheck={false} autoComplete="off" className={`${inputClass} font-mono`} aria-invalid={touched && Boolean(errors.gmsaAccount)} />{touched && errors.gmsaAccount && <span className="mt-1 block text-xs text-rose-700 dark:text-rose-300">{errors.gmsaAccount}</span>}</label>}
            </div>
          </fieldset>
          <fieldset>
            <legend className={labelClass}>Ce que vous téléchargez</legend>
            <div className="mt-1.5 space-y-2">
              <label className="flex items-start gap-2"><input type="radio" name="output" disabled={!installerReady} checked={effectiveOutput === 'installer'} onChange={() => setOutput('installer')} className="mt-1 accent-violet-700" /><span><span className="font-medium text-slate-900 dark:text-slate-100">Installateur unique .exe (recommandé)</span><span className={helpClass}>{installer?.available ? `${installer.name}, ${formatBytes(installer.size)} : l’agent ${release?.available ? release.version : ''} et votre configuration dans un seul fichier. Double-clic sur une machine, ou « /quiet » pour une installation silencieuse (GPO, Intune, SCCM, PDQ). Seul le programme est copié dans Program Files : le jeton d’enrôlement n’y est pas conservé.` : installer ? `Indisponible : ${INSTALLER_UNAVAILABLE[installer.reason]}. Prenez le package complet.` : 'Indisponible : aucune version vérifiée sur ce serveur.'}</span></span></label>
              <label className="flex items-start gap-2"><input type="radio" name="output" disabled={!releaseReady} checked={effectiveOutput === 'package'} onChange={() => setOutput('package')} className="mt-1 accent-violet-700" /><span><span className="font-medium text-slate-900 dark:text-slate-100">Package complet (.zip)</span><span className={helpClass}>{releaseReady ? `Archive ${formatBytes(release.package.size)} : agent ${release.version} signé par Humely, scripts d’installation, de désinstallation et de détection, README, empreintes, et votre fichier de déploiement.` : 'Indisponible : aucune version vérifiée sur ce serveur.'}</span></span></label>
              <label className="flex items-start gap-2"><input type="radio" name="output" checked={effectiveOutput === 'file'} onChange={() => setOutput('file')} className="mt-1 accent-violet-700" /><span><span className="font-medium text-slate-900 dark:text-slate-100">Fichier de déploiement seul</span><span className={helpClass}>humely-deployment.json, à placer à côté des fichiers de l’agent que vous avez déjà téléchargés (utile pour renouveler un jeton sans réemballer l’application Intune ou SCCM).</span></span></label>
            </div>
          </fieldset>
          <p className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/50"><ShieldCheck size={15} aria-hidden className="mt-0.5 shrink-0 text-emerald-600" />Le fichier contient un jeton d’enrôlement temporaire, limité au nombre de machines choisi et révocable ici à tout moment. Chaque machine reçoit ensuite sa propre identité, protégée par Windows (DPAPI) : le jeton ne devient jamais un secret partagé permanent. Humely n’en garde que l’empreinte et ne pourra plus l’afficher.</p>
        </div>
      )}

      {step === 'done' && generated && (
        <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
          <p role="status" className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200"><PackageCheck size={16} aria-hidden className="mt-0.5 shrink-0" /><span><strong>{generated.fileName}</strong> ({formatBytes(generated.size)}) est enregistré par votre navigateur. Il enrôlera au plus {generated.maxUses} machine{generated.maxUses > 1 ? 's' : ''}, jusqu’au {dateTime(key?.expiresAt ?? generated.expiresAt)}.</span></p>
          {generated.output === 'file' && <p className="text-xs">Placez ce fichier à côté de HumelySentinelAgent.exe et install.ps1 (même dossier), en remplaçant l’ancien s’il y en a un.</p>}
          {generated.output === 'installer' && <p className="flex items-start gap-2 text-xs"><ShieldAlert size={15} aria-hidden className="mt-0.5 shrink-0 text-amber-600" />Ce fichier contient le jeton d’enrôlement : ne le déposez que sur un partage restreint et ne l’envoyez pas par e-mail. Il ne sert plus à rien après la date d’expiration ou une fois les machines enrôlées.</p>}
          <div>
            <h3 className={labelClass}>{MODE_META[draft.mode].label} : étapes</h3>
            <ol className="mt-2 list-decimal space-y-3 pl-5">
              {MODE_META[draft.mode].steps(generated.output === 'installer' ? { kind: 'installer', file: generated.fileName } : { kind: 'package', folder: PACKAGE_FOLDER }).map((s) => <li key={s.text}>{s.text}{s.command && <CopyCommand command={s.command} />}</li>)}
            </ol>
          </div>
          <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <h3 className={labelClass}>Suivi de l’enrôlement</h3>
            {key ? (
              <p className="mt-1 text-xs">{key.usedCount} sur {key.maxUses} machine{key.maxUses > 1 ? 's' : ''} enrôlée{key.usedCount > 1 ? 's' : ''}{enrolled.length > 0 ? ` : ${enrolled.map((a) => a.hostname ?? a.name).join(', ')}` : ''}. {key.usedCount < key.maxUses ? 'Cette page se met à jour seule : chaque machine apparaît dès que Humely accepte son enrôlement.' : 'Toutes les machines prévues sont enrôlées.'}</p>
            ) : <p className="mt-1 text-xs">Le jeton apparaîtra dans la liste des jetons de cette connexion ; chaque machine s’affichera dès que Humely aura accepté son enrôlement.</p>}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Prérequis de la machine : Windows 10 ou Windows Server 2016 et plus récents, 64 bits, membre du domaine, HTTPS sortant (443) vers Humely. En cas de doute, lancez « {AGENT_EXE} diagnose » en administrateur sur la machine.</p>
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Fleet

// One grid for the header and every row: columns on a desktop, a stacked line on a phone.
const MACHINE_GRID = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 md:grid-cols-[minmax(0,1.6fr)_7rem_minmax(0,1fr)_minmax(0,0.9fr)_2.5rem]';
const columnClass = 'text-[13px] text-slate-600 max-md:hidden dark:text-slate-400';
const FLEET_TONE: Record<FleetStatus, Tone> = { ONLINE: 'emerald', ERROR: 'rose', OFFLINE: 'amber', PENDING: 'slate', REVOKED: 'slate' };
const KEY_TONE: Record<EnrollmentKey['state'], Tone> = { ACTIVE: 'emerald', EXPIRED: 'slate', EXHAUSTED: 'slate', REVOKED: 'slate' };

function AgentItem({ agent, connection, release, canManage, now }: { agent: Agent; connection: Connection; release: AgentRelease | undefined; canManage: boolean; now: number }) {
  const client = useQueryClient();
  const onError = useErr();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const revoke = useMutation({ mutationFn: () => apiFetch(`/sentinel/agents/${agent.id}`, { method: 'DELETE' }), onSuccess: () => { setConfirm(false); void client.invalidateQueries({ queryKey: ['sentinel'] }); }, onError });
  const status = agentFleetStatus(agent, now);
  const outdated = updateAvailable(agent.agentVersion, release) && agent.status === 'ACTIVE';
  const key = (connection.enrollmentKeys ?? []).find((k) => k.id === agent.enrollmentKeyId);
  const detailsId = `agent-${agent.id}`;
  const contact = agent.status === 'REVOKED'
    ? `${revocationLabel(agent.revocationReason)} le ${dateTime(agent.revokedAt)}`
    : agent.status === 'PENDING' ? `jeton valable jusqu’au ${dateTime(agent.enrollmentExpiresAt)}` : ago(agent.lastSeenAt, now);
  const version = agent.agentVersion ?? 'inconnue';
  const row = (label: string, value: ReactNode) => <div className="flex flex-wrap gap-x-2"><dt className="text-slate-500 dark:text-slate-400">{label}</dt><dd className="min-w-0 text-slate-800 dark:text-slate-200">{value}</dd></div>;

  return (
    <li className="py-3">
      <div className={MACHINE_GRID}>
        <button type="button" aria-expanded={open} aria-controls={detailsId} onClick={() => setOpen(!open)} className="group flex min-w-0 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
          <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><HardDrive size={16} /></span>
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-950 group-hover:text-violet-700 dark:text-slate-50 dark:group-hover:text-violet-300"><span className="truncate">{agent.hostname ?? agent.name}</span><ChevronDown size={14} aria-hidden className={`shrink-0 text-slate-400 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} /></span>
            <span className="block text-xs leading-5 text-slate-500 md:hidden dark:text-slate-400">{contact} · version {version}</span>
          </span>
        </button>
        <span className="max-md:col-start-1 max-md:row-start-2 max-md:pl-12"><StateChip small tone={FLEET_TONE[status]} label={FLEET_META[status].label} title={FLEET_META[status].help} /></span>
        <span className={columnClass}>{contact}</span>
        <span className={columnClass}>{version}{outdated && <span className="block text-xs font-medium text-violet-700 dark:text-violet-300">Mise à jour disponible</span>}</span>
        <span className="flex justify-end max-md:col-start-2 max-md:row-start-1">{canManage && agent.status !== 'REVOKED' && <DropdownMenu ariaLabel={`Autres actions pour ${agent.hostname ?? agent.name}`} trigger={<MoreHorizontal size={17} aria-hidden />} triggerClassName={menuTrigger} items={[{ label: open ? 'Masquer le détail' : 'Détail et diagnostic', icon: <Info size={14} />, onClick: () => setOpen(!open) }, 'separator', { label: 'Révoquer l’agent…', icon: <Ban size={14} />, onClick: () => setConfirm(true), danger: true }]} />}</span>
      </div>
      {status !== 'REVOKED' && agent.health?.lastError && <p className="mt-1 pl-12 text-[13px] leading-5 text-rose-700 dark:text-rose-300">{errorMessage(agent.health.lastError)}</p>}
      {open && (
        <div id={detailsId} className="mt-3 space-y-4 rounded-xl border border-slate-200 p-4 text-[13px] leading-5 sm:ml-12 dark:border-slate-700">
          <dl className="grid gap-1.5 sm:grid-cols-2">
            {row('Machine', agent.hostname ?? 'non communiquée (agent antérieur à 1.2)')}
            {row('Identifiant', <code className="break-all font-mono">{agent.id}</code>)}
            {row('État', FLEET_META[status].help)}
            {row('Dernier contact', agent.lastSeenAt ? `${dateTime(agent.lastSeenAt)} (${ago(agent.lastSeenAt, now)})` : 'jamais')}
            {row('Rythme attendu', isDailyAgent(agent.agentVersion) ? 'quotidien (agent antérieur à 1.2)' : 'toutes les heures')}
            {row('Version', `${agent.agentVersion ?? 'inconnue'}${release?.available ? ` (dernière : ${release.version})` : ''}`)}
            {row('Enrôlé le', dateTime(agent.enrolledAt))}
            {agent.status === 'ACTIVE' && row('Clé renouvelée le', dateTime(agent.keyRotatedAt ?? agent.enrolledAt))}
            {row('Déployé par', key ? (key.label.startsWith(MODE_META[key.deploymentMode as DeploymentMode]?.label ?? '—') ? key.label : `${key.label} (${MODE_META[key.deploymentMode as DeploymentMode]?.label ?? key.deploymentMode})`) : agent.enrollmentKeyId ? 'un jeton de déploiement plus ancien' : 'un jeton individuel (ancienne méthode)')}
            {agent.health?.lastError && row('Dernière erreur', errorMessage(agent.health.lastError))}
            {agent.status === 'REVOKED' && row('Révocation', `${revocationLabel(agent.revocationReason)}, le ${dateTime(agent.revokedAt)}`)}
          </dl>
          {agent.status !== 'REVOKED' && (
            <div className="space-y-2">
              <p className="font-semibold text-slate-700 dark:text-slate-300">Sur la machine, en administrateur</p>
              <p>État et diagnostic (réseau, DNS, certificat, horloge, identité, annuaire ; sans aucune donnée secrète) :</p>
              <CopyCommand command={`& ${AGENT_EXE} status\n& ${AGENT_EXE} diagnose --output C:\\Windows\\Temp\\humely-diagnostic.json`} />
              {outdated && <p>Mise à jour : redéployez le dernier package avec le même outil. La version installée vérifie la signature Humely et refuse tout retour arrière ; l’identité de l’agent est conservée.</p>}
              <p>Désinstallation (révoque aussi l’agent dans Humely), depuis le dossier du package :</p>
              <CopyCommand command={UNINSTALL_COMMAND} />
              <p className="text-slate-500 dark:text-slate-400">Humely n’envoie aucune commande à l’agent : ces actions se font sur la machine ou avec votre outil de déploiement.</p>
            </div>
          )}
        </div>
      )}
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => revoke.mutate()} pending={revoke.isPending} title={`Révoquer l’agent ${agent.hostname ?? agent.name} ?`} description="Son identité est refusée par Humely dès maintenant." consequences={['La collecte en cours, s’il y en a une, est marquée comme échouée.', 'Les autres agents de la connexion ne sont pas touchés.', 'Désinstallez aussi l’agent de la machine ; pour la réenrôler, redéployez un nouveau package (install.ps1 -Reenroll).']} confirmLabel="Révoquer l’agent" />
    </li>
  );
}

function KeyItem({ enrollmentKey, canManage }: { enrollmentKey: EnrollmentKey; canManage: boolean }) {
  const client = useQueryClient();
  const onError = useErr();
  const [confirm, setConfirm] = useState(false);
  const revoke = useMutation({ mutationFn: () => apiFetch(`/sentinel/enrollment-keys/${enrollmentKey.id}`, { method: 'DELETE' }), onSuccess: () => { setConfirm(false); void client.invalidateQueries({ queryKey: ['sentinel', 'connections'] }); }, onError });
  const { label, state, maxUses, usedCount } = enrollmentKey;
  const expiry = state === 'REVOKED' ? `révoqué le ${dateTime(enrollmentKey.revokedAt)}` : `${state === 'EXPIRED' ? 'expiré' : 'expire'} le ${dateTime(enrollmentKey.expiresAt)}`;
  const mode = MODE_META[enrollmentKey.deploymentMode as DeploymentMode]?.label ?? enrollmentKey.deploymentMode;
  // The default name already starts with the deployment mode.
  const detail = [...(label.startsWith(mode) ? [] : [mode]), ...(enrollmentKey.settings?.runAs?.mode === 'gMSA' ? [`gMSA ${enrollmentKey.settings.runAs.account}`] : [])].join(' · ');
  return (
    <li className={`py-3 ${MACHINE_GRID}`}>
      <span className="flex min-w-0 items-center gap-3">
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><KeyRound size={15} /></span>
        <span className="min-w-0"><span className="block text-sm font-medium leading-5 text-slate-900 [overflow-wrap:anywhere] dark:text-slate-100">{label}</span>{detail && <span className="block text-xs leading-5 text-slate-500 dark:text-slate-400">{detail}</span>}<span className="block text-xs leading-5 text-slate-500 md:hidden dark:text-slate-400">{usedCount} / {maxUses} machine{maxUses > 1 ? 's' : ''} · {expiry}</span></span>
      </span>
      <span className="max-md:col-start-1 max-md:row-start-2 max-md:pl-12"><StateChip small tone={KEY_TONE[state]} label={KEY_STATE_META[state].label} /></span>
      <span className={columnClass}>{expiry}</span>
      <span className={columnClass}>{usedCount} / {maxUses} machine{maxUses > 1 ? 's' : ''}<span aria-hidden className="mt-1.5 block h-1.5 max-w-28 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className="block h-full rounded-full bg-violet-500" style={{ width: `${Math.min(100, (100 * usedCount) / Math.max(maxUses, 1))}%` }} /></span></span>
      <span className="flex justify-end max-md:col-start-2 max-md:row-start-1">{canManage && state === 'ACTIVE' && <DropdownMenu ariaLabel={`Autres actions pour ${label}`} trigger={<MoreHorizontal size={17} aria-hidden />} triggerClassName={menuTrigger} items={[{ label: 'Révoquer le jeton…', icon: <Ban size={14} />, onClick: () => setConfirm(true), danger: true, hint: 'Le package ne pourra plus enrôler de machine.' }]} />}</span>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => revoke.mutate()} pending={revoke.isPending} title={`Révoquer le jeton « ${enrollmentKey.label} » ?`} description="Le package ou le fichier qui le contient ne pourra plus enrôler aucune machine." consequences={['Les machines déjà enrôlées gardent leur propre identité et continuent de fonctionner.', 'À faire si le package a circulé au-delà des machines prévues.']} confirmLabel="Révoquer le jeton" />
    </li>
  );
}

const TableHead = ({ columns }: { columns: [string, string, string, string] }) => <div aria-hidden className={`${MACHINE_GRID} border-b border-slate-200 pb-2 text-xs font-medium text-slate-500 max-md:hidden dark:border-slate-800 dark:text-slate-400`}>{columns.map((c) => <span key={c}>{c}</span>)}</div>;

/** The machines and the deployment tokens of one domain. What the fleet means for the connection (nobody answers, nothing installed) is said by the card above, once. */
export function AdAgentsPanel({ connection, release, canManage, now }: { connection: Connection; release: AgentRelease | undefined; canManage: boolean; now: number }) {
  const [showRevoked, setShowRevoked] = useState(false);
  const [showOldKeys, setShowOldKeys] = useState(false);
  const summary = fleetSummary(connection.agents, now);
  const agents = sortFleet(connection.agents, now).filter((a) => showRevoked || a.status !== 'REVOKED');
  const allKeys = connection.enrollmentKeys ?? [];
  const oldKeys = allKeys.filter((k) => k.state !== 'ACTIVE').length;
  const keys = allKeys.filter((k) => showOldKeys || k.state === 'ACTIVE');
  const toggleClass = 'mt-1 min-h-9 text-[13px] font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300';
  return (
    <div className="space-y-7 pt-2">
      {connection.agents.length > 0 && (
        <div>
          {agents.length > 0 && <><TableHead columns={['Machine', 'État', 'Dernier contact', 'Version']} /><ul className="divide-y divide-slate-100 dark:divide-slate-800">{agents.map((agent) => <AgentItem key={agent.id} agent={agent} connection={connection} release={release} canManage={canManage} now={now} />)}</ul></>}
          {summary.REVOKED > 0 && <button type="button" aria-expanded={showRevoked} onClick={() => setShowRevoked(!showRevoked)} className={toggleClass}>{showRevoked ? 'Masquer les agents révoqués' : `Afficher ${summary.REVOKED > 1 ? `les ${summary.REVOKED} agents révoqués` : 'l’agent révoqué'}`}</button>}
        </div>
      )}
      {allKeys.length > 0 && (
        <div>
          {keys.length > 0 && <><TableHead columns={['Jeton de déploiement', 'État', 'Validité', 'Utilisation']} /><ul aria-label="Jetons de déploiement" className="divide-y divide-slate-100 dark:divide-slate-800">{keys.map((k) => <KeyItem key={k.id} enrollmentKey={k} canManage={canManage} />)}</ul></>}
          {oldKeys > 0 && <button type="button" aria-expanded={showOldKeys} onClick={() => setShowOldKeys(!showOldKeys)} className={toggleClass}>{showOldKeys ? 'Masquer les jetons qui ne servent plus' : `Afficher ${oldKeys > 1 ? `les ${oldKeys} jetons qui ne servent plus` : 'le jeton qui ne sert plus'}`}</button>}
        </div>
      )}
      {canManage && <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{DEPLOYMENT_LIMITS.liveAgentsPerConnection} agents au plus par domaine ; un ou deux suffisent.</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Release

const FILE_ROLE: Record<string, string> = {
  'HumelySentinelAgent.exe': 'L’agent, exécutable autonome Windows 64 bits',
  'install.ps1': 'Installation, mise à niveau, réparation silencieuses',
  'uninstall.ps1': 'Désinstallation propre',
  'detect.ps1': 'Règle de détection Intune / Configuration Manager',
  'README.md': 'Guide de l’administrateur',
  'manifest.json': 'Version et empreintes',
  'manifest.sig': 'Signature Humely du manifeste',
  SHA256SUMS: 'Empreintes SHA-256',
};

function ReleaseFileRow({ file }: { file: ReleaseFile }) {
  const toast = useToast();
  const onError = useErr();
  const download = useMutation({
    mutationFn: async () => {
      const { blob } = await apiDownload(`/sentinel/agent-releases/current/files/${encodeURIComponent(file.name)}`);
      const actual = await sha256Hex(await blob.arrayBuffer());
      if (actual !== file.sha256) throw new Error(`Empreinte inattendue pour ${file.name} : fichier non enregistré. Réessayez ; si cela persiste, contactez le support.`);
      saveBlob(blob, file.name);
    },
    onSuccess: () => toast.success(`${file.name} téléchargé, empreinte SHA-256 vérifiée.`),
    onError,
  });
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
      <span className="min-w-0">
        <span className="font-medium text-slate-900 dark:text-slate-100">{file.name}</span> <span className="text-slate-500 dark:text-slate-400">· {formatBytes(file.size)} · {FILE_ROLE[file.name] ?? ''}</span>
        <code className="block break-all font-mono text-[11px] text-slate-500 dark:text-slate-400" title="SHA-256">{file.sha256}</code>
      </span>
      <button type="button" disabled={download.isPending} onClick={() => download.mutate()} className={buttonClass} aria-label={`Télécharger ${file.name}`}><Download size={15} aria-hidden />{download.isPending ? 'Vérification…' : 'Télécharger'}</button>
    </li>
  );
}

/** The verified agent files, for an update or a repackaging. Secondary: the deployment wizard is the usual way. What weakens trust stays visible when closed. */
export function AgentReleaseCard({ release }: { release: AgentRelease | undefined }) {
  if (!release) return null;
  return (
    <section aria-labelledby="sentinel-agent-release" className={`${surface} h-fit min-w-0 p-5 sm:p-6`}>
      <h3 id="sentinel-agent-release" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">Agent Active Directory</h3>
      {!release.available ? (
        <p role="alert" className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Aucune version vérifiée de l’agent n’est disponible sur ce serveur (absente, ou refusée parce que sa signature ou ses empreintes ne correspondent pas). Les agents déjà installés continuent de fonctionner.</p>
      ) : (
        <>
          <dl className="mt-4 space-y-3 text-sm">
            <div><dt className="text-xs text-slate-500 dark:text-slate-400">Dernière version</dt><dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">{release.version}<span className="block text-xs font-normal leading-5 text-slate-500 dark:text-slate-400">publiée le {dateTime(release.publishedAt)}</span></dd></div>
            {release.minimumOs && <div><dt className="text-xs text-slate-500 dark:text-slate-400">Systèmes</dt><dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">{release.minimumOs}</dd></div>}
            <div><dt className="text-xs text-slate-500 dark:text-slate-400">Installateur unique</dt><dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">{release.installer?.available ? `${release.installer.name}, généré à la demande pour votre organisation` : release.installer ? 'indisponible pour cette version : package .zip seulement' : 'package .zip seulement'}</dd></div>
          </dl>
          {!release.authenticode && <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-700 dark:text-slate-300"><ShieldAlert size={15} aria-hidden className="mt-0.5 shrink-0 text-amber-600" />Exécutable sans signature Authenticode : son intégrité repose sur le manifeste signé par Humely et sur l’empreinte SHA-256. Windows SmartScreen peut afficher un avertissement au premier lancement.</p>}
          <details className="mt-3">
            <summary className="cursor-pointer py-1 text-[13px] font-semibold text-violet-700 hover:underline dark:text-violet-300">Fichiers et empreintes SHA-256</summary>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Pour une mise à jour ou un emballage Intune / SCCM sans jeton. Le fichier de déploiement se génère à part, depuis « Déployer un agent ».</p>
            <p className="mt-2 flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300"><ShieldCheck size={15} aria-hidden className="mt-0.5 shrink-0 text-emerald-600" />Manifeste signé par Humely (clé {release.signedBy}), vérifié par ce serveur avant chaque téléchargement, puis par l’agent installé avant toute mise à jour.{release.authenticode ? ' Exécutable signé Authenticode.' : ''}</p>
            <ul className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">{release.files.map((file) => <ReleaseFileRow key={file.name} file={file} />)}</ul>
          </details>
        </>
      )}
    </section>
  );
}
