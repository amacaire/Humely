"use client";

import { Modal } from './ui/Modal';
import { TEMPLATE_LANGUAGES } from '../lib/template-languages';

/** Picks a target language, then hands off to the caller's own translate mutation — the copy is
 * created pre-filled with the source content, for the user to translate by hand afterwards (no
 * automatic/AI translation, by design: an email that has to look convincingly native shouldn't be
 * machine-translated without a human pass). */
export function TranslateTemplateModal({
  open,
  onClose,
  onPick,
  excludeLanguage,
  pending,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (language: string) => void;
  excludeLanguage?: string;
  pending?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Traduire ce template" description="Une copie est créée dans la langue choisie, pré-remplie avec le contenu original — à vous de la traduire ensuite.">
      <div className="grid grid-cols-2 gap-2">
        {TEMPLATE_LANGUAGES.filter((l) => l.code !== excludeLanguage).map((lang) => (
          <button
            key={lang.code}
            disabled={pending}
            onClick={() => onPick(lang.code)}
            className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-left text-sm font-medium text-slate-700 dark:text-slate-300 transition hover:border-violet-300 hover:bg-violet-50/50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="text-base">{lang.flag}</span>
            {lang.label}
          </button>
        ))}
      </div>
    </Modal>
  );
}
