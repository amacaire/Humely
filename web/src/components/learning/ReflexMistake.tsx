"use client";

import { LifeBuoy, ShieldAlert, X } from 'lucide-react';
import { useState } from 'react';
import type { UiDict } from '../../lib/learning-i18n';
import { defaultMistakeTab, type MistakeStep, type MistakeTab, type ReflexGuide } from '../../lib/learning-reflexes';
import type { TeachableMoment } from '../../lib/learning-types';
import { ACCENT_TEXT } from './ReflexGestures';
import { TabList, panelProps } from './ReflexTabs';

type Props = { moment: TeachableMoment; ui: UiDict; guide: ReflexGuide; visited: MistakeTab[]; onVisit: (tab: MistakeTab) => void };

/**
 * « Et si vous avez déjà cliqué ? » — reassuring and easy to find. The steps are deliberately generic (stop, warn, say what happened, follow
 * instructions): the technical response belongs to the organisation, so its own reporting channel is shown beside them, from the moment.
 */
export function ReflexMistake({ moment, ui, guide, visited, onVisit }: Props) {
  const [tab, setTab] = useState<MistakeTab>(defaultMistakeTab(moment.path));
  const steps: MistakeStep[] = guide.mistake[tab];
  const reporting = moment.actions.reporting;
  const hasReporting = Boolean(reporting.method || reporting.contact || reporting.instructions);
  const g = guide.ui;

  return (
    <div className="rounded-3xl bg-slate-100 p-6 dark:bg-slate-900 sm:p-10">
      <div className="flex flex-col items-start gap-4 sm:flex-row">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-(--lx-accent) shadow-sm ring-1 ring-slate-950/5 dark:bg-slate-800 dark:ring-white/10"><LifeBuoy size={24} /></span>
        <div>
          <h2 id="lx-mistake-title" tabIndex={-1} className="text-2xl font-semibold tracking-tight text-slate-950 outline-none dark:text-slate-50 sm:text-3xl">{g.mistakeTitle}</h2>
          <p className="mt-2 max-w-2xl text-base leading-7 text-slate-700 dark:text-slate-300">{g.mistakeLead}</p>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{g.mistakeByPath[moment.path]}</p>
        </div>
      </div>

      <TabList
        base="lx-mistake"
        label={g.mistakeTabsAria}
        value={tab}
        onChange={(id) => {
          setTab(id as MistakeTab);
          onVisit(id as MistakeTab);
        }}
        className="mt-8 flex flex-col gap-2 sm:flex-row"
        items={(['clicked', 'entered'] as const).map((id) => ({
          id,
          className: (selected) => `min-h-12 rounded-xl border-2 px-5 py-2.5 text-left text-[15px] transition-colors motion-reduce:transition-none ${selected ? 'border-(--lx-accent) bg-white font-semibold text-slate-950 shadow-sm dark:bg-slate-800 dark:text-slate-50' : 'border-slate-300 font-medium text-slate-700 hover:bg-white dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800'}`,
          node: () => g.mistakeTabs[id],
        }))}
      />

      <div key={tab} role="tabpanel" {...panelProps('lx-mistake', tab)} className="lx-rise mt-8 grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-14">
        <ol className="space-y-6">
          {steps.map((step, index) => (
            <li key={step.title} className="flex items-start gap-4">
              <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full bg-white text-base font-bold tabular-nums shadow-sm ring-1 ring-slate-950/5 dark:bg-slate-800 dark:ring-white/10 ${ACCENT_TEXT}`}>{index + 1}</span>
              <div className="pt-0.5">
                <p className="text-lg font-semibold leading-7 text-slate-950 dark:text-slate-50">{step.title}</p>
                <p className="mt-1 text-base leading-7 text-slate-700 dark:text-slate-300">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="space-y-6 self-start">
          <section aria-labelledby="lx-mistake-report" className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-950/5 dark:bg-slate-800 dark:ring-white/10">
            <h3 id="lx-mistake-report" className="flex items-center gap-2.5 text-lg font-semibold text-slate-950 dark:text-slate-50"><ShieldAlert size={20} aria-hidden className={ACCENT_TEXT} />{ui.reportingTitle}</h3>
            {hasReporting ? (
              <dl className="mt-4 space-y-4 text-[15px] leading-6">
                {reporting.method && <div className="text-base font-semibold text-slate-950 dark:text-slate-50">{ui.reportingMethod[reporting.method]}</div>}
                {reporting.contact && (
                  <div>
                    <dt className="text-xs font-medium text-slate-600 dark:text-slate-400">{ui.contactLabel}</dt>
                    <dd className="mt-1 break-all font-semibold text-slate-950 dark:text-slate-50">{reporting.contact}</dd>
                  </div>
                )}
                {reporting.instructions && (
                  <div>
                    <dt className="text-xs font-medium text-slate-600 dark:text-slate-400">{ui.instructionsLabel}</dt>
                    <dd className="mt-1 text-slate-800 dark:text-slate-200">{reporting.instructions}</dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="mt-3 text-[15px] leading-6 text-slate-700 dark:text-slate-300">{g.reportFallback}</p>
            )}
          </section>

          <div>
            <p className="text-sm font-semibold text-slate-950 dark:text-slate-50">{g.avoidTitle}</p>
            <ul className="mt-2 space-y-1.5">
              {guide.avoid.map((item) => (
                <li key={item} className="flex items-start gap-2 text-[15px] leading-6 text-slate-800 dark:text-slate-200"><X size={16} aria-hidden className="mt-1 shrink-0 text-rose-700 dark:text-rose-400" />{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <p className="mt-8 border-t border-slate-300 pt-5 text-sm leading-6 text-slate-700 dark:border-slate-700 dark:text-slate-300">{g.procedure}</p>
      <p className="mt-3 text-sm font-semibold text-slate-600 dark:text-slate-400" aria-live="polite">{g.mistakeProgress(visited.length)}</p>
    </div>
  );
}
