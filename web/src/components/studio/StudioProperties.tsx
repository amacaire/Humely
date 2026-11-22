"use client";

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ImageIcon, Plus, Puzzle, Trash2, X } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { apiFetch, getApiOrigin } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { BRAND_PRESETS, FONT_CHOICES, brandFromDocument, type BrandTokens } from '../../lib/studio/brand';
import { blockSummary } from '../../lib/studio/doc-ops';
import {
  ALERT_VARIANTS, ASSET_REF, DEVICES, DOCUMENT_FILE_TYPES, MAX_LIST_ITEMS, MAX_TABLE_COLUMNS, MAX_TABLE_ROWS, SHADOWS, SOCIAL_PLATFORMS, SSO_PROVIDERS,
  type ColumnsBlock, type ContainerStyle, type DesignTokens, type Device, type LeafBlock, type TemplateBlock, type TemplateBlockDocument,
} from '../../lib/template-blocks';
import { assetUrl, type StudioAsset } from './AssetLibrary';
import { AssetLibraryDialog } from './AssetLibraryDialog';
import { BLOCK_ICONS } from './block-icons';
import { RichTextField, VariableButton } from './RichTextField';
import type { MessagePreview } from './use-message-preview';
import { unknownVariablesIn } from '../../lib/studio/variables';
import { ColorField, Field, PanelTabContext, Section, Segmented, SelectField, SliderField, SpacingField, Switch, TextArea, TextField, fieldClass, type PanelGroup } from './controls';

/** The same rule as the server's checkUrl: a link is `#`, a `{{variable}}`, or an https:// address. Anything else is refused on save. */
export function linkError(value: string): string | null {
  if (value === '#' || /^\{\{[a-zA-Z_]+\}\}$/.test(value) || /^https:\/\//i.test(value)) return null;
  return 'Utilisez une adresse https://, # ou une variable comme {{link}}.';
}

export type Patch = (id: string, change: (block: TemplateBlock) => TemplateBlock, key: string) => void;

/** A copy of `o` without the given keys (used to REMOVE an optional container field rather than store `undefined`). */
const without = <T extends object>(o: T, ...keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k))) as T;
const withProps = <B extends TemplateBlock>(b: B, props: Record<string, unknown>) => ({ ...b, props: { ...b.props, ...props } }) as B;
const withContainer = <B extends TemplateBlock>(b: B, container: Partial<ContainerStyle>) => ({ ...b, container: { ...b.container, ...container } }) as B;
const SHADOW_LABEL: Record<(typeof SHADOWS)[number], string> = { none: 'Aucune', sm: 'Légère', md: 'Moyenne', lg: 'Forte' };
const DEVICE_LABEL: Record<Device, string> = { desktop: 'Ordinateur', tablet: 'Tablette', mobile: 'Mobile' };
const ALERT_LABEL = { warning: 'Avertissement', danger: 'Danger', info: 'Information', success: 'Succès' } as const;
const SOCIAL_LABEL: Record<string, string> = { facebook: 'Facebook', twitter: 'X / Twitter', linkedin: 'LinkedIn', instagram: 'Instagram', youtube: 'YouTube', website: 'Site web' };
const SSO_LABEL: Record<string, string> = { google: 'Google', apple: 'Apple', microsoft: 'Microsoft' };
const ALIGN = [{ value: 'left', label: 'Gauche' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Droite' }] as const;

function Pair({ children }: { children: ReactNode }) { return <div className="grid grid-cols-2 gap-3">{children}</div>; }

// --- Image source: library, upload, or an https address -------------------------------------------------------------

function ImageSource({ src, onChange }: { src: string; onChange: (src: string) => void }) {
  const [open, setOpen] = useState(false);
  const match = ASSET_REF.exec(src);
  const preview = match ? assetUrl(match[1]) : src.startsWith('https://') || src.startsWith('data:') ? src : null;
  return (
    <div className="space-y-2.5">
      <div className="flex aspect-[16/9] items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-[conic-gradient(#f1f5f9_25%,#e2e8f0_0_50%,#f1f5f9_0_75%,#e2e8f0_0)] [background-size:14px_14px] dark:border-slate-700 dark:bg-slate-800">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- the user's own library image, served by the API
          <img src={preview} alt="" className="max-h-full max-w-full object-contain" />
        ) : <span className="flex flex-col items-center gap-1 text-[11px] text-slate-500"><ImageIcon size={20} aria-hidden />Aucune image</span>}
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={() => setOpen(true)} className="h-9 flex-1 rounded-lg bg-violet-600 text-xs font-semibold text-white hover:bg-violet-500">{preview ? 'Remplacer l’image' : 'Choisir une image'}</button>
        {src && <button type="button" onClick={() => onChange('')} aria-label="Retirer l’image" className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><X size={14} aria-hidden /></button>}
      </div>
      {!match && <TextField label="Ou une adresse d’image" value={src.startsWith('data:') ? '' : src} onChange={onChange} placeholder="https://…" error={src && !src.startsWith('data:') ? linkError(src) : null} mono />}
      <AssetLibraryDialog open={open} onClose={() => setOpen(false)} title="Bibliothèque d’images" selectedId={match?.[1] ?? null} onPick={(a: StudioAsset) => { onChange(`asset:${a.id}`); setOpen(false); }} />
    </div>
  );
}

// --- Layout / appearance shared by every block -----------------------------------------------------------------------

function LayoutSections({ block, kind, patch }: { block: TemplateBlock; kind: 'page' | 'email'; patch: Patch }) {
  const c = block.container;
  const set = (change: Partial<ContainerStyle>, name: string) => patch(block.id, (b) => withContainer(b, change), `${block.id}:c:${name}`);
  const clearBorder = () => patch(block.id, (b) => ({ ...b, container: without(b.container, 'borderColor', 'borderWidth') }) as TemplateBlock, `${block.id}:c:border`);
  const hide = c.hideOn ?? [];
  return (
    <>
      <Section title="Espacement et fond">
        <ColorField label="Couleur de fond" value={c.backgroundColor} onChange={(v) => set({ backgroundColor: v }, 'bg')} onClear={() => set({ backgroundColor: null }, 'bg')} />
        <SpacingField top={c.paddingTop} bottom={c.paddingBottom} side={c.paddingX} onChange={(change) => set(change, 'spacing')} />
      </Section>
      <Section title="Avancé" defaultOpen={false}>
        <SliderField label="Arrondi des angles" value={c.radius ?? 0} min={0} max={48} onChange={(v) => set({ radius: v }, 'radius')} />
        {kind === 'page' && <Segmented label="Ombre" value={c.shadow ?? 'none'} options={SHADOWS.map((s) => ({ value: s, label: SHADOW_LABEL[s] }))} onChange={(v) => set({ shadow: v }, 'shadow')} />}
        <div className="space-y-3">
          <ColorField label="Couleur de bordure" value={c.borderColor ?? null} onChange={(v) => set({ borderColor: v, borderWidth: c.borderWidth ?? 1 }, 'border')} onClear={clearBorder} />
          {c.borderColor && <SliderField label="Épaisseur de bordure" value={c.borderWidth ?? 1} min={1} max={8} onChange={(v) => set({ borderWidth: v }, 'bw')} />}
        </div>
        {kind === 'page' && (
          <>
            <Switch label="Largeur maximale" hint="Centre le bloc et l’empêche de dépasser cette largeur." checked={c.maxWidth != null} onChange={(on) => set({ maxWidth: on ? 360 : null }, 'mw')} />
            {c.maxWidth != null && <SliderField label="Largeur maximale" value={c.maxWidth} min={120} max={800} onChange={(v) => set({ maxWidth: v }, 'mw')} />}
            <div>
              <span className="mb-1.5 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">Masquer sur</span>
              <div className="space-y-2">
                {DEVICES.map((d) => (
                  <Switch key={d} label={DEVICE_LABEL[d]} checked={hide.includes(d)} onChange={(on) => {
                    const next = on ? [...hide, d] : hide.filter((x) => x !== d);
                    if (next.length === DEVICES.length) return; // never hide a block everywhere
                    patch(block.id, (b) => { const rest = without(b.container, 'hideOn'); return { ...b, container: next.length ? { ...rest, hideOn: next } : rest } as TemplateBlock; }, `${block.id}:c:hide`);
                  }} />
                ))}
              </div>
              <p className="mt-1.5 text-[11px] leading-4 text-slate-400 dark:text-slate-500">Un bloc ne peut pas être masqué partout.</p>
            </div>
          </>
        )}
      </Section>
    </>
  );
}

// --- Per-type content & style ----------------------------------------------------------------------------------------

function TypeSections({ block, kind, patch }: { block: TemplateBlock; kind: 'page' | 'email'; patch: Patch }) {
  const setP = (props: Record<string, unknown>, name: string) => patch(block.id, (b) => withProps(b, props), `${block.id}:${name}`);
  switch (block.type) {
    case 'HEADING':
    case 'TEXT': {
      const p = block.props;
      return (
        <>
          <Section title="Contenu"><div data-studio-content><RichTextField label="Texte" value={p.text} rows={block.type === 'HEADING' ? 2 : 5} formatting={block.type === 'TEXT'} onChange={(v) => setP({ text: v }, 'text')} hint={block.type === 'TEXT' ? 'Mettez un mot en gras, ajoutez un lien ou une variable avec la barre d’outils.' : 'Les variables se remplacent à l’envoi.'} /></div></Section>
          <Section title="Texte">
            {block.type === 'HEADING' && <Segmented label="Niveau" value={block.props.level} options={[{ value: 1, label: 'H1' }, { value: 2, label: 'H2' }, { value: 3, label: 'H3' }]} onChange={(v) => setP({ level: v }, 'level')} />}
            <SliderField label="Taille" value={p.fontSize} min={block.type === 'HEADING' ? 12 : 10} max={block.type === 'HEADING' ? 48 : 32} onChange={(v) => setP({ fontSize: v }, 'size')} />
            <ColorField label="Couleur" value={p.color} onChange={(v) => setP({ color: v }, 'color')} />
            <Segmented label="Alignement" value={p.align} options={ALIGN.map((a) => ({ value: a.value, label: a.label }))} onChange={(v) => setP({ align: v }, 'align')} />
          </Section>
          <Section title="Typographie" defaultOpen={false}>
            <Pair>
              <Switch label="Gras" checked={p.bold} onChange={(v) => setP({ bold: v }, 'bold')} />
              <Switch label="Italique" checked={p.italic} onChange={(v) => setP({ italic: v }, 'italic')} />
            </Pair>
            <Switch label="Souligné" checked={p.underline} onChange={(v) => setP({ underline: v }, 'underline')} />
            <SliderField label="Hauteur de ligne" value={p.lineHeight ?? 1.5} min={1} max={2.5} step={0.1} unit="×" onChange={(v) => setP({ lineHeight: Math.round(v * 10) / 10 }, 'lh')} />
            <SliderField label="Espacement des lettres" value={p.letterSpacing ?? 0} min={-2} max={10} step={0.5} onChange={(v) => setP({ letterSpacing: v }, 'ls')} />
          </Section>
        </>
      );
    }
    case 'IMAGE': {
      const p = block.props;
      return (
        <>
          <Section title="Image">
            <ImageSource src={p.src} onChange={(v) => setP({ src: v }, 'src')} />
            <TextField label="Texte alternatif" value={p.alt} onChange={(v) => setP({ alt: v }, 'alt')} hint="Décrit l’image aux lecteurs d’écran et quand elle est bloquée." />
            <TextField label="Légende (facultative)" value={p.caption ?? ''} maxLength={300} onChange={(v) => setP({ caption: v || undefined }, 'caption')} />
          </Section>
          <Section title="Apparence">
            <SliderField label="Largeur" value={p.width} min={20} max={800} onChange={(v) => setP({ width: v }, 'width')} />
            <Segmented label="Alignement" value={p.align} options={ALIGN.map((a) => ({ value: a.value, label: a.label }))} onChange={(v) => setP({ align: v }, 'align')} />
            <SliderField label="Arrondi de l’image" value={p.borderRadius} min={0} max={40} onChange={(v) => setP({ borderRadius: v }, 'br')} />
            <TextField label="Lien au clic (facultatif)" value={p.href ?? ''} onChange={(v) => setP({ href: v || null }, 'href')} placeholder="{{link}}" error={p.href ? linkError(p.href) : null} mono />
          </Section>
        </>
      );
    }
    case 'BUTTON': {
      const p = block.props;
      const isCampaign = p.href === '{{link}}';
      return (
        <>
          <Section title="Contenu">
            <div data-studio-content><TextField label="Libellé" value={p.text} onChange={(v) => setP({ text: v }, 'text')} /></div>
          </Section>
          <Section title="Destination">
            <Switch
              label={kind === 'page' ? 'Lancer le parcours de sensibilisation' : 'Rediriger vers la page de la campagne'}
              hint="Activé par défaut : le clic mène automatiquement à la page de sensibilisation choisie pour la campagne. Rien d’autre à configurer."
              checked={isCampaign}
              onChange={(on) => setP({ href: on ? '{{link}}' : 'https://' }, 'href')}
            />
            {!isCampaign && <TextField label="Adresse personnalisée" value={p.href} onChange={(v) => setP({ href: v }, 'href')} error={linkError(p.href)} hint="Le clic ira à cette adresse, et non à la page de la campagne. Elle n’est pas suivie." mono />}
          </Section>
          <Section title="Style">
            <ColorField label="Couleur du bouton" value={p.backgroundColor} onChange={(v) => setP({ backgroundColor: v }, 'bg')} />
            <ColorField label="Couleur du texte" value={p.textColor} onChange={(v) => setP({ textColor: v }, 'tc')} />
            <SliderField label="Arrondi" value={p.borderRadius} min={0} max={40} onChange={(v) => setP({ borderRadius: v }, 'br')} />
            <Switch label="Pleine largeur" checked={p.fullWidth} onChange={(v) => setP({ fullWidth: v }, 'full')} />
            {!p.fullWidth && <Segmented label="Alignement" value={p.align} options={ALIGN.map((a) => ({ value: a.value, label: a.label }))} onChange={(v) => setP({ align: v }, 'align')} />}
          </Section>
          <Section title="Dimensions" defaultOpen={false}>
            <SliderField label="Hauteur intérieure" value={p.paddingY} min={4} max={40} onChange={(v) => setP({ paddingY: v }, 'py')} />
            <SliderField label="Largeur intérieure" value={p.paddingX} min={4} max={80} onChange={(v) => setP({ paddingX: v }, 'px')} />
            <Switch label="Texte en gras" checked={p.bold} onChange={(v) => setP({ bold: v }, 'bold')} />
          </Section>
        </>
      );
    }
    case 'DIVIDER':
      return <Section title="Ligne"><ColorField label="Couleur" value={block.props.color} onChange={(v) => setP({ color: v }, 'color')} /><SliderField label="Épaisseur" value={block.props.thickness} min={1} max={12} onChange={(v) => setP({ thickness: v }, 'th')} /></Section>;
    case 'SPACER':
      return <Section title="Espacement"><SliderField label="Hauteur" value={block.props.height} min={4} max={200} onChange={(v) => setP({ height: v }, 'h')} /></Section>;
    case 'CREDENTIALS': {
      const p = block.props;
      return (
        <Section title="Champs de connexion">
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-4 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Champs de démonstration : ils n’ont pas de nom, rien de ce qui y est saisi n’est lu, envoyé ni enregistré.</p>
          <div data-studio-content><TextField label="Libellé du premier champ" value={p.usernameLabel} onChange={(v) => setP({ usernameLabel: v }, 'ul')} /></div>
          <TextField label="Exemple affiché dans le premier champ" value={p.usernamePlaceholder} onChange={(v) => setP({ usernamePlaceholder: v }, 'up')} />
          <TextField label="Libellé du second champ" value={p.passwordLabel} onChange={(v) => setP({ passwordLabel: v }, 'pl')} />
          <TextField label="Exemple affiché dans le second champ" value={p.passwordPlaceholder} onChange={(v) => setP({ passwordPlaceholder: v }, 'pp')} />
          <SliderField label="Arrondi des champs" value={p.borderRadius} min={0} max={40} onChange={(v) => setP({ borderRadius: v }, 'br')} />
        </Section>
      );
    }
    case 'OTP':
      return (
        <Section title="Code de vérification">
          <div data-studio-content><TextField label="Libellé" value={block.props.label} onChange={(v) => setP({ label: v }, 'label')} /></div>
          <Segmented label="Chiffres" value={block.props.digits} options={[4, 5, 6, 7, 8].map((n) => ({ value: n, label: String(n) }))} onChange={(v) => setP({ digits: v }, 'digits')} />
          <SliderField label="Arrondi" value={block.props.borderRadius} min={0} max={40} onChange={(v) => setP({ borderRadius: v }, 'br')} />
        </Section>
      );
    case 'ALERT':
      return (
        <Section title="Bannière">
          <div data-studio-content><TextArea label="Message" value={block.props.text} rows={3} onChange={(v) => setP({ text: v }, 'text')} /></div>
          <SelectField label="Type" value={block.props.variant} options={ALERT_VARIANTS.map((v) => ({ value: v, label: ALERT_LABEL[v] }))} onChange={(v) => setP({ variant: v }, 'variant')} />
        </Section>
      );
    case 'DOCUMENT': {
      const p = block.props;
      return (
        <Section title="Carte de document">
          <div data-studio-content><TextField label="Nom du fichier" value={p.fileName} onChange={(v) => setP({ fileName: v }, 'fn')} /></div>
          <TextField label="Détail" value={p.fileMeta} onChange={(v) => setP({ fileMeta: v }, 'fm')} />
          <SelectField label="Type de fichier" value={p.fileType} options={DOCUMENT_FILE_TYPES.map((t) => ({ value: t, label: t }))} onChange={(v) => setP({ fileType: v }, 'ft')} />
          <TextField label="Libellé du bouton" value={p.buttonText} onChange={(v) => setP({ buttonText: v }, 'bt')} />
          <ColorField label="Couleur du bouton" value={p.buttonColor} onChange={(v) => setP({ buttonColor: v }, 'bc')} />
          <TextField label="Adresse" value={p.href} onChange={(v) => setP({ href: v }, 'href')} error={linkError(p.href)} mono />
        </Section>
      );
    }
    case 'SSO': {
      const p = block.props;
      return (
        <Section title="Connexion externe">
          {SSO_PROVIDERS.map((id) => <Switch key={id} label={SSO_LABEL[id]} checked={p.providers.includes(id)} onChange={(on) => { const next = on ? [...p.providers, id] : p.providers.filter((x) => x !== id); if (next.length) setP({ providers: next }, 'prov'); }} />)}
          <TextField label="Adresse" value={p.href} onChange={(v) => setP({ href: v }, 'href')} error={linkError(p.href)} mono />
          <SliderField label="Arrondi" value={p.borderRadius} min={0} max={40} onChange={(v) => setP({ borderRadius: v }, 'br')} />
        </Section>
      );
    }
    case 'SOCIAL':
      return <SocialSection block={block} setP={setP} />;
    case 'LINKS': {
      const p = block.props;
      const setLinks = (links: typeof p.links) => setP({ links }, 'links');
      return (
        <>
          <Section title="Liens">
            {p.links.map((l, i) => (
              <div key={i} className="space-y-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1" {...(i === 0 ? { 'data-studio-content': true } : {})}><TextField label="Libellé" value={l.label} onChange={(v) => setLinks(p.links.map((x, j) => (j === i ? { ...x, label: v } : x)))} /></div>
                  {p.links.length > 1 && <button type="button" aria-label="Retirer ce lien" onClick={() => setLinks(p.links.filter((_, j) => j !== i))} className="mb-px flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"><Trash2 size={13} aria-hidden /></button>}
                </div>
                <TextField label="Adresse" value={l.href} onChange={(v) => setLinks(p.links.map((x, j) => (j === i ? { ...x, href: v } : x)))} error={linkError(l.href)} mono />
              </div>
            ))}
            {p.links.length < 8 && <button type="button" onClick={() => setLinks([...p.links, { label: 'Nouveau lien', href: '#' }])} className="flex h-8 w-full items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 text-xs font-semibold text-slate-600 hover:border-violet-400 hover:text-violet-700 dark:border-slate-600 dark:text-slate-300"><Plus size={13} aria-hidden />Ajouter un lien</button>}
          </Section>
          <Section title="Style">
            <ColorField label="Couleur" value={p.color} onChange={(v) => setP({ color: v }, 'color')} />
            <SliderField label="Taille" value={p.fontSize} min={10} max={20} onChange={(v) => setP({ fontSize: v }, 'size')} />
            <Segmented label="Alignement" value={p.align} options={ALIGN.map((a) => ({ value: a.value, label: a.label }))} onChange={(v) => setP({ align: v }, 'align')} />
          </Section>
        </>
      );
    }
    case 'LIST': {
      const p = block.props;
      return (
        <>
          <Section title="Éléments">
            <Segmented label="Type" value={p.ordered ? 'ordered' : 'bullets'} options={[{ value: 'bullets', label: 'À puces' }, { value: 'ordered', label: 'Numérotée' }]} onChange={(v) => setP({ ordered: v === 'ordered' }, 'ordered')} />
            <div className="space-y-2">
              {p.items.map((item, i) => (
                <div key={i} className="flex items-start gap-1.5" {...(i === 0 ? { 'data-studio-content': true } : {})}>
                  <span aria-hidden className="mt-2 w-5 shrink-0 text-center text-xs font-semibold text-slate-400">{p.ordered ? `${i + 1}.` : '•'}</span>
                  <input aria-label={`Élément ${i + 1}`} value={item} onChange={(e) => setP({ items: p.items.map((x, j) => (j === i ? e.target.value : x)) }, `item${i}`)} className={fieldClass} />
                  {p.items.length > 1 && <button type="button" aria-label={`Retirer l’élément ${i + 1}`} onClick={() => setP({ items: p.items.filter((_, j) => j !== i) }, 'items')} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"><Trash2 size={13} aria-hidden /></button>}
                </div>
              ))}
            </div>
            {p.items.length < MAX_LIST_ITEMS && <button type="button" onClick={() => setP({ items: [...p.items, 'Nouvel élément'] }, 'items')} className="flex h-8 w-full items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 text-xs font-semibold text-slate-600 hover:border-violet-400 hover:text-violet-700 dark:border-slate-600 dark:text-slate-300"><Plus size={13} aria-hidden />Ajouter un élément</button>}
            <p className="text-[11px] leading-4 text-slate-400">Chaque élément accepte **gras**, *italique*, [lien](https://…) et les variables.</p>
          </Section>
          <Section title="Style">
            <ColorField label="Couleur" value={p.color} onChange={(v) => setP({ color: v }, 'color')} />
            <SliderField label="Taille" value={p.fontSize} min={10} max={32} onChange={(v) => setP({ fontSize: v }, 'size')} />
            <Segmented label="Alignement" value={p.align} options={ALIGN.map((a) => ({ value: a.value, label: a.label }))} onChange={(v) => setP({ align: v }, 'align')} />
          </Section>
        </>
      );
    }
    case 'QUOTE': {
      const p = block.props;
      return (
        <>
          <Section title="Citation">
            <div data-studio-content><RichTextField label="Texte" value={p.text} rows={3} onChange={(v) => setP({ text: v }, 'text')} /></div>
            <TextField label="Auteur (facultatif)" value={p.author} maxLength={120} onChange={(v) => setP({ author: v }, 'author')} />
          </Section>
          <Section title="Style">
            <ColorField label="Couleur du filet" value={p.accentColor} onChange={(v) => setP({ accentColor: v }, 'accent')} />
            <ColorField label="Couleur du texte" value={p.color} onChange={(v) => setP({ color: v }, 'color')} />
            <SliderField label="Taille" value={p.fontSize} min={10} max={32} onChange={(v) => setP({ fontSize: v }, 'size')} />
          </Section>
        </>
      );
    }
    case 'TABLE': {
      const p = block.props;
      const cols = p.rows[0]?.length ?? 1;
      const setRows = (rows: string[][], name = 'rows') => setP({ rows }, name);
      return (
        <>
          <Section title="Contenu">
            <div className="space-y-1.5" data-studio-content>
              {p.rows.map((row, r) => (
                <div key={r} className="flex items-center gap-1">
                  {row.map((cell, c) => <input key={c} aria-label={`Ligne ${r + 1}, colonne ${c + 1}`} value={cell} onChange={(e) => setRows(p.rows.map((rr, i) => (i === r ? rr.map((x, j) => (j === c ? e.target.value : x)) : rr)), `cell${r}-${c}`)} className={`${fieldClass} min-w-0 px-2 ${p.header && r === 0 ? 'font-semibold' : ''}`} />)}
                  {p.rows.length > 1 && <button type="button" aria-label={`Retirer la ligne ${r + 1}`} onClick={() => setRows(p.rows.filter((_, i) => i !== r))} className="flex h-9 w-8 shrink-0 items-center justify-center rounded-md text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"><Trash2 size={13} aria-hidden /></button>}
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" disabled={p.rows.length >= MAX_TABLE_ROWS} onClick={() => setRows([...p.rows, Array(cols).fill('')])} className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 text-xs font-semibold text-slate-600 hover:border-violet-400 hover:text-violet-700 disabled:opacity-40 dark:border-slate-600 dark:text-slate-300"><Plus size={13} aria-hidden />Ligne</button>
              <button type="button" disabled={cols >= MAX_TABLE_COLUMNS} onClick={() => setRows(p.rows.map((r) => [...r, '']))} className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 text-xs font-semibold text-slate-600 hover:border-violet-400 hover:text-violet-700 disabled:opacity-40 dark:border-slate-600 dark:text-slate-300"><Plus size={13} aria-hidden />Colonne</button>
              <button type="button" disabled={cols <= 1} onClick={() => setRows(p.rows.map((r) => r.slice(0, -1)))} aria-label="Retirer la dernière colonne" className="flex h-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 px-2 text-xs font-semibold text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300">− Col.</button>
            </div>
          </Section>
          <Section title="Style">
            <Switch label="Première ligne en en-tête" checked={p.header} onChange={(v) => setP({ header: v }, 'header')} />
            {p.header && <ColorField label="Fond de l’en-tête" value={p.headerBackground} onChange={(v) => setP({ headerBackground: v }, 'hb')} />}
            <ColorField label="Couleur des bordures" value={p.borderColor} onChange={(v) => setP({ borderColor: v }, 'bc')} />
            <ColorField label="Couleur du texte" value={p.color} onChange={(v) => setP({ color: v }, 'color')} />
            <SliderField label="Taille" value={p.fontSize} min={10} max={24} onChange={(v) => setP({ fontSize: v }, 'size')} />
          </Section>
        </>
      );
    }
    case 'COLUMNS': return <ColumnsSections block={block} patch={patch} kind={kind} />;
  }
}

const SOCIAL_NAME: Record<string, string> = { facebook: 'Facebook', instagram: 'Instagram', linkedin: 'LinkedIn', twitter: 'X', youtube: 'YouTube', website: 'Site web' };
const SOCIAL_ORDER = ['facebook', 'instagram', 'linkedin', 'twitter', 'youtube', 'website'] as const;

/**
 * The logos of a SOCIAL block: the real brand logos, each with its address and a remove button. Any logo can be taken out
 * (down to none — the block then renders nothing), and a missing one can be put back from the row of logos below.
 */
function SocialSection({ block, setP }: { block: Extract<TemplateBlock, { type: 'SOCIAL' }>; setP: (props: Record<string, unknown>, name: string) => void }) {
  const p = block.props;
  const setLinks = (links: typeof p.links) => setP({ links }, 'links');
  const missing = SOCIAL_ORDER.filter((id) => !p.links.some((l) => l.platform === id));
  return (
    <Section title="Réseaux sociaux">
      {p.links.length === 0 && <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-[11px] leading-4 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">Aucun logo : ce bloc ne s’affiche pas. Ajoutez-en un ci-dessous.</p>}
      <ul className="space-y-2" aria-label="Logos sélectionnés">
        {p.links.map((l, i) => (
          <li key={l.platform} className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-2 dark:border-slate-700">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small brand logo served by the API */}
            <img src={`${getApiOrigin()}/social-assets/${l.platform}.png`} alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">{SOCIAL_NAME[l.platform] ?? l.platform}</span>
              <input aria-label={`Adresse de ${SOCIAL_NAME[l.platform] ?? l.platform}`} value={l.url} onChange={(e) => setLinks(p.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} placeholder="https://…" className={`${fieldClass} mt-1 h-7 font-mono text-[11px] ${linkError(l.url) ? 'border-rose-400' : ''}`} />
              {linkError(l.url) && <span className="mt-0.5 block text-[10px] text-rose-600">{linkError(l.url)}</span>}
            </div>
            <button type="button" aria-label={`Retirer ${SOCIAL_NAME[l.platform] ?? l.platform}`} title="Retirer ce logo" onClick={() => setLinks(p.links.filter((_, j) => j !== i))} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"><Trash2 size={14} aria-hidden /></button>
          </li>
        ))}
      </ul>
      {missing.length > 0 && (
        <div>
          <span className="mb-1.5 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">Ajouter un logo</span>
          <div className="flex flex-wrap gap-1.5">
            {missing.map((id) => (
              <button key={id} type="button" aria-label={`Ajouter ${SOCIAL_NAME[id]}`} title={`Ajouter ${SOCIAL_NAME[id]}`} onClick={() => setLinks([...p.links, { platform: id, url: '#' }])} className="flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-2 text-[11px] font-semibold text-slate-600 hover:border-violet-400 hover:text-violet-700 dark:border-slate-600 dark:text-slate-300">
                {/* eslint-disable-next-line @next/next/no-img-element -- a small brand logo served by the API */}
                <img src={`${getApiOrigin()}/social-assets/${id}.png`} alt="" width={18} height={18} className="h-[18px] w-[18px] rounded" /><Plus size={11} aria-hidden />{SOCIAL_NAME[id]}
              </button>
            ))}
          </div>
        </div>
      )}
      <Segmented label="Alignement" value={p.align} options={ALIGN.map((a) => ({ value: a.value, label: a.label }))} onChange={(v) => setP({ align: v }, 'align')} />
    </Section>
  );
}

const RATIOS: Record<number, { label: string; widths: number[] }[]> = {
  2: [{ label: '50 / 50', widths: [50, 50] }, { label: '33 / 67', widths: [33, 67] }, { label: '67 / 33', widths: [67, 33] }, { label: '25 / 75', widths: [25, 75] }, { label: '75 / 25', widths: [75, 25] }],
  3: [{ label: '33 / 33 / 33', widths: [33.33, 33.33, 33.33] }, { label: '25 / 50 / 25', widths: [25, 50, 25] }, { label: '50 / 25 / 25', widths: [50, 25, 25] }],
};

function ColumnsSections({ block, patch, kind }: { block: ColumnsBlock; patch: Patch; kind: 'page' | 'email' }) {
  const [col, setCol] = useState(0);
  const n = block.props.columns.length;
  const set = (props: Record<string, unknown>, name: string) => patch(block.id, (b) => withProps(b as ColumnsBlock, props), `${block.id}:${name}`);
  const colStyle = block.props.columnStyles?.[col] ?? { backgroundColor: null, paddingTop: 0, paddingBottom: 0, paddingX: 0 };
  const setColStyle = (change: Partial<ContainerStyle>, name: string) => {
    const base = block.props.columnStyles ?? block.props.columns.map(() => ({ backgroundColor: null, paddingTop: 0, paddingBottom: 0, paddingX: 0 }));
    set({ columnStyles: base.map((s, i) => (i === col ? { ...s, ...change } : s)) }, `cs${col}:${name}`);
  };
  const resize = (to: 2 | 3) => {
    if (to === n) return;
    patch(block.id, (b) => {
      const cb = b as ColumnsBlock;
      const columns = to === 3 ? [...cb.props.columns, [] as LeafBlock[]] : [cb.props.columns[0], [...cb.props.columns[1], ...cb.props.columns[2]]];
      const widths = to === 3 ? [33.33, 33.33, 33.33] : [50, 50];
      const columnStyles = cb.props.columnStyles ? (to === 3 ? [...cb.props.columnStyles, { backgroundColor: null, paddingTop: 0, paddingBottom: 0, paddingX: 0 }] : cb.props.columnStyles.slice(0, 2)) : undefined;
      return { ...cb, props: { ...cb.props, columns, widths, ...(columnStyles ? { columnStyles } : {}) } } as TemplateBlock;
    }, `${block.id}:count`);
    if (col >= to) setCol(to - 1);
  };
  return (
    <>
      <Section title="Colonnes">
        <Segmented label="Nombre de colonnes" value={n as 2 | 3} options={[{ value: 2, label: '2' }, { value: 3, label: '3' }]} onChange={resize} />
        <div>
          <span className="mb-1.5 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">Proportions</span>
          <div className="flex flex-wrap gap-1.5">
            {(RATIOS[n] ?? []).map((r) => {
              const on = JSON.stringify(block.props.widths.map(Math.round)) === JSON.stringify(r.widths.map(Math.round));
              return <button key={r.label} type="button" aria-pressed={on} onClick={() => set({ widths: r.widths }, 'widths')} className={`h-7 rounded-md border px-2 text-[11px] font-semibold ${on ? 'border-violet-400 bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{r.label}</button>;
            })}
          </div>
        </div>
        <SliderField label="Écart entre colonnes" value={block.props.gap} min={0} max={60} onChange={(v) => set({ gap: v }, 'gap')} />
        {kind === 'page' && (
          <>
            <SelectField label="Empiler les colonnes" value={block.props.stackOn ?? 'mobile'} options={[{ value: 'mobile', label: 'Sur mobile' }, { value: 'tablet', label: 'Sur tablette et mobile' }, { value: 'never', label: 'Jamais' }]} onChange={(v) => set({ stackOn: v }, 'stack')} />
            <Segmented label="Alignement vertical" value={block.props.valign ?? 'top'} options={[{ value: 'top', label: 'Haut' }, { value: 'center', label: 'Centre' }, { value: 'stretch', label: 'Étirer' }]} onChange={(v) => set({ valign: v }, 'valign')} />
          </>
        )}
      </Section>
      <Section title="Style d’une colonne" defaultOpen={false}>
        <Segmented label="Colonne" value={col} options={block.props.columns.map((_, i) => ({ value: i, label: String(i + 1) }))} onChange={setCol} />
        <ColorField label="Couleur de fond" value={colStyle.backgroundColor} onChange={(v) => setColStyle({ backgroundColor: v }, 'bg')} onClear={() => setColStyle({ backgroundColor: null }, 'bg')} />
        <SliderField label="Marge intérieure haute" value={colStyle.paddingTop} min={0} max={120} onChange={(v) => setColStyle({ paddingTop: v }, 'pt')} />
        <SliderField label="Marge intérieure basse" value={colStyle.paddingBottom} min={0} max={120} onChange={(v) => setColStyle({ paddingBottom: v }, 'pb')} />
        <SliderField label="Marge intérieure latérale" value={colStyle.paddingX} min={0} max={120} onChange={(v) => setColStyle({ paddingX: v }, 'px')} />
      </Section>
    </>
  );
}

// --- Page settings (nothing selected) --------------------------------------------------------------------------------

type SavedKit = { id: string; name: string; tokens: BrandTokens };

function BrandSection({ doc, onApply }: { doc: TemplateBlockDocument; onApply: (tokens: BrandTokens) => void }) {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const kits = useQuery<SavedKit[]>({ queryKey: ['studio-brand-kits'], queryFn: () => apiFetch('/studio/brand-kits') });
  const canManage = hasPermission('templates.edit_org');
  const [name, setName] = useState('');
  const save = async () => {
    if (!name.trim()) return;
    try { await apiFetch('/studio/brand-kits', { method: 'POST', body: JSON.stringify({ name, tokens: brandFromDocument(doc) }) }); setName(''); await queryClient.invalidateQueries({ queryKey: ['studio-brand-kits'] }); toast.success('Identité enregistrée.'); }
    catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Enregistrement impossible'); }
  };
  const remove = async (id: string) => { try { await apiFetch(`/studio/brand-kits/${id}`, { method: 'DELETE' }); await queryClient.invalidateQueries({ queryKey: ['studio-brand-kits'] }); } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Suppression impossible'); } };
  const Row = ({ n, t, onDelete }: { n: string; t: BrandTokens; onDelete?: () => void }) => (
    <li className="flex items-center gap-1">
      <button type="button" onClick={() => onApply(t)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-slate-200 px-2.5 py-2 text-left outline-none hover:border-violet-300 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700">
        <span aria-hidden className="flex shrink-0 overflow-hidden rounded-md ring-1 ring-slate-200 dark:ring-slate-700"><span className="h-6 w-4" style={{ background: t.primaryColor }} /><span className="h-6 w-4" style={{ background: t.secondaryColor }} /><span className="h-6 w-4" style={{ background: t.backgroundColor }} /></span>
        <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">{n}</span>
      </button>
      {onDelete && <button type="button" onClick={onDelete} aria-label={`Supprimer l’identité ${n}`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"><Trash2 size={13} aria-hidden /></button>}
    </li>
  );
  return (
    <Section title="Identité visuelle" defaultOpen={false}>
      <p className="text-[11px] leading-4 text-slate-500 dark:text-slate-400">Appliquer une identité copie ses couleurs, sa police et ses arrondis dans cette page : elle ne change jamais les autres.</p>
      <ul className="space-y-1.5">
        {BRAND_PRESETS.map((p) => <Row key={p.id} n={p.name} t={p.tokens} />)}
        {(kits.data ?? []).map((k) => <Row key={k.id} n={k.name} t={k.tokens} onDelete={canManage ? () => void remove(k.id) : undefined} />)}
      </ul>
      {canManage && (
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1"><TextField label="Enregistrer l’apparence actuelle" value={name} onChange={setName} placeholder="Nom de l’identité" maxLength={80} /></div>
          <button type="button" onClick={() => void save()} disabled={!name.trim()} className="mb-px h-9 shrink-0 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white disabled:opacity-40 dark:bg-violet-600">Enregistrer</button>
        </div>
      )}
    </Section>
  );
}

/** A single-line field with the variable picker and the unknown-placeholder warning (subject, preheader). */
function InboxField({ label, value, onChange, maxLength, hint, required }: { label: string; value: string; onChange: (v: string) => void; maxLength: number; hint?: string; required?: boolean }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const unknown = unknownVariablesIn(value);
  const insert = (key: string) => {
    const el = input.current;
    const at = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? at;
    const token = `{{${key}}}`;
    onChange(value.slice(0, at) + token + value.slice(end));
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + token.length, at + token.length); });
  };
  const error = unknown.length ? `Variable inconnue : ${unknown.join(', ')}.` : required && !value.trim() ? 'L’objet est obligatoire.' : null;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <div className="flex items-center gap-1">
        <input id={id} ref={input} value={value} onChange={(e) => onChange(e.target.value)} maxLength={maxLength} aria-invalid={Boolean(error)} className={`${fieldClass} ${error ? 'border-rose-400' : ''}`} />
        <VariableButton onPick={insert} only={(v) => v.key !== 'link'} />
      </div>
      <p className="mt-1 text-right text-[10px] tabular-nums text-slate-400">{value.length} / {maxLength}</p>
    </Field>
  );
}

/**
 * The text alternative of the message. Automatic by default: it follows the blocks. A hand-written version is never overwritten silently:
 * when the blocks move on, it is flagged as out of date and the person chooses to regenerate it or to keep it.
 */
function PlainTextSection({ doc, message, onPlainText }: { doc: TemplateBlockDocument; message: MessagePreview | null; onPlainText?: (next: { text: string; basedOn: string } | null) => void }) {
  const state = message?.plainText.state ?? (doc.plainText ? 'manual' : 'auto');
  // Opens by itself when the version stops being automatic (hand-written, or fallen behind the blocks): a warning must never sit in a
  // closed panel. Otherwise it stays as the person left it.
  const [open, setOpen] = useState(state !== 'auto');
  const [seen, setSeen] = useState(state);
  if (seen !== state) { setSeen(state); if (state !== 'auto') setOpen(true); }
  const shown = doc.plainText ? doc.plainText.text : message?.plainText.generated ?? '';
  const STATE = { auto: { label: 'Automatique', tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300' }, manual: { label: 'Écrite à la main', tone: 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-300' }, stale: { label: 'À revoir', tone: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300' } } as const;
  return (
    <Section title="Version texte" open={open} onOpenChange={setOpen}>
      <div className="flex items-center justify-between gap-2">
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATE[state].tone}`}>{STATE[state].label}</span>
        {doc.plainText && onPlainText && <button type="button" onClick={() => onPlainText(null)} className="text-[11px] font-semibold text-violet-700 underline underline-offset-2 dark:text-violet-300">Revenir à l’automatique</button>}
      </div>
      <p className="text-[11px] leading-4 text-slate-500 dark:text-slate-400">
        {state === 'auto' && 'Cette version est générée à partir des blocs : elle reste toujours à jour. Elle est lue par les clients sans HTML et pèse dans la réputation du message.'}
        {state === 'manual' && 'Votre version est utilisée telle quelle. Elle est comparée aux blocs pour vous prévenir si le message évolue.'}
        {state === 'stale' && 'Les blocs ont changé depuis que vous avez écrit cette version : elle peut ne plus dire la même chose que le message.'}
      </p>
      <label className="block">
        <span className="sr-only">Texte du message</span>
        <textarea value={shown} readOnly={!doc.plainText} rows={9} onChange={(e) => message && onPlainText?.({ text: e.target.value, basedOn: doc.plainText?.basedOn ?? message.plainText.hash })} placeholder={message ? 'Le message est vide.' : 'Chargement…'} className={`${fieldClass} h-auto resize-y py-2 font-mono text-xs leading-5 ${doc.plainText ? '' : 'bg-slate-50 text-slate-600 dark:bg-slate-800/60'}`} />
      </label>
      {onPlainText && message && !doc.plainText && <button type="button" onClick={() => onPlainText({ text: message.plainText.generated, basedOn: message.plainText.hash })} className="h-8 w-full rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">Écrire ma propre version</button>}
      {onPlainText && message && state === 'stale' && (
        <div className="flex gap-2">
          <button type="button" onClick={() => onPlainText(null)} className="h-8 flex-1 rounded-lg bg-violet-600 text-xs font-semibold text-white hover:bg-violet-500">Régénérer</button>
          <button type="button" onClick={() => onPlainText({ text: doc.plainText!.text, basedOn: message.plainText.hash })} className="h-8 flex-1 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">Garder la mienne</button>
        </div>
      )}
      <p className="text-[11px] leading-4 text-slate-400">Les variables ({'{{first_name}}'}…) y sont remplacées à l’envoi, comme dans la version HTML.</p>
    </Section>
  );
}

function PageSettings({ doc, kind, onTokens, onPreheader, onApplyBrand, subject, onSubject, detailHref, message, onPlainText }: { message?: MessagePreview | null; onPlainText?: (next: { text: string; basedOn: string } | null) => void; doc: TemplateBlockDocument; kind: 'page' | 'email'; onTokens: (change: Partial<DesignTokens>, key: string) => void; onPreheader: (v: string) => void; onApplyBrand: (b: BrandTokens) => void; subject?: string; onSubject?: (v: string) => void; detailHref?: string }) {
  const t = doc.designTokens;
  const [picker, setPicker] = useState(false);
  const bgMode = t.backgroundAssetId ? 'image' : t.backgroundGradient ? 'gradient' : 'color';
  const hasCard = Boolean(t.cardBackgroundColor);
  return (
    <>
      {kind === 'email' && (
        <>
          <Section title="Boîte de réception">
            {onSubject && <InboxField label="Objet du message" value={subject ?? ''} onChange={onSubject} maxLength={255} required hint="Idéalement 60 à 78 caractères : au-delà, il est coupé sur mobile." />}
            <InboxField label="Texte d’aperçu (préheader)" value={doc.preheader ?? ''} onChange={onPreheader} maxLength={200} hint="La ligne affichée après l’objet dans la liste des messages. Entre 40 et 130 caractères convient à la plupart des clients." />
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-4 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
              <span className="font-semibold">Expéditeur : </span>
              {message?.sender ? `${message.sender.name ?? ''} <${message.sender.email ?? ''}>` : message ? 'aucune messagerie configurée' : '…'}
              <span className="mt-0.5 block text-slate-500 dark:text-slate-400">C’est l’identité d’envoi de votre organisation (Paramètres › Messagerie) : un message ne part jamais d’une adresse que vous n’avez pas validée.</span>
            </div>
          </Section>
          <PlainTextSection doc={doc} message={message ?? null} onPlainText={onPlainText} />
        </>
      )}
      <Section title="Fond de la page">
        <Segmented label="Type de fond" value={bgMode} options={[{ value: 'color', label: 'Couleur' }, ...(kind === 'page' ? [{ value: 'gradient', label: 'Dégradé' }, { value: 'image', label: 'Image' }] : [])]} onChange={(m) => {
          if (m === 'color') onTokens({ backgroundGradient: null, backgroundAssetId: null }, 'bgmode');
          if (m === 'gradient') onTokens({ backgroundGradient: t.backgroundGradient ?? { from: t.primaryColor, to: t.backgroundColor, angle: 135 }, backgroundAssetId: null }, 'bgmode');
          if (m === 'image') { onTokens({ backgroundGradient: null }, 'bgmode'); setPicker(true); }
        }} />
        <ColorField label={bgMode === 'color' ? 'Couleur de fond' : 'Couleur de repli'} value={t.backgroundColor} onChange={(v) => onTokens({ backgroundColor: v }, 'bg')} />
        {bgMode === 'gradient' && t.backgroundGradient && (
          <>
            <ColorField label="Début du dégradé" value={t.backgroundGradient.from} onChange={(v) => onTokens({ backgroundGradient: { ...t.backgroundGradient!, from: v } }, 'g1')} />
            <ColorField label="Fin du dégradé" value={t.backgroundGradient.to} onChange={(v) => onTokens({ backgroundGradient: { ...t.backgroundGradient!, to: v } }, 'g2')} />
            <SliderField label="Angle" value={t.backgroundGradient.angle} min={0} max={360} unit="°" onChange={(v) => onTokens({ backgroundGradient: { ...t.backgroundGradient!, angle: v } }, 'ga')} />
          </>
        )}
        {bgMode === 'image' && <ImageSource src={t.backgroundAssetId ? `asset:${t.backgroundAssetId}` : ''} onChange={(v) => { const m = ASSET_REF.exec(v); onTokens({ backgroundAssetId: m ? m[1] : null }, 'bgimg'); }} />}
        <AssetLibraryDialog open={picker} onClose={() => setPicker(false)} title="Image de fond" description="Choisissez une image de la bibliothèque, ou importez-en une nouvelle." selectedId={t.backgroundAssetId ?? null} onPick={(a) => { onTokens({ backgroundAssetId: a.id }, 'bgimg'); setPicker(false); }} />
      </Section>
      <Section title={kind === 'page' ? 'Carte de connexion' : 'Cadre du message'}>
        <Switch label={kind === 'page' ? 'Afficher une carte' : 'Fond blanc derrière le contenu'} checked={hasCard} onChange={(on) => onTokens({ cardBackgroundColor: on ? '#ffffff' : null }, 'card')} />
        {hasCard && (
          <>
            <ColorField label="Couleur de la carte" value={t.cardBackgroundColor} onChange={(v) => onTokens({ cardBackgroundColor: v }, 'cardbg')} />
            <SliderField label="Arrondi" value={t.cardRadius ?? 12} min={0} max={48} onChange={(v) => onTokens({ cardRadius: v }, 'cardr')} />
            <SliderField label="Marge intérieure" value={t.cardPadding ?? 32} min={0} max={80} onChange={(v) => onTokens({ cardPadding: v }, 'cardp')} />
            {kind === 'page' && <Segmented label="Ombre" value={t.cardShadow ?? 'none'} options={SHADOWS.map((s) => ({ value: s, label: SHADOW_LABEL[s] }))} onChange={(v) => onTokens({ cardShadow: v }, 'cards')} />}
          </>
        )}
      </Section>
      <Section title="Mise en page">
        <SliderField label={kind === 'page' ? 'Largeur du contenu' : 'Largeur du message'} value={t.contentWidth} min={kind === 'page' ? 320 : 400} max={kind === 'page' ? 1100 : 700} onChange={(v) => onTokens({ contentWidth: v }, 'cw')} />
        {kind === 'page' && <Segmented label="Position verticale" value={t.verticalAlign} options={[{ value: 'top', label: 'En haut' }, { value: 'center', label: 'Centré' }]} onChange={(v) => onTokens({ verticalAlign: v }, 'va')} />}
        <SelectField label="Police" value={FONT_CHOICES.some((f) => f.value === t.fontFamily) ? t.fontFamily : '__custom'} options={[...FONT_CHOICES, ...(FONT_CHOICES.some((f) => f.value === t.fontFamily) ? [] : [{ label: t.fontFamily.split(',')[0], value: '__custom' }])]} onChange={(v) => { if (v !== '__custom') onTokens({ fontFamily: v }, 'font'); }} />
        <ColorField label="Couleur principale" value={t.primaryColor} onChange={(v) => onTokens({ primaryColor: v }, 'primary')} />
      </Section>
      <BrandSection doc={doc} onApply={onApplyBrand} />
      {detailHref && (
        <Section title="Informations" defaultOpen={false}>
          <p className="text-[11px] leading-4 text-slate-500 dark:text-slate-400">Description, catégorie, langue et statut (actif ou brouillon) se règlent sur la fiche du template.</p>
          <a href={detailHref} target="_blank" rel="noreferrer" className="flex h-9 items-center justify-center rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Ouvrir la fiche (nouvel onglet)</a>
        </Section>
      )}
    </>
  );
}

// --- The panel -------------------------------------------------------------------------------------------------------

const TAB_LABEL: Record<PanelGroup, string> = { content: 'Contenu', style: 'Style', layout: 'Espacement' };
/** The tabs a block has: only those with something to set (a divider has no text to edit, a banner no separate style). */
export function groupsFor(type: TemplateBlock['type']): PanelGroup[] {
  switch (type) {
    case 'DIVIDER': case 'SPACER': return ['style', 'layout'];
    case 'ALERT': case 'DOCUMENT': case 'SSO': case 'SOCIAL': case 'CREDENTIALS': case 'OTP': return ['content', 'layout'];
    default: return ['content', 'style', 'layout'];
  }
}

export function StudioProperties({ kind, doc, selected, patch, onTokens, onPreheader, onApplyBrand, subject, onSubject, detailHref, message, onPlainText, onSaveComponent }: {
  onSaveComponent?: () => void; message?: MessagePreview | null; onPlainText?: (next: { text: string; basedOn: string } | null) => void;
  kind: 'page' | 'email'; doc: TemplateBlockDocument; selected: TemplateBlock | null; patch: Patch;
  onTokens: (change: Partial<DesignTokens>, key: string) => void; onPreheader: (v: string) => void; onApplyBrand: (b: BrandTokens) => void;
  subject?: string; onSubject?: (v: string) => void; detailHref?: string;
}) {
  const Icon = selected ? BLOCK_ICONS[selected.type] : null;
  // Kept here, above the per-block remount: working through the style of several blocks in a row should not bring the panel back to "Contenu" each time.
  const [tab, setTab] = useState<PanelGroup>('content');
  const tabs = selected ? groupsFor(selected.type) : [];
  const activeTab = tabs.includes(tab) ? tab : tabs[0];
  const moveTab = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = tabs[(tabs.indexOf(activeTab) + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    setTab(next);
    requestAnimationFrame(() => document.getElementById(`props-tab-${next}`)?.focus());
  };
  return (
    <aside aria-label="Propriétés" className="flex min-h-0 w-full flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-slate-100 px-4 dark:border-slate-800">
        {Icon && <Icon size={15} className="shrink-0 text-violet-600" />}
        <h2 className="min-w-0 truncate text-xs font-bold text-slate-900 dark:text-slate-100">{selected ? blockSummary(selected).split(' · ')[0] : kind === 'page' ? 'Page' : 'Message'}</h2>
        <span className="ml-auto shrink-0 text-[10px] font-medium text-slate-400">{selected ? 'Propriétés du bloc' : 'Réglages généraux'}</span>
      </header>
      {selected && (
        <div role="tablist" aria-label="Propriétés du bloc" onKeyDown={moveTab} className="flex shrink-0 border-b border-slate-100 dark:border-slate-800">
          {tabs.map((g) => (
            <button key={g} role="tab" type="button" id={`props-tab-${g}`} tabIndex={activeTab === g ? 0 : -1} aria-selected={activeTab === g} aria-controls="props-panel" onClick={() => setTab(g)} className={`h-10 flex-1 border-b-2 text-xs font-semibold outline-none transition focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800 ${activeTab === g ? 'border-violet-600 text-violet-700 dark:text-violet-300' : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}>{TAB_LABEL[g]}</button>
          ))}
        </div>
      )}
      <div key={selected?.id ?? 'page'} id="props-panel" role={selected ? 'tabpanel' : undefined} aria-labelledby={selected ? `props-tab-${activeTab}` : undefined} className="min-h-0 flex-1 overflow-y-auto">
        {selected ? (
          <PanelTabContext.Provider value={activeTab}>
            <TypeSections block={selected} kind={kind} patch={patch} />
            <LayoutSections block={selected} kind={kind} patch={patch} />
            {onSaveComponent && (
              <div className="px-4 py-4">
                <button type="button" onClick={onSaveComponent} className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:border-violet-400 hover:text-violet-700 dark:border-slate-600 dark:text-slate-200"><Puzzle size={13} aria-hidden />Enregistrer comme composant</button>
                <p className="mt-1.5 text-[11px] leading-4 text-slate-400">Pour le réutiliser dans d’autres modèles de l’organisation.</p>
              </div>
            )}
          </PanelTabContext.Provider>
        ) : (
          <>
            <p className="border-b border-slate-100 px-4 py-3 text-[11px] leading-4 text-slate-500 dark:border-slate-800 dark:text-slate-400">Sélectionnez un bloc sur la page pour modifier ses propriétés. Ici : l’apparence générale.</p>
            <PageSettings doc={doc} kind={kind} onTokens={onTokens} onPreheader={onPreheader} onApplyBrand={onApplyBrand} subject={subject} onSubject={kind === 'email' ? onSubject : undefined} detailHref={detailHref} message={message} onPlainText={onPlainText} />
          </>
        )}
      </div>
    </aside>
  );
}

export { Field };
