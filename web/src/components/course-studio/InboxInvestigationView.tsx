"use client";

import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { InboxInvestigationItem } from '../../lib/course-content';
import { emailsInFolder, matchesQuery, placementOf, unreadCount, type FolderId, type Placement } from '../../lib/inbox-mail';
import { BriefingDialog, briefingBlurClass, useMailBriefing, type BriefingContent } from './MailBriefing';
import { EmailRow, EmptyReading, emptyFolderText, FolderNav, folderLabel, FOLDERS, ReadingPane, TopBar, type MenuId } from './InboxMailParts';

const NOTICE_MS = 4500;

/**
 * Humely Mail: a free-exploration fake mailbox (several realistic emails, exactly one fraudulent). The learner opens whichever
 * they want in whatever order, inspects attachments and links in place, then flags the one they believe is the trap.
 * Nothing here is scored server-side (same family as EMAIL_HOTSPOT: correctness is shown instantly, client-side, from data already
 * in the document — never a secret withheld from the browser). Opening all the messages is required before flagging — not a hard
 * pedagogical rule, but it stops a guess from standing in for the actual investigation. Every learner-visible cue (avatar colour,
 * unread, starred, folders) is derived from something OTHER than `isFraudulent`, so the interface never leaks the answer, and no clue
 * is highlighted ahead of the learner's own inspection. `onSolved` fires exactly once, the moment the fraudulent email is correctly
 * found — the caller (CourseItemView) uses it the same way a QUESTION's own answer unlocks "Suivant": a wrong guess never calls it,
 * so the learner can't skip past this screen without actually finishing the investigation.
 *
 * `immersive` = the learner player's full-window presentation (PlayerShell's `immersive` mode gives it the whole window); otherwise a
 * bounded, rounded mailbox.
 */
export function InboxInvestigationView({ item, onSolved, immersive = false }: { item: InboxInvestigationItem; onSolved?: () => void; immersive?: boolean }) {
  const [folder, setFolder] = useState<FolderId>('inbox');
  const [query, setQuery] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [starred, setStarred] = useState<Set<string>>(new Set());
  const [placement, setPlacement] = useState<Record<string, Placement>>({});
  const [confirming, setConfirming] = useState(false);
  // A wrong guess never ends the exercise or names the real culprit — it only rules that one email out (kept here so the list can mark
  // it) and clears the moment the learner moves on, so they keep investigating instead of being handed the answer. Only a CORRECT
  // guess is permanent (`flaggedId`).
  const [ruledOutIds, setRuledOutIds] = useState<Set<string>>(new Set());
  const [wrongId, setWrongId] = useState<string | null>(null);
  const [flaggedId, setFlaggedId] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState<MenuId | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const readingScrollRef = useRef<HTMLDivElement>(null);

  const emails = item.emails;
  const total = emails.length;
  const briefing: BriefingContent = {
    id: item.id,
    title: item.title || 'Enquête dans la boîte de réception',
    mission: item.instruction || 'Explorez librement votre boîte de réception, puis signalez le message qui vous semble frauduleux.',
    eyebrow: 'Mission : enquêter dans la boîte',
    steps: [
      { title: `Ouvrez les ${total} messages`, text: 'Lisez l’expéditeur, l’objet et le contenu de chacun.' },
      { title: 'Inspectez pièces jointes et liens', text: 'Un clic ouvre une pièce jointe ou affiche l’adresse réelle d’un lien, sans jamais l’ouvrir pour de vrai.' },
      { title: 'Signalez le message frauduleux', text: `Un seul l’est. Une fois les ${total} messages ouverts, le bouton « Signaler » s’active : utilisez-le sur le message suspect, puis confirmez.` },
    ],
    notes: ['Vous avez le droit de vous tromper : un mauvais choix écarte ce message et l’enquête continue.'],
    aside: 'Rien n’est réellement envoyé. « Suivant » se débloque quand le message frauduleux est trouvé.',
  };
  const gate = useMailBriefing(briefing, immersive);
  const allRead = total > 0 && readIds.size >= total;
  const selected = emails.find((e) => e.id === selectedId) ?? null;
  const flaggedEmail = flaggedId ? emails.find((e) => e.id === flaggedId) ?? null : null;
  const decided = flaggedEmail !== null;
  const success = flaggedEmail ? { flaggedEmail, debriefReflex: item.debriefReflex } : null;

  const inFolder = emailsInFolder(emails, folder, placement, starred);
  const visible = inFolder.filter((e) => matchesQuery(e, query) && (!unreadOnly || !readIds.has(e.id)));
  const counts = Object.fromEntries(FOLDERS.map((f) => [f.id, emailsInFolder(emails, f.id, placement, starred).length])) as Record<FolderId, number>;
  const inboxUnread = unreadCount(emailsInFolder(emails, 'inbox', placement, starred), readIds);

  const solvedRef = useRef(false);
  useEffect(() => {
    if (decided && !solvedRef.current) {
      solvedRef.current = true;
      onSolved?.();
    }
  }, [decided, onSolved]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Escape closes the open menu or the drawer; a click anywhere outside a menu closes it.
  useEffect(() => {
    if (!menu && !drawer) return;
    const onKey = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') { setMenu(null); setDrawer(false); } };
    const onPointer = (event: PointerEvent) => { if (menu && !(event.target as Element | null)?.closest('[data-mail-menu], [aria-haspopup="dialog"]')) setMenu(null); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onPointer); };
  }, [menu, drawer]);

  const select = (id: string) => {
    setSelectedId(id);
    setConfirming(false);
    setWrongId(null);
    setMenu(null);
    setReadIds((s) => (s.has(id) ? s : new Set(s).add(id)));
  };
  const openFolder = (id: FolderId) => {
    setFolder(id);
    setSelectedId(null);
    setConfirming(false);
    setWrongId(null);
    setDrawer(false);
    setUnreadOnly(false);
  };
  const toggleStar = (id: string) => setStarred((s) => { const next = new Set(s); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const move = (id: string, to: Placement) => {
    setPlacement((p) => ({ ...p, [id]: to }));
    setSelectedId(null);
    setConfirming(false);
    setWrongId(null);
    setNotice(to === 'trash' ? 'Message déplacé dans la corbeille.' : to === 'archive' ? 'Message archivé.' : 'Message replacé dans la boîte de réception.');
  };
  const confirmFlag = () => {
    if (!selected) return;
    if (selected.isFraudulent) setFlaggedId(selected.id);
    else {
      setWrongId(selected.id);
      setRuledOutIds((s) => new Set(s).add(selected.id));
    }
    setConfirming(false);
  };
  const startFlag = () => {
    setConfirming(true);
    readingScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const compose = () => { setDrawer(false); setNotice('Nouveau message est désactivé : Humely Mail est un exercice, aucun message n’est envoyé.'); };

  // Up and Down move through the list, like a real mailbox.
  const onListKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const current = visible.findIndex((e) => e.id === selectedId);
    const at = document.activeElement?.getAttribute('data-mail-row');
    const index = at ? visible.findIndex((e) => e.id === at) : current;
    const next = visible[Math.max(0, Math.min(visible.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))];
    if (!next) return;
    event.preventDefault();
    rootRef.current?.querySelector<HTMLElement>(`[data-mail-row="${CSS.escape(next.id)}"]`)?.focus();
  };

  const searching = query.trim().length > 0;
  const shell = immersive ? 'h-full w-full' : 'h-[min(760px,calc(100dvh-220px))] overflow-hidden rounded-3xl shadow-[0_30px_70px_-24px_rgba(91,33,182,0.35)] ring-1 ring-slate-200/80 dark:ring-slate-700';

  return (
    <div ref={rootRef} className={`relative flex min-h-0 flex-col bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100 ${shell}`}>
      <div className={`flex min-h-0 flex-1 flex-col ${briefingBlurClass(gate.blocked)}`} inert={gate.blocked}>
      <TopBar
        query={query}
        onQuery={setQuery}
        onMenu={() => setDrawer(true)}
        menu={menu}
        onToggleMenu={(id) => setMenu((m) => (m === id ? null : id))}
        readCount={readIds.size}
        total={total}
        unread={inboxUnread}
        mission={item.instruction}
        searchRef={searchRef}
      />

      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[64px_minmax(0,320px)_minmax(0,1fr)] lg:grid-cols-[260px_minmax(0,370px)_minmax(0,1fr)]">
        <div className="hidden min-h-0 border-r border-slate-200 dark:border-slate-800 md:block">
          <FolderNav folder={folder} counts={counts} unread={inboxUnread} onSelect={openFolder} onCompose={compose} expanded={false} />
        </div>

        <section aria-label={folderLabel(folder)} className={`min-h-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:flex ${selected ? 'hidden' : 'flex'}`}>
          <div className="shrink-0 border-b border-slate-100 px-4 pb-2.5 pt-3.5 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <h2 className="truncate text-[17px] font-bold tracking-tight text-slate-950 dark:text-white">{folderLabel(folder)}</h2>
              <span className="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400" aria-live="polite">{searching || unreadOnly ? `${visible.length} sur ${inFolder.length}` : `${inFolder.length} message${inFolder.length > 1 ? 's' : ''}`}</span>
            </div>
            <label className="relative mt-3 block md:hidden">
              <span className="sr-only">Rechercher dans les messages</span>
              <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher" className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-9 text-sm outline-none focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-200 dark:border-slate-700 dark:bg-slate-800 dark:focus:ring-violet-500/30" />
              {query && <button type="button" onClick={() => setQuery('')} aria-label="Effacer la recherche" className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200"><X size={14} aria-hidden /></button>}
            </label>
            <div role="tablist" aria-label="Filtrer les messages" className="mt-3 inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              {[{ id: false, label: 'Tous' }, { id: true, label: 'Non lus' }].map((tab) => (
                <button key={String(tab.id)} type="button" role="tab" aria-selected={unreadOnly === tab.id} onClick={() => setUnreadOnly(tab.id)} className={`rounded-md px-3 py-1 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${unreadOnly === tab.id ? 'bg-white text-violet-800 shadow-sm dark:bg-slate-700 dark:text-violet-200' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}`}>{tab.label}</button>
              ))}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {visible.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{searching ? 'Aucun résultat' : unreadOnly && inFolder.length > 0 ? 'Aucun message non lu' : emptyFolderText(folder)}</p>
                {(searching || unreadOnly) && <button type="button" onClick={() => { setQuery(''); setUnreadOnly(false); }} className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">Réinitialiser les filtres</button>}
                {folder !== 'inbox' && !searching && !unreadOnly && <button type="button" onClick={() => openFolder('inbox')} className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">Retour à la boîte de réception</button>}
              </div>
            ) : (
              <ul onKeyDown={onListKeyDown} aria-label="Messages">
                {visible.map((email) => (
                  <EmailRow key={email.id} email={email} active={email.id === selectedId} read={readIds.has(email.id)} starred={starred.has(email.id)} ruledOut={ruledOutIds.has(email.id)} onSelect={() => select(email.id)} onToggleStar={() => toggleStar(email.id)} />
                ))}
              </ul>
            )}
          </div>
        </section>

        <section aria-label="Lecture du message" className={`min-h-0 min-w-0 md:block ${selected ? 'block' : 'hidden'}`}>
          {selected ? (
            <ReadingPane
              key={selected.id}
              email={selected}
              placement={placementOf(placement, selected.id)}
              starred={starred.has(selected.id)}
              allRead={allRead}
              total={total}
              confirming={confirming}
              wrong={wrongId === selected.id}
              success={success}
              scrollRef={readingScrollRef}
              onBack={() => setSelectedId(null)}
              onToggleStar={() => toggleStar(selected.id)}
              onMove={(to) => move(selected.id, to)}
              onNotice={setNotice}
              onFlag={startFlag}
              onConfirmFlag={confirmFlag}
              onCancelFlag={() => setConfirming(false)}
              onRetry={() => { setWrongId(null); setSelectedId(null); }}
            />
          ) : (
            <EmptyReading mission={item.instruction} read={readIds.size} total={total} />
          )}
        </section>
      </div>
      </div>

      {drawer && (
        <div className="absolute inset-0 z-40 md:hidden">
          <button type="button" aria-label="Fermer les dossiers" tabIndex={-1} onClick={() => setDrawer(false)} className="lx-rise absolute inset-0 bg-slate-950/45" />
          <div role="dialog" aria-label="Dossiers" aria-modal="true" className="absolute inset-y-0 left-0 w-72 max-w-[85%] bg-slate-50 shadow-2xl dark:bg-slate-900">
            <FolderNav folder={folder} counts={counts} unread={inboxUnread} onSelect={openFolder} onCompose={compose} expanded />
          </div>
        </div>
      )}

      {gate.showModal && <BriefingDialog content={briefing} leaving={!gate.blocked} onAcknowledge={gate.acknowledge} />}

      {notice && (
        <p role="status" className="lx-rise pointer-events-none absolute bottom-4 left-1/2 z-30 w-[min(30rem,calc(100%-1.5rem))] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-3 text-center text-[13px] font-medium leading-5 text-white shadow-2xl dark:bg-slate-100 dark:text-slate-900">{notice}</p>
      )}
    </div>
  );
}
