"use client";

import { Info } from 'lucide-react';
import { useState } from 'react';
import type { VideoItem } from '../../lib/course-content';
import { parseEmbedUrl } from '../../lib/course-embed';
import type { TrainingScopeConfig } from '../../lib/training-scope';
import { ChipGroup, type ChipOption } from '../training/ChipGroup';
import { apiUpload, getApiOrigin, HttpError } from '../../lib/api';
import { useCourseFileUrl } from './course-files';
import { errorClass, fieldClass, hintClass, labelClass } from './field-styles';
import { FileSlot } from './FileSlot';

const SOURCES: ChipOption<string>[] = [{ value: 'upload', label: 'Importer un fichier' }, { value: 'embed', label: 'Lien YouTube ou Vimeo' }];

/** A video from a file (MP4 / WebM, private storage) or an external player, with an optional cover, subtitles, a transcript and the "watch to the
 * end" rule. Watching is not understanding: the editor says so and points to the question block. */
export function VideoEditor({ item, onChange, scope, trainingId }: { item: VideoItem; onChange: (item: VideoItem) => void; scope: TrainingScopeConfig; trainingId: string }) {
  const videoUrl = useCourseFileUrl(item.source === 'upload' ? item.assetId : '');
  const captionsUrl = useCourseFileUrl(item.captionsAssetId);
  // The link is typed freely and only stored once it is a link we accept (rebuilt from its id), so a half-typed address never reaches the course.
  const [link, setLink] = useState(item.embedUrl);
  const parsed = link.trim() ? parseEmbedUrl(link) : null;
  const linkInvalid = link.trim() !== '' && !parsed;
  const [posterBusy, setPosterBusy] = useState(false);
  const [posterError, setPosterError] = useState<string | null>(null);

  const uploadPoster = async (file: File | undefined) => {
    if (!file) return;
    setPosterError(null);
    setPosterBusy(true);
    try {
      const { url } = await apiUpload<{ url: string }>(`${scope.apiBase}/${trainingId}/images`, file);
      onChange({ ...item, posterUrl: `${getApiOrigin()}${url}` });
    } catch (cause) { setPosterError(cause instanceof HttpError ? cause.message : 'L’image n’a pas pu être importée.'); }
    finally { setPosterBusy(false); }
  };

  return (
    <div className="space-y-6 p-6 sm:p-8">
      <div>
        <label htmlFor="vid-title" className={labelClass}>Titre</label>
        <input id="vid-title" value={item.title} onChange={(e) => onChange({ ...item, title: e.target.value })} maxLength={200} placeholder="Ex. Reconnaître un e-mail de phishing en 2 minutes" className={`mt-1.5 ${fieldClass}`} />
      </div>
      <div>
        <label htmlFor="vid-desc" className={labelClass}>Description</label>
        <textarea id="vid-desc" value={item.description} onChange={(e) => onChange({ ...item, description: e.target.value })} maxLength={2000} rows={2} placeholder="Ce que l’apprenant va voir (facultatif)." className={`mt-1.5 ${fieldClass}`} />
      </div>

      <div><ChipGroup label="Source de la vidéo" options={SOURCES} value={item.source} onChange={(source) => onChange({ ...item, source: source === 'embed' ? 'embed' : 'upload' })} /></div>

      {item.source === 'upload' ? (
        <>
          <FileSlot
            id="vid-file" label="Fichier vidéo" kind="video" accept="video/mp4,video/webm,.mp4,.webm" maxBytes={100 * 1024 * 1024}
            current={item.assetId ? { name: 'Vidéo importée', size: 0 } : null}
            hint="MP4 ou WebM, 100 Mo au maximum. Le fichier reste privé."
            scope={scope} trainingId={trainingId} openUrl={videoUrl}
            onUploaded={(file) => onChange({ ...item, assetId: file.assetId })}
            onRemove={() => onChange({ ...item, assetId: '' })}
          />
          <FileSlot
            id="vid-captions" label="Sous-titres (facultatif)" kind="captions" accept="text/vtt,.vtt" maxBytes={512 * 1024}
            current={item.captionsAssetId ? { name: 'Sous-titres', size: 0 } : null}
            hint="Fichier WebVTT (.vtt). Affiché par le lecteur, ils rendent la vidéo accessible aux personnes sourdes ou malentendantes."
            scope={scope} trainingId={trainingId} openUrl={captionsUrl}
            onUploaded={(file) => onChange({ ...item, captionsAssetId: file.assetId })}
            onRemove={() => onChange({ ...item, captionsAssetId: '' })}
          />
        </>
      ) : (
        <div>
          <label htmlFor="vid-link" className={labelClass}>Lien de la vidéo</label>
          <input
            id="vid-link" value={link} placeholder="https://www.youtube.com/watch?v=…" inputMode="url" autoComplete="off"
            onChange={(e) => { setLink(e.target.value); const next = e.target.value.trim() ? parseEmbedUrl(e.target.value) : null; if (next) onChange({ ...item, embedUrl: next.embedUrl }); else if (!e.target.value.trim()) onChange({ ...item, embedUrl: '' }); }}
            aria-invalid={linkInvalid} className={`mt-1.5 ${fieldClass}`}
          />
          {linkInvalid ? <p role="alert" className={errorClass}>Ce lien n’est pas accepté : seules les vidéos YouTube et Vimeo (adresse en https) peuvent être intégrées.</p>
            : parsed ? <p className={hintClass}>Vidéo {parsed.provider === 'youtube' ? 'YouTube' : 'Vimeo'} reconnue. Elle est lue depuis le site du fournisseur, dans un lecteur isolé.</p>
              : <p className={hintClass}>Collez l’adresse de la vidéo, telle qu’elle apparaît dans la barre de votre navigateur.</p>}
        </div>
      )}

      <div>
        <span className={labelClass}>Image de couverture (facultatif)</span>
        <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
          {item.posterUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.posterUrl} alt="" className="h-14 w-24 rounded-lg border border-slate-200 object-cover dark:border-slate-800" />
          )}
          <label className="inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-violet-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800">
            {posterBusy ? 'Importation…' : item.posterUrl ? 'Remplacer l’image' : 'Importer une image'}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" disabled={posterBusy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; void uploadPoster(file); }} />
          </label>
          {item.posterUrl && <button type="button" onClick={() => onChange({ ...item, posterUrl: '' })} className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800">Retirer</button>}
        </div>
        {posterError && <p role="alert" className={errorClass}>{posterError}</p>}
        <p className={hintClass}>Affichée avant la lecture d’une vidéo importée.</p>
      </div>

      <div>
        <label htmlFor="vid-transcript" className={labelClass}>Transcription (facultatif)</label>
        <textarea id="vid-transcript" value={item.transcript} onChange={(e) => onChange({ ...item, transcript: e.target.value })} maxLength={20000} rows={5} placeholder="Le texte de la vidéo, pour la lire plutôt que la regarder." className={`mt-1.5 ${fieldClass}`} />
        <p className={hintClass}>Proposée à l’apprenant sous la vidéo. Recommandée : sans sous-titres ni transcription, la vidéo est inaccessible à certaines personnes.</p>
      </div>

      <label className="flex items-start justify-between gap-3">
        <span><span className="block text-sm font-semibold text-slate-800 dark:text-slate-200">Visionnage obligatoire</span><span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">L’apprenant ne peut pas continuer avant la fin de la vidéo, ni avancer plus vite que sa lecture.</span></span>
        <input type="checkbox" role="switch" checked={item.mustWatch} onChange={(e) => onChange({ ...item, mustWatch: e.target.checked })} className="mt-1 h-5 w-9 shrink-0 accent-violet-600" />
      </label>
      {item.mustWatch && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <Info size={14} aria-hidden className="mt-0.5 shrink-0" />
          Avoir regardé une vidéo ne prouve pas qu’elle a été comprise. Ajoutez une question juste après pour vérifier ce qui a été retenu.
          {item.source === 'embed' ? ' Pour une vidéo externe, Humely ne peut pas savoir jusqu’où elle a été lue : l’apprenant confirme l’avoir regardée.' : ''}
        </p>
      )}
    </div>
  );
}
