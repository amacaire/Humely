"use client";

import Image from 'next/image';
import { useState, type ReactNode } from 'react';
import type { UiDict } from '../../lib/learning-i18n';
import type { TeachableMoment } from '../../lib/learning-types';
import { GuidedTour, tourFlagsOf } from './GuidedTour';

type Props = {
  moment: TeachableMoment;
  ui: UiDict;
  explored: string[];
  onOpenFlag: (flagId: string) => void;
  onExploreFlag: (flagId: string) => void;
  onContinue: (found: number, total: number) => void;
  /** Where the person is in the whole walkthrough, shown in the application bar. */
  stepLabel: string;
  steps: { total: number; current: number };
  languageSwitch: ReactNode;
};

/** Step 2 — "Humely Mail": the application bar, the lesson on the left, the message on the right. Takes the whole screen on a large one. */
export function MessageStep({ moment, ui, explored, onOpenFlag, onExploreFlag, onContinue, stepLabel, steps, languageSwitch }: Props) {
  const flags = tourFlagsOf(moment);
  const required = Math.min(moment.minFlagsToExplore, flags.length);
  const seen = flags.filter((f) => explored.includes(f.id)).length;
  // Coming back from a later step: don't replay the tour, offer it again instead.
  const [startDone] = useState(() => flags.length > 0 && seen >= required && explored.length > 0);

  return (
    <div className="hm flex min-h-dvh flex-col bg-(--hm-surface) lg:h-dvh">
      <header className="hm-bar sticky top-0 z-30 flex min-h-13 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1.5 text-white lg:static">
        <Image src="/brand/humely-logo-shield-white.png" alt="Humely" width={76} height={30} unoptimized className="h-7.5 w-auto" />
        <span className="hidden border-l border-white/30 pl-4 text-sm font-medium sm:inline">{moment.brand.organizationName}</span>
        <div className="ml-auto flex items-center gap-3">
          <div className="hidden items-center gap-2 sm:flex">
            <span className="text-xs font-medium">{stepLabel}</span>
            <span aria-hidden className="flex gap-1">
              {Array.from({ length: steps.total }, (_, i) => <span key={i} className={`h-1 w-5 rounded-full ${i <= steps.current ? 'bg-white' : 'bg-white/30'}`} />)}
            </span>
          </div>
          {languageSwitch}
        </div>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[23rem_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)]">
        <div className="border-b border-(--hm-line) bg-(--hm-tint) px-4 py-3 lg:col-start-1 lg:row-start-1 lg:border-r lg:py-4">
          <h1 className="text-lg font-semibold leading-snug tracking-tight text-(--hm-ink)">{ui.tourTitle}</h1>
          <p className="mt-0.5 text-sm leading-5 text-(--hm-muted)">{ui.tourIntro}</p>
        </div>
        <GuidedTour
          moment={moment}
          ui={ui}
          explored={explored}
          onOpenFlag={onOpenFlag}
          onExploreFlag={onExploreFlag}
          required={required}
          startDone={startDone}
          onContinue={() => onContinue(seen, flags.length)}
        />
      </div>
    </div>
  );
}
