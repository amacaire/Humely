import type { ReactNode } from 'react';
import { AlertOctagon } from 'lucide-react';
import { useT } from '../../lib/i18n';

/** Shared "irreversible action" wrapper — kept visually identical wherever it appears (Mon compte,
 * Organisation) so a person always recognizes it, but each usage is scoped to only the one
 * resource it destroys (see docs/architecture/settings.md §47 — never the same button). */
export function SettingsDangerZone({ title, children }: { title?: string; children: ReactNode }) {
  const t = useT();
  return (
    <section className="rounded-2xl border border-rose-200 bg-rose-50/40 p-6">
      <div className="flex items-center gap-2 text-rose-700">
        <AlertOctagon size={16} aria-hidden />
        <h3 className="text-sm font-bold">{title ?? t('Zone dangereuse')}</h3>
      </div>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}
