"use client";

import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { parseEmails } from '../../lib/members';
import { MAX_SELECTION, overLimit, type BulkRun } from '../../lib/portfolio-tools';
import { useAllClients } from '../../lib/use-all-clients';
import { STATUS_EFFECT, type OrgStatus } from '../../lib/portfolio-view';
import { BulkRunPanel } from './BulkRunPanel';
import { ClientPicker } from './ClientPicker';

const field = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900';
const post = (path: string, body: unknown) => apiFetch<BulkRun>(path, { method: 'POST', body: JSON.stringify(body) });

/** After a grouped action went through, every list that shows its effect is read again. */
export function useRefreshPortfolio() {
  const queryClient = useQueryClient();
  return () => { for (const key of ['portfolio', 'portfolio-all-clients', 'portfolio-team', 'portfolio-subscriptions', 'portfolio-report']) void queryClient.invalidateQueries({ queryKey: [key] }); };
}

const MAX_INVITATIONS = 200;

/** Invite one or several people with ONE level of access to several clients at once. Each client applies its own rules (your rights there, who may hand out which role). */
export function InvitePanel({ open, onClose, fixedIds }: { open: boolean; onClose: () => void; fixedIds?: string[] }) {
  const refresh = useRefreshPortfolio();
  const [raw, setRaw] = useState('');
  const [role, setRole] = useState<'ANALYST' | 'ADMIN' | 'OWNER'>('ANALYST');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const parsed = useMemo(() => parseEmails(raw), [raw]);
  const ids = useMemo(() => fixedIds ?? [...picked], [fixedIds, picked]);
  const volume = parsed.valid.length * ids.length;
  const ready = parsed.valid.length > 0 && parsed.invalid.length === 0 && ids.length > 0 && !overLimit(ids.length) && volume <= MAX_INVITATIONS;
  const problem = parsed.invalid.length > 0 ? `Adresse${parsed.invalid.length > 1 ? 's' : ''} illisible${parsed.invalid.length > 1 ? 's' : ''} : ${parsed.invalid.join(', ')}` : volume > MAX_INVITATIONS ? `Au plus ${MAX_INVITATIONS} invitations par envoi (adresses × clients) : ${volume} demandées.` : '';
  return (
    <BulkRunPanel
      open={open} onClose={onClose}
      title="Inviter des collaborateurs sur plusieurs clients"
      description="Chaque personne reçoit un e-mail par client, avec un lien personnel valable 7 jours. Aucun e-mail ne part avant votre confirmation."
      ready={ready} formKey={JSON.stringify([parsed.valid, role, ids])}
      run={(dryRun) => post('/portfolio/bulk/invite', { organizationIds: ids, emails: parsed.valid, role, dryRun })}
      applyLabel={`Envoyer ${volume} invitation${volume > 1 ? 's' : ''}`}
      onApplied={refresh}
    >
      <div>
        <label htmlFor="bulk-invite-emails" className="text-xs font-bold text-slate-900 dark:text-slate-100">Adresses e-mail</label>
        <p className="text-[11px] text-slate-600 dark:text-slate-400">Une par ligne, ou séparées par des virgules (25 au plus).</p>
        <textarea id="bulk-invite-emails" rows={3} value={raw} onChange={(e) => setRaw(e.target.value)} aria-invalid={Boolean(problem)} aria-describedby={problem ? 'bulk-invite-problem' : undefined} placeholder={'marie.dupont@cabinet.fr\njean.martin@cabinet.fr'} className={`${field} mt-1`} />
        {problem && <p id="bulk-invite-problem" className="mt-1 text-xs text-rose-700 dark:text-rose-300">{problem}</p>}
      </div>
      <div>
        <label htmlFor="bulk-invite-role" className="text-xs font-bold text-slate-900 dark:text-slate-100">Niveau d’accès</label>
        <select id="bulk-invite-role" value={role} onChange={(e) => setRole(e.target.value as typeof role)} className={`${field} mt-1`}>
          <option value="ANALYST">Analyste — consulte</option>
          <option value="ADMIN">Administrateur — gère (réservé aux titulaires de « Gérer les rôles »)</option>
          <option value="OWNER">Propriétaire — tous les droits (réservé aux titulaires de « Gérer les rôles »)</option>
        </select>
      </div>
      {fixedIds ? <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">{fixedIds.length} client{fixedIds.length > 1 ? 's' : ''} sélectionné{fixedIds.length > 1 ? 's' : ''}.</p> : <ClientPicker selected={picked} onChange={setPicked} />}
    </BulkRunPanel>
  );
}

const STATUS_CHOICES: Array<{ to: OrgStatus; label: string }> = [{ to: 'SUSPENDED', label: 'Suspendre' }, { to: 'ARCHIVED', label: 'Archiver' }, { to: 'ACTIVE', label: 'Réactiver' }];

/** Suspend, archive or reactivate several clients. Only a client's OWNER may: the others answer "refusé" in the preview, with the reason. */
export function StatusPanel({ open, onClose, ids }: { open: boolean; onClose: () => void; ids: string[] }) {
  const refresh = useRefreshPortfolio();
  const [status, setStatus] = useState<OrgStatus>('SUSPENDED');
  return (
    <BulkRunPanel
      open={open} onClose={onClose}
      title={`Changer l’état de ${ids.length} client${ids.length > 1 ? 's' : ''}`}
      description="Réservé au propriétaire de chaque client. Réversible à tout moment ; aucune donnée n’est supprimée."
      ready={ids.length > 0 && !overLimit(ids.length)} formKey={JSON.stringify([status, ids])}
      run={(dryRun) => post('/portfolio/bulk/status', { organizationIds: ids, status, dryRun })}
      applyLabel={`${STATUS_CHOICES.find((c) => c.to === status)!.label} ${ids.length} client${ids.length > 1 ? 's' : ''}`}
      danger={status !== 'ACTIVE'}
      onApplied={refresh}
    >
      <fieldset>
        <legend className="text-xs font-bold text-slate-900 dark:text-slate-100">Nouvel état</legend>
        <div className="mt-1.5 space-y-1.5">
          {STATUS_CHOICES.map((c) => (
            <label key={c.to} className="flex min-h-10 cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-xs has-[:checked]:border-violet-400 has-[:checked]:bg-violet-50/50 dark:border-slate-800 dark:has-[:checked]:bg-violet-500/10">
              <input type="radio" name="bulk-status" checked={status === c.to} onChange={() => setStatus(c.to)} className="mt-0.5 h-4 w-4 text-violet-600" />
              <span><span className="font-semibold text-slate-900 dark:text-slate-100">{c.label}</span><span className="block text-slate-600 dark:text-slate-400">{STATUS_EFFECT[c.to]}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
    </BulkRunPanel>
  );
}

const SECTIONS: Array<{ value: 'SENDING_HOURS' | 'TRAINING' | 'LEAGUE'; label: string; hint: string }> = [
  { value: 'SENDING_HOURS', label: 'Horaires d’envoi', hint: 'Quand les rappels automatiques peuvent partir.' },
  { value: 'TRAINING', label: 'Réglages de formation', hint: 'Note de réussite, temps minimum, rappels. Chaque client garde SES formations obligatoires.' },
  { value: 'LEAGUE', label: 'Cyber League', hint: 'Les interrupteurs, jamais les dates de conformité de chaque client.' },
];

/** Apply a model client's non-sensitive settings to others. Privacy, MFA and the AI assistant are NOT offered (a new client may inherit them, an existing one must decide). */
export function SettingsPanel({ open, onClose, ids }: { open: boolean; onClose: () => void; ids: string[] }) {
  const refresh = useRefreshPortfolio();
  const { data: clients } = useAllClients(open);
  const models = (clients ?? []).filter((c) => c.role === 'OWNER' || c.role === 'ADMIN');
  const [model, setModel] = useState('');
  const [sections, setSections] = useState<string[]>(['SENDING_HOURS']);
  const toggle = (v: string) => setSections((s) => (s.includes(v) ? s.filter((x) => x !== v) : [...s, v]));
  return (
    <BulkRunPanel
      open={open} onClose={onClose}
      title={`Appliquer les réglages d’un modèle à ${ids.length} client${ids.length > 1 ? 's' : ''}`}
      description="Les réglages choisis sont recopiés depuis le modèle ; ce qui est déjà identique n’est pas touché."
      ready={Boolean(model) && sections.length > 0 && ids.length > 0 && !overLimit(ids.length)} formKey={JSON.stringify([model, sections, ids])}
      run={(dryRun) => post('/portfolio/bulk/settings', { organizationIds: ids, sourceOrganizationId: model, sections, dryRun })}
      applyLabel={`Appliquer à ${ids.length} client${ids.length > 1 ? 's' : ''}`}
      onApplied={refresh}
    >
      <div>
        <label htmlFor="bulk-model" className="text-xs font-bold text-slate-900 dark:text-slate-100">Client modèle</label>
        <select id="bulk-model" value={model} onChange={(e) => setModel(e.target.value)} className={`${field} mt-1`}>
          <option value="">Choisir le modèle…</option>
          {models.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <fieldset>
        <legend className="text-xs font-bold text-slate-900 dark:text-slate-100">Réglages à appliquer</legend>
        <div className="mt-1.5 space-y-1.5">
          {SECTIONS.map((s) => (
            <label key={s.value} className="flex min-h-10 cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
              <input type="checkbox" checked={sections.includes(s.value)} onChange={() => toggle(s.value)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-violet-600" />
              <span><span className="font-semibold text-slate-900 dark:text-slate-100">{s.label}</span><span className="block text-slate-600 dark:text-slate-400">{s.hint}</span></span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-400">Jamais appliqués en groupe : confidentialité des chiffres, double authentification, assistant Humely, et tout ce qui est secret ou personnel (SMTP, contacts, destinataires). {MAX_SELECTION} clients au plus.</p>
      </fieldset>
    </BulkRunPanel>
  );
}
