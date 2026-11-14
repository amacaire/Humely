"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, History, Info, Loader2, OctagonAlert, RotateCcw, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { describeDiff, diffDocuments } from '../../lib/studio/diff';
import type { Finding } from '../../lib/studio/quality';
import type { TemplateBlockDocument } from '../../lib/template-blocks';
import { Modal } from '../ui/Modal';
import { fieldClass } from './controls';

/** A previewed fragment as a standalone document, for a read-only frame. Scripts cannot run in it: sandbox="" and no script is ever written. */
export const previewDocument = (html: string) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;padding:0}</style></head><body>${html}</body></html>`;

// --- Versions --------------------------------------------------------------------------------------------------------

type VersionRow = { id: string; name: string; label: string | null; source: 'AUTO' | 'MANUAL' | 'RESTORE'; createdAt: string };
const SOURCE_LABEL = { AUTO: 'Enregistrement automatique', MANUAL: 'Point de sauvegarde', RESTORE: 'Avant une restauration' } as const;
const when = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

export function VersionsDialog({ open, onClose, kind, templateId, doc, beforeRestore, onRestored }: {
  open: boolean; onClose: () => void; kind: 'page' | 'email'; templateId: string; doc: TemplateBlockDocument;
  /** Flush unsaved edits first, so a restoration never races an autosave. */
  beforeRestore: () => Promise<void>; onRestored: () => Promise<void>;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const base = `/studio/templates/${kind}/${templateId}/versions`;
  const list = useQuery<VersionRow[]>({ queryKey: ['studio-versions', kind, templateId], queryFn: () => apiFetch(base), enabled: open });
  const detail = useQuery<{ blocks: TemplateBlockDocument }>({ queryKey: ['studio-version', kind, templateId, selected], queryFn: () => apiFetch(`${base}/${selected}`), enabled: open && Boolean(selected) });
  const preview = useQuery<{ html: string }>({
    queryKey: ['studio-version-preview', kind, templateId, selected],
    queryFn: () => apiFetch('/templates/preview', { method: 'POST', body: JSON.stringify({ editorMode: 'VISUAL', blocks: detail.data!.blocks, templateKind: kind === 'page' ? 'LANDING_PAGE' : 'EMAIL' }) }),
    enabled: Boolean(detail.data),
  });
  // From the old version TO the current document: what has happened to the page since then.
  const diff = detail.data ? diffDocuments(detail.data.blocks, doc) : null;

  const checkpoint = useMutation({
    mutationFn: () => apiFetch(base, { method: 'POST', body: JSON.stringify({ label: label.trim() || undefined }) }),
    onSuccess: () => { setLabel(''); void queryClient.invalidateQueries({ queryKey: ['studio-versions', kind, templateId] }); toast.success('Point de sauvegarde créé.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Création impossible'),
  });
  const restore = useMutation({
    mutationFn: async () => { await beforeRestore(); await apiFetch(`${base}/${selected}/restore`, { method: 'POST' }); },
    onSuccess: async () => { await onRestored(); void queryClient.invalidateQueries({ queryKey: ['studio-versions', kind, templateId] }); toast.success('Version restaurée. L’état précédent est gardé dans l’historique.'); onClose(); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Restauration impossible'),
  });

  return (
    <Modal open={open} onClose={onClose} title="Historique des versions" description="Les versions sont prises automatiquement à intervalles réguliers, jamais à chaque frappe." width="xl">
      <div className="flex flex-col gap-4 md:flex-row">
        <div className="md:w-72 md:shrink-0">
          <div className="mb-3 flex items-end gap-2">
            <div className="min-w-0 flex-1"><label htmlFor="checkpoint-label" className="mb-1 block text-[11px] font-semibold text-slate-500">Point de sauvegarde nommé</label><input id="checkpoint-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} placeholder="Ex. Avant la campagne de novembre" className={fieldClass} /></div>
            <button type="button" onClick={() => checkpoint.mutate()} disabled={checkpoint.isPending} className="mb-px h-9 shrink-0 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white disabled:opacity-50 dark:bg-violet-600">Créer</button>
          </div>
          {list.isLoading && <div role="status" className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />)}</div>}
          {list.isError && <p role="alert" className="text-xs text-rose-600">Impossible de charger l’historique.</p>}
          {list.data && list.data.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">Pas encore de version : la première apparaît après vos premières modifications enregistrées.</p>}
          <ul className="max-h-[22rem] space-y-1.5 overflow-y-auto pr-1">
            {list.data?.map((v) => (
              <li key={v.id}>
                <button type="button" onClick={() => setSelected(v.id)} aria-pressed={selected === v.id} className={`w-full rounded-lg border px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${selected === v.id ? 'border-violet-400 bg-violet-50 dark:bg-violet-500/15' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700'}`}>
                  <span className="block truncate text-xs font-semibold text-slate-900 dark:text-slate-100">{v.label ?? SOURCE_LABEL[v.source]}</span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">{when(v.createdAt)}{v.label ? ` · ${SOURCE_LABEL[v.source].toLowerCase()}` : ''}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0 flex-1">
          {!selected && <div className="flex h-full min-h-[16rem] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 text-center dark:border-slate-700"><History size={22} aria-hidden className="text-slate-400" /><p className="text-xs text-slate-500 dark:text-slate-400">Choisissez une version pour la voir et la comparer.</p></div>}
          {selected && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{detail.isLoading ? 'Chargement…' : diff ? (diff.identical ? describeDiff(diff) : `Depuis cette version : ${describeDiff(diff)}`) : ''}</p>
                <button type="button" onClick={() => restore.mutate()} disabled={restore.isPending || !detail.data || diff?.identical} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50">
                  {restore.isPending ? <Loader2 size={14} aria-hidden className="animate-spin" /> : <RotateCcw size={14} aria-hidden />}Restaurer cette version
                </button>
              </div>
              {diff && !diff.identical && (diff.added.length + diff.removed.length + diff.changed.length > 0) && (
                <ul className="max-h-24 space-y-0.5 overflow-y-auto rounded-lg bg-slate-50 px-3 py-2 text-[11px] dark:bg-slate-800/60">
                  {diff.removed.map((l, i) => <li key={`r${i}`} className="text-emerald-700 dark:text-emerald-400">+ {l} <span className="text-slate-400">(rétabli)</span></li>)}
                  {diff.added.map((l, i) => <li key={`a${i}`} className="text-rose-700 dark:text-rose-400">− {l} <span className="text-slate-400">(sera retiré)</span></li>)}
                  {diff.changed.map((l, i) => <li key={`c${i}`} className="text-amber-700 dark:text-amber-400">~ {l} <span className="text-slate-400">(sera remplacé)</span></li>)}
                </ul>
              )}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                {preview.data ? <iframe title="Aperçu de la version" sandbox="" srcDoc={previewDocument(preview.data.html)} className="block h-[22rem] w-full border-0 bg-white" /> : <div className="flex h-[22rem] items-center justify-center text-xs text-slate-500">{preview.isError ? 'Aperçu indisponible.' : 'Chargement de l’aperçu…'}</div>}
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

// --- Quality ---------------------------------------------------------------------------------------------------------

const SEVERITY = {
  error: { label: 'À corriger', icon: OctagonAlert, tone: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-500/10' },
  warning: { label: 'À améliorer', icon: TriangleAlert, tone: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-500/10' },
  info: { label: 'Pour information', icon: Info, tone: 'text-sky-600 dark:text-sky-400', bg: 'bg-sky-50 dark:bg-sky-500/10' },
} as const;

export function QualityDialog({ open, onClose, findings, kind, overflowPx, deviceLabel, onSelect, onFix }: { open: boolean; onClose: () => void; findings: Finding[]; kind: 'page' | 'email'; overflowPx: number; deviceLabel: string; onSelect: (id: string) => void; /** Applies a finding's one-click correction. */ onFix?: (finding: Finding) => void }) {
  const all: Finding[] = overflowPx > 0 ? [{ id: 'overflow', severity: 'warning', message: `Débordement horizontal de ${overflowPx} px à la largeur affichée (${deviceLabel}) : un élément est plus large que l’écran.` }, ...findings] : findings;
  return (
    <Modal open={open} onClose={onClose} title="Contrôle qualité" description={kind === 'page' ? 'Lisibilité, accessibilité et cohérence de la page de connexion.' : 'Objet, liens, images et lisibilité du message.'} width="lg">
      {all.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center"><CheckCircle2 size={28} aria-hidden className="text-emerald-500" /><p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Rien à signaler</p><p className="max-w-sm text-xs text-slate-500 dark:text-slate-400">Ces contrôles portent sur le contenu du document. Ils ne garantissent pas le rendu exact dans chaque client de messagerie ou navigateur.</p></div>
      ) : (
        <div className="space-y-4">
          {(['error', 'warning', 'info'] as const).map((sev) => {
            const items = all.filter((f) => f.severity === sev);
            if (items.length === 0) return null;
            const meta = SEVERITY[sev];
            return (
              <section key={sev} aria-label={meta.label}>
                <h3 className={`mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide ${meta.tone}`}><meta.icon size={13} aria-hidden />{meta.label} · {items.length}</h3>
                <ul className="space-y-1.5">
                  {items.map((f) => (
                    <li key={f.id} className="flex items-stretch gap-1.5">
                      <button type="button" disabled={!f.blockId} onClick={() => { if (f.blockId) { onSelect(f.blockId); onClose(); } }} className={`min-w-0 flex-1 rounded-lg px-3 py-2 text-left text-xs leading-5 text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-200 ${meta.bg} ${f.blockId ? 'hover:brightness-95' : 'cursor-default'}`}>{f.message}{f.blockId && <span className="ml-1.5 font-semibold text-violet-700 dark:text-violet-300">Voir le bloc →</span>}</button>
                      {f.fix && onFix && <button type="button" onClick={() => { onFix(f); }} className="shrink-0 rounded-lg border border-violet-300 bg-white px-3 text-xs font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-violet-500/40 dark:bg-slate-900 dark:text-violet-300">{f.fix.label}</button>}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          <p className="flex items-start gap-1.5 text-[11px] leading-4 text-slate-500 dark:text-slate-400"><ShieldCheck size={12} aria-hidden className="mt-0.5 shrink-0" />Ces contrôles portent sur le document. Ils ne garantissent pas le rendu exact dans chaque client de messagerie ou navigateur.</p>
        </div>
      )}
    </Modal>
  );
}

// --- Shortcuts -------------------------------------------------------------------------------------------------------

const SHORTCUTS: { keys: string; label: string }[] = [
  { keys: 'Ctrl + Z', label: 'Annuler' }, { keys: 'Ctrl + Maj + Z', label: 'Rétablir' }, { keys: 'Ctrl + S', label: 'Enregistrer maintenant' },
  { keys: 'Ctrl + C / X / V', label: 'Copier / couper / coller un bloc' }, { keys: 'Ctrl + D', label: 'Dupliquer le bloc' }, { keys: 'Suppr', label: 'Supprimer le bloc' },
  { keys: 'Alt + ↑ / ↓', label: 'Monter / descendre le bloc' }, { keys: '↑ / ↓', label: 'Sélectionner le bloc précédent / suivant' }, { keys: 'Échap', label: 'Désélectionner' },
  { keys: 'Double-clic', label: 'Modifier le contenu du bloc' }, { keys: '?', label: 'Afficher cette aide' },
];
export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Raccourcis clavier" width="md">
      <dl className="divide-y divide-slate-100 dark:divide-slate-800">
        {SHORTCUTS.map((s) => <div key={s.keys} className="flex items-center justify-between gap-4 py-2"><dt className="text-xs text-slate-700 dark:text-slate-300">{s.label}</dt><dd><kbd className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">{s.keys}</kbd></dd></div>)}
      </dl>
    </Modal>
  );
}

// --- Test mode: what a click on the demo button leads to -------------------------------------------------------------

export function DemoOutcomeDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Voilà ce qui se passerait" description="Parcours d’une personne qui clique sur le bouton de la page." width="md"
      footer={<button type="button" onClick={onClose} className="h-9 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white dark:bg-violet-600">Compris</button>}>
      <ol className="space-y-3 text-xs leading-5 text-slate-700 dark:text-slate-300">
        <li className="flex gap-3"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-100 text-[11px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">1</span><span>Un événement générique « formulaire validé » est enregistré pour cette personne et cette campagne.</span></li>
        <li className="flex gap-3"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-100 text-[11px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">2</span><span>Elle est redirigée vers la page de sensibilisation de la campagne.</span></li>
      </ol>
      <p className="mt-4 flex items-start gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-[11px] leading-4 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200"><ShieldCheck size={14} aria-hidden className="mt-0.5 shrink-0" /><span><strong>Aucune valeur saisie n’est lue, transmise ni enregistrée</strong> : les champs n’ont pas de nom, et le serveur ne lit pas le contenu du formulaire. Seul le fait qu’il ait été validé est retenu.</span></p>
    </Modal>
  );
}
