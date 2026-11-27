"use client";

import { BAND_META, type MasteryBand } from '../../../lib/risk';
import { SCALE_TICKS, scalePercent } from '../../../lib/risk-groups';

/**
 * One group on the shared 0–100 scale, the same bar and the same two thresholds as the behaviours of the overview page, so a bar here can be set against one there.
 * The dark tick is the organisation as a whole: the reference every group is read against. Colour carries the band, the word beside the bar carries it too.
 * The fill grows in once (no script: @starting-style) and not at all when the system asks for reduced motion.
 */
export function MaturityGauge({ value, band, organization, label }: { value: number; band: MasteryBand; organization: number | null; label: string }) {
  return (
    <div className="relative h-2.5 rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={label}>
      <div className="h-full overflow-hidden rounded-full" aria-hidden>
        <div className={`h-full rounded-full transition-[width] duration-500 ease-out starting:w-0 motion-reduce:transition-none ${BAND_META[band].bar}`} style={{ width: `${scalePercent(value)}%` }} />
      </div>
      {SCALE_TICKS.map((t) => <span key={t} aria-hidden className="absolute top-0 h-full w-0.5 bg-white dark:bg-slate-900" style={{ left: `${t}%` }} />)}
      {organization !== null && <span aria-hidden className="absolute -top-1 h-[18px] w-[3px] -translate-x-1/2 rounded-full bg-slate-900 ring-2 ring-white dark:bg-slate-100 dark:ring-slate-900" style={{ left: `${scalePercent(organization)}%` }} />}
    </div>
  );
}
