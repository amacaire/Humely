"use client";

import { useEffect, useRef, useState } from 'react';
import { ClipboardCheck, FileText, GitBranch, HelpCircle, Inbox, KeyRound, LayoutTemplate, ListChecks, Mail, PlayCircle, Plus, Puzzle, ChevronDown, Zap, type LucideIcon } from 'lucide-react';

/** `ACTIVITY` is not a content: it opens the library of interactive activities (an organisation does not build those, it picks one). */
export type AddableKind = 'SLIDE' | 'QUESTION' | 'VIDEO' | 'DOCUMENT' | 'CHECKLIST' | 'ENGAGEMENT' | 'ACTIVITY' | 'EMAIL_HOTSPOT' | 'INBOX_INVESTIGATION' | 'SCENARIO' | 'MATCHING_GAME' | 'PASSWORD_SIMULATOR';

const BASIC: Array<{ kind: AddableKind; label: string; description: string; icon: LucideIcon }> = [
  { kind: 'SLIDE', label: 'Texte', description: 'Du texte, un point à retenir, un conseil, un récapitulatif.', icon: LayoutTemplate },
  { kind: 'QUESTION', label: 'Question', description: 'Pour vérifier que c’est compris : choix, vrai/faux, remise en ordre.', icon: HelpCircle },
  { kind: 'VIDEO', label: 'Vidéo', description: 'Un fichier ou un lien YouTube ou Vimeo.', icon: PlayCircle },
  { kind: 'DOCUMENT', label: 'Document', description: 'Un PDF à lire ou à télécharger.', icon: FileText },
  { kind: 'CHECKLIST', label: 'Checklist', description: 'Une liste de vérifications à faire avant d’agir.', icon: ListChecks },
  { kind: 'ENGAGEMENT', label: 'Engagement', description: 'Une prise de connaissance à confirmer.', icon: ClipboardCheck },
];
// An organisation picks an interactive activity from the library (one entry); Humely's own studio builds each kind with its full editor.
const LIBRARY: Array<{ kind: AddableKind; label: string; description: string; icon: LucideIcon }> = [
  { kind: 'ACTIVITY', label: 'Activité interactive', description: 'E-mail à examiner, boîte mail, scénario… à choisir dans la bibliothèque Humely.', icon: Zap },
];
const BUILDERS: Array<{ kind: AddableKind; label: string; description: string; icon: LucideIcon }> = [
  { kind: 'EMAIL_HOTSPOT', label: 'Email à analyser', description: 'Repérer les indices d’un message piégé.', icon: Mail },
  { kind: 'INBOX_INVESTIGATION', label: 'Enquête boîte mail', description: 'Trouver le message frauduleux dans une boîte.', icon: Inbox },
  { kind: 'SCENARIO', label: 'Scénario à choix', description: 'Une situation où chaque choix a une conséquence.', icon: GitBranch },
  { kind: 'MATCHING_GAME', label: 'Jeu d’association', description: 'Relier des extraits à la bonne notion.', icon: Puzzle },
  { kind: 'PASSWORD_SIMULATOR', label: 'Simulateur de mot de passe', description: 'Tester la solidité d’un mot de passe.', icon: KeyRound },
];

/** What can be added to the course, each entry with one short line saying what it is for — nothing to guess from a name alone. */
export function AddContentMenu({ onPick, variant = 'organization', label = 'Ajouter du contenu', className = '' }: { onPick: (kind: AddableKind) => void; /** `platform`: Humely staff, who build the interactive activities themselves. */ variant?: 'organization' | 'platform'; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const entries = variant === 'platform' ? [...BASIC, ...BUILDERS] : [...BASIC, ...LIBRARY];

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onClick); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-violet-50 dark:bg-violet-500/15 px-3 py-2 text-[12.5px] font-semibold text-violet-700 dark:text-violet-300 outline-none transition-colors hover:bg-violet-100 dark:hover:bg-violet-500/25 focus-visible:ring-2 focus-visible:ring-violet-400"
      >
        <Plus size={14} aria-hidden />{label}<ChevronDown size={13} className={`text-violet-400 dark:text-violet-500 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute left-0 top-[calc(100%+6px)] z-30 max-h-[min(28rem,70vh)] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1 shadow-xl shadow-slate-900/10">
          {entries.map(({ kind, label: itemLabel, description, icon: Icon }) => (
            <button key={kind} type="button" role="menuitem" onClick={() => { onPick(kind); setOpen(false); }} className="flex w-full items-start gap-3 px-3 py-2.5 text-left outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300"><Icon size={14} aria-hidden /></span>
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold text-slate-800 dark:text-slate-200">{itemLabel}</span>
                <span className="block text-xs leading-4 text-slate-500 dark:text-slate-400">{description}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
