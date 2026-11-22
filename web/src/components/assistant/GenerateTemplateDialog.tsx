"use client";

import Image from 'next/image';
import { ImagePlus, Sparkles, Wand2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { generateTemplate, optimizeTemplateBrief, type GeneratedTemplate } from '../../lib/ai-assistant';
import { tr, tx, useT } from '../../lib/i18n';

const EXAMPLES: Record<'EMAIL' | 'LANDING_PAGE', string> = {
  EMAIL: tx('Ex. Un faux e-mail de la DSI qui demande de réinitialiser son mot de passe avant expiration, ton urgent mais professionnel.'),
  LANDING_PAGE: tx('Ex. Une fausse page de connexion imitant un portail RH, avec un message rassurant et un champ identifiant/mot de passe.'),
};

// Client-side mirror of api/src/training/course-image.ts's own cap — not the source of truth (the
// server re-validates the real bytes), just an early, friendly rejection before any upload happens.
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// Same chrome as NewCampaignDialog/NewAutomationDialog/NewTrainingProgramDialog — one visual language
// across every dialog in the app, so "Générer avec l'IA" reads as part of the same family rather than
// a bolted-on feature.
const primaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 hover:bg-violet-500 disabled:opacity-50';
const secondaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:border-violet-200 hover:text-violet-700 disabled:opacity-50';

/**
 * "Générer avec l'IA" — a button that opens a dialog for a free-text brief, then drops the generated
 * content straight into the caller's own editor state (never saved by itself: the page's existing Save
 * button, under whatever edit permission it already enforces, is what actually persists it — see
 * api/src/ai/template-generation.service.ts's own doc comment).
 */
export function GenerateTemplateDialog({ kind, onGenerated }: { kind: 'EMAIL' | 'LANDING_PAGE'; onGenerated: (result: GeneratedTemplate) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [brief, setBrief] = useState('');
  const [image, setImage] = useState<{ file: File; previewUrl: string } | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const clearImage = () => {
    setImage((current) => { if (current) URL.revokeObjectURL(current.previewUrl); return null; });
    setImageError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  function onPickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setImageError(tr('Ce fichier n’est pas une image.')); return; }
    if (file.size > MAX_IMAGE_BYTES) { setImageError(tr('Image trop volumineuse (5 Mo maximum).')); return; }
    setImage((current) => { if (current) URL.revokeObjectURL(current.previewUrl); return { file, previewUrl: URL.createObjectURL(file) }; });
    setImageError(null);
  }

  const mutation = useMutation({
    mutationFn: () => generateTemplate(kind, brief.trim(), image?.file),
    onSuccess: (result) => {
      onGenerated(result);
      setOpen(false);
      setBrief('');
      clearImage();
    },
  });

  // "Optimiser le prompt" — a separate action from "Générer" itself: it only rewrites the brief in
  // place (the person can still edit the result) and never touches the editor/template content.
  const optimizeMutation = useMutation({
    mutationFn: () => optimizeTemplateBrief(kind, brief.trim()),
    onSuccess: setBrief,
  });

  const busy = mutation.isPending || optimizeMutation.isPending;
  const close = () => { if (!busy) { setOpen(false); mutation.reset(); optimizeMutation.reset(); clearImage(); } };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `close` is stable enough for a dialog lifecycle hook
  }, [open]);

  // Revoke the preview object URL on unmount too (not just on close/replace) — it would otherwise leak
  // for as long as the page stays open if the person generates successfully and never reopens the dialog.
  useEffect(() => () => { if (image) URL.revokeObjectURL(image.previewUrl); }, [image]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-9 items-center gap-1.5 rounded-lg border border-violet-200 dark:border-violet-500/30 bg-violet-50 dark:bg-violet-500/10 px-3 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/20">
        <Sparkles size={13} aria-hidden />{t('Générer avec l’IA')}
      </button>

      {open && (
        <div role="dialog" aria-modal="true" aria-labelledby="generate-template-title" className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white dark:bg-slate-900 shadow-2xl shadow-indigo-900/20">
            <header className="relative shrink-0 overflow-hidden bg-gradient-to-br from-violet-100 via-indigo-50 to-amber-50 px-7 pb-5 pt-6">
              <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-amber-200/60 blur-3xl" />
              <button type="button" onClick={close} aria-label={t('Fermer')} className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/80 dark:bg-slate-900 text-slate-500 dark:text-slate-400 shadow-sm outline-none hover:bg-white dark:hover:bg-slate-900 hover:text-slate-800 dark:hover:text-slate-200 focus-visible:ring-2 focus-visible:ring-violet-400">
                <X size={17} aria-hidden />
              </button>
              <div className="relative flex items-end gap-5">
                <Image src="/brand/mascot/mascot-assistant-hq.png" alt="" width={809} height={752} unoptimized className="-mb-2 h-24 w-auto shrink-0 drop-shadow-lg" />
                <div className="min-w-0 pb-1">
                  <h2 id="generate-template-title" className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{t('Générer avec l’IA')}</h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t('Décrivez le scénario souhaité, l’IA propose un brouillon prêt à ajuster.')}</p>
                </div>
              </div>
            </header>

            <div className="overflow-y-auto px-7 py-6">
              <section className="space-y-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-700"><Wand2 size={20} aria-hidden /></span>
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">{kind === 'EMAIL' ? t('Le faux e-mail') : t('La fausse page')}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('Plus la description est précise (expéditeur imité, prétexte, ton), plus le résultat sera réaliste.')}</p>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <label htmlFor="generate-brief" className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Description du scénario')} {!image && <span className="text-rose-500">*</span>}</label>
                    <button type="button" onClick={() => optimizeMutation.mutate()} disabled={!brief.trim() || busy} className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-violet-600 dark:text-violet-300 outline-none hover:underline focus-visible:underline disabled:cursor-not-allowed disabled:text-slate-300 dark:disabled:text-slate-600 disabled:no-underline">
                      <Wand2 size={12} aria-hidden />{optimizeMutation.isPending ? t('Optimisation…') : t('Optimiser le prompt')}
                    </button>
                  </div>
                  <textarea
                    id="generate-brief"
                    value={brief}
                    onChange={(e) => setBrief(e.target.value)}
                    disabled={busy}
                    rows={5}
                    autoFocus
                    placeholder={t(EXAMPLES[kind])}
                    maxLength={2000}
                    aria-invalid={!brief.trim() && !image}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-3 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 disabled:cursor-not-allowed disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Image de référence (facultatif)')}</label>
                  <input ref={fileInputRef} type="file" accept="image/*" onChange={onPickImage} disabled={busy} className="hidden" id="generate-image-input" />
                  {image ? (
                    <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
                      {/* eslint-disable-next-line @next/next/no-img-element -- a local blob: preview URL, not a remote/static asset next/image can optimize */}
                      <img src={image.previewUrl} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover" />
                      <span className="min-w-0 flex-1 truncate text-xs text-slate-500 dark:text-slate-400">{image.file.name}</span>
                      <button type="button" onClick={clearImage} disabled={busy} aria-label={t('Retirer l’image')} className="shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-50">
                        <X size={14} aria-hidden />
                      </button>
                    </div>
                  ) : (
                    <label htmlFor="generate-image-input" className={`flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-3.5 py-3 text-sm font-semibold text-slate-500 dark:text-slate-400 ${busy ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:border-violet-300 hover:text-violet-600'}`}>
                      <ImagePlus size={16} aria-hidden />{t('Joindre une image (capture d’écran, maquette…)')}
                    </label>
                  )}
                  {imageError && <p role="alert" className="mt-1.5 text-xs text-rose-600">{imageError}</p>}
                  {image && <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">{t('L’IA s’inspirera de cette image pour reproduire un template similaire ; vous pouvez laisser la description vide.')}</p>}
                </div>

                {optimizeMutation.isError && <p role="alert" className="text-sm text-rose-600">{optimizeMutation.error instanceof Error ? optimizeMutation.error.message : t('Optimisation impossible.')}</p>}
                {mutation.isError && <p role="alert" className="text-sm text-rose-600">{mutation.error instanceof Error ? mutation.error.message : t('Génération impossible.')}</p>}
                <p className="text-xs text-slate-400 dark:text-slate-500">{t('Le contenu généré remplacera l’aperçu dans l’éditeur — rien n’est enregistré avant que vous cliquiez sur « Enregistrer ».')}</p>
              </section>
            </div>

            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800 px-7 py-4">
              <button type="button" onClick={close} disabled={busy} className={secondaryClass}>{t('Annuler')}</button>
              <button type="button" onClick={() => mutation.mutate()} disabled={(!brief.trim() && !image) || busy} className={primaryClass}>{mutation.isPending ? t('Génération…') : <><Sparkles size={15} aria-hidden />{t('Générer')}</>}</button>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
