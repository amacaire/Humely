'use client';

import { useId, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { DEMO_CLIENTS } from './content';

/**
 * The isolation principle, made tangible: the cabinet above, one bounded space per client below. Choosing a client
 * opens its own space; the others stay closed. An illustration of the rule (one organisation per client, decided by
 * the server), drawn with the demonstration clients of the captures — never presented as a technical proof.
 */
export function IsolationExplorer() {
  const [selected, setSelected] = useState(DEMO_CLIENTS[1].id);
  const base = useId();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const current = DEMO_CLIENTS.find((c) => c.id === selected)!;

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = DEMO_CLIENTS[(i + delta + DEMO_CLIENTS.length) % DEMO_CLIENTS.length];
    setSelected(next.id);
    refs.current[next.id]?.focus();
  };

  return (
    <div data-iso className="rounded-[22px] bg-white/[0.04] p-5 ring-1 ring-white/10 sm:p-7">
      {/* The cabinet: one account, a role in each organisation. */}
      <div className="flex justify-center">
        <div data-iso-cabinet className="inline-flex items-center gap-3 rounded-full bg-white px-4 py-2 text-ink shadow-[0_10px_30px_-12px_rgba(0,0,0,0.6)]">
          <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0f5e4f] font-semibold text-[#f4d58d]">V</span>
          <span className="text-[14px] font-semibold">Votre cabinet</span>
          <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-slate-500">un compte</span>
        </div>
      </div>
      {/* The links: one per client, to its own space. */}
      <div aria-hidden className="relative mx-auto h-8 w-px bg-white/25" />
      <div aria-hidden data-iso-bus className="relative mx-[8%] h-px origin-center bg-white/25" />

      <div role="radiogroup" aria-label="Choisir une organisation cliente de démonstration" className="mt-0 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {DEMO_CLIENTS.map((c, i) => {
          const on = c.id === selected;
          return (
            <div key={c.id} className="flex flex-col items-center">
              <span aria-hidden className={`h-5 w-px transition-colors ${on ? 'bg-violet-300' : 'bg-white/25'}`} />
              <button
                ref={(el) => { refs.current[c.id] = el; }}
                type="button"
                role="radio"
                aria-checked={on}
                aria-controls={`${base}-space`}
                tabIndex={on ? 0 : -1}
                onClick={() => setSelected(c.id)}
                onKeyDown={(e) => onKey(e, i)}
                data-iso-room
                className={`relative w-full rounded-2xl border px-3 py-3.5 text-left outline-none transition-[opacity,border-color,background-color,transform] duration-300 focus-visible:ring-2 focus-visible:ring-violet-300 ${on ? 'border-violet-300 bg-violet-500/15 opacity-100' : 'border-dashed border-white/20 bg-white/[0.02] opacity-55 hover:opacity-90'}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-[14px] font-semibold text-white">{c.name}</span>
                  {!on && <Lock size={13} aria-hidden className="shrink-0 text-white/50" />}
                </span>
                <span className="mt-1 block font-mono text-[11px] text-mist">{c.people} collaborateurs</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* The chosen client's own space: only its figures. */}
      <div id={`${base}-space`} aria-live="polite" className="mt-5 rounded-2xl bg-white p-5 text-ink">
        <div key={current.id} className="hm-matrix-in">
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-violet-700">Espace de l’organisation</p>
          <p className="mt-1 text-[1.25rem] font-semibold tracking-[-0.02em]">{current.name}</p>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-[14px] sm:grid-cols-3">
            <div><dt className="text-slate-500">Collaborateurs</dt><dd className="font-semibold">{current.people}</dd></div>
            <div><dt className="text-slate-500">Risque humain</dt><dd className="font-semibold">{current.score === null ? 'Pas encore mesuré' : `${current.score}/100 · ${current.level}`}</dd></div>
            <div className="col-span-2 sm:col-span-1"><dt className="text-slate-500">Sur 30 jours</dt><dd className="font-semibold">{current.trend}</dd></div>
          </dl>
          <p className="mt-4 border-t border-hairline pt-3 text-[13px] leading-5 text-slate-600">
            Ses collaborateurs, campagnes, formations et résultats ne sont visibles que dans cet espace. Les {DEMO_CLIENTS.length - 1} autres organisations restent fermées.
          </p>
        </div>
      </div>
      <p className="mt-3 text-[12px] leading-5 text-mist">Illustration avec les organisations de démonstration des captures (données fictives).</p>
    </div>
  );
}
