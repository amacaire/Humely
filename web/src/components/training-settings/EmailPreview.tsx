'use client';

import { AlertTriangle, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useT } from '../../lib/i18n';
import { senderInitials } from '../simulations/InboxPreview';

/** The narrowest width the e-mail is laid out at, like a mail client's reading pane. Below it the same e-mail is shown smaller, never a different one. */
const MAIL_WIDTH = 640;
const MAIL_HEIGHT = 820;

/**
 * What a collaborator receives, as it reaches them: a message header (who sends it, to whom, the subject) above Humely's real e-mail — the HTML is the server's own rendering of the
 * current settings, shown as it is. The values filled in for the variables are the example ones, and the frame says so. While the next version is being fetched the previous one stays.
 */
export function EmailPreview({ senderName, senderEmail, senderPlaceholder, subject, html, loading, updating, failed, recipient }: {
  senderName: string | null;
  senderEmail: string | null;
  /** What to show when the sender cannot be known (no name, no address anywhere). */
  senderPlaceholder: string;
  subject: string | null;
  html: string | null;
  loading: boolean;
  updating: boolean;
  failed: boolean;
  recipient: string;
}) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(MAIL_WIDTH);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setWidth(el.clientWidth || MAIL_WIDTH);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // Wide enough: the e-mail is laid out at the full width (its own background fills the pane); narrower than a reading pane: laid out at 640 and shrunk.
  const layoutWidth = Math.max(MAIL_WIDTH, width);
  const scale = width / layoutWidth;
  const shownName = senderName?.trim() || '';

  return (
    <figure aria-label={t('Aperçu de l’e-mail reçu par un collaborateur')} className="min-w-0">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="space-y-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3.5 dark:border-slate-700 dark:bg-slate-950/40">
          <p className="break-words text-[15px] font-semibold leading-6 text-slate-950 dark:text-slate-100">{subject ?? (loading ? '…' : t('Objet indisponible'))}</p>
          <div className="flex items-start gap-3">
            <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-800 dark:bg-violet-500/20 dark:text-violet-200">{senderInitials(shownName || senderEmail || '')}</span>
            <div className="min-w-0 text-[13px] leading-5">
              <p className="truncate font-semibold text-slate-900 dark:text-slate-100">{shownName || senderPlaceholder}{senderEmail && <span className="ml-1.5 font-normal text-slate-600 dark:text-slate-400">&lt;{senderEmail}&gt;</span>}</p>
              <p className="truncate text-slate-600 dark:text-slate-400">{t('À : {name}', { name: recipient })}</p>
            </div>
            <span aria-live="polite" className="ml-auto flex shrink-0 items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              {updating && <><Loader2 size={13} aria-hidden className="animate-spin motion-reduce:animate-none" />{t('Mise à jour…')}</>}
            </span>
          </div>
        </div>

        <div ref={box} className="relative bg-slate-100 dark:bg-slate-950">
          {failed ? (
            <p role="alert" className="flex items-start gap-2 px-4 py-6 text-sm leading-6 text-rose-800 dark:text-rose-300"><AlertTriangle size={16} aria-hidden className="mt-1 shrink-0" />{t('L’aperçu n’a pas pu être généré. Vos modifications sont conservées : réessayez en les modifiant à nouveau.')}</p>
          ) : html === null ? (
            <div role="status" className="h-80 animate-pulse bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">{t('Préparation de l’aperçu…')}</span></div>
          ) : (
            <div style={{ height: MAIL_HEIGHT * scale }} className="overflow-hidden">
              <iframe
                title={t('Contenu de l’e-mail')}
                srcDoc={html}
                sandbox=""
                tabIndex={-1}
                style={{ width: layoutWidth, height: MAIL_HEIGHT, transform: `scale(${scale})`, transformOrigin: 'top left' }}
                className="block border-0 bg-white"
              />
            </div>
          )}
        </div>
      </div>
      <figcaption className="mt-2.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Exemple : les variables sont remplacées par des valeurs fictives (prénom, nom de la formation). La mise en page est celle de Humely.')}</figcaption>
    </figure>
  );
}
