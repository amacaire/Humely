"use client";

import { Archive, Bell, ChevronDown, Forward, Menu, Reply, Target, Trash2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { HumelyLogo } from '../brand/HumelyLogo';
import { avatarColour, initialsOf, type FolderId } from '../../lib/inbox-mail';
import { emptyFolderText, FolderNav, folderLabel } from './InboxMailParts';
import { BriefingDialog, briefingBlurClass, useMailBriefing, type BriefingContent } from './MailBriefing';

const NOTICE_MS = 4500;

export type MailListRow = { name: string; subject: string; preview: string };

/**
 * The Humely Mail window around ONE message: the same top bar, folders and reading surface as the inbox investigation
 * (InboxInvestigationView), for the steps where there is a single message to examine (EMAIL_HOTSPOT). `immersive` gives it the
 * whole window (PlayerShell's `immersive` mode); otherwise it is an ordinary bounded window, with the folders as a static rail.
 * Nothing in the chrome depends on the exercise's answer: folders, counters and the list row are plain, and every action that
 * would send something says honestly that it is disabled.
 */
export function MailWindow({ immersive, mission, found, total, extra, listRow, briefing, children }: {
  immersive: boolean;
  mission: { title: string; text: string };
  /** Indicators found so far / in total, shown as a pill in the top bar. Omitted when the exercise has none to count. */
  found?: number;
  total?: number;
  /** An action at the right end of the toolbar (e.g. "J'ai terminé : voir les indices manqués"). */
  extra?: ReactNode;
  listRow?: MailListRow;
  /** The rules shown in a dialog over the blurred, inert mailbox before the exercise starts (full-window presentation only). */
  briefing?: BriefingContent;
  children: ReactNode;
}) {
  const [folder, setFolder] = useState<FolderId>('inbox');
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState<'mission' | 'avatar' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const gate = useMailBriefing(briefing, immersive);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!menu && !drawer) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setMenu(null); setDrawer(false); } };
    const onPointer = (event: PointerEvent) => { if (menu && !(event.target as Element | null)?.closest('[data-mail-menu], [aria-haspopup="dialog"]')) setMenu(null); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onPointer); };
  }, [menu, drawer]);

  const counts = { inbox: 1, important: 0, sent: 0, drafts: 0, archive: 0, trash: 0 } as Record<FolderId, number>;
  const compose = () => { setDrawer(false); setNotice('Nouveau message est désactivé : Humely Mail est un exercice, aucun message n’est envoyé.'); };
  const disabledAction = (label: string) => () => setNotice(`${label} est désactivé : Humely Mail est un exercice, aucun message n’est envoyé.`);
  const openFolder = (id: FolderId) => { setFolder(id); setDrawer(false); };
  const hasCount = total !== undefined && total > 0;
  const shell = immersive ? 'h-full w-full' : 'overflow-hidden rounded-3xl shadow-[0_1px_2px_rgba(15,23,42,0.05),0_24px_60px_-20px_rgba(91,33,182,0.3)] ring-1 ring-slate-200/80 dark:ring-slate-700';
  const barButton = 'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white/90 outline-none transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/80 motion-reduce:transition-none';

  return (
    <div className={`relative flex min-h-0 flex-col bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100 ${shell}`}>
      <div className={`flex min-h-0 flex-1 flex-col ${briefingBlurClass(gate.blocked)}`} inert={gate.blocked}>
      <header className="relative z-20 flex h-14 shrink-0 items-center gap-2 bg-gradient-to-r from-violet-900 via-indigo-800 to-violet-800 px-2.5 text-white shadow-[0_1px_0_rgba(255,255,255,0.08)_inset,0_6px_20px_-12px_rgba(49,46,129,0.9)] sm:gap-3 sm:px-4">
        {immersive && <button type="button" onClick={() => setDrawer(true)} aria-label="Ouvrir les dossiers" className={`${barButton} md:hidden`}><Menu size={20} aria-hidden /></button>}
        <div className="flex shrink-0 items-center gap-3 pl-1.5 sm:pl-0">
          <HumelyLogo variant="white" height={26} priority />
          <span aria-hidden className="hidden h-5 w-px bg-white/30 sm:block" />
          <span className="hidden text-[15px] font-semibold tracking-tight sm:block">Mail</span>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {hasCount && (
            <span className="mr-1 inline-flex items-center gap-2 rounded-full bg-white/15 py-1.5 pl-2.5 pr-3 text-xs font-semibold ring-1 ring-white/20" title="Indices trouvés" aria-live="polite">
              <span aria-hidden className="relative hidden h-1.5 w-14 overflow-hidden rounded-full bg-white/25 sm:block"><span className="absolute inset-y-0 left-0 rounded-full bg-emerald-300 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${((found ?? 0) / total) * 100}%` }} /></span>
              {found ?? 0}/{total}<span className="hidden sm:inline"> indice{total > 1 ? 's' : ''}</span><span className="sr-only"> indice{total > 1 ? 's' : ''} trouvé{(found ?? 0) > 1 ? 's' : ''}</span>
            </span>
          )}
          <button type="button" onClick={() => setMenu((m) => (m === 'mission' ? null : 'mission'))} aria-label="Votre mission" aria-haspopup="dialog" aria-expanded={menu === 'mission'} className={barButton}><Target size={19} aria-hidden /></button>
          <span aria-hidden className={`${barButton} hidden sm:flex`}><Bell size={19} /></span>
          <button type="button" onClick={() => setMenu((m) => (m === 'avatar' ? null : 'avatar'))} aria-label="Menu du compte" aria-haspopup="dialog" aria-expanded={menu === 'avatar'} className="ml-1 flex h-9 items-center gap-1 rounded-full bg-white/15 pl-1 pr-2 outline-none ring-1 ring-white/20 transition-colors hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white motion-reduce:transition-none">
            <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-rose-400 text-xs font-bold text-slate-900">V</span>
            <ChevronDown size={14} aria-hidden className={`text-white/80 transition-transform motion-reduce:transition-none ${menu === 'avatar' ? 'rotate-180' : ''}`} />
          </button>
        </div>
        {menu && (
          <div data-mail-menu role="dialog" aria-label={menu === 'mission' ? 'Votre mission' : 'Compte'} className="lx-rise absolute right-2.5 top-[calc(100%+8px)] z-30 w-[min(22rem,calc(100vw-1.25rem))] rounded-2xl border border-slate-200 bg-white p-4 text-slate-800 shadow-2xl shadow-slate-900/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:right-4">
            {menu === 'mission' ? (
              <>
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-violet-700 dark:text-violet-300"><Target size={14} aria-hidden />{mission.title}</p>
                <p className="mt-2 text-sm leading-6">{mission.text}</p>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-rose-400 text-base font-bold text-slate-900">V</span>
                  <div className="min-w-0"><p className="truncate text-sm font-semibold">Vous</p><p className="truncate text-xs text-slate-500 dark:text-slate-400">Boîte de réception d’entraînement</p></div>
                </div>
                <p className="mt-3 rounded-xl bg-violet-50 px-3 py-2.5 text-xs leading-5 text-violet-900 dark:bg-violet-500/15 dark:text-violet-100">Humely Mail est un exercice : aucun message n’est réellement envoyé, et rien de ce que vous faites ici n’est visible de vos collègues.</p>
              </>
            )}
          </div>
        )}
      </header>

      <div className={`grid min-h-0 flex-1 grid-cols-1 ${immersive ? 'md:grid-cols-[64px_minmax(0,1fr)] lg:grid-cols-[260px_minmax(0,1fr)]' : 'md:grid-cols-[64px_minmax(0,1fr)]'} ${immersive && listRow ? 'xl:grid-cols-[260px_340px_minmax(0,1fr)]' : ''}`}>
        <div className="hidden min-h-0 border-r border-slate-200 dark:border-slate-800 md:block" {...(immersive ? {} : { 'aria-hidden': true, inert: true })}>
          <FolderNav folder={folder} counts={counts} unread={0} onSelect={openFolder} onCompose={compose} expanded={false} collapsed={!immersive} />
        </div>

        {immersive && listRow && folder === 'inbox' && (
          <section aria-label="Boîte de réception" className="hidden min-h-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 xl:flex">
            <div className="shrink-0 border-b border-slate-100 px-4 pb-3 pt-3.5 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2"><h2 className="text-[17px] font-bold tracking-tight text-slate-950 dark:text-white">Boîte de réception</h2><span className="text-xs font-medium text-slate-500 dark:text-slate-400">1 message</span></div>
            </div>
            <ul aria-label="Messages">
              <li className="relative flex items-start gap-3 border-b border-slate-100 bg-violet-50 py-3 pl-4 pr-4 dark:border-slate-800 dark:bg-violet-500/15">
                <span aria-hidden className="absolute inset-y-0 left-0 w-1 rounded-r-full bg-gradient-to-b from-violet-500 to-indigo-500" />
                <span aria-hidden style={{ background: avatarColour(listRow.name).bg, color: '#fff' }} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold shadow-sm">{initialsOf(listRow.name.replace(/<.*$/, ''))}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium text-slate-800 dark:text-slate-200">{listRow.name}</span><span className="mt-0.5 block truncate text-[13px] text-slate-600 dark:text-slate-400">{listRow.subject}</span><span className="mt-0.5 block truncate text-[12.5px] text-slate-500 dark:text-slate-400">{listRow.preview}</span></span>
              </li>
            </ul>
          </section>
        )}

        <section aria-label="Lecture du message" className="flex min-h-0 min-w-0 flex-col">
          {immersive && (
            <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900 sm:px-4">
              {[{ icon: Reply, label: 'Répondre' }, { icon: Forward, label: 'Transférer' }, { icon: Archive, label: 'Archiver' }, { icon: Trash2, label: 'Supprimer' }].map((a) => (
                <button key={a.label} type="button" onClick={disabledAction(a.label)} title={a.label} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-slate-700 outline-none transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800 motion-reduce:transition-none"><a.icon size={16} aria-hidden /><span className="hidden xl:inline">{a.label}</span><span className="sr-only xl:hidden">{a.label}</span></button>
              ))}
              <span className="flex-1" />
              {extra}
            </div>
          )}
          <div className={immersive ? 'min-h-0 flex-1 overflow-y-auto bg-slate-50/70 dark:bg-slate-950/40' : 'bg-slate-50/70 dark:bg-slate-950/40'}>
            {folder === 'inbox' || !immersive ? children : (
              <div className="flex h-full flex-col items-center justify-center gap-2 px-6 py-16 text-center">
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{folderLabel(folder)}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{emptyFolderText(folder)}</p>
                <button type="button" onClick={() => setFolder('inbox')} className="mt-1 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">Retour à la boîte de réception</button>
              </div>
            )}
          </div>
        </section>
      </div>
      </div>

      {drawer && (
        <div className="absolute inset-0 z-40 md:hidden">
          <button type="button" aria-label="Fermer les dossiers" tabIndex={-1} onClick={() => setDrawer(false)} className="lx-rise absolute inset-0 bg-slate-950/45" />
          <div role="dialog" aria-label="Dossiers" aria-modal="true" className="absolute inset-y-0 left-0 w-72 max-w-[85%] bg-slate-50 shadow-2xl dark:bg-slate-900">
            <FolderNav folder={folder} counts={counts} unread={0} onSelect={openFolder} onCompose={compose} expanded />
          </div>
        </div>
      )}

      {briefing && gate.showModal && <BriefingDialog content={briefing} leaving={!gate.blocked} onAcknowledge={gate.acknowledge} />}

      {notice && <p role="status" className="lx-rise pointer-events-none absolute bottom-4 left-1/2 z-30 w-[min(30rem,calc(100%-1.5rem))] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-3 text-center text-[13px] font-medium leading-5 text-white shadow-2xl dark:bg-slate-100 dark:text-slate-900">{notice}</p>}
    </div>
  );
}

