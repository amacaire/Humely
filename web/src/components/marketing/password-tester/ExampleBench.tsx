'use client';

import { useEffect, useRef, useState } from 'react';
import { estimatePassword } from '../../../lib/password-health/strength/password-strength.service';
import { analyzePassword, LEVEL_LABEL, type PasswordAnalysis } from '../../../lib/password-simulator/analysis';
import { BENCH } from './content';
import { LEVEL_TEXT, RISK_COLOR } from './PasswordLab';
import { timePercent, TIME_TICKS } from './tester-model';

/**
 * The lesson « length and unpredictability beat complexity », measured: five made-up passwords go through the same engine as the tester, when
 * the section comes into view. No figure is written by hand, and the visitor's own input never appears here.
 */
export function ExampleBench() {
  const ref = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState<Array<PasswordAnalysis | null>>(BENCH.map(() => null));
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const run = () => {
      if (started.current) return;
      started.current = true;
      Promise.all(BENCH.map(async (b) => analyzePassword(b.value, await estimatePassword(b.value, 'interactive')))).then(setRows, () => undefined);
    };
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { run(); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} data-bench className="rounded-[22px] bg-white p-5 ring-1 ring-hairline sm:p-8">
      <div aria-hidden className="relative hidden h-6 md:ml-[15rem] md:mr-[10rem] md:block">
        {TIME_TICKS.map((t) => <span key={t.label} className="absolute top-0 -translate-x-1/2 whitespace-nowrap font-mono text-[11px] text-slate-500" style={{ left: `${timePercent(t.log10)}%` }}>{t.short}</span>)}
      </div>
      <ul className="divide-y divide-hairline">
        {BENCH.map((b, i) => {
          const a = rows[i];
          const fast = a?.scenarios.find((s) => s.scenario.id === 'offline-fast');
          const p = fast ? timePercent(fast.secondsLog10) : 0;
          return (
            <li key={b.value} className="grid gap-2 py-4 md:grid-cols-[15rem_minmax(0,1fr)_10rem] md:items-center md:gap-6">
              <div>
                <p className="font-mono text-[15px] text-ink">{b.value}</p>
                <p className="mt-0.5 text-[13px] text-slate-500">{b.label} · {b.note}</p>
              </div>
              <div aria-hidden className="relative h-2.5">
                <span className="absolute inset-0 rounded-full bg-paper ring-1 ring-hairline" />
                {TIME_TICKS.map((t) => <span key={t.label} className="absolute top-0 h-full w-px bg-ink/10" style={{ left: `${timePercent(t.log10)}%` }} />)}
                <span data-bench-bar className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${p}%`, background: fast ? RISK_COLOR[fast.risk] : 'transparent' }} />
              </div>
              <div className="md:text-right">
                <p className="text-[15px] font-semibold">{fast ? fast.duration.label : '…'}</p>
                <p className={`text-[12.5px] font-medium ${a ? LEVEL_TEXT[a.level] : 'text-slate-500'}`}>{a ? LEVEL_LABEL[a.level] : 'Mesure en cours'}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-[12.5px] leading-5 text-slate-500">Exemples fictifs, mesurés en direct par le même moteur que le testeur. La barre montre le pire de nos scénarios (base volée, procédé rapide) ; le niveau tient compte des trois.</p>
    </div>
  );
}
