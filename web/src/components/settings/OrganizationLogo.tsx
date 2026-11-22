"use client";

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { SquareImageError, prepareLogoImage } from '../../lib/square-image';
import { useToast } from '../../lib/toast-context';
import { OrgAvatar } from '../OrgAvatar';
import { useT } from '../../lib/i18n';

/**
 * Organisation logo. Saved as soon as it is chosen (or removed): an image is a decision in itself, and saving it apart from the
 * identity form means a refused image can never hide that the name was saved, or the other way round. The image is fitted
 * (never cropped) and encoded as PNG or JPEG in the browser (lib/square-image.ts), so it also works in e-mails and PDFs.
 */
export function OrganizationLogo({ id, name, current }: { id: string; name: string; current?: string | null }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preparing, setPreparing] = useState(false);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['organization', 'me'] });
    void queryClient.invalidateQueries({ queryKey: ['organizations', 'mine'] });
  };
  const upload = useMutation({
    mutationFn: (dataUrl: string) => apiFetch('/organizations/me/logo', { method: 'PUT', body: JSON.stringify({ dataUrl }) }),
    onSuccess: () => { refresh(); toast.success(t('Logo enregistré.')); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Le logo n’a pas pu être enregistré.')),
  });
  const remove = useMutation({
    mutationFn: () => apiFetch('/organizations/me/logo', { method: 'DELETE' }),
    onSuccess: () => { refresh(); toast.success(t('Logo supprimé : les initiales sont affichées à la place.')); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Le logo n’a pas pu être supprimé.')),
  });

  async function onPick(file: File | undefined) {
    if (!file) return;
    setPreparing(true);
    try { upload.mutate(await prepareLogoImage(file)); } catch (c) { toast.error(c instanceof SquareImageError ? c.message : t('Impossible de lire cette image.')); } finally { setPreparing(false); if (inputRef.current) inputRef.current.value = ''; }
  }
  const busy = preparing || upload.isPending || remove.isPending;

  // A bare control: the page places it in its own "Logo" row, with the label and where the logo appears.
  return (
    <div className="flex flex-wrap items-center gap-5">
      <OrgAvatar id={id} name={name} size="xl" logoUrl={current} />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <input ref={inputRef} id="org-logo-file" type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={(e) => void onPick(e.target.files?.[0])} />
          <label htmlFor="org-logo-file" aria-disabled={busy} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-offset-2 focus-within:outline-2 focus-within:outline-violet-500 hover:bg-slate-50 dark:hover:bg-slate-800 aria-disabled:opacity-50"><ImagePlus size={15} aria-hidden />{busy ? t('Enregistrement…') : current ? t('Changer le logo') : t('Choisir un logo')}</label>
          {current && <button type="button" disabled={busy} onClick={() => remove.mutate()} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900 px-3.5 text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50"><Trash2 size={14} aria-hidden />{t('Supprimer')}</button>}
        </div>
        <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('PNG, JPEG ou WebP, redimensionné sans recadrage (480 × 160 px au plus).')}</p>
      </div>
    </div>
  );
}
