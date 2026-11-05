"use client";

import { useRef } from 'react';
import {
  AlignCenter, AlignLeft, AlignRight, Bold, Copy, Italic, Trash2, Underline, Upload,
} from 'lucide-react';
import {
  Align, AlertVariant, ALERT_VARIANTS, ColumnsBlock, ContainerStyle, DOCUMENT_FILE_TYPES, DocumentFileType, LINK_VARIABLE, LeafBlock, SOCIAL_PLATFORMS,
  SocialPlatform, SSO_PROVIDERS, SsoProvider, TEMPLATE_VARIABLES,
} from '../../lib/template-blocks';
import { ACCEPTED_IMAGE_TYPES, readImageAsDataUrl, validateImageFile } from '../../lib/small-image';
import { useToast } from '../../lib/toast-context';
import { contrastLevel } from '../../lib/contrast';

const ALIGN_ICONS: Record<Align, React.ComponentType<{ size?: number }>> = { left: AlignLeft, center: AlignCenter, right: AlignRight };
const PLATFORM_LABELS: Record<SocialPlatform, string> = { facebook: 'Facebook', twitter: 'X / Twitter', linkedin: 'LinkedIn', instagram: 'Instagram', youtube: 'YouTube', website: 'Site web' };
const ALERT_VARIANT_LABELS: Record<AlertVariant, string> = { warning: 'Avertissement (⚠️ ambre)', danger: 'Danger (🔒 rouge)', info: 'Information (ℹ️ bleu)', success: 'Succès (✅ vert)' };
const FILE_TYPE_LABELS: Record<DocumentFileType, string> = { PDF: 'PDF', DOC: 'Word (DOC)', XLS: 'Excel (XLS)', PPT: 'PowerPoint (PPT)', ZIP: 'Archive (ZIP)', IMG: 'Image' };
const SSO_PROVIDER_LABELS: Record<SsoProvider, string> = { google: 'Google', apple: 'Apple', microsoft: 'Microsoft' };

function AlignPicker({ value, onChange }: { value: Align; onChange: (a: Align) => void }) {
  return (
    <div className="flex gap-1 rounded-lg border border-slate-200 dark:border-slate-800 p-1">
      {(['left', 'center', 'right'] as Align[]).map((a) => {
        const Icon = ALIGN_ICONS[a];
        return (
          <button key={a} type="button" onClick={() => onChange(a)} className={`rounded-md p-1.5 ${value === a ? 'bg-slate-900 text-white' : 'text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
            <Icon size={14} />
          </button>
        );
      })}
    </div>
  );
}

function FormatToggle({ format, onChange }: { format: { bold: boolean; italic: boolean; underline: boolean }; onChange: (f: { bold: boolean; italic: boolean; underline: boolean }) => void }) {
  const items: { key: keyof typeof format; Icon: React.ComponentType<{ size?: number }> }[] = [
    { key: 'bold', Icon: Bold }, { key: 'italic', Icon: Italic }, { key: 'underline', Icon: Underline },
  ];
  return (
    <div className="flex gap-1 rounded-lg border border-slate-200 dark:border-slate-800 p-1">
      {items.map(({ key, Icon }) => (
        <button key={key} type="button" onClick={() => onChange({ ...format, [key]: !format[key] })} className={`rounded-md p-1.5 ${format[key] ? 'bg-slate-900 text-white' : 'text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
          <Icon size={14} />
        </button>
      ))}
    </div>
  );
}

function VariableInsertMenu({ onInsert }: { onInsert: (token: string) => void }) {
  return (
    <details className="relative">
      <summary className="inline-block cursor-pointer list-none rounded-md border border-slate-200 dark:border-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">+ Variable</summary>
      <div className="absolute right-0 top-full z-20 mt-1 w-48 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-lg">
        {TEMPLATE_VARIABLES.map((v) => (
          <button key={v.key} type="button" onClick={() => onInsert(`{{${v.key}}}`)} className="block w-full rounded-md px-2 py-1.5 text-left text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
            {v.label} <code className="text-slate-400 dark:text-slate-500">{`{{${v.key}}}`}</code>
          </button>
        ))}
      </div>
    </details>
  );
}

export function PropertyField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</label>
      {children}
    </div>
  );
}

export const inputCls = 'h-9 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 text-sm outline-none focus:border-violet-400';

function ContrastWarning({ fg, bg, large }: { fg: string; bg: string | null; large: boolean }) {
  const level = contrastLevel(fg, bg ?? '#ffffff', large);
  if (level !== 'insufficient') return null;
  return <p className="text-[11px] text-amber-600">⚠ Contraste insuffisant entre ce texte et son arrière-plan (WCAG AA) — difficile à lire pour certains destinataires.</p>;
}

/** Every block's shared background/padding controls — shown above the type-specific fields for
 * every block, top-level or nested (a leaf inside a column can have its own card-like background
 * too, not just the row it lives in). */
function ContainerFields({ container, onChange }: { container: ContainerStyle; onChange: (c: ContainerStyle) => void }) {
  return (
    <div className="space-y-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800 p-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Bloc</p>
      <PropertyField label="Couleur de fond">
        <div className="flex items-center gap-2">
          <input type="color" value={container.backgroundColor ?? '#ffffff'} onChange={(e) => onChange({ ...container, backgroundColor: e.target.value })} className="h-9 w-12 shrink-0 rounded-lg border border-slate-200 dark:border-slate-800" />
          <button type="button" onClick={() => onChange({ ...container, backgroundColor: null })} className="h-9 flex-1 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-900">Transparent</button>
        </div>
      </PropertyField>
      <PropertyField label={`Espacement haut/bas — ${container.paddingTop}/${container.paddingBottom}px`}>
        <div className="flex gap-2">
          <input type="range" min={0} max={100} value={container.paddingTop} onChange={(e) => onChange({ ...container, paddingTop: Number(e.target.value) })} className="w-full" />
          <input type="range" min={0} max={100} value={container.paddingBottom} onChange={(e) => onChange({ ...container, paddingBottom: Number(e.target.value) })} className="w-full" />
        </div>
      </PropertyField>
      <PropertyField label={`Espacement latéral — ${container.paddingX}px`}>
        <input type="range" min={0} max={100} value={container.paddingX} onChange={(e) => onChange({ ...container, paddingX: Number(e.target.value) })} className="w-full" />
      </PropertyField>
    </div>
  );
}

export function PropertiesPanel({ block, onChange, onDelete, onDuplicate, kind = 'LANDING_PAGE' }: { block: LeafBlock | ColumnsBlock; onChange: (b: LeafBlock) => void; onDelete: () => void; onDuplicate: () => void; kind?: 'EMAIL' | 'LANDING_PAGE' }) {
  const textRef = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const insertAtCursor = (token: string, current: string, set: (v: string) => void) => {
    const el = textRef.current;
    if (!el || el.selectionStart === null) { set(current + token); return; }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    set(current.slice(0, start) + token + current.slice(end));
  };

  const actions = (
    <div className="flex gap-2 pt-1">
      <button type="button" onClick={onDuplicate} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"><Copy size={13} />Dupliquer</button>
      <button type="button" onClick={onDelete} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-200 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"><Trash2 size={13} />Supprimer</button>
    </div>
  );

  if (block.type === 'COLUMNS') {
    return (
      <div className="space-y-4 p-4">
        <ContainerFields container={block.container} onChange={(container) => onChange({ ...block, container } as unknown as LeafBlock)} />
        <p className="text-xs text-slate-500 dark:text-slate-400">Ajoutez des blocs à l’intérieur des colonnes, puis sélectionnez-les pour les modifier individuellement.</p>
        <PropertyField label="Espacement entre colonnes">
          <input type="range" min={0} max={60} value={block.props.gap} onChange={(e) => onChange({ ...block, props: { ...block.props, gap: Number(e.target.value) } } as unknown as LeafBlock)} className="w-full" />
        </PropertyField>
        {actions}
      </div>
    );
  }

  return (
    <div className="space-y-4 p-4">
      <ContainerFields container={block.container} onChange={(container) => onChange({ ...block, container } as LeafBlock)} />

      {block.type === 'HEADING' && (
        <>
          <PropertyField label="Texte">
            <div className="mb-1 flex justify-end"><VariableInsertMenu onInsert={(t) => insertAtCursor(t, block.props.text, (v) => onChange({ ...block, props: { ...block.props, text: v } }))} /></div>
            <input ref={textRef as never} value={block.props.text} onChange={(e) => onChange({ ...block, props: { ...block.props, text: e.target.value } })} className={inputCls} />
          </PropertyField>
          <div className="flex items-center justify-between gap-2">
            <PropertyField label="Niveau">
              <select value={block.props.level} onChange={(e) => onChange({ ...block, props: { ...block.props, level: Number(e.target.value) as 1 | 2 | 3 } })} className={inputCls}>
                <option value={1}>H1</option><option value={2}>H2</option><option value={3}>H3</option>
              </select>
            </PropertyField>
            <FormatToggle format={block.props} onChange={(f) => onChange({ ...block, props: { ...block.props, ...f } })} />
          </div>
        </>
      )}
      {block.type === 'TEXT' && (
        <>
          <PropertyField label="Texte">
            <div className="mb-1 flex justify-end"><VariableInsertMenu onInsert={(t) => insertAtCursor(t, block.props.text, (v) => onChange({ ...block, props: { ...block.props, text: v } }))} /></div>
            <textarea ref={textRef as never} value={block.props.text} onChange={(e) => onChange({ ...block, props: { ...block.props, text: e.target.value } })} rows={4} className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-2 text-sm outline-none focus:border-violet-400" />
          </PropertyField>
          <FormatToggle format={block.props} onChange={(f) => onChange({ ...block, props: { ...block.props, ...f } })} />
        </>
      )}
      {block.type === 'IMAGE' && (
        <>
          <PropertyField label="Image">
            {kind === 'LANDING_PAGE' && (
              <input
                ref={imageFileInputRef}
                type="file"
                accept={ACCEPTED_IMAGE_TYPES.join(',')}
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  const error = validateImageFile(file);
                  if (error) { toast.error(error); return; }
                  try {
                    const dataUrl = await readImageAsDataUrl(file);
                    onChange({ ...block, props: { ...block.props, src: dataUrl } });
                  } catch {
                    toast.error('Lecture du fichier impossible.');
                  }
                }}
              />
            )}
            <div className="flex gap-1.5">
              <input value={block.props.src.startsWith('data:') ? '' : block.props.src} onChange={(e) => onChange({ ...block, props: { ...block.props, src: e.target.value } })} placeholder={block.props.src.startsWith('data:') ? 'Image téléversée — collez une URL pour la remplacer' : 'https://…'} className={inputCls} />
              {kind === 'LANDING_PAGE' && (
                <button type="button" title="Téléverser une image (logo, etc.)" onClick={() => imageFileInputRef.current?.click()} className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"><Upload size={14} /></button>
              )}
            </div>
            {block.props.src.startsWith('data:') && (
              /* eslint-disable-next-line @next/next/no-img-element -- a data: URL thumbnail, Next's Image component can't optimize it anyway */
              <img src={block.props.src} alt="" className="mt-1.5 h-10 rounded-lg border border-slate-200 dark:border-slate-800 object-contain" />
            )}
            {kind === 'LANDING_PAGE' && <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">Téléversez un logo (PNG, JPEG ou WebP, 100 Ko max) ou collez une URL https://. Le téléversement n’est pas disponible pour un e-mail.</p>}
          </PropertyField>
          <PropertyField label="Texte alternatif"><input value={block.props.alt} onChange={(e) => onChange({ ...block, props: { ...block.props, alt: e.target.value } })} className={inputCls} /></PropertyField>
          {!block.props.alt && <p className="text-[11px] text-amber-600">⚠ Aucun texte alternatif — recommandé pour l’accessibilité et si l’image ne se charge pas.</p>}
          <PropertyField label="Lien (optionnel — rend l’image cliquable)">
            <div className="flex gap-1.5">
              <input value={block.props.href ?? ''} onChange={(e) => onChange({ ...block, props: { ...block.props, href: e.target.value || null } })} placeholder="https:// ou {{link}}" className={inputCls} />
              <button type="button" title={`Insérer ${LINK_VARIABLE.label}`} onClick={() => onChange({ ...block, props: { ...block.props, href: `{{${LINK_VARIABLE.key}}}` } })} className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 px-2 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">{`{{${LINK_VARIABLE.key}}}`}</button>
            </div>
            <p className="mt-1 text-[11px] leading-4 text-slate-400 dark:text-slate-500">{`{{link}}`} pointe automatiquement vers la page de destination choisie pour la campagne. Une URL commençant par https:// reste fixe.</p>
          </PropertyField>
          <PropertyField label={`Largeur — ${block.props.width}px`}><input type="range" min={40} max={600} value={block.props.width} onChange={(e) => onChange({ ...block, props: { ...block.props, width: Number(e.target.value) } })} className="w-full" /></PropertyField>
          <PropertyField label={`Arrondi — ${block.props.borderRadius}px`}><input type="range" min={0} max={40} value={block.props.borderRadius} onChange={(e) => onChange({ ...block, props: { ...block.props, borderRadius: Number(e.target.value) } })} className="w-full" /></PropertyField>
        </>
      )}
      {block.type === 'BUTTON' && (
        <>
          <PropertyField label="Texte"><input value={block.props.text} onChange={(e) => onChange({ ...block, props: { ...block.props, text: e.target.value } })} className={inputCls} /></PropertyField>
          <PropertyField label="Lien">
            <div className="flex gap-1.5">
              <input value={block.props.href} onChange={(e) => onChange({ ...block, props: { ...block.props, href: e.target.value } })} placeholder="https:// ou {{link}}" className={inputCls} />
              <button type="button" title={`Insérer ${LINK_VARIABLE.label}`} onClick={() => onChange({ ...block, props: { ...block.props, href: `{{${LINK_VARIABLE.key}}}` } })} className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 px-2 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">{`{{${LINK_VARIABLE.key}}}`}</button>
            </div>
            <p className="mt-1 text-[11px] leading-4 text-slate-400 dark:text-slate-500">{`{{link}}`} pointe automatiquement vers la page de destination choisie pour la campagne (ou la révélation pédagogique si aucune n’est choisie). Une URL commençant par https:// reste fixe.</p>
          </PropertyField>
          <div className="grid grid-cols-2 gap-3">
            <PropertyField label="Couleur du bouton"><input type="color" value={block.props.backgroundColor} onChange={(e) => onChange({ ...block, props: { ...block.props, backgroundColor: e.target.value } })} className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-800" /></PropertyField>
            <PropertyField label="Couleur du texte"><input type="color" value={block.props.textColor} onChange={(e) => onChange({ ...block, props: { ...block.props, textColor: e.target.value } })} className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-800" /></PropertyField>
          </div>
          <ContrastWarning fg={block.props.textColor} bg={block.props.backgroundColor} large />
          <PropertyField label={`Arrondi — ${block.props.borderRadius}px`}><input type="range" min={0} max={40} value={block.props.borderRadius} onChange={(e) => onChange({ ...block, props: { ...block.props, borderRadius: Number(e.target.value) } })} className="w-full" /></PropertyField>
          <div className="grid grid-cols-2 gap-3">
            <PropertyField label={`Espace vert. — ${block.props.paddingY}px`}><input type="range" min={4} max={40} value={block.props.paddingY} onChange={(e) => onChange({ ...block, props: { ...block.props, paddingY: Number(e.target.value) } })} className="w-full" /></PropertyField>
            <PropertyField label={`Espace horiz. — ${block.props.paddingX}px`}><input type="range" min={4} max={80} value={block.props.paddingX} onChange={(e) => onChange({ ...block, props: { ...block.props, paddingX: Number(e.target.value) } })} className="w-full" /></PropertyField>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400"><input type="checkbox" checked={block.props.fullWidth} onChange={(e) => onChange({ ...block, props: { ...block.props, fullWidth: e.target.checked } })} />Pleine largeur</label>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400"><input type="checkbox" checked={block.props.bold} onChange={(e) => onChange({ ...block, props: { ...block.props, bold: e.target.checked } })} />Texte en gras</label>
        </>
      )}
      {block.type === 'DIVIDER' && (
        <>
          <PropertyField label="Couleur"><input type="color" value={block.props.color} onChange={(e) => onChange({ ...block, props: { ...block.props, color: e.target.value } })} className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-800" /></PropertyField>
          <PropertyField label={`Épaisseur — ${block.props.thickness}px`}><input type="range" min={1} max={12} value={block.props.thickness} onChange={(e) => onChange({ ...block, props: { ...block.props, thickness: Number(e.target.value) } })} className="w-full" /></PropertyField>
        </>
      )}
      {block.type === 'SPACER' && (
        <PropertyField label={`Hauteur — ${block.props.height}px`}><input type="range" min={4} max={200} value={block.props.height} onChange={(e) => onChange({ ...block, props: { ...block.props, height: Number(e.target.value) } })} className="w-full" /></PropertyField>
      )}
      {block.type === 'CREDENTIALS' && (
        <>
          <PropertyField label="Libellé — identifiant"><input value={block.props.usernameLabel} onChange={(e) => onChange({ ...block, props: { ...block.props, usernameLabel: e.target.value } })} className={inputCls} /></PropertyField>
          <PropertyField label="Texte indicatif — identifiant"><input value={block.props.usernamePlaceholder} onChange={(e) => onChange({ ...block, props: { ...block.props, usernamePlaceholder: e.target.value } })} className={inputCls} /></PropertyField>
          <PropertyField label="Libellé — mot de passe"><input value={block.props.passwordLabel} onChange={(e) => onChange({ ...block, props: { ...block.props, passwordLabel: e.target.value } })} className={inputCls} /></PropertyField>
          <PropertyField label="Texte indicatif — mot de passe"><input value={block.props.passwordPlaceholder} onChange={(e) => onChange({ ...block, props: { ...block.props, passwordPlaceholder: e.target.value } })} className={inputCls} /></PropertyField>
          <PropertyField label={`Arrondi des champs — ${block.props.borderRadius}px`}><input type="range" min={0} max={40} value={block.props.borderRadius} onChange={(e) => onChange({ ...block, props: { ...block.props, borderRadius: Number(e.target.value) } })} className="w-full" /></PropertyField>
          <p className="text-[11px] leading-4 text-slate-400 dark:text-slate-500">Ajoutez un bloc Bouton juste en dessous : il devient automatiquement le bouton de validation de ce formulaire. Rien de saisi par un destinataire n’est jamais transmis ni enregistré.</p>
        </>
      )}
      {block.type === 'OTP' && (
        <>
          <PropertyField label="Libellé"><input value={block.props.label} onChange={(e) => onChange({ ...block, props: { ...block.props, label: e.target.value } })} className={inputCls} /></PropertyField>
          <PropertyField label="Nombre de chiffres">
            <div className="flex gap-1.5">
              {([4, 5, 6, 7, 8] as const).map((n) => (
                <button key={n} type="button" onClick={() => onChange({ ...block, props: { ...block.props, digits: n } })} className={`h-9 flex-1 rounded-lg border text-sm font-semibold ${block.props.digits === n ? 'border-violet-400 bg-violet-50 text-violet-700' : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'}`}>{n}</button>
              ))}
            </div>
          </PropertyField>
          <PropertyField label={`Arrondi des champs — ${block.props.borderRadius}px`}><input type="range" min={0} max={40} value={block.props.borderRadius} onChange={(e) => onChange({ ...block, props: { ...block.props, borderRadius: Number(e.target.value) } })} className="w-full" /></PropertyField>
          <p className="text-[11px] leading-4 text-slate-400 dark:text-slate-500">Même principe que le bloc Identifiants : ajoutez un bloc Bouton en dessous pour qu’il devienne le bouton de validation. Rien de saisi n’est jamais transmis ni enregistré.</p>
        </>
      )}
      {block.type === 'ALERT' && (
        <>
          <PropertyField label="Message">
            <div className="mb-1 flex justify-end"><VariableInsertMenu onInsert={(t) => insertAtCursor(t, block.props.text, (v) => onChange({ ...block, props: { ...block.props, text: v } }))} /></div>
            <textarea ref={textRef as never} value={block.props.text} onChange={(e) => onChange({ ...block, props: { ...block.props, text: e.target.value } })} rows={3} className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-2 text-sm outline-none focus:border-violet-400" />
          </PropertyField>
          <PropertyField label="Variante">
            <select value={block.props.variant} onChange={(e) => onChange({ ...block, props: { ...block.props, variant: e.target.value as AlertVariant } })} className={inputCls}>
              {ALERT_VARIANTS.map((v) => <option key={v} value={v}>{ALERT_VARIANT_LABELS[v]}</option>)}
            </select>
          </PropertyField>
        </>
      )}
      {block.type === 'DOCUMENT' && (
        <>
          <PropertyField label="Type de fichier">
            <select value={block.props.fileType} onChange={(e) => onChange({ ...block, props: { ...block.props, fileType: e.target.value as DocumentFileType } })} className={inputCls}>
              {DOCUMENT_FILE_TYPES.map((t) => <option key={t} value={t}>{FILE_TYPE_LABELS[t]}</option>)}
            </select>
          </PropertyField>
          <PropertyField label="Nom du fichier"><input value={block.props.fileName} onChange={(e) => onChange({ ...block, props: { ...block.props, fileName: e.target.value } })} className={inputCls} /></PropertyField>
          <PropertyField label="Information secondaire"><input value={block.props.fileMeta} onChange={(e) => onChange({ ...block, props: { ...block.props, fileMeta: e.target.value } })} placeholder="2,4 Mo · Partagé par…" className={inputCls} /></PropertyField>
          <PropertyField label="Texte du bouton"><input value={block.props.buttonText} onChange={(e) => onChange({ ...block, props: { ...block.props, buttonText: e.target.value } })} className={inputCls} /></PropertyField>
          <PropertyField label="Lien du bouton">
            <div className="flex gap-1.5">
              <input value={block.props.href} onChange={(e) => onChange({ ...block, props: { ...block.props, href: e.target.value } })} placeholder="https:// ou {{link}}" className={inputCls} />
              <button type="button" title={`Insérer ${LINK_VARIABLE.label}`} onClick={() => onChange({ ...block, props: { ...block.props, href: `{{${LINK_VARIABLE.key}}}` } })} className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 px-2 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">{`{{${LINK_VARIABLE.key}}}`}</button>
            </div>
          </PropertyField>
          <PropertyField label="Couleur du bouton"><input type="color" value={block.props.buttonColor} onChange={(e) => onChange({ ...block, props: { ...block.props, buttonColor: e.target.value } })} className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-800" /></PropertyField>
          <PropertyField label={`Arrondi — ${block.props.borderRadius}px`}><input type="range" min={0} max={40} value={block.props.borderRadius} onChange={(e) => onChange({ ...block, props: { ...block.props, borderRadius: Number(e.target.value) } })} className="w-full" /></PropertyField>
        </>
      )}
      {block.type === 'SSO' && (
        <>
          <PropertyField label="Fournisseurs">
            <div className="space-y-1.5">
              {SSO_PROVIDERS.map((p) => {
                const checked = block.props.providers.includes(p);
                return (
                  <label key={p} className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const providers = e.target.checked ? [...block.props.providers, p] : block.props.providers.filter((x) => x !== p);
                        if (providers.length === 0) return;
                        onChange({ ...block, props: { ...block.props, providers } });
                      }}
                    />
                    {SSO_PROVIDER_LABELS[p]}
                  </label>
                );
              })}
            </div>
          </PropertyField>
          <PropertyField label="Lien">
            <div className="flex gap-1.5">
              <input value={block.props.href} onChange={(e) => onChange({ ...block, props: { ...block.props, href: e.target.value } })} placeholder="https:// ou {{link}}" className={inputCls} />
              <button type="button" title={`Insérer ${LINK_VARIABLE.label}`} onClick={() => onChange({ ...block, props: { ...block.props, href: `{{${LINK_VARIABLE.key}}}` } })} className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 px-2 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">{`{{${LINK_VARIABLE.key}}}`}</button>
            </div>
          </PropertyField>
          <PropertyField label={`Arrondi — ${block.props.borderRadius}px`}><input type="range" min={0} max={40} value={block.props.borderRadius} onChange={(e) => onChange({ ...block, props: { ...block.props, borderRadius: Number(e.target.value) } })} className="w-full" /></PropertyField>
        </>
      )}
      {block.type === 'SOCIAL' && (
        <PropertyField label="Réseaux">
          <div className="space-y-2">
            {block.props.links.map((link, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <select value={link.platform} onChange={(e) => onChange({ ...block, props: { ...block.props, links: block.props.links.map((l, j) => (j === i ? { ...l, platform: e.target.value as typeof l.platform } : l)) } })} className="h-9 rounded-lg border border-slate-200 dark:border-slate-800 px-1.5 text-xs">
                  {SOCIAL_PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_LABELS[p]}</option>)}
                </select>
                <input value={link.url} onChange={(e) => onChange({ ...block, props: { ...block.props, links: block.props.links.map((l, j) => (j === i ? { ...l, url: e.target.value } : l)) } })} placeholder="https://…" className={inputCls} />
                <button type="button" onClick={() => onChange({ ...block, props: { ...block.props, links: block.props.links.filter((_, j) => j !== i) } })} disabled={block.props.links.length <= 1} className="shrink-0 rounded-lg border border-rose-200 p-2 text-rose-500 disabled:opacity-30"><Trash2 size={13} /></button>
              </div>
            ))}
            {block.props.links.length < 6 && (
              <button type="button" onClick={() => onChange({ ...block, props: { ...block.props, links: [...block.props.links, { platform: 'website', url: 'https://' }] } })} className="w-full rounded-lg border border-dashed border-slate-300 dark:border-slate-700 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:border-violet-300 hover:text-violet-600">+ Ajouter un réseau</button>
            )}
          </div>
        </PropertyField>
      )}

      {'align' in block.props && (
        <PropertyField label="Alignement"><AlignPicker value={(block.props as { align: Align }).align} onChange={(align) => onChange({ ...block, props: { ...block.props, align } } as LeafBlock)} /></PropertyField>
      )}
      {'color' in block.props && block.type !== 'DIVIDER' && (
        <>
          <PropertyField label="Couleur du texte"><input type="color" value={(block.props as { color: string }).color} onChange={(e) => onChange({ ...block, props: { ...block.props, color: e.target.value } } as LeafBlock)} className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-800" /></PropertyField>
          <ContrastWarning fg={(block.props as { color: string }).color} bg={block.container.backgroundColor} large={block.type === 'HEADING'} />
        </>
      )}
      {'fontSize' in block.props && (
        <PropertyField label={`Taille — ${(block.props as { fontSize: number }).fontSize}px`}><input type="range" min={10} max={48} value={(block.props as { fontSize: number }).fontSize} onChange={(e) => onChange({ ...block, props: { ...block.props, fontSize: Number(e.target.value) } } as LeafBlock)} className="w-full" /></PropertyField>
      )}

      {actions}
    </div>
  );
}
