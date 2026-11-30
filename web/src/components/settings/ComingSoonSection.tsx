import { Construction } from 'lucide-react';
import { SettingsPageHeader } from './SettingsPageHeader';

/**
 * An honest placeholder for a section this refactor's architecture reserves a real place for, but
 * that has no backing feature in the product yet (no Stripe integration, no M365 connector, no
 * configurable Human Risk policy — see docs/architecture/settings.md, "Ce qui n'existe pas
 * encore"). Deliberately never a form that looks actionable but silently does nothing.
 */
export function ComingSoonSection({ title, description, note }: { title: string; description: string; note: string }) {
  return (
    <div className="space-y-6">
      <SettingsPageHeader title={title} description={description} />
      <section className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-14 text-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"><Construction size={20} aria-hidden /></span>
        <p className="max-w-md text-sm text-slate-500 dark:text-slate-400">{note}</p>
      </section>
    </div>
  );
}
