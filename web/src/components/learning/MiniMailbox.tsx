"use client";

import { Ban, Check, ChevronDown, Circle, File, Forward, Inbox, Paperclip, Reply, Send, ShieldAlert, Trash2, X } from 'lucide-react';
import { useId, useState, type PointerEvent, type ReactNode } from 'react';
import type { Part, ReflexGuideUi, SituationMail } from '../../lib/learning-reflexes';
import { Marked } from './ReflexMarked';

type Kind = 'sender' | 'link' | 'attachment';
type Props = {
  mail: SituationMail;
  /** The address as received, with the differing characters emphasised: shown on the sender card once the person has answered. */
  received?: Part[];
  revealed: boolean;
  guide: ReflexGuideUi;
};

const AVATARS = ['bg-indigo-600', 'bg-teal-700', 'bg-rose-700', 'bg-amber-700', 'bg-slate-600'];

/** Hover, keyboard focus or a tap (which pins it) opens a detail; Esc or a tap elsewhere closes it. */
function useReveal(onOpen: () => void) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [pin, setPin] = useState(false);
  const show = (set: (value: boolean) => void) => { set(true); onOpen(); };
  return {
    open: hover || focus || pin,
    close: () => { setHover(false); setFocus(false); setPin(false); },
    click: () => show(setPin),
    wrap: { onMouseEnter: () => show(setHover), onMouseLeave: () => setHover(false), onFocus: () => show(setFocus), onBlur: () => setFocus(false) },
  };
}

const FOLDERS = [
  { key: 'inbox', icon: Inbox, count: 3 },
  { key: 'sent', icon: Send },
  { key: 'drafts', icon: File },
  { key: 'spam', icon: Ban },
  { key: 'trash', icon: Trash2 },
] as const;

const ACTIONS = [
  { key: 'reply', icon: Reply },
  { key: 'forward', icon: Forward },
  { key: 'delete', icon: Trash2 },
  { key: 'report', icon: ShieldAlert },
] as const;

/**
 * A miniature mail client around one fictional message. What a real client hides behind a hover or a click is really there: the sender card
 * (address, where replies go), the status bar that shows where a link leads, the attachment's properties, the full headers. Nothing opens
 * or is sent — a click only says so. What the person looked at is listed underneath, never scored: it nudges the « Regarder » and « Vérifier »
 * reflexes, it does not grade them.
 */
export function MiniMailbox({ mail, received, revealed, guide }: Props) {
  const g = guide.mail;
  const ids = useId();
  const [seen, setSeen] = useState<Kind[]>([]);
  const [details, setDetails] = useState(false);
  const [notice, setNotice] = useState<'link' | 'attachment' | null>(null);
  const see = (kind: Kind) => setSeen((list) => (list.includes(kind) ? list : [...list, kind]));
  const sender = useReveal(() => see('sender'));
  const link = useReveal(() => see('link'));
  const attachment = useReveal(() => see('attachment'));
  const reveals: Record<string, { close: () => void }> = { sender, link, attachment };

  const outside = (event: PointerEvent<HTMLDivElement>) => {
    const inside = (event.target as HTMLElement).closest('[data-reveal]')?.getAttribute('data-reveal');
    for (const [name, reveal] of Object.entries(reveals)) if (name !== inside) reveal.close();
    if (!(event.target as HTMLElement).closest('[data-notice]')) setNotice(null);
  };
  const escape = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return;
    for (const reveal of Object.values(reveals)) reveal.close();
    setNotice(null);
  };

  const items: Kind[] = ['sender', ...(mail.link ? ['link' as const] : []), ...(mail.attachment ? ['attachment' as const] : [])];
  const address: ReactNode = revealed && received ? <Marked parts={received} /> : mail.fromAddress;
  const avatar = AVATARS[mail.fromName.charCodeAt(0) % AVATARS.length];
  const initial = mail.fromName.trim().charAt(0).toUpperCase();

  return (
    <div>
      <div onPointerDownCapture={outside} onKeyDown={escape} className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-md dark:border-slate-600 dark:bg-slate-900">
        <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-100 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
          <span aria-hidden className="flex gap-1.5"><i className="size-2.5 rounded-full bg-slate-300 dark:bg-slate-600" /><i className="size-2.5 rounded-full bg-slate-300 dark:bg-slate-600" /><i className="size-2.5 rounded-full bg-slate-300 dark:bg-slate-600" /></span>
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-700 dark:text-slate-300">{g.window}</span>
          <span className="shrink-0 rounded-full border border-dashed border-slate-400 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-slate-500 dark:text-slate-400">{guide.fictional}</span>
        </div>

        <div className="flex">
          {/* Icon rail: the folder names are kept as tooltips, the message gets the width. */}
          <nav aria-hidden className="hidden w-12 shrink-0 border-r border-slate-200 bg-slate-50 py-3 dark:border-slate-700 dark:bg-slate-950/40 md:block">
            <ul className="flex flex-col items-center gap-1">
              {FOLDERS.map((folder) => {
                const Icon = folder.icon;
                const active = folder.key === 'inbox';
                return (
                  <li key={folder.key} title={g.folders[folder.key]} className={`relative grid size-9 place-items-center rounded-md ${active ? 'bg-white text-slate-950 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-50 dark:ring-slate-700' : 'text-slate-600 dark:text-slate-400'}`}>
                    <Icon size={16} />
                    {'count' in folder && <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-(--lx-accent) px-1 text-[10px] font-semibold leading-4 text-white">{folder.count}</span>}
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="relative min-w-0 flex-1">
            <div aria-hidden className="flex select-none items-center gap-1 border-b border-slate-200 px-3 py-1.5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-400">
              {ACTIONS.map((action) => {
                const Icon = action.icon;
                return <span key={action.key} className="flex items-center gap-1.5 rounded-md px-2 py-1"><Icon size={14} /><span className="hidden sm:inline">{g.actions[action.key]}</span></span>;
              })}
            </div>

            <div className="px-4 pb-16 pt-4 sm:px-6">
              <h4 className="text-lg font-semibold leading-6 text-slate-950 dark:text-slate-50">{mail.subject}</h4>

              <div className="mt-4 flex items-start gap-3">
                <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-full text-base font-semibold text-white ${avatar}`}>{initial}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <div data-reveal="sender" {...sender.wrap} className="relative">
                      <button type="button" onClick={sender.click} aria-expanded={sender.open} aria-controls={`${ids}-sender`} className="-mx-1 rounded px-1 text-[15px] font-semibold text-slate-950 outline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-(--lx-accent) dark:text-slate-50">
                        {mail.fromName}
                      </button>
                      {sender.open && (
                        <div id={`${ids}-sender`} role="group" aria-label={g.senderCard} className="lx-rise absolute left-0 top-full z-20 mt-1 w-[min(20rem,calc(100vw-4rem))] rounded-xl border border-slate-300 bg-white p-4 shadow-xl dark:border-slate-600 dark:bg-slate-800">
                          <div className="flex items-center gap-3">
                            <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold text-white ${avatar}`}>{initial}</span>
                            <p className="text-sm font-semibold text-slate-950 dark:text-slate-50">{mail.fromName}</p>
                          </div>
                          <dl className="mt-3 space-y-2 text-[13px] leading-5">
                            <div><dt className="text-xs text-slate-600 dark:text-slate-400">{g.address}</dt><dd className="break-all font-mono text-slate-950 dark:text-slate-50">{address}</dd></div>
                            {mail.replyTo && <div><dt className="text-xs text-slate-600 dark:text-slate-400">{g.replyTo}</dt><dd className="break-all font-mono text-slate-950 dark:text-slate-50">{mail.replyTo}</dd></div>}
                          </dl>
                        </div>
                      )}
                    </div>
                    <time className="text-xs text-slate-600 dark:text-slate-400">{mail.date}</time>
                  </div>
                  <button type="button" onClick={() => { setDetails((value) => !value); see('sender'); }} aria-expanded={details} className="mt-0.5 inline-flex items-center gap-1 rounded text-[13px] text-slate-600 outline-offset-2 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-(--lx-accent) dark:text-slate-400 dark:hover:text-slate-50">
                    {g.toMe}<ChevronDown size={14} aria-hidden className={`transition-transform motion-reduce:transition-none ${details ? 'rotate-180' : ''}`} />
                    <span className="sr-only">{details ? g.hideDetails : g.details}</span>
                  </button>
                </div>
              </div>

              {details && (
                <dl className="lx-rise mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-lg bg-slate-100 p-3 text-[13px] leading-5 dark:bg-slate-800">
                  <dt className="text-slate-600 dark:text-slate-400">{g.from}</dt><dd className="break-all text-slate-950 dark:text-slate-50">{mail.fromName} &lt;{address}&gt;</dd>
                  {mail.replyTo && <><dt className="text-slate-600 dark:text-slate-400">{g.replyTo}</dt><dd className="break-all text-slate-950 dark:text-slate-50">{mail.replyTo}</dd></>}
                  <dt className="text-slate-600 dark:text-slate-400">{g.to}</dt><dd className="text-slate-950 dark:text-slate-50">{g.me}</dd>
                  <dt className="text-slate-600 dark:text-slate-400">{g.date}</dt><dd className="text-slate-950 dark:text-slate-50">{mail.date}</dd>
                </dl>
              )}

              <div className="mt-5 space-y-3 text-[15px] leading-6 text-slate-800 dark:text-slate-200">
                {mail.lines.map((line) => <p key={line}>{line}</p>)}

                {mail.link && (
                  <div data-reveal="link" {...link.wrap} className="pt-1">
                    <a
                      href="#"
                      aria-describedby={`${ids}-dest`}
                      onClick={(event) => { event.preventDefault(); link.click(); setNotice('link'); }}
                      className={mail.link.as === 'button'
                        ? 'inline-block rounded-md bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white outline-offset-2 hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-blue-700'
                        : 'text-blue-700 underline outline-offset-2 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-blue-700 dark:text-blue-400'}
                    >
                      {mail.link.text}
                    </a>
                    <span id={`${ids}-dest`} className="sr-only">{g.destination} : {mail.link.href}</span>
                  </div>
                )}

                {mail.attachment && (
                  <div data-reveal="attachment" {...attachment.wrap} className="relative w-fit pt-1">
                    <button
                      type="button"
                      aria-expanded={attachment.open}
                      aria-controls={`${ids}-att`}
                      onClick={() => { attachment.click(); setNotice('attachment'); }}
                      className="flex items-center gap-2.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-left outline-offset-2 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-(--lx-accent) dark:border-slate-600 dark:bg-slate-800 dark:hover:bg-slate-700"
                    >
                      <Paperclip size={16} aria-hidden className="shrink-0 text-slate-600 dark:text-slate-300" />
                      <span className="min-w-0"><span className="block break-all text-sm font-medium text-slate-950 dark:text-slate-50">{mail.attachment.name}</span><span className="block text-xs text-slate-600 dark:text-slate-400">{mail.attachment.size}</span></span>
                    </button>
                    {attachment.open && (
                      <div id={`${ids}-att`} role="group" aria-label={g.attachmentProps} className="lx-rise absolute bottom-full left-0 z-20 mb-1 w-[min(18rem,calc(100vw-4rem))] rounded-xl border border-slate-300 bg-white p-4 shadow-xl dark:border-slate-600 dark:bg-slate-800">
                        <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">{g.attachmentProps}</p>
                        <dl className="mt-2 space-y-1.5 text-[13px] leading-5">
                          <div><dt className="text-xs text-slate-600 dark:text-slate-400">{g.name}</dt><dd className="break-all font-mono text-slate-950 dark:text-slate-50">{mail.attachment.name}</dd></div>
                          <div><dt className="text-xs text-slate-600 dark:text-slate-400">{g.kind}</dt><dd className="font-semibold text-slate-950 dark:text-slate-50">{mail.attachment.kind}</dd></div>
                          <div><dt className="text-xs text-slate-600 dark:text-slate-400">{g.size}</dt><dd className="text-slate-950 dark:text-slate-50">{mail.attachment.size}</dd></div>
                        </dl>
                      </div>
                    )}
                  </div>
                )}

                {mail.signature && <p className="pt-2 text-slate-700 dark:text-slate-300">{mail.signature.map((line) => <span key={line} className="block">{line}</span>)}</p>}
              </div>
            </div>

            {/* The browser-style status bar: where the link under the pointer really goes. Its text is also the link's accessible description. */}
            {mail.link && link.open && (
              <div aria-hidden className="pointer-events-none absolute bottom-0 left-0 max-w-full break-all rounded-tr-md border-r border-t border-slate-300 bg-slate-100 px-3 py-1 font-mono text-xs text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100">
                {mail.link.href}
              </div>
            )}

            {notice && (
              <div data-notice role="status" className="lx-rise absolute inset-x-3 bottom-9 flex items-start gap-3 rounded-lg bg-slate-900 p-3 text-[13px] leading-5 text-white shadow-lg dark:bg-slate-100 dark:text-slate-900 sm:left-auto sm:max-w-xs">
                <p className="min-w-0 flex-1">{notice === 'link' ? g.linkNotice : g.attachmentNotice}</p>
                <button type="button" onClick={() => setNotice(null)} aria-label="OK" className="-m-1 rounded p-1 outline-offset-2 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white dark:hover:bg-slate-900/10"><X size={14} aria-hidden /></button>
              </div>
            )}
          </div>
        </div>
      </div>

      <p className="mt-3 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{g.hint}</p>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        {items.map((kind) => {
          const done = seen.includes(kind);
          const Icon = done ? Check : Circle;
          return (
            <li key={kind} className={`flex items-center gap-1.5 text-[13px] ${done ? 'font-semibold text-emerald-800 dark:text-emerald-300' : 'text-slate-600 dark:text-slate-400'}`}>
              <Icon size={14} aria-hidden />{g.items[kind]}{done && <span className="sr-only"> — {g.seen}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
