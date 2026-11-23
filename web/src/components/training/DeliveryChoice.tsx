"use client";

import { Eye, Loader2, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useId } from 'react';
import type { EmailStatus } from '../../lib/course-learning';

/**
 * How each person receives their personal link. With a sending server configured: a switch (on by default) and the way to read the e-mail first. Without one: said plainly, with
 * the way to configure it — the links are then handed to the person who assigns, on the result screen. While that is being checked, a line says so rather than a form that jumps.
 */
export function DeliveryChoice({ status, sendEmail, onChange, onPreview }: { status: EmailStatus | undefined; sendEmail: boolean; onChange: (value: boolean) => void; onPreview: () => void }) {
  const id = useId();
  if (!status) return <p className="flex items-center gap-2 text-[13px] text-slate-600 dark:text-slate-400"><Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden />Vérification de l’envoi d’e-mails…</p>;
  if (!status.canSend) {
    return (
      <div className="flex items-start gap-3 rounded-xl bg-amber-50 px-4 py-3 text-[13px] leading-5 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
        <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
        <p><strong className="font-semibold">Aucun e-mail ne sera envoyé</strong> : votre organisation n’a pas de serveur d’envoi configuré. Les liens vous seront donnés pour que vous les transmettiez vous-même. <Link href="/settings/smtp" className="font-semibold underline">Configurer l’envoi d’e-mails</Link></p>
      </div>
    );
  }
  return (
    <div>
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0">
          <label htmlFor={id} className="block cursor-pointer text-sm font-medium text-slate-950 dark:text-slate-50">Envoyer à chaque personne son lien par e-mail</label>
          <p id={`${id}-d`} className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Depuis « {status.fromName} » &lt;{status.fromEmail}&gt;, l’adresse d’envoi de votre organisation. {sendEmail ? '' : 'Désactivé : vous recevrez les liens à transmettre vous-même.'}</p>
        </div>
        <button id={id} type="button" role="switch" aria-checked={sendEmail} aria-describedby={`${id}-d`} onClick={() => onChange(!sendEmail)} className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 motion-reduce:transition-none dark:focus-visible:ring-offset-slate-900 ${sendEmail ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-600'}`}>
          <span aria-hidden className={`absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-[left] motion-reduce:transition-none ${sendEmail ? 'left-[1.375rem]' : 'left-0.5'}`} />
        </button>
      </div>
      <button type="button" onClick={onPreview} className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg text-[13px] font-semibold text-violet-800 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300"><Eye size={14} aria-hidden />Voir l’e-mail que recevront les personnes</button>
    </div>
  );
}
