"use client";

import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRight, Check, Loader2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { describeChanges } from '../../lib/studio/changes';
import type { TemplateBlockDocument } from '../../lib/template-blocks';
import { Modal } from '../ui/Modal';
import { fieldClass } from './controls';
import { previewDocument } from './StudioDialogs';

type Suggestion = { summary: string; blocks: TemplateBlockDocument | null; dropped: number };

const IDEAS = ['Rends cette page plus moderne', 'Améliore les espacements', 'Harmonise les couleurs', 'Améliore la lisibilité', 'Reformule les textes de façon plus claire'];

function Preview({ doc, kind, title }: { doc: TemplateBlockDocument; kind: 'page' | 'email'; title: string }) {
  const q = useQuery<{ html: string }>({ queryKey: ['assistant-preview', title, JSON.stringify(doc).length, doc.designTokens.primaryColor], queryFn: () => apiFetch('/templates/preview', { method: 'POST', body: JSON.stringify({ editorMode: 'VISUAL', blocks: doc, templateKind: kind === 'page' ? 'LANDING_PAGE' : 'EMAIL' }) }) });
  return (
    <figure className="min-w-0 flex-1">
      <figcaption className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{title}</figcaption>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
        {q.data ? <iframe title={title} sandbox="" srcDoc={previewDocument(q.data.html)} className="block h-72 w-full border-0 bg-white" /> : <div className="flex h-72 items-center justify-center text-xs text-slate-500">{q.isError ? 'Aperçu indisponible.' : 'Chargement…'}</div>}
      </div>
    </figure>
  );
}

/**
 * "Améliorer avec l'assistant": describe what you want, get a SUGGESTION — the exact property changes, a before/after preview —
 * and apply it (as one undoable step) or discard it. The assistant never writes code and never touches links or images; the server
 * validates what it returns exactly like a save. Whether the assistant is available (organisation switch, plan, monthly quota)
 * is answered by the server: its message is shown as is.
 */
export function AssistantDialog({ open, onClose, kind, doc, onApply }: { open: boolean; onClose: () => void; kind: 'page' | 'email'; doc: TemplateBlockDocument; onApply: (next: TemplateBlockDocument, summary: string) => void }) {
  const [instruction, setInstruction] = useState('');
  const [base, setBase] = useState<TemplateBlockDocument | null>(null);
  const suggest = useMutation({
    mutationFn: () => apiFetch<Suggestion>('/ai/templates/suggest', { method: 'POST', body: JSON.stringify({ kind: kind === 'page' ? 'LANDING_PAGE' : 'EMAIL', instruction: instruction.trim(), blocks: doc }) }),
    onMutate: () => setBase(doc),
  });
  const result = suggest.data;
  const changes = result?.blocks && base ? describeChanges(base, result.blocks) : [];
  const close = () => { suggest.reset(); setBase(null); onClose(); };
  const apply = () => { if (result?.blocks) { onApply(result.blocks, result.summary); close(); } };
  const busy = suggest.isPending;

  return (
    <Modal open={open} onClose={close} width="xl" title="Améliorer avec l’assistant" description="Décrivez ce que vous voulez : l’assistant propose des changements précis, que vous vérifiez avant de les appliquer.">
      <div className="space-y-4">
        <div>
          <label htmlFor="assistant-instruction" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">Votre demande</label>
          <textarea id="assistant-instruction" data-autofocus value={instruction} onChange={(e) => setInstruction(e.target.value)} maxLength={500} rows={2} placeholder="Ex. Rends cette page plus moderne, améliore les espacements et harmonise les couleurs." className={`${fieldClass} h-auto resize-none py-2 leading-5`} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && instruction.trim() && !busy) suggest.mutate(); }} />
          <div className="mt-2 flex flex-wrap gap-1.5">{IDEAS.map((idea) => <button key={idea} type="button" onClick={() => setInstruction(idea)} className="h-7 rounded-full bg-slate-100 px-2.5 text-[11px] font-semibold text-slate-600 hover:bg-violet-100 hover:text-violet-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-violet-500/20 dark:hover:text-violet-300">{idea}</button>)}</div>
        </div>
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] leading-4 text-slate-500 dark:text-slate-400">Il ne peut modifier ni les liens ni les images, et n’écrit jamais de code. Rien n’est enregistré tant que vous n’appliquez pas.</p>
          <button type="button" onClick={() => suggest.mutate()} disabled={!instruction.trim() || busy} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50">
            {busy ? <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Sparkles size={15} aria-hidden />}{busy ? 'Réflexion…' : 'Proposer'}
          </button>
        </div>

        {suggest.isError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs leading-5 text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">{suggest.error instanceof Error ? suggest.error.message : 'L’assistant n’a pas pu répondre.'}</p>}

        {result && !result.blocks && <p role="status" className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-5 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">L’assistant n’a pas trouvé de changement valable pour cette demande{result.dropped > 0 ? ` (${result.dropped} proposition${result.dropped > 1 ? 's' : ''} écartée${result.dropped > 1 ? 's' : ''} car non conformes)` : ''}. Essayez de reformuler.</p>}

        {result?.blocks && base && (
          <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            {result.summary && <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{result.summary}</p>}
            {changes.length > 0 && (
              <ul className="max-h-40 space-y-1 overflow-y-auto rounded-xl bg-slate-50 px-3.5 py-2.5 text-[11px] leading-5 dark:bg-slate-800/60" aria-label="Changements proposés">
                {changes.map((c, i) => <li key={i} className="flex flex-wrap items-baseline gap-x-1.5"><span className="font-semibold text-slate-800 dark:text-slate-200">{c.scope}</span><span className="text-slate-500">· {c.what} :</span><span className="text-rose-700 line-through decoration-rose-300 dark:text-rose-400">{c.from}</span><ArrowRight size={10} aria-hidden className="shrink-0 text-slate-400" /><span className="font-semibold text-emerald-700 dark:text-emerald-400">{c.to}</span></li>)}
              </ul>
            )}
            <div className="flex flex-col gap-3 md:flex-row">
              <Preview doc={base} kind={kind} title="Avant" />
              <Preview doc={result.blocks} kind={kind} title="Après" />
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {result.dropped > 0 && <span className="mr-auto text-[11px] text-slate-500 dark:text-slate-400">{result.dropped} proposition{result.dropped > 1 ? 's' : ''} écartée{result.dropped > 1 ? 's' : ''} (non conformes).</span>}
              <button type="button" onClick={close} className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Ignorer</button>
              <button type="button" onClick={apply} className="inline-flex h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600"><Check size={15} aria-hidden />Appliquer ces changements</button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
