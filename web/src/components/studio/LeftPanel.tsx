"use client";

import { useQuery } from '@tanstack/react-query';
import { Eye, EyeOff, GripVertical, ImageIcon, Layers, LayoutTemplate, Plus, Search, Settings2, Shapes } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { flattenLayers } from '../../lib/studio/doc-ops';
import { resolveLayerDrop, type LayerRow } from '../../lib/studio/drag';
import { SECTIONS, type Section } from '../../lib/studio/sections';
import { createColumnsBlock, createLeafBlock, DEFAULT_DESIGN_TOKENS, type LeafBlock, type TemplateBlock, type TemplateBlockDocument } from '../../lib/template-blocks';
import { CustomBlocksSection } from './CustomBlocks';
import { AssetLibrary, type StudioAsset } from './AssetLibrary';
import { AssetLibraryDialog } from './AssetLibraryDialog';
import { BLOCK_ICONS } from './block-icons';
import { fieldClass } from './controls';
import { useDrag, type DragPayload } from './drag-manager';
import { previewDocument } from './StudioDialogs';

export type LeftTab = 'blocks' | 'sections' | 'layers' | 'assets';
type Item = { key: string; label: string; hint: string; icon: keyof typeof BLOCK_ICONS; make: (primary: string) => TemplateBlock; pageOnly?: boolean; keywords?: string };

const leaf = (type: LeafBlock['type'], label: string, hint: string, keywords = '', pageOnly = false): Item => ({ key: type, label, hint, icon: type, make: (primary) => createLeafBlock(type, primary), pageOnly, keywords });
// Grouped by what the block is for, in the order a message is usually written: its words, its pictures, what the reader can click, what stands out, then how it is laid out.
const GROUPS: { title: string; items: Item[] }[] = [
  { title: 'Texte', items: [
    leaf('HEADING', 'Titre', 'Titre de section ou d’en-tête', 'nom organisation sous-titre'),
    leaf('TEXT', 'Paragraphe', 'Texte, gras, liens et variables', 'texte description gras lien'),
    leaf('LIST', 'Liste', 'Puces ou numérotation', 'puces numérotée énumération'),
    leaf('QUOTE', 'Citation', 'Un message mis en avant', 'témoignage'),
  ] },
  { title: 'Images', items: [
    leaf('IMAGE', 'Image', 'Logo, bannière, illustration', 'logo illustration photo bannière'),
    leaf('SOCIAL', 'Réseaux sociaux', 'Icônes de liens', 'facebook linkedin instagram'),
  ] },
  { title: 'Boutons et liens', items: [
    leaf('BUTTON', 'Bouton', 'Appel à l’action vers la campagne', 'action lien appel'),
    leaf('LINKS', 'Liens', 'Aide, confidentialité…', 'pied de page aide confidentialité désinscription'),
  ] },
  { title: 'Informations', items: [
    leaf('ALERT', 'Encadré d’information', 'Bandeau d’alerte ou d’avis', 'avertissement bannière alerte'),
    leaf('DOCUMENT', 'Carte de document', 'Pièce jointe fictive et bouton', 'fichier pièce jointe'),
    leaf('TABLE', 'Tableau', 'Lignes et colonnes de données', 'grille données facture'),
  ] },
  { title: 'Connexion', items: [
    leaf('CREDENTIALS', 'Champs de connexion', 'Identifiant et mot de passe fictifs', 'identifiant mot de passe formulaire', true),
    leaf('OTP', 'Code de vérification', 'Saisie d’un code à usage unique', 'sms otp double authentification', true),
    leaf('SSO', 'Connexion externe', 'Google, Microsoft, Apple', 'google microsoft apple sso', true),
  ] },
  { title: 'Mise en page', items: [
    { key: 'COLUMNS-2', label: '2 colonnes', hint: 'Deux blocs côte à côte', icon: 'COLUMNS', make: () => createColumnsBlock(2), keywords: 'conteneur grille' },
    { key: 'COLUMNS-3', label: '3 colonnes', hint: 'Trois blocs côte à côte', icon: 'COLUMNS', make: () => createColumnsBlock(3), keywords: 'conteneur grille' },
    leaf('DIVIDER', 'Séparateur', 'Ligne horizontale', 'ligne'),
    leaf('SPACER', 'Espacement', 'Espace vertical vide', 'vide marge'),
  ] },
];

const heading = 'mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400';

/** One draggable, clickable library entry. A click adds it (after the selection, or at the end); a drag drops it exactly where wanted. */
function LibraryRow({ item, primary, onAdd }: { item: Item; primary: string; onAdd: (blocks: TemplateBlock | TemplateBlock[]) => void }) {
  const { start } = useDrag();
  const Icon = BLOCK_ICONS[item.icon];
  const payload = (): DragPayload => ({ kind: 'add', label: item.label, probe: { type: item.icon }, make: () => item.make(primary) });
  return (
    <button type="button" onClick={() => onAdd(item.make(primary))} onPointerDown={(e) => start(payload(), e)} title="Cliquer pour ajouter, ou glisser sur le message" className="group flex min-h-12 w-full touch-none items-center gap-3 rounded-xl px-2 py-1.5 text-left outline-none transition hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:hover:bg-violet-500/10">
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 transition group-hover:bg-violet-100 group-hover:text-violet-700 dark:bg-slate-800 dark:text-slate-300 dark:group-hover:bg-violet-500/20 dark:group-hover:text-violet-300"><Icon size={17} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold text-slate-800 dark:text-slate-100">{item.label}</span>
        <span className="block truncate text-[11px] leading-4 text-slate-500 dark:text-slate-400">{item.hint}</span>
      </span>
      <Plus size={15} aria-hidden className="shrink-0 text-slate-300 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100 dark:text-slate-600" />
    </button>
  );
}

function SearchBox({ query, onChange, label }: { query: string; onChange: (q: string) => void; label: string }) {
  return (
    <div className="relative">
      <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
      <input aria-label={label} value={query} onChange={(e) => onChange(e.target.value)} placeholder={label} className={`${fieldClass} pl-8`} />
    </div>
  );
}

function BlocksTab({ kind, primary, onAdd }: { kind: 'page' | 'email'; primary: string; onAdd: (blocks: TemplateBlock | TemplateBlock[]) => void }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => (kind === 'page' || !i.pageOnly) && (!q || `${i.label} ${i.hint} ${i.keywords ?? ''}`.toLowerCase().includes(q))) })).filter((g) => g.items.length > 0);
  return (
    <div className="space-y-4 p-3">
      <SearchBox query={query} onChange={setQuery} label="Rechercher un bloc…" />
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title}>
          <h3 className={heading}>{g.title}</h3>
          <div>{g.items.map((i) => <LibraryRow key={i.key} item={i} primary={primary} onAdd={onAdd} />)}</div>
        </section>
      ))}
      {groups.length === 0 && <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">Aucun bloc ne correspond à « {query} ».</p>}
    </div>
  );
}

// A section's miniature is the server's own render of its blocks, fetched once the card is about to be seen and kept for the session.
function SectionThumb({ section, kind, primary }: { section: Section; kind: 'page' | 'email'; primary: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [width, setWidth] = useState(0);
  // The section's own height once rendered (in its own pixels): a short section gets a short miniature, a long one is cropped.
  const [contentHeight, setContentHeight] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const resize = new ResizeObserver(() => setWidth(el.clientWidth));
    resize.observe(el);
    const seen = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setNear(true); seen.disconnect(); } }, { rootMargin: '200px' });
    seen.observe(el);
    return () => { resize.disconnect(); seen.disconnect(); };
  }, []);
  const design = kind === 'email' ? 600 : 480;
  const thumb = useQuery({
    queryKey: ['studio-section-thumb', kind, section.id, primary],
    queryFn: () => {
      const doc: TemplateBlockDocument = { version: 1, blocks: section.build(primary), designTokens: { ...DEFAULT_DESIGN_TOKENS, primaryColor: primary, backgroundColor: '#ffffff', contentWidth: design } };
      return apiFetch<{ html: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ editorMode: 'VISUAL', blocks: doc, templateKind: kind === 'page' ? 'LANDING_PAGE' : 'EMAIL' }) });
    },
    enabled: near, staleTime: Infinity, retry: 1,
  });
  const scale = width > 0 ? width / design : 0;
  const shown = contentHeight !== null && scale > 0 ? Math.min(150, Math.max(56, Math.round(contentHeight * scale) + 8)) : 96;
  return (
    <div ref={box} aria-hidden className="relative w-full overflow-hidden rounded-t-xl bg-white dark:bg-slate-100" style={{ height: shown }}>
      {thumb.data && scale > 0 ? <iframe tabIndex={-1} title={`Aperçu : ${section.label}`} sandbox="allow-same-origin" srcDoc={previewDocument(thumb.data.html)} onLoad={(e) => { try { const d = e.currentTarget.contentDocument; if (d) setContentHeight(Math.max(d.documentElement.scrollHeight, d.body?.scrollHeight ?? 0)); } catch { /* not measurable: the default height stays */ } }} className="pointer-events-none absolute left-0 top-0 origin-top-left border-0" style={{ width: design, height: Math.ceil(shown / scale), transform: `scale(${scale})` }} />
        : thumb.isError ? <span className="absolute inset-0 flex items-center justify-center text-[11px] text-slate-500">Aperçu indisponible</span>
        : <span className="absolute inset-0 animate-pulse bg-slate-100 motion-reduce:animate-none dark:bg-slate-200" />}
      {contentHeight !== null && scale > 0 && contentHeight * scale > 150 && <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-white to-transparent dark:from-slate-100" />}
    </div>
  );
}

function SectionCard({ section, kind, primary, onAdd }: { section: Section; kind: 'page' | 'email'; primary: string; onAdd: (blocks: TemplateBlock | TemplateBlock[]) => void }) {
  const { start } = useDrag();
  const payload = (): DragPayload => ({ kind: 'add', label: section.label, probe: { type: section.build(primary)[0].type }, make: () => section.build(primary) });
  return (
    <li>
      <button type="button" onClick={() => onAdd(section.build(primary))} onPointerDown={(e) => start(payload(), e)} title="Cliquer pour ajouter, ou glisser sur le message" className="group block w-full touch-none overflow-hidden rounded-xl border border-slate-200 bg-white text-left outline-none transition hover:border-violet-300 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-violet-500/50">
        <SectionThumb section={section} kind={kind} primary={primary} />
        <span className="block border-t border-slate-100 px-3 py-2 dark:border-slate-800">
          <span className="block text-[13px] font-semibold text-slate-800 dark:text-slate-100">{section.label}</span>
          <span className="block text-[11px] leading-4 text-slate-500 dark:text-slate-400">{section.description}</span>
        </span>
      </button>
    </li>
  );
}

function SectionsTab({ kind, primary, onAdd }: { kind: 'page' | 'email'; primary: string; onAdd: (blocks: TemplateBlock | TemplateBlock[]) => void }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const sections = SECTIONS.filter((s) => (s.kind === 'both' || s.kind === kind) && (!q || `${s.label} ${s.description}`.toLowerCase().includes(q)));
  // Listed under the heading each belongs to, in the order the first of each appears.
  const families = [...new Set(sections.map((s) => s.group ?? 'Éléments courants'))].map((name) => ({ name, items: sections.filter((s) => (s.group ?? 'Éléments courants') === name) }));
  return (
    <div className="space-y-4 p-3">
      <p className="px-1 text-xs leading-5 text-slate-500 dark:text-slate-400">Des ensembles de blocs prêts à l’emploi. Une fois ajoutée, une section se modifie bloc par bloc.</p>
      <SearchBox query={query} onChange={setQuery} label="Rechercher une section…" />
      {families.map((f) => (
        <section key={f.name} aria-label={f.name}>
          {families.length > 1 && <h3 className={heading}>{f.name}</h3>}
          <ul className="space-y-2.5">{f.items.map((s) => <SectionCard key={s.id} section={s} kind={kind} primary={primary} onAdd={onAdd} />)}</ul>
        </section>
      ))}
      <CustomBlocksSection kind={kind} query={query} onAdd={onAdd} />
      {sections.length === 0 && <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">Aucune section ne correspond à « {query} ».</p>}
    </div>
  );
}

/** The page's structure as a tree: select, hide (preview only), reorder by drag — including into and out of columns. */
function LayersTab({ doc, selectedId, hiddenIds, onSelect, onToggleHidden }: { doc: TemplateBlockDocument; selectedId: string | null; hiddenIds: ReadonlySet<string>; onSelect: (id: string) => void; onToggleHidden: (id: string) => void }) {
  const layers = useMemo(() => flattenLayers(doc), [doc]);
  const listRef = useRef<HTMLUListElement>(null);
  const { registerZone, start, active } = useDrag();
  const docRef = useRef(layers);
  useEffect(() => { docRef.current = layers; });

  useEffect(() => registerZone('layers', (x, y, payload) => {
    const list = listRef.current;
    if (!list) return null;
    const rows: LayerRow[] = [...list.querySelectorAll<HTMLElement>('[data-layer-id]')].map((el) => {
      const r = el.getBoundingClientRect();
      const node = docRef.current.find((n) => n.id === el.dataset.layerId)!;
      return { id: node.id, parentId: node.parentId, columnIndex: node.columnIndex, index: node.index, rect: [r.left, r.top, r.width, r.height] };
    });
    const resolved = resolveLayerDrop(rows, x, y, payload.probe, payload.kind === 'move' ? payload.id : undefined);
    return resolved ? { target: resolved.target, indicator: { x: resolved.indicator.x, y: resolved.indicator.y, w: resolved.indicator.w, h: resolved.indicator.h, kind: 'line' } } : null;
  }), [registerZone]);

  if (layers.length === 0) return <p className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">Rien à afficher pour l’instant. Ajoutez un bloc depuis l’onglet « Blocs ».</p>;
  return (
    <ul ref={listRef} className="p-2" aria-label="Structure de la page">
      {layers.map((n) => {
        const Icon = BLOCK_ICONS[n.type];
        const hidden = hiddenIds.has(n.id);
        const selected = selectedId === n.id;
        return (
          <li key={n.id} data-layer-id={n.id} className={`group flex items-center gap-1 rounded-lg ${selected ? 'bg-violet-50 dark:bg-violet-500/15' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'}`} style={{ paddingLeft: n.depth * 16 }}>
            <button type="button" aria-label={`Déplacer ${n.label}`} title="Glisser pour réorganiser" onPointerDown={(e) => start({ kind: 'move', id: n.id, label: n.label, probe: { type: n.type } }, e)} className="flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center text-slate-300 hover:text-slate-500 active:cursor-grabbing dark:text-slate-600"><GripVertical size={13} aria-hidden /></button>
            <button type="button" onClick={() => onSelect(n.id)} aria-current={selected ? 'true' : undefined} className={`flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md pr-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${hidden ? 'opacity-45' : ''}`}>
              <Icon size={14} className={selected ? 'shrink-0 text-violet-600' : 'shrink-0 text-slate-400'} />
              <span className={`truncate text-xs ${selected ? 'font-semibold text-violet-800 dark:text-violet-200' : 'text-slate-700 dark:text-slate-300'}`}>{n.label}</span>
              {n.columnLabel && <span className="ml-auto shrink-0 rounded bg-slate-100 px-1 py-0.5 text-[9px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">{n.columnLabel}</span>}
            </button>
            <button type="button" onClick={() => onToggleHidden(n.id)} aria-label={hidden ? `Afficher ${n.label} dans l’aperçu` : `Masquer ${n.label} dans l’aperçu`} aria-pressed={hidden} title={hidden ? 'Masqué dans l’aperçu (pas dans la page publiée)' : 'Masquer dans l’aperçu'} className={`flex h-8 w-7 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${hidden ? 'text-violet-600' : 'text-slate-300 opacity-0 hover:text-slate-600 group-hover:opacity-100 focus-visible:opacity-100'}`}>{hidden ? <EyeOff size={14} aria-hidden /> : <Eye size={14} aria-hidden />}</button>
          </li>
        );
      })}
      {active && <li aria-hidden className="h-8" />}
    </ul>
  );
}

export function LeftPanel({ kind, doc, selectedId, hiddenIds, primary, tab, onTab, onAdd, onSelect, onToggleHidden, onPickAsset }: {
  kind: 'page' | 'email'; doc: TemplateBlockDocument; selectedId: string | null; hiddenIds: ReadonlySet<string>; primary: string; tab: LeftTab; onTab: (tab: LeftTab) => void;
  onAdd: (blocks: TemplateBlock | TemplateBlock[]) => void; onSelect: (id: string) => void; onToggleHidden: (id: string) => void; onPickAsset: (asset: StudioAsset) => void;
}) {
  const tabs: { id: LeftTab; label: string; icon: typeof Plus }[] = [{ id: 'blocks', label: 'Blocs', icon: Shapes }, { id: 'sections', label: 'Sections', icon: LayoutTemplate }, { id: 'layers', label: 'Structure', icon: Layers }, { id: 'assets', label: 'Images', icon: ImageIcon }];
  const order = tabs.map((t) => t.id);
  const [managing, setManaging] = useState(false);
  // Arrow keys move between the tabs, as in any tab list.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = order[(order.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length];
    onTab(next);
    requestAnimationFrame(() => document.getElementById(`left-tab-${next}`)?.focus());
  };
  return (
    <aside aria-label="Bibliothèque et structure" className="flex min-h-0 w-full flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div role="tablist" aria-label="Panneau de gauche" onKeyDown={onKeyDown} className="flex shrink-0 border-b border-slate-100 dark:border-slate-800">
        {tabs.map((t) => (
          <button key={t.id} role="tab" type="button" id={`left-tab-${t.id}`} tabIndex={tab === t.id ? 0 : -1} aria-selected={tab === t.id} aria-controls={`left-panel-${t.id}`} onClick={() => onTab(t.id)} className={`flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 border-b-2 text-[11px] font-semibold outline-none transition focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800 ${tab === t.id ? 'border-violet-600 text-violet-700 dark:text-violet-300' : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}>
            <t.icon size={16} aria-hidden />{t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`left-panel-${tab}`} aria-labelledby={`left-tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'blocks' && <BlocksTab kind={kind} primary={primary} onAdd={onAdd} />}
        {tab === 'sections' && <SectionsTab kind={kind} primary={primary} onAdd={onAdd} />}
        {tab === 'layers' && <LayersTab doc={doc} selectedId={selectedId} hiddenIds={hiddenIds} onSelect={onSelect} onToggleHidden={onToggleHidden} />}
        {tab === 'assets' && (
          <div className="p-3">
            <div className="mb-3 flex items-start justify-between gap-3 px-1">
              <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">Cliquez une image pour l’insérer, ou pour remplacer celle du bloc sélectionné.</p>
              <button type="button" onClick={() => setManaging(true)} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 outline-none hover:border-violet-300 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:text-slate-300"><Settings2 size={14} aria-hidden />Gérer</button>
            </div>
            <AssetLibrary compact onPick={onPickAsset} />
          </div>
        )}
      </div>
      <AssetLibraryDialog open={managing} onClose={() => setManaging(false)} initialMode="manage" onPick={(asset) => { onPickAsset(asset); setManaging(false); }} />
    </aside>
  );
}

export type { LeafBlock };
