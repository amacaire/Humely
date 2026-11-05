"use client";

import { useRef } from 'react';
import { AlignVerticalJustifyCenter, AlignVerticalJustifyStart, Upload, X } from 'lucide-react';
import { DesignTokens, VerticalAlign } from '../../lib/template-blocks';
import { ACCEPTED_IMAGE_TYPES, readImageAsDataUrl, validateImageFile } from '../../lib/small-image';
import { useToast } from '../../lib/toast-context';
import { PropertyField, inputCls } from './PropertiesPanel';

/** The "Corps" (body) settings — colors, font, and content width — were previously frozen at the
 * moment the document was first created (set once by the factory, no UI to revisit them). Real
 * builders (Unlayer, Mailchimp) always expose these as a persistent settings tab; editing them here
 * re-styles every block that inherits from the shared token instead of one at a time. */
export function SettingsPanel({ tokens, onChange, kind = 'LANDING_PAGE' }: { tokens: DesignTokens; onChange: (t: DesignTokens) => void; kind?: 'EMAIL' | 'LANDING_PAGE' }) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function onBackgroundFile(file: File | undefined) {
    if (!file) return;
    const error = validateImageFile(file);
    if (error) { toast.error(error); return; }
    try {
      const dataUrl = await readImageAsDataUrl(file);
      onChange({ ...tokens, backgroundImage: dataUrl });
    } catch {
      toast.error('Lecture du fichier impossible.');
    }
  }

  return (
    <div className="space-y-4 p-4">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Réglages du template</p>
      <div className="grid grid-cols-2 gap-3">
        <PropertyField label="Couleur principale">
          <input type="color" value={tokens.primaryColor} onChange={(e) => onChange({ ...tokens, primaryColor: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-800" />
        </PropertyField>
        <PropertyField label="Couleur de fond">
          <input type="color" value={tokens.backgroundColor} onChange={(e) => onChange({ ...tokens, backgroundColor: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-800" />
        </PropertyField>
      </div>
      <p className="text-[11px] text-slate-400 dark:text-slate-500">La couleur principale est utilisée par défaut pour tout nouveau bouton ajouté. La couleur de fond s’applique derrière tout le template (hors des blocs qui définissent leur propre couleur).</p>

      {kind === 'LANDING_PAGE' && (
        <PropertyField label="Image de fond de la page">
          <input ref={fileInputRef} type="file" accept={ACCEPTED_IMAGE_TYPES.join(',')} className="hidden" onChange={(e) => { void onBackgroundFile(e.target.files?.[0]); e.target.value = ''; }} />
          {tokens.backgroundImage ? (
            <div className="flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL thumbnail, Next's Image component can't optimize it anyway */}
              <img src={tokens.backgroundImage} alt="" className="h-9 w-14 shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 object-cover" />
              <button type="button" onClick={() => fileInputRef.current?.click()} className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"><Upload size={12} />Changer</button>
              <button type="button" onClick={() => onChange({ ...tokens, backgroundImage: null })} title="Retirer l’image" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-200 text-rose-500 hover:bg-rose-50"><X size={14} /></button>
            </div>
          ) : (
            <button type="button" onClick={() => fileInputRef.current?.click()} className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:border-violet-300 hover:text-violet-600"><Upload size={12} />Téléverser une image</button>
          )}
          <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">PNG, JPEG ou WebP, 100 Ko maximum. Recouvre toute la page, par-dessus la couleur de fond. Non disponible pour un e-mail.</p>
        </PropertyField>
      )}

      {kind === 'LANDING_PAGE' && (
        <PropertyField label="Position verticale du contenu">
          <div className="flex gap-1 rounded-lg border border-slate-200 dark:border-slate-800 p-1">
            {([['top', 'Haut', AlignVerticalJustifyStart], ['center', 'Centré', AlignVerticalJustifyCenter]] as const).map(([value, label, Icon]) => (
              <button key={value} type="button" onClick={() => onChange({ ...tokens, verticalAlign: value as VerticalAlign })} aria-pressed={tokens.verticalAlign === value} className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md text-[11px] font-semibold ${tokens.verticalAlign === value ? 'bg-slate-900 text-white' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                <Icon size={13} />{label}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">« Centré » place toute la colonne de contenu au milieu de l’écran plutôt qu’en haut — l’apparence habituelle d’une page de connexion.</p>
        </PropertyField>
      )}

      <PropertyField label="Couleur de fond du modal">
        <div className="flex items-center gap-2">
          <input type="color" value={tokens.cardBackgroundColor ?? '#ffffff'} onChange={(e) => onChange({ ...tokens, cardBackgroundColor: e.target.value })} className="h-9 w-12 shrink-0 rounded-lg border border-slate-200 dark:border-slate-800" />
          <button type="button" onClick={() => onChange({ ...tokens, cardBackgroundColor: null })} className="h-9 flex-1 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-900">Transparent</button>
        </div>
        <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">Une couleur unie derrière la colonne de contenu — l’effet « carte » d’une page de connexion. Transparent par défaut.</p>
      </PropertyField>

      <PropertyField label="Police">
        <select value={tokens.fontFamily} onChange={(e) => onChange({ ...tokens, fontFamily: e.target.value })} className={inputCls}>
          <option value="Helvetica, Arial, sans-serif">Helvetica / Arial</option>
          <option value="Georgia, 'Times New Roman', serif">Georgia / Times</option>
          <option value="'Courier New', monospace">Courier New</option>
          <option value="Verdana, Geneva, sans-serif">Verdana</option>
        </select>
      </PropertyField>
      <PropertyField label={`Largeur du contenu — ${tokens.contentWidth}px`}>
        <input type="range" min={400} max={800} step={10} value={tokens.contentWidth} onChange={(e) => onChange({ ...tokens, contentWidth: Number(e.target.value) })} className="w-full" />
        <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">600px est la largeur standard pour un e-mail. Une landing page peut être plus large.</p>
      </PropertyField>
    </div>
  );
}
