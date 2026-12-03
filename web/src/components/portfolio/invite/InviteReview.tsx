"use client";

import { AlertTriangle, CheckCircle2, CircleSlash, MinusCircle } from 'lucide-react';
import { useState } from 'react';
import { INVITATION_VALID_DAYS, ROLE_CHOICES, clientLine, figuresOf, plural, type InviteRole } from '../../../lib/invite-form';
import { sortResults, type BulkOutcome, type BulkRun } from '../../../lib/portfolio-tools';

const ICON: Record<BulkOutcome, typeof CheckCircle2> = { OK: CheckCircle2, SKIPPED: MinusCircle, REFUSED: CircleSlash, FAILED: AlertTriangle };
const TONE: Record<BulkOutcome, string> = { OK: 'text-emerald-800 dark:text-emerald-300', SKIPPED: 'text-slate-600 dark:text-slate-400', REFUSED: 'text-amber-800 dark:text-amber-300', FAILED: 'text-rose-700 dark:text-rose-300' };
const WORD = (o: BulkOutcome, dry: boolean): string => (o === 'OK' ? (dry ? 'Partira' : 'Envoyée') : o === 'SKIPPED' ? 'Rien à faire' : o === 'REFUSED' ? 'Refusé' : 'Erreur');

/** The people, as one line of chips (a few, then "+ N"): the same addresses that were typed, so that the last look catches a wrong one. */
function People({ emails }: { emails: string[] }) {
  const [all, setAll] = useState(false);
  const list = all ? emails : emails.slice(0, 6);
  return (
    <div>
      <ul aria-label="Personnes invitées" className="flex flex-wrap gap-1.5">{list.map((e) => <li key={e} className="max-w-full truncate rounded-lg bg-slate-100 px-2.5 py-1 text-[13px] text-slate-900 dark:bg-slate-800 dark:text-slate-100">{e}</li>)}</ul>
      {emails.length > 6 && <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="mt-1 rounded text-[13px] font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300">{all ? 'Réduire' : `Voir les ${emails.length - 6} autres`}</button>}
    </div>
  );
}

/**
 * The server's own preview, read back — "Vérifiez avant l'envoi" — or, once sent, its result. The figures are the server's (each client counted with the rules that apply when sending):
 * how many invitations leave, who is already a member and is left out, which clients refuse and why. Problems come first. The same layout serves both moments, so that what was
 * checked and what happened can be compared line by line.
 */
export function InviteReview({ run, emails, role }: { run: BulkRun; emails: string[]; role: InviteRole }) {
  const f = figuresOf(run);
  const dry = run.dryRun;
  const roleInfo = ROLE_CHOICES.find((r) => r.value === role)!;
  return (
    <div className="space-y-6">
      <div aria-live="polite" className={`rounded-xl px-4 py-3.5 ${dry ? 'bg-violet-50 dark:bg-violet-500/10' : f.notDelivered > 0 || f.clientsFailed > 0 ? 'bg-amber-50 dark:bg-amber-500/10' : 'bg-emerald-50 dark:bg-emerald-500/10'}`}>
        <p className="text-base font-semibold text-slate-950 dark:text-slate-100">
          {f.invitations === 0 ? (dry ? 'Aucune invitation ne peut partir' : 'Aucune invitation envoyée') : `${plural(f.invitations, 'invitation', 'invitations')} ${dry ? (f.invitations > 1 ? 'partiront' : 'partira') : (f.invitations > 1 ? 'envoyées' : 'envoyée')}`}
          {f.clientsOk > 0 && <span className="font-medium text-slate-700 dark:text-slate-300"> · {plural(f.clientsOk, 'client', 'clients')}</span>}
        </p>
        <p className="mt-0.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">
          {dry ? 'Chaque personne recevra un e-mail par client, avec son lien personnel.' : 'Chaque personne reçoit un e-mail par client, avec son lien personnel.'}
          {f.alreadyMember > 0 && ` ${plural(f.alreadyMember, 'invitation écartée', 'invitations écartées')} : la personne est déjà membre du client.`}
          {f.clientsRefused + f.clientsFailed > 0 && ` ${plural(f.clientsRefused + f.clientsFailed, 'client ne recevra', 'clients ne recevront')} aucune invitation.`}
          {f.notDelivered > 0 && ` ${plural(f.notDelivered, 'e-mail n’a pas pu partir', 'e-mails n’ont pas pu partir')} : à renvoyer depuis la fiche du client.`}
        </p>
      </div>

      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
        <dt className="text-sm font-semibold text-slate-950 dark:text-slate-100">{plural(emails.length, 'Personne', 'Personnes')}</dt>
        <dd><People emails={emails} /></dd>
        <dt className="text-sm font-semibold text-slate-950 dark:text-slate-100">Accès</dt>
        <dd className="text-sm text-slate-800 dark:text-slate-200"><strong className="font-semibold">{roleInfo.label}</strong> — {roleInfo.line}</dd>
        <dt className="text-sm font-semibold text-slate-950 dark:text-slate-100">Liens</dt>
        <dd className="text-sm text-slate-800 dark:text-slate-200">Personnels, valables {INVITATION_VALID_DAYS} jours.</dd>
      </dl>

      <section aria-label={dry ? 'Verdict par client' : 'Résultat par client'}>
        <h4 className="text-sm font-semibold text-slate-950 dark:text-slate-100">{dry ? 'Ce que chaque client répond' : 'Ce que chaque client a répondu'}</h4>
        <ul className="mt-2 max-h-72 divide-y divide-slate-100 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
          {sortResults(run.results).map((r) => {
            const Icon = ICON[r.outcome];
            return (
              <li key={r.organizationId} className="px-4 py-3 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <span className="min-w-0 break-words font-semibold text-slate-950 dark:text-slate-100">{r.organizationName}</span>
                  <span className={`inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold ${TONE[r.outcome]}`}><Icon size={14} aria-hidden />{WORD(r.outcome, dry)}</span>
                </div>
                <p className="mt-0.5 break-words text-[13px] leading-5 text-slate-600 dark:text-slate-400">{clientLine(r, dry)}</p>
              </li>
            );
          })}
        </ul>
        {!dry && <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">Chaque client touché a une entrée dans son historique (lot {run.batchId.slice(0, 8)}).</p>}
      </section>
    </div>
  );
}
