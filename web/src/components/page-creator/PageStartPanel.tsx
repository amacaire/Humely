"use client";

import { Check, Loader2 } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { presetsFor } from '../../lib/studio/presets';
import { Problem, primaryClass } from '../campaign-wizard/ui';
import { IdentityFields, type Identity } from '../email-creator/IdentityFields';
import { PresetThumb } from './PresetThumb';

/**
 * Building a page by hand: pick a starting layout (a blank one, or one of the presets — each a real, fully editable document, rendered by the server), name it, and land in
 * the Studio. Nothing about the page is final here: every block, colour and text is edited there.
 */
export function PageStartPanel({ identity, onIdentity }: { identity: Identity; onIdentity: (patch: Partial<Identity>) => void }) {
  const router = useRouter();
  const presets = presetsFor('page');
  const [selected, setSelected] = useState(presets[1].id);
  const [error, setError] = useState('');
  const preset = presets.find((p) => p.id === selected) ?? presets[0];
  // Left empty, the name is the starting point's own: a page can be created in two clicks and renamed later.
  const name = identity.name.trim() || preset.name;

  const create = useMutation({
    mutationFn: () => apiFetch<{ id: string }>('/page-templates', { method: 'POST', body: JSON.stringify({ name, description: (identity.description ?? '').trim(), category: identity.category, language: identity.language, contentType: 'HTML', editorMode: 'VISUAL', blocks: preset.build(), isActive: true }) }),
    onSuccess: (created) => router.push(`/page-templates/${created.id}/editor`),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Création impossible : réessayez.'),
  });
  const submit = () => { setError(''); if (!create.isPending) create.mutate(); };

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-8">
      <fieldset>
        <legend className="text-base font-semibold text-slate-900 dark:text-slate-100">Choisissez un point de départ</legend>
        <p className="mt-0.5 text-sm leading-5 text-slate-500 dark:text-slate-400">Tout se modifie ensuite, bloc par bloc : couleurs, textes, champs, mise en page.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {presets.map((p) => {
            const on = p.id === selected;
            return (
              <label key={p.id} className={`group relative block cursor-pointer overflow-hidden rounded-2xl border bg-white transition-shadow has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400 motion-reduce:transition-none dark:bg-slate-900 ${on ? 'border-violet-500 shadow-[0_0_0_3px_rgba(124,58,237,0.16)]' : 'border-slate-200 hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:hover:border-slate-700'}`}>
                <input type="radio" name="page-start" value={p.id} checked={on} onChange={() => setSelected(p.id)} className="sr-only" />
                <PresetThumb preset={p} />
                <span className="flex items-start justify-between gap-3 border-t border-slate-100 px-4 py-3 dark:border-slate-800">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{p.name}</span>
                    <span className="mt-0.5 block text-[13px] leading-5 text-slate-500 dark:text-slate-400">{p.description}</span>
                  </span>
                  {on && <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white"><Check size={12} /></span>}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <section aria-labelledby="page-start-identity" className="max-w-2xl space-y-5 border-t border-slate-100 pt-7 dark:border-slate-800">
        <div>
          <h3 id="page-start-identity" className="text-base font-semibold text-slate-900 dark:text-slate-100">Nommez votre page</h3>
          <p className="mt-0.5 text-sm leading-5 text-slate-500 dark:text-slate-400">Vous partez de « {preset.name} ». Le nom est facultatif ici : sans nom, la page porte celui de ce point de départ.</p>
        </div>
        <IdentityFields kind="page" value={identity} onChange={onIdentity} showErrors={false} namePlaceholder={preset.name} />
        {error && <Problem>{error}</Problem>}
        <div className="flex justify-end pt-1">
          <button type="submit" disabled={create.isPending} className={primaryClass}>{create.isPending && <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" />}{create.isPending ? 'Création…' : 'Créer et ouvrir l’éditeur'}</button>
        </div>
      </section>
    </form>
  );
}
