import type { ReactNode } from 'react';

/**
 * The title of one settings page. The area and its scope ("Mon compte" / "Configuration · organisation") are stated ONCE, by the
 * settings layout above it (app/(app)/settings/layout.tsx) — this header no longer repeats them with its own icon and eyebrow,
 * which stacked two headers (≈150 px) before any content. A sub-heading of the area's title, hence an h3.
 */
export function SettingsPageHeader({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
      <div className="min-w-0">
        <h3 className="text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{title}</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p>
      </div>
      {actions}
    </div>
  );
}
