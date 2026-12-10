'use client';

import Image from 'next/image';
import { useId, useState } from 'react';
import type { ResolvedAsset } from '../../../lib/marketing-assets';

/**
 * Before / after on two real captures of the same collaborator's space: without the cabinet's brand (the
 * organisation's name in the header), then with it (the cabinet's logo). Only the header changes, so a magnified
 * strip of it sits above the full screen. Crossfade in CSS (none when motion is reduced).
 */
export function BrandCompare({ before, after }: { before: ResolvedAsset; after: ResolvedAsset }) {
  const [branded, setBranded] = useState(true);
  const base = useId();
  const shots = [{ key: 'before', a: before, on: !branded }, { key: 'after', a: after, on: branded }];

  return (
    <figure className="m-0">
      <div role="radiogroup" aria-label="Aperçu de l’espace d’un collaborateur" className="tf-toggle relative inline-grid grid-cols-2 rounded-full bg-white p-1 ring-1 ring-hairline" data-annual={branded}>
        <span aria-hidden className="tf-toggle-thumb absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-ink" />
        {[{ v: false, label: 'Sans votre marque' }, { v: true, label: 'Avec votre marque' }].map((o) => (
          <button
            key={o.label}
            type="button"
            role="radio"
            aria-checked={branded === o.v}
            aria-controls={`${base}-shot`}
            tabIndex={branded === o.v ? 0 : -1}
            onClick={() => setBranded(o.v)}
            onKeyDown={(e) => { if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); setBranded(!branded); (e.currentTarget.parentElement?.querySelector(`[aria-checked="false"]`) as HTMLElement | null)?.focus(); } }}
            className={`relative z-10 min-h-11 rounded-full px-4 text-[14px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500 sm:px-5 ${branded === o.v ? 'text-white' : 'text-slate-600 hover:text-ink'}`}
          >
            {o.label}
          </button>
        ))}
      </div>

      {/* The header, magnified: the one place that changes. */}
      <div className="mt-5 overflow-hidden rounded-[14px] bg-white ring-1 ring-ink/10">
        <div className="relative" style={{ aspectRatio: '7.5 / 1' }}>
          {shots.map((s) => (
            <div key={s.key} aria-hidden className={`pb-fade absolute inset-0 ${s.on ? 'opacity-100' : 'opacity-0'}`}>
              <Image src={s.a.src} width={s.a.width} height={s.a.height} alt="" sizes="(min-width: 1024px) 1100px, 220vw" className="absolute left-0 top-0 h-auto max-w-none" style={{ width: '235%' }} />
            </div>
          ))}
          <span aria-hidden className={`pointer-events-none absolute left-[4.2%] top-[17%] h-[66%] rounded-xl ring-2 ring-violet-500 transition-[width] duration-500 ${branded ? 'w-[9.6%]' : 'w-[25%]'}`} />
        </div>
      </div>

      <div id={`${base}-shot`} aria-live="polite" className="relative mt-4 overflow-hidden rounded-[14px] bg-white ring-1 ring-ink/10 shadow-[0_30px_60px_-30px_rgba(30,27,75,0.35)]">
        <div className="relative" style={{ aspectRatio: `${after.width} / ${after.height}` }}>
          {shots.map((s) => (
            <Image key={s.key} src={s.a.src} width={s.a.width} height={s.a.height} alt={s.on ? s.a.alt : ''} aria-hidden={!s.on} sizes="(min-width: 1024px) 700px, 100vw" className={`pb-fade absolute inset-0 h-full w-full ${s.on ? 'opacity-100' : 'opacity-0'}`} />
          ))}
        </div>
      </div>
      <figcaption className="mt-3 text-xs leading-5 text-slate-500">{branded ? after.caption : before.caption}</figcaption>
    </figure>
  );
}
