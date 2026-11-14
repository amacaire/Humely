"use client";

import { Eye, EyeOff, GripVertical, Layers, LayoutTemplate, Plus, Search, Shapes } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { flattenLayers } from '../../lib/studio/doc-ops';
import { resolveLayerDrop, type LayerRow } from '../../lib/studio/drag';
import { SECTIONS } from '../../lib/studio/sections';
import { createColumnsBlock, createLeafBlock, type LeafBlock, type TemplateBlock, type TemplateBlockDocument } from '../../lib/template-blocks';
import { CustomBlocksSection } from './CustomBlocks';
import { AssetLibrary, type StudioAsset } from './AssetLibrary';
import { BLOCK_ICONS } from './block-icons';
import { fieldClass } from './controls';
import { useDrag, type DragPayload } from './drag-manager';

type Tab = 'add' | 'layers' | 'assets';
type Item = { key: string; label: string; icon: keyof typeof BLOCK_ICONS; make: (primary: string) => TemplateBlock; pageOnly?: boolean; keywords?: string };

const leaf = (type: LeafBlock['type'], label: string, keywords = '', pageOnly = false): Item => ({ key: type, label, icon: type, make: (primary) => createLeafBlock(type, primary), pageOnly, keywords });
const GROUPS: { title: string; items: Item[] }[] = [
  { title: 'Structure', items: [
    { key: 'COLUMNS-2', label: '2 colonnes', icon: 'COLUMNS', make: () => createColumnsBlock(2), keywords: 'conteneur grille' },
    { key: 'COLUMNS-3', label: '3 colonnes', icon: 'COLUMNS', make: () => createColumnsBlock(3), keywords: 'conteneur grille' },
    leaf('DIVIDER', 'Séparateur', 'ligne'), leaf('SPACER', 'Espacement', 'vide marge'),
  ] },
  { title: 'Texte', items: [leaf('HEADING', 'Titre', 'nom organisation sous-titre'), leaf('TEXT', 'Paragraphe', 'texte description gras lien'), leaf('LIST', 'Liste', 'puces numérotée énumération'), leaf('QUOTE', 'Citation', 'témoignage'), leaf('TABLE', 'Tableau', 'grille données')] },
  { title: 'Médias', items: [leaf('IMAGE', 'Image', 'logo illustration photo bannière'), leaf('SOCIAL', 'Réseaux sociaux', 'facebook linkedin instagram')] },
  { title: 'Boutons et liens', items: [leaf('BUTTON', 'Bouton', 'action lien appel'), leaf('LINKS', 'Liens', 'pied de page aide confidentialité désinscription')] },
  { title: 'Informations', items: [leaf('ALERT', 'Encadré d’information', 'avertissement bannière alerte'), leaf('DOCUMENT', 'Carte de document', 'fichier pièce jointe')] },
  { title: 'Connexion', items: [leaf('CREDENTIALS', 'Champs de connexion', 'identifiant mot de passe formulaire fictif', true), leaf('OTP', 'Code de vérification', 'sms otp double authentification', true), leaf('SSO', 'Connexion externe', 'google microsoft apple sso', true)] },
];

/** One draggable, clickable library entry. A click adds it (after the selection, or at the end); a drag drops it exactly where wanted. */
function LibraryTile({ item, primary, onAdd }: { item: Item; primary: string; onAdd: (blocks: TemplateBlock | TemplateBlock[]) => void }) {
  const { start } = useDrag();
  const Icon = BLOCK_ICONS[item.icon];
  const payload = (): DragPayload => ({ kind: 'add', label: item.label, probe: { type: item.icon }, make: () => item.make(primary) });
  return (
    <button type="button" onClick={() => onAdd(item.make(primary))} onPointerDown={(e) => start(payload(), e)} title="Cliquer pour ajouter, ou glisser sur la page" className="group flex touch-none flex-col items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-1.5 py-3 text-center outline-none transition hover:-translate-y-px hover:border-violet-300 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-violet-500/50">
      <Icon size={18} className="text-slate-500 transition group-hover:text-violet-600 dark:text-slate-400" />
      <span className="text-[11px] font-semibold leading-3 text-slate-700 dark:text-slate-300">{item.label}</span>
    </button>
  );
}

function AddTab({ kind, primary, onAdd }: { kind: 'page' | 'email'; primary: string; onAdd: (blocks: TemplateBlock | TemplateBlock[]) => void }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = (text: string) => !q || text.toLowerCase().includes(q);
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => (kind === 'page' || !i.pageOnly) && matches(`${i.label} ${i.keywords ?? ''}`)) })).filter((g) => g.items.length > 0);
  const sections = SECTIONS.filter((s) => (s.kind === 'both' || s.kind === kind) && matches(`${s.label} ${s.description}`));
  return (
    <div className="space-y-5 p-3">
      <div className="relative">
        <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input aria-label="Rechercher un composant" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un composant…" className={`${fieldClass} pl-8`} />
      </div>
      {groups.map((g) => (
        <div key={g.title}>
          <h3 className="mb-2 px-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{g.title}</h3>
          <div className="grid grid-cols-3 gap-2">{g.items.map((i) => <LibraryTile key={i.key} item={i} primary={primary} onAdd={onAdd} />)}</div>
        </div>
      ))}
      <CustomBlocksSection kind={kind} query={query} onAdd={onAdd} />
      {sections.length > 0 && (
        <div>
          <h3 className="mb-2 px-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{kind === 'email' ? 'Sections (facultatives)' : 'Sections prêtes à l’emploi'}</h3>
          <ul className="space-y-1.5">
            {sections.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => onAdd(s.build(primary))} className="flex w-full items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left outline-none transition hover:border-violet-300 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-violet-500/50">
                  <LayoutTemplate size={15} aria-hidden className="mt-0.5 shrink-0 text-violet-600" />
                  <span className="min-w-0"><span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">{s.label}</span><span className="block text-[11px] leading-4 text-slate-500 dark:text-slate-400">{s.description}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {groups.length === 0 && sections.length === 0 && <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">Aucun composant ne correspond à « {query} ».</p>}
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

  if (layers.length === 0) return <p className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">La page est vide. Ajoutez un composant depuis l’onglet « Ajouter ».</p>;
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

export function LeftPanel({ kind, doc, selectedId, hiddenIds, primary, onAdd, onSelect, onToggleHidden, onPickAsset }: {
  kind: 'page' | 'email'; doc: TemplateBlockDocument; selectedId: string | null; hiddenIds: ReadonlySet<string>; primary: string;
  onAdd: (blocks: TemplateBlock | TemplateBlock[]) => void; onSelect: (id: string) => void; onToggleHidden: (id: string) => void; onPickAsset: (asset: StudioAsset) => void;
}) {
  const [tab, setTab] = useState<Tab>('add');
  const tabs: { id: Tab; label: string; icon: typeof Plus }[] = [{ id: 'add', label: 'Ajouter', icon: Shapes }, { id: 'layers', label: 'Calques', icon: Layers }, { id: 'assets', label: 'Ressources', icon: LayoutTemplate }];
  return (
    <aside aria-label="Bibliothèque et structure" className="flex min-h-0 w-full flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div role="tablist" aria-label="Panneau de gauche" className="flex shrink-0 border-b border-slate-100 dark:border-slate-800">
        {tabs.map((t) => (
          <button key={t.id} role="tab" type="button" id={`left-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`left-panel-${t.id}`} onClick={() => setTab(t.id)} className={`flex h-11 flex-1 items-center justify-center gap-1.5 border-b-2 text-xs font-semibold outline-none transition focus-visible:bg-slate-50 ${tab === t.id ? 'border-violet-600 text-violet-700 dark:text-violet-300' : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}>
            <t.icon size={14} aria-hidden />{t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`left-panel-${tab}`} aria-labelledby={`left-tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'add' && <AddTab kind={kind} primary={primary} onAdd={onAdd} />}
        {tab === 'layers' && <LayersTab doc={doc} selectedId={selectedId} hiddenIds={hiddenIds} onSelect={onSelect} onToggleHidden={onToggleHidden} />}
        {tab === 'assets' && <div className="p-3"><p className="mb-3 text-[11px] leading-4 text-slate-500 dark:text-slate-400">Cliquez une image pour l’insérer, ou pour remplacer celle du bloc sélectionné.</p><AssetLibrary compact onPick={onPickAsset} /></div>}
      </div>
      <p className="shrink-0 border-t border-slate-100 px-3 py-2 text-[10px] text-slate-400 dark:border-slate-800 dark:text-slate-500">Glissez un composant sur la page, ou cliquez pour l’ajouter.</p>
    </aside>
  );
}

export type { LeafBlock };
