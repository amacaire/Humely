"use client";

import { tx, useT } from '../../lib/i18n';

export type Behavior = 'SAFE' | 'INTERMEDIATE' | 'AT_RISK';

const CONFIG: Record<Behavior, { label: string; dot: string; classes: string }> = {
  SAFE: { label: tx('Comportement sûr'), dot: '🟢', classes: 'bg-emerald-50 text-emerald-700' },
  INTERMEDIATE: { label: tx('Comportement intermédiaire'), dot: '🟠', classes: 'bg-amber-50 text-amber-700' },
  AT_RISK: { label: tx('À sensibiliser'), dot: '🔴', classes: 'bg-rose-50 text-rose-700' },
};

/** Color is never the only signal here — the emoji dot and the text label carry the meaning too,
 * so the badge stays legible for colorblind users and in any screen reader. */
export function BehaviorBadge({ behavior }: { behavior: Behavior }) {
  const t = useT();
  const config = CONFIG[behavior];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${config.classes}`}>
      <span aria-hidden>{config.dot}</span>
      {t(config.label)}
    </span>
  );
}
