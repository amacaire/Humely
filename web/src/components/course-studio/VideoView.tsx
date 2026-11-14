"use client";

import { CheckCircle2, PlayCircle } from 'lucide-react';
import { useRef, useState } from 'react';
import type { VideoItem } from '../../lib/course-content';
import { useCourseFileUrl } from './course-files';

/** A video: an uploaded file (played by the browser, with its subtitles) or an external player (YouTube / Vimeo, rebuilt from the video id by the
 * server). With `mustWatch` the learner cannot skip ahead of what they have already watched, and the content counts as done once it reached the
 * end — which shows it was played, not understood: the author is told to pair it with a question. An external player cannot tell us when it ended,
 * so there the learner confirms they watched it. */
export function VideoView({ item, player = false, onWatched }: { item: VideoItem; player?: boolean; onWatched?: () => void }) {
  const videoUrl = useCourseFileUrl(item.source === 'upload' ? item.assetId : '');
  const captionsUrl = useCourseFileUrl(item.captionsAssetId);
  const [watched, setWatched] = useState(false);
  const reached = useRef(0);
  const finish = () => { setWatched(true); onWatched?.(); };

  const embedded = item.source === 'embed';
  return (
    <div className="space-y-5">
      <div>
        <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-blue-700"><PlayCircle size={12} aria-hidden />Vidéo</span>
        {item.title && <h2 className={`font-bold leading-tight text-slate-950 dark:text-slate-100 ${player ? 'text-2xl sm:text-3xl' : 'text-xl'}`}>{item.title}</h2>}
      </div>
      {item.description && <p className={`whitespace-pre-line text-slate-700 dark:text-slate-300 ${player ? 'text-lg leading-8' : 'text-[15px] leading-7'}`}>{item.description}</p>}

      {embedded ? (
        item.embedUrl ? (
          <div className="aspect-video w-full overflow-hidden rounded-2xl bg-slate-950">
            <iframe src={item.embedUrl} title={item.title || 'Vidéo'} allow="fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation" loading="lazy" className="h-full w-full border-0" />
          </div>
        ) : <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">Aucun lien de vidéo n’a encore été renseigné.</p>
      ) : item.assetId ? (
        videoUrl ? (
          // crossOrigin: the subtitles are a separate request to the API's origin, which the browser only reads in CORS mode.
          <video
            key={videoUrl}
            controls
            preload="metadata"
            playsInline
            crossOrigin="anonymous"
            poster={item.posterUrl || undefined}
            aria-label={item.title || 'Vidéo'}
            className="aspect-video w-full rounded-2xl bg-slate-950"
            onTimeUpdate={(e) => { const v = e.currentTarget; if (!v.seeking && v.currentTime > reached.current && v.currentTime - reached.current < 2) reached.current = v.currentTime; }}
            onSeeking={(e) => { const v = e.currentTarget; if (item.mustWatch && !watched && v.currentTime > reached.current + 0.5) v.currentTime = reached.current; }}
            onEnded={() => { if (item.mustWatch) finish(); }}
          >
            <source src={videoUrl} />
            {captionsUrl && <track kind="captions" src={captionsUrl} srcLang="fr" label="Français" default />}
            Votre navigateur ne peut pas lire cette vidéo.
          </video>
        ) : <div className="aspect-video w-full animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" aria-busy="true" />
      ) : <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">Aucune vidéo n’a encore été importée.</p>}

      {item.mustWatch && (
        watched
          ? <p role="status" className="lx-rise flex items-center gap-2 text-sm font-semibold text-emerald-700"><CheckCircle2 size={16} aria-hidden />Vidéo terminée.</p>
          : embedded && item.embedUrl
            ? <button type="button" onClick={finish} className="inline-flex min-h-10 items-center rounded-full bg-slate-950 px-5 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400">J’ai regardé la vidéo</button>
            : <p className="text-sm text-slate-500 dark:text-slate-400">Regardez la vidéo jusqu’au bout pour continuer.</p>
      )}

      {item.transcript.trim() && (
        <details className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <summary className="cursor-pointer text-sm font-semibold text-slate-800 outline-none focus-visible:underline dark:text-slate-200">Lire la transcription</summary>
          <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-700 dark:text-slate-300">{item.transcript}</p>
        </details>
      )}
    </div>
  );
}
