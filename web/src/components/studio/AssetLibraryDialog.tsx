"use client";

import { useState } from 'react';
import { Modal } from '../ui/Modal';
import { AssetLibrary, type StudioAsset } from './AssetLibrary';

/**
 * The organisation's image library, opened from inside either Studio (pages and e-mails share it): « Choisir » picks an image for the block or background being edited, « Gérer » renames,
 * re-files, deletes and shows where each image is used. One component and one API for both studios — the former standalone page is gone.
 */
export function AssetLibraryDialog({ open, onClose, onPick, selectedId, title = 'Mes ressources visuelles', description, initialMode = 'pick' }: {
  open: boolean; onClose: () => void; onPick?: (asset: StudioAsset) => void; selectedId?: string | null; title?: string; description?: string; initialMode?: 'pick' | 'manage';
}) {
  // Without a picker there is nothing to choose for: the dialog is only the manager.
  const [mode, setMode] = useState<'pick' | 'manage'>(initialMode);
  const effective = onPick ? mode : 'manage';
  return (
    <Modal open={open} onClose={onClose} title={title} description={description ?? (effective === 'pick' ? 'Choisissez une image, ou importez-en une nouvelle.' : 'Importez, renommez, classez ou supprimez vos images. Elles se réutilisent dans toutes vos pages et tous vos e-mails.')} width="xl">
      <div className="space-y-4">
        {onPick && (
          <div role="group" aria-label="Mode de la bibliothèque" className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
            {([['pick', 'Choisir'], ['manage', 'Gérer']] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)} className={`h-8 rounded-md px-3.5 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${mode === value ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}>{label}</button>
            ))}
          </div>
        )}
        <AssetLibrary manage={effective === 'manage'} selectedId={selectedId} onPick={effective === 'pick' ? (asset) => { onPick?.(asset); } : undefined} />
        <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">PNG, JPEG ou WebP, 2 Mo au maximum. Chaque image est vérifiée à l’import, puis ré-encodée : les métadonnées (position GPS, appareil) sont supprimées. N’importez que des visuels que vous avez le droit d’utiliser. Une image encore utilisée ne peut pas être supprimée.</p>
      </div>
    </Modal>
  );
}
