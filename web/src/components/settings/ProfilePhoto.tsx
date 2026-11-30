"use client";

import { ImagePlus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { SquareImageError, prepareSquareImage } from '../../lib/square-image';
import { useToast } from '../../lib/toast-context';
import { UserAvatar } from '../UserAvatar';
import { useT } from '../../lib/i18n';

/** What the person staged: `undefined` = no change, `null` = remove the photo, a data URL = replace it. Nothing is sent from here. */
export type AvatarDraft = string | null | undefined;

/**
 * Personal avatar control — same staged-draft pattern as OrganizationLogo: it only STAGES a change here; the settings
 * page's own "Enregistrer" applies it, "Annuler" drops it.
 */
export function ProfilePhoto({ name, current, draft, onDraft }: { name: string; current?: string | null; draft: AvatarDraft; onDraft: (next: AvatarDraft) => void }) {
  const t = useT();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const shown = draft === undefined ? current : draft;

  async function onPick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try { onDraft(await prepareSquareImage(file)); } catch (c) { toast.error(c instanceof SquareImageError ? c.message : t('Impossible de lire cette image.')); } finally { setBusy(false); if (inputRef.current) inputRef.current.value = ''; }
  }

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6" aria-labelledby="profile-photo-title">
      <h3 id="profile-photo-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Photo de profil')}</h3>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('Visible par les membres de vos organisations, à côté de votre nom (liste des membres, fiche d’un membre) et dans votre menu. Sans photo, ce sont vos initiales.')}</p>
      <div className="mt-4 flex flex-wrap items-center gap-5">
        <UserAvatar name={name} avatarDataUrl={shown} size="xl" className="bg-gradient-to-br from-violet-500 to-indigo-600 text-2xl text-white" />
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <input ref={inputRef} id="profile-photo-file" type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void onPick(e.target.files?.[0])} />
            <label htmlFor="profile-photo-file" className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-offset-2 focus-within:outline-2 hover:bg-slate-50 dark:hover:bg-slate-800"><ImagePlus size={15} aria-hidden />{busy ? t('Préparation…') : shown ? t('Changer la photo') : t('Choisir une photo')}</label>
            {shown && <button type="button" onClick={() => onDraft(current ? null : undefined)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-rose-200 px-3.5 text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-500/40 dark:text-rose-400 dark:hover:bg-rose-500/10"><Trash2 size={14} aria-hidden />{t('Supprimer la photo')}</button>}
          </div>
          {draft !== undefined && <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{draft === null ? t('La photo sera supprimée quand vous enregistrerez.') : t('Nouvelle photo : elle sera appliquée quand vous enregistrerez.')}</p>}
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('PNG, JPEG ou WebP. L’image est recadrée en carré (256 × 256 px) : préférez une photo carrée, cadrée sur votre visage.')}</p>
        </div>
      </div>
    </section>
  );
}
