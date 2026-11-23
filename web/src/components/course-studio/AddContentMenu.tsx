"use client";

import { useEffect, useRef, useState } from 'react';
import { FileText, GitBranch, Link2, HelpCircle, Inbox, KeyRound, LayoutTemplate, ListChecks, Mail, PlayCircle, Plus, Puzzle, ChevronDown, type LucideIcon } from 'lucide-react';

/** `ACTIVITY` is not a content: it opens the library of interactive activities (an organisation does not build those, it picks one). */
export type AddableKind = 'SLIDE' | 'QUESTION' | 'VIDEO' | 'DOCUMENT' | 'CHECKLIST' | 'ENGAGEMENT' | 'ASSOCIATION' | 'ACTIVITY' | 'EMAIL_HOTSPOT' | 'INBOX_INVESTIGATION' | 'SCENARIO' | 'MATCHING_GAME' | 'PASSWORD_SIMULATOR';

type Entry = { kind: AddableKind; label: string; description: string; icon: LucideIcon };
type Group = { title: string; entries: Entry[] };

const PRESENT: Entry[] = [
  { kind: 'SLIDE', label: 'Texte', description: 'Du texte, un point à retenir, un conseil, un récapitulatif.', icon: LayoutTemplate },
  { kind: 'VIDEO', label: 'Vidéo', description: 'Un fichier ou un lien YouTube ou Vimeo.', icon: PlayCircle },
  { kind: 'DOCUMENT', label: 'Document', description: 'Un PDF à lire ou à télécharger.', icon: FileText },
  { kind: 'CHECKLIST', label: 'Checklist', description: 'Une liste de vérifications à faire avant d’agir.', icon: ListChecks },
];
const PRACTISE: Entry[] = [
  { kind: 'QUESTION', label: 'Question', description: 'Pour vérifier que c’est compris : choix, vrai/faux, remise en ordre.', icon: HelpCircle },
  { kind: 'ASSOCIATION', label: 'Éléments à relier', description: 'Relier chaque élément à celui qui lui correspond.', icon: Link2 },
];
const BUILDERS: Entry[] = [
  { kind: 'EMAIL_HOTSPOT', label: 'Email à analyser', description: 'Repérer les indices d’un message piégé.', icon: Mail },
  { kind: 'INBOX_INVESTIGATION', label: 'Enquête boîte mail', description: 'Trouver le message frauduleux dans une boîte.', icon: Inbox },
  { kind: 'SCENARIO', label: 'Scénario à choix', description: 'Une situation où chaque choix a une conséquence.', icon: GitBranch },
  { kind: 'MATCHING_GAME', label: 'Jeu d’association', description: 'Relier des extraits à la bonne notion.', icon: Puzzle },
  { kind: 'PASSWORD_SIMULATOR', label: 'Simulateur de mot de passe', description: 'Tester la solidité d’un mot de passe.', icon: KeyRound },
];

/** What can be added, in the order an author thinks of it: present something, make people practise, and (Humely staff only) build an interactive exercise. */
export function addableGroups(variant: 'organization' | 'platform'): Group[] {
  return [
    { title: 'Présenter', entries: PRESENT },
    { title: 'Faire pratiquer', entries: PRACTISE },
    ...(variant === 'platform' ? [{ title: 'Exercices interactifs', entries: BUILDERS }] : []),
  ];
}

/** The same entries laid out as a grid of tiles: the first thing an empty course shows, so nothing is hidden behind a menu when the author has no content yet. */
export function AddContentTiles({ variant, onPick }: { variant: 'organization' | 'platform'; onPick: (kind: AddableKind) => void }) {
  return (
    <div className="space-y-5">
      {addableGroups(variant).map((group) => (
        <section key={group.title} aria-label={group.title}>
          <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">{group.title}</h3>
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            {group.entries.map(({ kind, label, description, icon: Icon }) => (
              <button key={kind} type="button" onClick={() => onPick(kind)} className="group flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-left outline-none transition-colors hover:border-violet-300 hover:bg-violet-50/40 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none dark:border-slate-800 dark:bg-slate-900 dark:hover:border-violet-700 dark:hover:bg-violet-500/10">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"><Icon size={17} aria-hidden /></span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{label}</span>
                  <span className="mt-0.5 block text-[13px] leading-5 text-slate-500 dark:text-slate-400">{description}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/**
 * The menu of what can be added, each entry with one short line saying what it is for — nothing to guess from a name alone.
 * `trigger="insert"` is the small round "+" shown between two contents; `side="top"` opens the menu upwards (the end of a long plan sits at the bottom of the page).
 */
export function AddContentMenu({ onPick, variant = 'organization', label = 'Ajouter du contenu', className = '', trigger = 'button', side = 'bottom', insertLabel = 'Insérer un contenu ici' }: {
  onPick: (kind: AddableKind) => void;
  /** `platform`: Humely staff, who build the interactive activities themselves. */
  variant?: 'organization' | 'platform';
  label?: string;
  className?: string;
  trigger?: 'button' | 'insert';
  side?: 'bottom' | 'top';
  insertLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const groups = addableGroups(variant);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    // The key is this menu's alone: left to travel on, it would also leave the studio's current view (which listens for Escape on the window).
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); button.current?.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const entries = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
      if (entries.length === 0) return;
      e.preventDefault();
      const index = entries.indexOf(document.activeElement as HTMLButtonElement);
      entries[(index + (e.key === 'ArrowDown' ? 1 : -1) + entries.length) % entries.length].focus();
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onClick); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={trigger === 'insert' ? insertLabel : undefined}
        className={trigger === 'insert'
          ? 'flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm outline-none transition-colors hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-violet-700 dark:hover:bg-violet-500/15 dark:hover:text-violet-300'
          : 'flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 text-[13px] font-semibold text-white outline-none transition-colors hover:bg-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 motion-reduce:transition-none dark:focus-visible:ring-offset-slate-900'}
      >
        {trigger === 'insert' ? <Plus size={15} aria-hidden /> : <><Plus size={15} aria-hidden />{label}<ChevronDown size={14} className={`opacity-70 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden /></>}
      </button>
      {open && (
        <div role="menu" aria-label={trigger === 'insert' ? insertLabel : label} className={`absolute left-0 z-30 max-h-[min(30rem,70vh)] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl shadow-slate-900/10 dark:border-slate-800 dark:bg-slate-900 ${side === 'top' ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]'}`}>
          {groups.map((group, g) => (
            <div key={group.title} role="group" aria-label={group.title} className={g > 0 ? 'mt-1 border-t border-slate-100 pt-1 dark:border-slate-800' : ''}>
              <p className="px-3.5 pb-1 pt-2 text-[10.5px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">{group.title}</p>
              {group.entries.map(({ kind, label: itemLabel, description, icon: Icon }) => (
                <button key={kind} type="button" role="menuitem" onClick={() => { onPick(kind); setOpen(false); }} className="flex w-full items-start gap-3 px-3.5 py-2 text-left outline-none hover:bg-slate-50 focus-visible:bg-slate-50 dark:hover:bg-slate-800 dark:focus-visible:bg-slate-800">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"><Icon size={15} aria-hidden /></span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-slate-800 dark:text-slate-200">{itemLabel}</span>
                    <span className="block text-xs leading-4 text-slate-500 dark:text-slate-400">{description}</span>
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
