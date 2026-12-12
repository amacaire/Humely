'use client';

import { Archive, ArrowLeft, Inbox, Search, Send, Star, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

// What a collaborator sees: their own mailbox (an illustration — Humely does not draw anyone's mailbox; the message lands in theirs), with the
// simulated e-mail exactly as the replay builds it (learning/replay-html.ts: compiled, personalised, links without destination), then the page
// shown after the click as the product serves it (forms inert). Both are shown in frames without scripts; the demonstration only listens to them:
// a click on a link of the e-mail opens the page, a « login » on the page goes on to the lesson. Nothing typed there is read.

export type InboxMessage = { senderName: string; senderEmail: string; subject: string; preheader: string; html: string; receivedAt: Date };

const OTHERS = [
  { from: 'Service Comptabilité', subject: 'Clôture mensuelle : rappel des pièces à déposer', preview: 'Bonjour à tous, merci de déposer vos notes de frais avant vendredi…', time: '09:12' },
  { from: 'Julien (Commercial)', subject: 'Compte rendu du rendez-vous client', preview: 'Comme convenu, voici les points abordés ce matin…', time: 'Hier' },
  { from: 'Intranet', subject: 'Fermeture du parking le 3 décembre', preview: 'Des travaux de marquage auront lieu…', time: 'Lun.' },
];

/** A script-less frame whose height follows its document, and which tells its parent about clicks on links and form submissions. */
function LiveFrame({ html, title, onLink, onSubmit, minHeight = 320 }: { html: string; title: string; onLink?: () => void; onSubmit?: () => void; minHeight?: number }) {
  const [height, setHeight] = useState(minHeight);
  const own = useRef<HTMLIFrameElement | null>(null);
  const handlers = useRef({ onLink, onSubmit });
  useEffect(() => { handlers.current = { onLink, onSubmit }; });

  const wire = useCallback(() => {
    const doc = own.current?.contentDocument;
    if (!doc) return;
    setHeight(Math.max(minHeight, doc.documentElement.scrollHeight));
    // Every link: never followed. A real link of the e-mail opens the page after the click; the page's own links (help, terms) do nothing.
    // A simulated login: the sandbox already refuses any submission (no allow-forms, and the CSP says form-action 'none'); the press of the
    // button, or Entrée in a field, is taken before it is attempted, and the visitor goes on. What was typed is never read.
    const submitButton = 'button[type="submit"], input[type="submit"], form button:not([type])';
    doc.addEventListener('click', (event) => {
      const target = event.target as Element | null;
      if (target?.closest?.(submitButton)) { event.preventDefault(); handlers.current.onSubmit?.(); return; }
      if (!target?.closest?.('a')) return;
      event.preventDefault();
      handlers.current.onLink?.();
    }, true);
    doc.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || !(event.target as Element | null)?.closest?.('form')) return;
      event.preventDefault();
      handlers.current.onSubmit?.();
    }, true);
  }, [minHeight]);

  return (
    <iframe
      ref={own}
      title={title}
      srcDoc={html}
      sandbox="allow-same-origin"
      onLoad={wire}
      className="block w-full border-0 bg-white"
      style={{ height }}
    />
  );
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
const time = (d: Date) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export function InboxScreen({ message, recipient, stage, landingHtml, onOpenLink, onSubmit, onBack }: {
  message: InboxMessage;
  recipient: string;
  stage: 'inbox' | 'landing';
  landingHtml: string;
  onOpenLink: () => void;
  onSubmit: () => void;
  onBack: () => void;
}) {
  const [listOpen, setListOpen] = useState(false);

  if (stage === 'landing') {
    return (
      <div className="flex min-h-screen flex-col bg-slate-100">
        <div className="flex h-12 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-3 sm:px-4">
          <button type="button" onClick={onBack} aria-label="Revenir au message" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400"><ArrowLeft size={17} aria-hidden /></button>
          <p className="min-w-0 truncate text-sm text-slate-600"><span className="font-semibold text-slate-900">Page affichée après le clic</span> <span className="max-sm:hidden">· celle du scénario, servie par Humely</span></p>
        </div>
        <LiveFrame html={landingHtml} title="Page de simulation" onSubmit={onSubmit} minHeight={640} />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#eef1f6] text-slate-900">
      {/* Folders (from md up). */}
      <aside className="hidden w-52 shrink-0 flex-col gap-1 border-r border-slate-200 bg-[#f6f7fb] p-3 md:flex">
        <p className="px-2 pb-3 pt-1 text-sm font-semibold text-slate-800">Messagerie</p>
        {[[Inbox, 'Boîte de réception', '1'], [Star, 'Favoris', ''], [Send, 'Envoyés', ''], [Archive, 'Archives', ''], [Trash2, 'Corbeille', '']].map(([Icon, label, count], i) => {
          const I = Icon as typeof Inbox;
          return <div key={label as string} className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm ${i === 0 ? 'bg-white font-semibold text-slate-900 shadow-sm' : 'text-slate-600'}`}><I size={15} aria-hidden className="text-slate-400" /><span className="flex-1">{label as string}</span>{count && <span className="text-xs font-semibold text-sky-700">{count as string}</span>}</div>;
        })}
        <p className="mt-auto px-2 text-[11px] leading-4 text-slate-400">Illustration : la messagerie habituelle de vos collaborateurs.</p>
      </aside>

      {/* Message list (from lg up; on smaller screens behind a toggle). */}
      <section aria-label="Messages" className={`${listOpen ? 'flex' : 'hidden'} w-full shrink-0 flex-col border-r border-slate-200 bg-white lg:flex lg:w-80`}>
        <div className="flex h-12 items-center gap-2 border-b border-slate-100 px-3"><Search size={15} aria-hidden className="text-slate-400" /><span className="text-sm text-slate-400">Rechercher</span></div>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          <li>
            <button type="button" onClick={() => setListOpen(false)} className="block w-full border-l-[3px] border-sky-600 bg-sky-50/70 px-3.5 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400">
              <span className="flex items-baseline justify-between gap-2"><span className="truncate text-sm font-bold text-slate-900">{message.senderName}</span><span className="shrink-0 text-xs font-semibold text-sky-700">{time(message.receivedAt)}</span></span>
              <span className="mt-0.5 block truncate text-[13px] font-semibold text-slate-800">{message.subject}</span>
              <span className="mt-0.5 block truncate text-[13px] text-slate-500">{message.preheader}</span>
            </button>
          </li>
          {OTHERS.map((m) => (
            <li key={m.subject} className="border-l-[3px] border-transparent px-3.5 py-3">
              <span className="flex items-baseline justify-between gap-2"><span className="truncate text-sm font-medium text-slate-700">{m.from}</span><span className="shrink-0 text-xs text-slate-400">{m.time}</span></span>
              <span className="mt-0.5 block truncate text-[13px] text-slate-700">{m.subject}</span>
              <span className="mt-0.5 block truncate text-[13px] text-slate-400">{m.preview}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Reading pane. */}
      <main className={`${listOpen ? 'hidden lg:flex' : 'flex'} min-w-0 flex-1 flex-col`}>
        <div className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
          <button type="button" onClick={() => setListOpen(true)} className="mb-3 inline-flex min-h-8 items-center gap-1.5 rounded-lg px-1.5 text-sm font-medium text-slate-500 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 lg:hidden"><ArrowLeft size={15} aria-hidden />Boîte de réception</button>
          <h1 className="text-lg font-semibold leading-snug tracking-tight text-slate-950 sm:text-xl">{message.subject}</h1>
          <div className="mt-3 flex items-start gap-3">
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-200 text-sm font-bold text-slate-600">{initials(message.senderName)}</span>
            <div className="min-w-0 flex-1 text-sm">
              <p className="truncate"><span className="font-semibold text-slate-900">{message.senderName}</span> <span className="text-slate-500">&lt;{message.senderEmail}&gt;</span></p>
              <p className="truncate text-slate-500">À : {recipient}</p>
            </div>
            <span className="hidden shrink-0 text-xs text-slate-400 sm:block">{time(message.receivedAt)}</span>
          </div>
        </div>
        <div className="flex-1 bg-white">
          <LiveFrame html={message.html} title={`E-mail : ${message.subject}`} onLink={onOpenLink} minHeight={420} />
        </div>
      </main>
    </div>
  );
}
