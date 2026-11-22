"use client";

import { Check, Copy, Link2, ShieldOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocale, useT } from '../../lib/i18n';
import { useToast } from '../../lib/toast-context';

export type ShareStatus = { enabled: boolean; expired?: boolean; createdAt: string | null; expiresAt?: string | null };

/** Same choices as api/src/campaigns/report-share-expiry.ts — a link always expires. */
const DURATIONS = [7, 30, 90] as const;
export type ShareDuration = (typeof DURATIONS)[number];

type Props = {
  status: ShareStatus | undefined;
  /** Set right after creating or rotating the link — the one and only moment the raw URL is
   * ever available, since the server never stores more than its hash. */
  createdUrl: string | null;
  pending: boolean;
  onCreateOrRotate: (expiresInDays: ShareDuration) => void;
  onRevoke: () => void;
  onClose: () => void;
};

/** Covers all three states of the "sales/demo link" feature in one dialog: none yet, one already
 * active (status known, but its raw URL is gone — only create/rotate ever shows it), and one
 * just (re)created (the URL is in hand, right now, for the only time it ever will be). */
export function ShareReportDialog({ status, createdUrl, pending, onCreateOrRotate, onRevoke, onClose }: Props) {
  const t = useT();
  const locale = useLocale();
  const dateFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [days, setDays] = useState<ShareDuration>(30);
  const expiry = status?.expiresAt ? dateFmt.format(new Date(status.expiresAt)) : null;
  const closeRef = useRef<HTMLButtonElement>(null);
  const urlInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !pending && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, pending]);

  // navigator.clipboard is undefined outside a secure context (plain http:// on anything other
  // than localhost — e.g. reaching the app by LAN IP) and can also be denied by the browser, so
  // this can throw before the promise even exists, not just reject it. document.execCommand
  // ('copy') is deprecated but, unlike the Clipboard API, isn't gated behind a secure context —
  // it still works over plain http:// as long as the text is selected first, which is exactly
  // this LAN-IP case. Only once BOTH fail does this fall back to "select it, use Ctrl+C".
  const copy = async () => {
    if (!createdUrl) return;
    try {
      await navigator.clipboard.writeText(createdUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      return;
    } catch {
      // fall through to the execCommand fallback below
    }
    try {
      const input = urlInputRef.current;
      if (!input) throw new Error('no input');
      input.select();
      const ok = document.execCommand('copy');
      if (!ok) throw new Error('execCommand returned false');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      urlInputRef.current?.select();
      toast.error(t('Copie automatique impossible : le lien est sélectionné, utilisez Ctrl+C (ou Cmd+C).'));
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="share-title">
      <button type="button" tabIndex={-1} aria-label={t('Fermer')} onClick={() => !pending && onClose()} className="absolute inset-0 cursor-default bg-slate-950/40 backdrop-blur-[1px]" />
      <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-50 text-violet-600"><Link2 size={18} /></span>
          <div className="min-w-0">
            <h3 id="share-title" className="text-base font-bold text-slate-900 dark:text-slate-100">{t('Lien de partage')}</h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t('Montrez ce rapport à un stakeholder sans compte Humely — utile en vente ou en démonstration. Le lien ne contient aucune donnée individuelle (pas de nom, pas d’e-mail).')}</p>
          </div>
        </div>

        {createdUrl ? (
          <div className="mt-4 space-y-3">
            <div className="flex items-center gap-2">
              <input ref={urlInputRef} readOnly value={createdUrl} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-700 dark:text-slate-300" />
              <button type="button" onClick={() => void copy()} className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-slate-950 px-3 text-xs font-semibold text-white hover:bg-slate-800">{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? t('Copié') : t('Copier')}</button>
            </div>
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">{t('Conservez ce lien maintenant : il ne sera plus jamais réaffiché.')}{expiry ? ` ${t('Il expirera le {date}.', { date: expiry })}` : ''} {t('Vous pourrez toujours en créer un nouveau (celui-ci sera alors désactivé) ou le désactiver ci-dessous.')}</p>
          </div>
        ) : status?.enabled ? (
          <p className="mt-4 rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs text-slate-600 dark:text-slate-400">{expiry ? t('Un lien actif existe depuis le {date}, valable jusqu’au {expiry}.', { date: status.createdAt ? dateFmt.format(new Date(status.createdAt)) : '—', expiry }) : t('Un lien actif existe depuis le {date}.', { date: status.createdAt ? dateFmt.format(new Date(status.createdAt)) : '—' })} {t('Son adresse n’est plus récupérable — créez-en un nouveau pour en obtenir une copie (l’ancien cessera alors de fonctionner).')}</p>
        ) : status?.expired ? (
          <p className="mt-4 rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs text-slate-600 dark:text-slate-400">{expiry ? t('Le dernier lien a expiré le {date} : il ne fonctionne plus. Créez-en un nouveau si besoin.', { date: expiry }) : t('Le dernier lien a expiré : il ne fonctionne plus. Créez-en un nouveau si besoin.')}</p>
        ) : (
          <p className="mt-4 rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs text-slate-600 dark:text-slate-400">{t('Aucun lien actif pour cette campagne.')}</p>
        )}

        <label className="mt-4 flex items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
          <span>{status?.enabled || createdUrl ? t('Durée de validité du prochain lien') : t('Durée de validité du lien')}</span>
          <select value={days} onChange={(e) => setDays(Number(e.target.value) as ShareDuration)} disabled={pending} className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs">
            {DURATIONS.map((d) => <option key={d} value={d}>{t('{days} jours', { days: d })}</option>)}
          </select>
        </label>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
          {status?.enabled && (
            <button type="button" onClick={onRevoke} disabled={pending} className="flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 outline-offset-2 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-rose-400 disabled:opacity-50"><ShieldOff size={13} aria-hidden />{t('Désactiver le lien')}</button>
          )}
          <div className="ml-auto flex gap-2">
            <button ref={closeRef} type="button" onClick={onClose} disabled={pending} className="min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-offset-2 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-50">{t('Fermer')}</button>
            <button type="button" onClick={() => onCreateOrRotate(days)} disabled={pending} className="min-h-10 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white outline-offset-2 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-50">
              {pending ? t('Un instant…') : status?.enabled ? t('Régénérer le lien') : t('Créer le lien')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
