"use client";

import {
  Archive, ArchiveRestore, ArrowLeft, Bell, CheckCircle2, ChevronDown, FileSpreadsheet, FileText, Forward, Image as ImageIcon, Inbox as InboxIcon,
  Link2, Mail, Menu, Paperclip, PenSquare, Reply, Search, Send, Shield, ShieldAlert, ShieldQuestion, Star, Target, Trash2, Undo2, X, XCircle,
} from 'lucide-react';
import { useEffect, useState, type ElementType, type RefObject } from 'react';
import { HumelyLogo } from '../brand/HumelyLogo';
import type { InboxAttachment, InboxAttachmentKind, InboxEmail, InboxLink } from '../../lib/course-content';
import { avatarColour, initialsOf, splitBody, type FolderId, type Placement } from '../../lib/inbox-mail';

/* The pieces of Humely Mail (InboxInvestigationView composes them). Everything the learner sees here is blind to the answer:
   colours come from the sender's address, "unread" and "starred" from the learner's own actions, and nothing reads
   `isFraudulent` or `explanation` except the result banner shown AFTER a flag. */

/* ─── Folders ───────────────────────────────────────────────────────────────────────────────────────────────────────── */

export const FOLDERS: Array<{ id: FolderId; label: string; icon: ElementType; tint: string }> = [
  { id: 'inbox', label: 'Boîte de réception', icon: InboxIcon, tint: 'text-violet-600 dark:text-violet-300' },
  { id: 'important', label: 'Messages importants', icon: Star, tint: 'text-amber-500 dark:text-amber-300' },
  { id: 'sent', label: 'Messages envoyés', icon: Send, tint: 'text-sky-600 dark:text-sky-300' },
  { id: 'drafts', label: 'Brouillons', icon: FileText, tint: 'text-orange-500 dark:text-orange-300' },
  { id: 'archive', label: 'Archives', icon: Archive, tint: 'text-emerald-600 dark:text-emerald-300' },
  { id: 'trash', label: 'Corbeille', icon: Trash2, tint: 'text-rose-500 dark:text-rose-300' },
];
export const folderLabel = (id: FolderId) => FOLDERS.find((f) => f.id === id)!.label;

const EMPTY_FOLDER: Record<FolderId, string> = {
  inbox: 'Votre boîte de réception est vide.',
  important: 'Marquez un message avec l’étoile pour le retrouver ici.',
  sent: 'Aucun message envoyé.',
  drafts: 'Aucun brouillon.',
  archive: 'Aucun message archivé.',
  trash: 'La corbeille est vide.',
};
export const emptyFolderText = (id: FolderId) => EMPTY_FOLDER[id];

export function FolderNav({ folder, counts, unread, onSelect, onCompose, expanded, collapsed = false }: {
  folder: FolderId;
  counts: Record<FolderId, number>;
  unread: number;
  onSelect: (id: FolderId) => void;
  onCompose: () => void;
  /** Labels shown (the wide sidebar and the phone drawer); otherwise an icon rail. */
  expanded: boolean;
  /** Icon rail whatever the width (a window that is itself narrow, like the one inside the course card). */
  collapsed?: boolean;
}) {
  const label = expanded ? '' : collapsed ? 'hidden' : 'hidden lg:inline';
  return (
    <nav aria-label="Dossiers" className={`flex h-full flex-col gap-1 overflow-y-auto bg-slate-50 px-2.5 py-4 dark:bg-slate-900/60 ${collapsed ? '' : 'lg:px-3'}`}>
      <button type="button" onClick={onCompose} title="Nouveau message" className={`mb-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 px-3 text-sm font-semibold text-white shadow-md shadow-violet-700/25 outline-none transition-[filter,transform] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 active:scale-[0.98] motion-reduce:transition-none ${expanded ? '' : collapsed ? '' : 'lg:justify-start lg:px-4'}`}>
        <PenSquare size={17} aria-hidden /><span className={label}>Nouveau message</span>
      </button>
      {FOLDERS.map((f) => {
        const active = f.id === folder;
        const badge = f.id === 'inbox' ? unread : 0;
        return (
          <button
            key={f.id}
            type="button"
            onClick={() => onSelect(f.id)}
            aria-current={active ? 'page' : undefined}
            title={f.label}
            className={`group relative flex min-h-10 items-center gap-3 rounded-lg px-3 text-left text-[13.5px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${expanded ? '' : collapsed ? 'justify-center' : 'justify-center lg:justify-start'} ${active ? 'bg-violet-100/80 font-semibold text-violet-950 dark:bg-violet-500/20 dark:text-violet-100' : 'font-medium text-slate-700 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800'}`}
          >
            {active && <span aria-hidden className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-gradient-to-b from-violet-500 to-indigo-500" />}
            <span className="relative shrink-0">
              <f.icon size={18} aria-hidden className={`${f.tint} ${f.id === 'important' && active ? 'fill-current' : ''}`} />
              {badge > 0 && <span aria-hidden className={`absolute -right-1.5 -top-1.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-slate-50 dark:ring-slate-900 ${expanded ? 'hidden' : collapsed ? '' : 'lg:hidden'}`} />}
            </span>
            <span className={`min-w-0 flex-1 truncate ${label}`}>{f.label}</span>
            {badge > 0 && <span className={`shrink-0 rounded-full bg-violet-600 px-2 py-0.5 text-[11px] font-bold tabular-nums text-white ${label}`}>{badge}<span className="sr-only"> non lu{badge > 1 ? 's' : ''}</span></span>}
            {badge === 0 && counts[f.id] > 0 && f.id !== 'inbox' && <span className={`shrink-0 text-[11px] font-semibold tabular-nums text-slate-400 dark:text-slate-500 ${label}`}>{counts[f.id]}</span>}
          </button>
        );
      })}
    </nav>
  );
}

/* ─── Top bar ───────────────────────────────────────────────────────────────────────────────────────────────────────── */

export type MenuId = 'mission' | 'bell' | 'avatar';

function BarButton({ label, onClick, expanded, children, badge }: { label: string; onClick: () => void; expanded?: boolean; children: React.ReactNode; badge?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} aria-haspopup="dialog" aria-expanded={expanded} className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white/90 outline-none transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/80 motion-reduce:transition-none">
      {children}
      {badge && <span aria-hidden className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-rose-400 ring-2 ring-indigo-800" />}
    </button>
  );
}

export function TopBar({ query, onQuery, onMenu, menu, onToggleMenu, readCount, total, unread, mission, searchRef }: {
  query: string; onQuery: (value: string) => void; onMenu: () => void;
  menu: MenuId | null; onToggleMenu: (id: MenuId) => void;
  readCount: number; total: number; unread: number; mission: string; searchRef: RefObject<HTMLInputElement | null>;
}) {
  return (
    <header className="relative z-20 flex h-14 shrink-0 items-center gap-2 bg-gradient-to-r from-violet-900 via-indigo-800 to-violet-800 px-2.5 text-white shadow-[0_1px_0_rgba(255,255,255,0.08)_inset,0_6px_20px_-12px_rgba(49,46,129,0.9)] sm:gap-3 sm:px-4">
      <button type="button" onClick={onMenu} aria-label="Ouvrir les dossiers" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white/90 outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/80 md:hidden"><Menu size={20} aria-hidden /></button>
      <div className="flex shrink-0 items-center gap-3">
        <HumelyLogo variant="white" height={26} priority />
        <span aria-hidden className="hidden h-5 w-px bg-white/30 sm:block" />
        <span className="hidden text-[15px] font-semibold tracking-tight sm:block">Mail</span>
      </div>

      <label className="relative mx-auto hidden h-10 w-full max-w-xl md:block">
        <span className="sr-only">Rechercher dans les messages</span>
        <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/70" />
        <input
          ref={searchRef}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Rechercher un message, un expéditeur, une pièce jointe"
          className="h-10 w-full rounded-xl border-0 bg-white/15 pl-10 pr-9 text-sm text-white placeholder-white/60 outline-none ring-1 ring-white/20 transition-[background-color,box-shadow] focus:bg-white focus:text-slate-900 focus:placeholder-slate-400 focus:ring-2 focus:ring-white motion-reduce:transition-none"
        />
        {query && <button type="button" onClick={() => onQuery('')} aria-label="Effacer la recherche" className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200"><X size={14} aria-hidden /></button>}
      </label>

      <div className="ml-auto flex shrink-0 items-center gap-1 md:ml-0">
        <span className="mr-1 hidden items-center gap-2 rounded-full bg-white/15 py-1.5 pl-2.5 pr-3 text-xs font-semibold ring-1 ring-white/20 lg:inline-flex" title="Messages ouverts">
          <span aria-hidden className="relative h-1.5 w-14 overflow-hidden rounded-full bg-white/25"><span className="absolute inset-y-0 left-0 rounded-full bg-emerald-300 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${total === 0 ? 0 : (readCount / total) * 100}%` }} /></span>
          {readCount}/{total} lus
        </span>
        <BarButton label="Votre mission" onClick={() => onToggleMenu('mission')} expanded={menu === 'mission'}><Target size={19} aria-hidden /></BarButton>
        <BarButton label={unread > 0 ? `Notifications : ${unread} message${unread > 1 ? 's' : ''} non lu${unread > 1 ? 's' : ''}` : 'Notifications'} onClick={() => onToggleMenu('bell')} expanded={menu === 'bell'} badge={unread > 0}><Bell size={19} aria-hidden /></BarButton>
        <button type="button" onClick={() => onToggleMenu('avatar')} aria-label="Menu du compte" aria-haspopup="dialog" aria-expanded={menu === 'avatar'} className="ml-1 flex h-9 items-center gap-1 rounded-full bg-white/15 pl-1 pr-2 outline-none ring-1 ring-white/20 transition-colors hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white motion-reduce:transition-none">
          <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-rose-400 text-xs font-bold text-slate-900">V</span>
          <ChevronDown size={14} aria-hidden className={`text-white/80 transition-transform motion-reduce:transition-none ${menu === 'avatar' ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {menu && (
        <div data-mail-menu role="dialog" aria-label={menu === 'mission' ? 'Votre mission' : menu === 'bell' ? 'Notifications' : 'Compte'} className="lx-rise absolute right-2.5 top-[calc(100%+8px)] z-30 w-[min(22rem,calc(100vw-1.25rem))] rounded-2xl border border-slate-200 bg-white p-4 text-slate-800 shadow-2xl shadow-slate-900/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:right-4">
          {menu === 'mission' && (
            <>
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-violet-700 dark:text-violet-300"><Target size={14} aria-hidden />Votre mission</p>
              <p className="mt-2 text-sm leading-6">{mission || 'Explorez la boîte de réception, puis signalez le message qui vous semble frauduleux.'}</p>
              <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">Ouvrez les messages, les pièces jointes et les liens à votre rythme. Le signalement est disponible une fois tous les messages ouverts.</p>
            </>
          )}
          {menu === 'bell' && (
            <>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">Notifications</p>
              <p className="mt-2 flex items-center gap-2 text-sm leading-6"><Mail size={16} aria-hidden className="text-violet-600" />{unread > 0 ? `${unread} message${unread > 1 ? 's' : ''} non lu${unread > 1 ? 's' : ''} dans la boîte de réception.` : 'Tous vos messages ont été ouverts.'}</p>
            </>
          )}
          {menu === 'avatar' && (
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
  );
}

/* ─── Avatar, attachments, links ────────────────────────────────────────────────────────────────────────────────────── */

export function MailAvatar({ email, size }: { email: InboxEmail; size: 'sm' | 'lg' }) {
  const colour = avatarColour(email.fromEmail || email.fromName || email.id);
  return <span aria-hidden style={{ background: colour.bg, color: colour.fg }} className={`flex shrink-0 select-none items-center justify-center rounded-full font-semibold shadow-sm ${size === 'lg' ? 'h-12 w-12 text-base' : 'h-10 w-10 text-[13px]'}`}>{initialsOf(email.fromName)}</span>;
}

const ATTACHMENT_STYLE: Record<InboxAttachmentKind, { icon: ElementType; bg: string; text: string; label: string }> = {
  pdf: { icon: FileText, bg: 'bg-rose-100 dark:bg-rose-500/20', text: 'text-rose-700 dark:text-rose-300', label: 'PDF' },
  image: { icon: ImageIcon, bg: 'bg-sky-100 dark:bg-sky-500/20', text: 'text-sky-700 dark:text-sky-300', label: 'Image' },
  doc: { icon: FileText, bg: 'bg-indigo-100 dark:bg-indigo-500/20', text: 'text-indigo-700 dark:text-indigo-300', label: 'Document' },
  spreadsheet: { icon: FileSpreadsheet, bg: 'bg-emerald-100 dark:bg-emerald-500/20', text: 'text-emerald-700 dark:text-emerald-300', label: 'Tableur' },
};

/** One attachment: a card that opens in place to its simulated content — there is no real file, so "opening" it reveals `preview`. */
function AttachmentCard({ attachment }: { attachment: InboxAttachment }) {
  const [open, setOpen] = useState(false);
  const style = ATTACHMENT_STYLE[attachment.kind];
  return (
    <div className={`overflow-hidden rounded-xl border bg-white transition-shadow dark:bg-slate-900 ${open ? 'border-violet-300 shadow-md shadow-violet-900/5 dark:border-violet-700' : 'border-slate-200 dark:border-slate-700'}`}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-3 px-3.5 py-3 text-left outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 dark:hover:bg-slate-800 motion-reduce:transition-none">
        <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${style.bg} ${style.text}`}><style.icon size={19} /></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-semibold text-slate-800 dark:text-slate-200">{attachment.name || 'Pièce jointe'}</span><span className="block text-xs text-slate-500 dark:text-slate-400">{style.label} · Cliquer pour ouvrir</span></span>
        <ChevronDown size={16} aria-hidden className={`shrink-0 text-slate-400 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="lx-rise border-t border-slate-100 bg-slate-50 px-4 py-4 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="whitespace-pre-wrap rounded-lg bg-white px-4 py-3.5 text-[13px] leading-6 text-slate-700 shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">{attachment.preview || 'Document vide.'}</div>
        </div>
      )}
    </div>
  );
}

/** One link: click to inspect, never to navigate — "reveal, don't follow", the same interaction as EMAIL_HOTSPOT's explore mode. */
function LinkCard({ link }: { link: InboxLink }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <div className={`rounded-xl border bg-white transition-colors dark:bg-slate-900 ${revealed ? 'border-violet-300 dark:border-violet-700' : 'border-slate-200 dark:border-slate-700'}`}>
      <button type="button" onClick={() => setRevealed((v) => !v)} aria-pressed={revealed} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 dark:hover:bg-slate-800 motion-reduce:transition-none">
        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"><Link2 size={16} /></span>
        <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-violet-700 underline decoration-violet-200 underline-offset-2 dark:text-violet-300 dark:decoration-violet-800">{link.text || 'Lien'}</span>
        <span className="shrink-0 text-xs font-medium text-slate-400 dark:text-slate-500">{revealed ? 'Masquer l’adresse' : 'Voir l’adresse'}</span>
      </button>
      {revealed && (
        <p className="lx-rise flex items-start gap-2 border-t border-slate-100 px-4 py-3 text-xs leading-5 text-slate-600 dark:border-slate-800 dark:text-slate-400">
          <ShieldQuestion size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-500" />
          <span>Adresse réelle du lien : <span className="break-all font-mono text-slate-800 dark:text-slate-200">{link.displayUrl || '(non renseignée)'}</span></span>
        </p>
      )}
    </div>
  );
}

/* ─── Message list ──────────────────────────────────────────────────────────────────────────────────────────────────── */

export function EmailRow({ email, active, read, starred, ruledOut, onSelect, onToggleStar }: {
  email: InboxEmail; active: boolean; read: boolean; starred: boolean; ruledOut: boolean; onSelect: () => void; onToggleStar: () => void;
}) {
  return (
    <li className="relative" role="presentation">
      <button
        type="button"
        data-mail-row={email.id}
        onClick={onSelect}
        aria-current={active ? 'true' : undefined}
        className={`group relative flex w-full items-start gap-3 border-b border-slate-100 py-3 pl-4 pr-11 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 dark:border-slate-800 motion-reduce:transition-none ${active ? 'bg-violet-50 dark:bg-violet-500/15' : read ? 'bg-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60' : 'bg-white hover:bg-violet-50/50 dark:bg-slate-900 dark:hover:bg-slate-800/60'}`}
      >
        <span aria-hidden className={`absolute inset-y-0 left-0 w-1 rounded-r-full transition-opacity motion-reduce:transition-none ${active ? 'bg-gradient-to-b from-violet-500 to-indigo-500 opacity-100' : read ? 'opacity-0' : 'bg-violet-400 opacity-100'}`} />
        <MailAvatar email={email} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`truncate text-[14px] ${read ? 'font-medium text-slate-700 dark:text-slate-300' : 'font-bold text-slate-950 dark:text-white'}`}>{email.fromName || 'Expéditeur inconnu'}{!read && <span className="sr-only"> (non lu)</span>}</span>
            <span className={`shrink-0 text-[11.5px] tabular-nums ${read ? 'text-slate-400 dark:text-slate-500' : 'font-semibold text-violet-700 dark:text-violet-300'}`}>{email.date}</span>
          </span>
          <span className={`mt-0.5 block truncate text-[13px] ${read ? 'text-slate-600 dark:text-slate-400' : 'font-semibold text-slate-900 dark:text-slate-100'}`}>{email.subject || 'Sans objet'}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[12.5px] leading-5 text-slate-500 dark:text-slate-400">
            {email.attachments.length > 0 && <Paperclip size={12} aria-label="Pièce jointe" className="shrink-0 text-slate-500 dark:text-slate-400" />}
            <span className="truncate">{email.preview}</span>
          </span>
          {ruledOut && <span className="mt-1.5 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">Écarté</span>}
        </span>
      </button>
      <button type="button" onClick={onToggleStar} aria-pressed={starred} aria-label={starred ? 'Retirer des messages importants' : 'Marquer comme important'} className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-lg outline-none transition-colors hover:bg-slate-200/70 focus-visible:ring-2 focus-visible:ring-violet-400 dark:hover:bg-slate-700 motion-reduce:transition-none">
        <Star size={16} aria-hidden className={`transition-transform motion-reduce:transition-none ${starred ? 'scale-110 fill-amber-400 text-amber-500' : 'text-slate-300 dark:text-slate-600'}`} />
      </button>
    </li>
  );
}

/* ─── Reading pane ──────────────────────────────────────────────────────────────────────────────────────────────────── */

function ToolButton({ icon: Icon, label, onClick, pressed, tone = 'neutral', disabled, title }: { icon: ElementType; label: string; onClick: () => void; pressed?: boolean; tone?: 'neutral' | 'danger'; disabled?: boolean; title?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={pressed} title={title ?? label} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 motion-reduce:transition-none ${tone === 'danger' ? 'text-slate-700 hover:bg-rose-50 hover:text-rose-700 dark:text-slate-300 dark:hover:bg-rose-500/15 dark:hover:text-rose-300' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
      <Icon size={16} aria-hidden /><span className="hidden xl:inline">{label}</span><span className="sr-only xl:hidden">{label}</span>
    </button>
  );
}

export type SuccessInfo = { flaggedEmail: InboxEmail; debriefReflex: string };

export function ReadingPane({ email, placement, starred, allRead, total, confirming, wrong, success, scrollRef, onBack, onToggleStar, onMove, onNotice, onFlag, onConfirmFlag, onCancelFlag, onRetry }: {
  email: InboxEmail; placement: Placement; starred: boolean; allRead: boolean; total: number;
  confirming: boolean;
  /** This email was just flagged and was NOT the fraud — only explains why THIS one is legitimate, never names the real one. */
  wrong: boolean;
  /** The investigation is over: shown whichever email is open. */
  success: SuccessInfo | null;
  scrollRef: RefObject<HTMLDivElement | null>;
  onBack: () => void; onToggleStar: () => void; onMove: (to: Placement) => void; onNotice: (text: string) => void;
  onFlag: () => void; onConfirmFlag: () => void; onCancelFlag: () => void; onRetry: () => void;
}) {
  const { paragraphs, signature } = splitBody(email.body);
  const decided = success !== null;
  // A result (right or wrong guess) is shown at the top of the pane: bring it into view, whatever the person had scrolled to.
  useEffect(() => { if (decided || wrong) scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' }); }, [decided, wrong, scrollRef]);
  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white dark:bg-slate-900">
      <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900 sm:px-4">
        <button type="button" onClick={onBack} aria-label="Retour à la liste" className="mr-1 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800 md:hidden"><ArrowLeft size={18} aria-hidden /></button>
        <ToolButton icon={Reply} label="Répondre" onClick={() => onNotice('Répondre est désactivé : Humely Mail est un exercice, aucun message n’est envoyé.')} />
        <ToolButton icon={Forward} label="Transférer" onClick={() => onNotice('Transférer est désactivé : Humely Mail est un exercice, aucun message n’est envoyé.')} />
        <span aria-hidden className="mx-1 hidden h-5 w-px bg-slate-200 dark:bg-slate-700 sm:block" />
        {placement === 'archive' ? <ToolButton icon={ArchiveRestore} label="Désarchiver" onClick={() => onMove('inbox')} /> : <ToolButton icon={Archive} label="Archiver" onClick={() => onMove('archive')} />}
        {placement === 'trash' ? <ToolButton icon={Undo2} label="Restaurer" onClick={() => onMove('inbox')} /> : <ToolButton icon={Trash2} label="Supprimer" tone="danger" onClick={() => onMove('trash')} />}
        <ToolButton icon={Star} label={starred ? 'Retirer l’important' : 'Important'} pressed={starred} onClick={onToggleStar} />
        <span className="flex-1" />
        {!decided && !confirming && !wrong && (
          <button
            type="button"
            onClick={onFlag}
            disabled={!allRead}
            title={allRead ? 'Signaler ce message comme frauduleux' : `Ouvrez d’abord les ${total} messages avant de signaler celui-ci.`}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-gradient-to-r from-rose-600 to-pink-600 px-3.5 text-[13px] font-semibold text-white shadow-sm shadow-rose-600/25 outline-none transition-[filter,opacity] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none disabled:hover:brightness-100 motion-reduce:transition-none"
          ><ShieldAlert size={15} aria-hidden />Signaler<span className="sr-only"> ce message comme frauduleux</span></button>
        )}
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto bg-slate-50/70 dark:bg-slate-950/40">
        <div className="mx-auto w-full max-w-3xl px-3 py-4 sm:px-6 sm:py-6">
          {success ? (
            <div role="status" className="lx-rise mb-4 space-y-2.5 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 p-4 text-sm leading-6 text-emerald-900 ring-1 ring-emerald-200 dark:from-emerald-500/10 dark:to-teal-500/10 dark:text-emerald-200 dark:ring-emerald-800/60">
              <p className="flex items-center gap-2.5 font-semibold"><span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-sm"><CheckCircle2 size={17} /></span>Bonne analyse : c’est bien le message frauduleux.</p>
              <p>{success.flaggedEmail.explanation || 'Aucune explication fournie.'}</p>
              {success.debriefReflex && <p className="flex items-start gap-2 border-t border-current/15 pt-2.5 text-[13.5px] font-medium"><Shield size={14} aria-hidden className="mt-0.5 shrink-0" />{success.debriefReflex}</p>}
            </div>
          ) : wrong ? (
            <div role="status" className="lx-rise mb-4 space-y-2.5 rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 p-4 text-sm leading-6 text-amber-900 ring-1 ring-amber-200 dark:from-amber-500/10 dark:to-orange-500/10 dark:text-amber-200 dark:ring-amber-800/60">
              <p className="flex items-center gap-2.5 font-semibold"><span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-sm"><XCircle size={17} /></span>Ce n’est pas le bon message.</p>
              <p>{email.explanation || 'Rien de suspect ici.'}</p>
              <button type="button" onClick={onRetry} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-white/70 px-3 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-amber-400 dark:bg-slate-900/40 dark:text-amber-300 dark:ring-amber-800/60">Continuer l’enquête</button>
            </div>
          ) : confirming ? (
            <div role="alertdialog" aria-label="Confirmer le signalement" className="lx-rise mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-rose-50 to-pink-50 px-4 py-3 ring-1 ring-rose-200 dark:from-rose-500/10 dark:to-pink-500/10 dark:ring-rose-800/60">
              <p className="text-sm font-medium text-rose-900 dark:text-rose-200">Confirmer : signaler ce message comme frauduleux ?</p>
              <span className="flex items-center gap-2">
                <button type="button" onClick={onCancelFlag} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-rose-700 outline-none hover:bg-rose-100 focus-visible:ring-2 focus-visible:ring-rose-400 dark:text-rose-300 dark:hover:bg-rose-500/15">Annuler</button>
                <button type="button" onClick={onConfirmFlag} autoFocus className="rounded-lg bg-gradient-to-r from-rose-600 to-pink-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm outline-none hover:brightness-105 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-1">Confirmer</button>
              </span>
            </div>
          ) : !allRead ? (
            <p className="mb-4 flex items-start gap-2 rounded-xl bg-white px-3.5 py-2.5 text-xs leading-5 text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:ring-slate-700"><Shield size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-500" />Vous pourrez signaler un message une fois les {total} messages ouverts.</p>
          ) : null}

          <article className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05),0_12px_32px_-16px_rgba(15,23,42,0.18)] ring-1 ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-700">
            <header className="border-b border-slate-100 px-5 pb-4 pt-5 dark:border-slate-800 sm:px-7">
              <h2 className="text-xl font-bold leading-snug tracking-tight text-slate-950 dark:text-white sm:text-[1.65rem]">{email.subject || 'Sans objet'}</h2>
              <div className="mt-4 flex items-start gap-3.5">
                <MailAvatar email={email} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-baseline gap-x-2"><span className="text-[15px] font-semibold text-slate-950 dark:text-white">{email.fromName || 'Expéditeur inconnu'}</span><span className="break-all font-mono text-[12.5px] text-slate-500 dark:text-slate-400">&lt;{email.fromEmail || 'adresse inconnue'}&gt;</span></p>
                  <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">À : vous</p>
                </div>
                <time className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{email.date}</time>
              </div>
            </header>

            <div className="px-5 py-6 sm:px-7">
              <div className="space-y-4 text-[15.5px] leading-[1.75] text-slate-800 dark:text-slate-200">
                {paragraphs.length > 0 ? paragraphs.map((p, i) => <p key={i} className="whitespace-pre-wrap">{p}</p>) : !signature && <p className="text-slate-400 dark:text-slate-500">Message vide.</p>}
              </div>
              {signature && <p className="mt-6 whitespace-pre-wrap border-l-2 border-violet-200 pl-4 text-[14px] leading-6 text-slate-600 dark:border-violet-700 dark:text-slate-400">{signature}</p>}
            </div>

            {email.attachments.length > 0 && (
              <section aria-label="Pièces jointes" className="border-t border-slate-100 bg-slate-50/60 px-5 py-5 dark:border-slate-800 dark:bg-slate-800/30 sm:px-7">
                <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400"><Paperclip size={12} aria-hidden />{email.attachments.length} pièce{email.attachments.length > 1 ? 's' : ''} jointe{email.attachments.length > 1 ? 's' : ''}</h3>
                <div className="mt-3 grid gap-2.5 xl:grid-cols-2">{email.attachments.map((a) => <AttachmentCard key={a.id} attachment={a} />)}</div>
              </section>
            )}

            {email.links.length > 0 && (
              <section aria-label="Liens" className="border-t border-slate-100 px-5 py-5 dark:border-slate-800 sm:px-7">
                <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400"><Link2 size={12} aria-hidden />Liens dans ce message</h3>
                <div className="mt-3 space-y-2">{email.links.map((l) => <LinkCard key={l.id} link={l} />)}</div>
              </section>
            )}
          </article>
        </div>
      </div>
    </div>
  );
}

export function EmptyReading({ mission, read, total }: { mission: string; read: number; total: number }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-slate-50/70 px-6 py-12 text-center dark:bg-slate-950/40">
      <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600 shadow-inner dark:from-violet-500/20 dark:to-indigo-500/20 dark:text-violet-300"><Mail size={28} /></span>
      <div>
        <p className="text-base font-semibold text-slate-800 dark:text-slate-100">Sélectionnez un message pour le lire</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{read}/{total} messages ouverts</p>
      </div>
      {mission && <p className="max-w-md rounded-2xl bg-white px-4 py-3 text-sm leading-6 text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"><span className="mb-1 flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-violet-700 dark:text-violet-300"><Target size={12} aria-hidden />Votre mission</span>{mission}</p>}
    </div>
  );
}
