"use client";

import { Check } from 'lucide-react';
import { INVITATION_VALID_DAYS, plural, roleLabel, type Estimate, type InviteRole } from '../../../lib/invite-form';

/**
 * "Récapitulatif": the three things that make the volume — people, clients, access — and what they come to. The figure is an UPPER BOUND and says so: people already members of a
 * client, and clients that refuse, are only known when the server checks, which is the next step (and still sends nothing). What is missing before that step is listed here,
 * where the eye already is, instead of a button that is merely greyed.
 */
export function InviteSummary({ estimate, role, missing }: { estimate: Estimate; role: InviteRole; missing: string[] }) {
  const ready = missing.length === 0;
  return (
    <aside aria-label="Récapitulatif des invitations" className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 lg:sticky lg:top-0 dark:border-slate-700 dark:bg-slate-800/40">
      <h4 className="text-sm font-semibold text-slate-950 dark:text-slate-100">Récapitulatif</h4>
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1.5 text-sm">
        <dt className="text-slate-600 dark:text-slate-400">Personnes</dt><dd className="text-right font-semibold tabular-nums text-slate-950 dark:text-slate-100">{estimate.people}</dd>
        <dt className="text-slate-600 dark:text-slate-400">Clients</dt><dd className="text-right font-semibold tabular-nums text-slate-950 dark:text-slate-100">{estimate.clients}</dd>
        <dt className="text-slate-600 dark:text-slate-400">Accès</dt><dd className="text-right font-semibold text-slate-950 dark:text-slate-100">{roleLabel(role)}</dd>
      </dl>
      <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700">
        <p key={estimate.atMost} className="lx-panel-in text-base font-semibold text-slate-950 dark:text-slate-100" style={{ transformOrigin: 'left center' }}>
          {estimate.people === 0 || estimate.clients === 0 ? 'Aucune invitation à préparer' : `Jusqu’à ${plural(estimate.atMost, 'invitation', 'invitations')}`}
        </p>
        <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-400">
          {estimate.people > 0 && estimate.clients > 0
            ? `${estimate.people} × ${estimate.clients - estimate.inactive} : une par personne et par client. Le chiffre exact vous est donné à l’étape suivante.`
            : 'Une par personne et par client.'}
        </p>
        {estimate.inactive > 0 && <p className="mt-1 text-xs font-medium text-amber-800 dark:text-amber-300">{plural(estimate.inactive, 'client suspendu ou archivé', 'clients suspendus ou archivés')} : aucune invitation n’y partira.</p>}
      </div>
      {!ready && (
        <ul className="mt-3 space-y-1 border-t border-slate-200 pt-3 text-xs leading-5 text-slate-700 dark:border-slate-700 dark:text-slate-300">
          {missing.map((m) => <li key={m} className="flex gap-1.5"><span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-amber-500" />{m}</li>)}
        </ul>
      )}
      <ul className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 text-xs leading-5 text-slate-700 dark:border-slate-700 dark:text-slate-300">
        <li className="flex gap-1.5"><Check size={13} aria-hidden className="mt-[3px] shrink-0 text-emerald-600 dark:text-emerald-400" />Un e-mail par personne et par client, chacun avec son lien personnel, valable {INVITATION_VALID_DAYS} jours.</li>
        <li className="flex gap-1.5"><Check size={13} aria-hidden className="mt-[3px] shrink-0 text-emerald-600 dark:text-emerald-400" />Une personne déjà invitée quelque part reçoit un nouveau lien : l’ancien cesse de fonctionner.</li>
        <li className="flex gap-1.5"><Check size={13} aria-hidden className="mt-[3px] shrink-0 text-emerald-600 dark:text-emerald-400" /><span><strong className="font-semibold">Rien n’est envoyé à cette étape.</strong> Vous vérifiez d’abord, puis vous confirmez.</span></li>
      </ul>
    </aside>
  );
}
