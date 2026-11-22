"use client";

import { useVariableInsertion } from '../../lib/insert-variable';
import { Field } from '../campaign-wizard/ui';
import { EMAIL_VARIABLES } from '../email-creator/variables';
import { TemplateVariablesPanel } from '../TemplateVariablesPanel';

/** The hand-written content of a code template: HTML or plain text, with the variables beside it. Visual templates have no such field: their content is edited in the Studio. */
export function CodeField({ contentType, body, onContentType, onBody, error }: { contentType: 'PLAINTEXT' | 'HTML'; body: string; onContentType: (value: 'PLAINTEXT' | 'HTML') => void; onBody: (value: string) => void; error?: string }) {
  const { ref, insert } = useVariableInsertion(body, onBody);
  return (
    <section aria-labelledby="code-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 id="code-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">Code du message</h3>
          <p className="mt-0.5 text-sm leading-5 text-slate-500 dark:text-slate-400">Placez <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[13px] dark:bg-slate-800">{'{{link}}'}</code> dans un <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[13px] dark:bg-slate-800">href</code> : il mène à la page de destination de la campagne.</p>
        </div>
        <div role="group" aria-label="Format du contenu" className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {([['HTML', 'HTML'], ['PLAINTEXT', 'Texte brut']] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={contentType === value} onClick={() => onContentType(value)} className={`min-h-9 rounded-lg px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${contentType === value ? 'bg-white font-semibold text-slate-950 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch">
        <div className="min-w-0 flex-1">
          <Field label="Contenu" hint={contentType === 'HTML' ? 'Un bloc <style> est accepté : ses règles sont converties en styles en ligne pour rester compatibles avec les messageries.' : 'Texte simple, sans mise en forme.'} error={error}>
            {({ id, describedBy, invalid }) => <textarea id={id} ref={ref} aria-describedby={describedBy} aria-invalid={invalid} value={body} onChange={(e) => onBody(e.target.value)} rows={14} spellCheck={false} className="min-h-[18rem] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 font-mono text-[13px] leading-6 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 aria-[invalid=true]:border-rose-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />}
          </Field>
        </div>
        <div className="lg:pt-7"><TemplateVariablesPanel variables={EMAIL_VARIABLES} onInsert={insert} /></div>
      </div>
    </section>
  );
}
