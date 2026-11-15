"use client";

import { Play } from 'lucide-react';
import { useState } from 'react';
import type { UiDict } from '../../lib/learning-i18n';
import { playerSrc, type ExplainerVideo } from '../../lib/learning-video';
import type { Locale } from '../../lib/learning-types';

/**
 * The explainer video, as a click-to-play poster: nothing is requested from the video host (no frame, no script, no thumbnail) until the
 * person presses play, so opening this page — often from a phone, straight from an e-mail — stays light and shares nothing with a third party.
 * Playing never starts by itself; the press is what starts it (and the sound with it). 16:9 at every width, never wider than its column.
 */
export function ExplainerPlayer({ video, ui, locale }: { video: ExplainerVideo; ui: UiDict; locale: Locale }) {
  const [playing, setPlaying] = useState(false);
  const src = playerSrc(video, locale);
  if (!src) return null;
  const note = video.language !== locale ? ui.video.inFrench : null;

  return (
    <figure className="min-w-0">
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-slate-900 ring-1 ring-slate-950/10 dark:ring-white/10">
        {playing ? (
          <iframe
            src={src}
            title={video.title}
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            className="absolute inset-0 h-full w-full border-0"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={ui.video.play(video.title)}
            className="group absolute inset-0 flex flex-col items-center justify-center gap-4 p-5 text-white outline-offset-[-6px] focus-visible:outline-2 focus-visible:outline-white"
          >
            <span aria-hidden className="pointer-events-none absolute left-1/2 top-[44%] size-40 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10 sm:size-56" />
            <span aria-hidden className="pointer-events-none absolute left-1/2 top-[44%] size-64 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/5 sm:size-96" />
            <span className="relative grid size-16 place-items-center rounded-full bg-white text-slate-950 transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none sm:size-20">
              <Play aria-hidden className="ml-1 size-6 fill-current sm:size-7" />
            </span>
            <span className="text-sm font-semibold tracking-wide text-white/90">{ui.video.durationLabel}</span>
            <span className="absolute inset-x-5 bottom-4 hidden text-balance text-left text-sm font-medium leading-5 text-white/70 sm:block sm:text-base">{video.title}</span>
          </button>
        )}
      </div>
      <figcaption className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-400">
        {ui.video.credit(video.author)}{note ? ` · ${note}` : ''}
      </figcaption>
    </figure>
  );
}
