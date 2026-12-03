"use client";

import { ArrowLeft, Eye, Loader2, UserPlus } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { HttpError, apiFetch } from '../../../lib/api';
import { addAddresses, estimate, figuresOf, missingSteps, plural, readable, unreadable, type InviteRole } from '../../../lib/invite-form';
import { overLimit, type BulkRun } from '../../../lib/portfolio-tools';
import { useSingleFire } from '../../../lib/use-single-fire';
import { useAllClients } from '../../../lib/use-all-clients';
import { Modal } from '../../ui/Modal';
import { useRefreshPortfolio } from '../BulkPanels';
import { FixedClients, InviteClients } from './InviteClients';
import { InviteReview } from './InviteReview';
import { InviteSummary } from './InviteSummary';
import { RecipientsField } from './RecipientsField';
import { RoleChoice } from './RoleChoice';

type Phase = 'edit' | 'review' | 'done';
const post = (body: unknown) => apiFetch<BulkRun>('/portfolio/bulk/invite', { method: 'POST', body: JSON.stringify(body) });

const ghostButton = 'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-slate-600 outline-none transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 motion-reduce:transition-none dark:text-slate-300 dark:hover:bg-slate-800';
const outlineButton = 'inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 motion-reduce:transition-none dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800';
const primaryButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white outline-none transition-colors hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none';

/**
 * Invite one or several people, with ONE level of access, to several clients at once. One dialog, three moments: write it (people, access, clients — with the recap beside), check
 * it (the server's own preview of what each client would do; nothing is sent), then confirm (the only moment anything leaves). Each client applies its own rules; one refusal never
 * stops the others. Changing anything after a check throws the check away, so what is confirmed is always what was just checked.
 */
export function InvitePanel({ open, onClose, fixedIds }: { open: boolean; onClose: () => void; fixedIds?: string[] }) {
  return open ? <Dialog onClose={onClose} fixedIds={fixedIds} /> : null;
}

function Dialog({ onClose, fixedIds }: { onClose: () => void; fixedIds?: string[] }) {
  const refresh = useRefreshPortfolio();
  const formId = useId();
  const { data: allClients } = useAllClients();
  const [list, setList] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [role, setRole] = useState<InviteRole>('ANALYST');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [phase, setPhase] = useState<Phase>('edit');
  const [preview, setPreview] = useState<{ key: string; run: BulkRun } | null>(null);
  const [result, setResult] = useState<BulkRun | null>(null);
  const [busy, setBusy] = useState<'check' | 'send' | null>(null);
  const [error, setError] = useState('');

  // What would be committed if the field lost focus now: an address waiting for its Enter counts.
  const all = useMemo(() => addAddresses(list, draft).list, [list, draft]);
  const emails = useMemo(() => readable(all), [all]);
  const badCount = unreadable(all).length;
  const ids = useMemo(() => fixedIds ?? [...picked], [fixedIds, picked]);
  const chosen = useMemo(() => ids.map((id) => allClients?.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => Boolean(c)), [ids, allClients]);
  const figures = estimate(emails.length, fixedIds && !allClients ? ids.map(() => ({ status: 'ACTIVE' as const })) : chosen);
  const missing = missingSteps({ readableCount: emails.length, unreadableCount: badCount, clients: ids.length, overLimit: figures.overLimit || overLimit(ids.length) });
  const key = JSON.stringify([emails, role, [...ids].sort()]);
  const checked = preview && preview.key === key ? preview.run : null;

  async function check() {
    if (missing.length > 0 || busy) return;
    // The address still in the field becomes a chip before it is checked, so that what is checked is what is on screen.
    if (draft.trim()) { setList(all); setDraft(''); }
    setBusy('check'); setError('');
    try {
      const run = await post({ organizationIds: ids, emails, role, dryRun: true });
      setPreview({ key, run });
      setPhase('review');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'La vérification n’a pas pu être faite.');
    } finally { setBusy(null); }
  }

  const send = useSingleFire(() => {
    if (!checked || busy) return;
    setBusy('send'); setError('');
    post({ organizationIds: ids, emails, role, dryRun: false }).then((run) => {
      setResult(run); setPhase('done'); refresh();
    }).catch((cause) => {
      // An answer from the server (4xx) means nothing was done; anything else may have gone through in part.
      const said = cause instanceof Error ? cause.message : 'L’envoi n’a pas pu être fait.';
      setError(cause instanceof HttpError && cause.status < 500 ? said : `${said} Certaines invitations ont peut-être été envoyées : consultez la liste de l’équipe avant de recommencer.`);
    }).finally(() => setBusy(null));
  }, busy === 'send');

  const sendable = checked ? figuresOf(checked).invitations : 0;
  const shownRun = phase === 'done' ? result : checked;

  function again() { setList([]); setDraft(''); setPreview(null); setResult(null); setError(''); setPhase('edit'); }

  const note = phase === 'edit' ? 'Aucun e-mail ne part avant votre confirmation.' : phase === 'review' ? 'Rien n’a encore été envoyé.' : '';
  return (
    <Modal
      open onClose={() => { if (!busy) onClose(); }} variant="form" width="wide" closeOnBackdrop={false}
      icon={<UserPlus size={20} strokeWidth={1.75} />}
      title={phase === 'done' ? 'Invitations envoyées' : phase === 'review' ? 'Vérifiez avant l’envoi' : 'Inviter des collaborateurs'}
      description={phase === 'edit' ? 'Plusieurs personnes, plusieurs clients, en une seule opération. Chaque personne reçoit une invitation par client.' : phase === 'review' ? 'Voici, client par client, ce qui partira si vous confirmez.' : 'Voici ce que chaque client a fait.'}
      footer={
        <>
          <p className="max-w-[20rem] text-xs leading-5 text-slate-600 dark:text-slate-400">
            {phase === 'edit' && emails.length > 0 && ids.length > 0 && <strong className="block font-semibold text-slate-900 lg:hidden dark:text-slate-100">{plural(emails.length, 'personne', 'personnes')} · {plural(ids.length, 'client', 'clients')} · jusqu’à {plural(figures.atMost, 'invitation', 'invitations')}</strong>}
            {note}
          </p>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {phase === 'edit' && (
              <>
                <button type="button" onClick={onClose} disabled={busy !== null} className={ghostButton}>Annuler</button>
                <button type="submit" form={formId} disabled={missing.length > 0 || busy !== null} aria-busy={busy === 'check'} className={primaryButton}>
                  {busy === 'check' ? <><Loader2 size={16} aria-hidden className="motion-safe:animate-spin" />Vérification…</> : <><Eye size={16} aria-hidden />Vérifier les invitations</>}
                </button>
              </>
            )}
            {phase === 'review' && (
              <>
                <button type="button" onClick={() => { setPhase('edit'); setError(''); }} disabled={busy !== null} className={outlineButton}><ArrowLeft size={16} aria-hidden />Modifier</button>
                {sendable > 0 && (
                  <button type="button" onClick={send} disabled={busy !== null} aria-busy={busy === 'send'} className={primaryButton}>
                    {busy === 'send' ? <><Loader2 size={16} aria-hidden className="motion-safe:animate-spin" />Envoi en cours…</> : `Envoyer ${plural(sendable, 'invitation', 'invitations')}`}
                  </button>
                )}
              </>
            )}
            {phase === 'done' && (
              <>
                <button type="button" onClick={again} className={outlineButton}>Inviter d’autres personnes</button>
                <button type="button" onClick={onClose} className={primaryButton}>Fermer</button>
              </>
            )}
          </div>
        </>
      }
    >
      {phase === 'edit' ? (
        <form id={formId} noValidate onSubmit={(e) => { e.preventDefault(); void check(); }} className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17.5rem]">
          <div className="min-w-0 space-y-7">
            <RecipientsField list={list} draft={draft} onList={(next) => { setList(next); setError(''); }} onDraft={setDraft} />
            <RoleChoice value={role} onChange={setRole} />
            {fixedIds ? <FixedClients ids={fixedIds} /> : <InviteClients selected={picked} onChange={setPicked} />}
            {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">{error}</p>}
          </div>
          <InviteSummary estimate={figures} role={role} missing={missing} />
        </form>
      ) : shownRun ? (
        <div className="space-y-4">
          <InviteReview run={shownRun} emails={emails} role={role} />
          {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">{error}</p>}
        </div>
      ) : (
        <p className="text-sm text-slate-600 dark:text-slate-400">Cette vérification n’est plus à jour : revenez au formulaire.</p>
      )}
    </Modal>
  );
}
