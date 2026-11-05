"use client";

import { useEffect, useRef, useState } from 'react';
import { CheckSquare, ChevronDown, GitBranch, HelpCircle, Inbox, KeyRound, LayoutTemplate, ListChecks, Mail, Plus, Puzzle, ShieldAlert, Sparkles, type LucideIcon } from 'lucide-react';

export type AddableKind = 'SLIDE' | 'QUESTION' | 'KEY_POINT' | 'SECURITY_TIP' | 'CHECKLIST' | 'SUMMARY' | 'EMAIL_HOTSPOT' | 'INBOX_INVESTIGATION' | 'SCENARIO' | 'MATCHING_GAME' | 'PASSWORD_SIMULATOR';

const ITEMS: Array<{ kind: AddableKind; label: string; icon: LucideIcon }> = [
  { kind: 'SLIDE', label: 'Diapositive', icon: LayoutTemplate },
  { kind: 'QUESTION', label: 'Question', icon: HelpCircle },
  { kind: 'EMAIL_HOTSPOT', label: 'Email à analyser', icon: Mail },
  { kind: 'INBOX_INVESTIGATION', label: 'Enquête boîte mail', icon: Inbox },
  { kind: 'SCENARIO', label: 'Scénario à choix', icon: GitBranch },
  { kind: 'MATCHING_GAME', label: 'Jeu d’association', icon: Puzzle },
  { kind: 'PASSWORD_SIMULATOR', label: 'Simulateur de mot de passe', icon: KeyRound },
  { kind: 'KEY_POINT', label: 'Point clé', icon: Sparkles },
  { kind: 'SECURITY_TIP', label: 'Conseil sécurité', icon: ShieldAlert },
  { kind: 'CHECKLIST', label: 'Checklist', icon: ListChecks },
  { kind: 'SUMMARY', label: 'Résumé', icon: CheckSquare },
];

/** A single flat dropdown, on purpose — the studio's own principle of "help build a course fast" is better served by one
 * short list than by grouped categories to scan through first. Deliberately short (exactly what the studio
 * supports) rather than a copy of every content type a competitor's menu happens to show. */
export function AddContentMenu({ onPick, label = 'Ajouter du contenu', className = '' }: { onPick: (kind: AddableKind) => void; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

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
        <div role="menu" className="absolute left-0 top-[calc(100%+6px)] z-30 w-56 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1 shadow-xl shadow-slate-900/10">
          {ITEMS.map(({ kind, label: itemLabel, icon: Icon }) => (
            <button key={kind} type="button" role="menuitem" onClick={() => { onPick(kind); setOpen(false); }} className="flex w-full items-center gap-2.5 px-3 py-2 text-left outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800">
              <Icon size={15} className="shrink-0 text-violet-500" aria-hidden />
              <span className="text-[13px] font-medium text-slate-800 dark:text-slate-200">{itemLabel}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
