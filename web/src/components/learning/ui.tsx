import { AlertTriangle, CheckCircle2, Info, Lightbulb } from 'lucide-react';
import type { ReactNode } from 'react';

// Small building blocks shared by every step. Text is always rendered as React text nodes (no raw HTML anywhere).

export function LearningSection({ title, children, id }: { title?: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="lx-rise rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
      {title && <h2 className="text-base font-semibold text-slate-950 dark:text-slate-50">{title}</h2>}
      <div className={title ? 'mt-3' : ''}>{children}</div>
    </section>
  );
}

type Tone = 'info' | 'tip' | 'warning' | 'success';
const TONES: Record<Tone, { box: string; icon: ReactNode }> = {
  info: { box: 'border-sky-200 bg-sky-50 text-sky-950', icon: <Info size={18} className="text-sky-700" aria-hidden /> },
  tip: { box: 'border-violet-200 bg-violet-50 text-violet-950', icon: <Lightbulb size={18} className="text-violet-700" aria-hidden /> },
  warning: { box: 'border-amber-200 bg-amber-50 text-amber-950', icon: <AlertTriangle size={18} className="text-amber-700" aria-hidden /> },
  success: { box: 'border-emerald-200 bg-emerald-50 text-emerald-950', icon: <CheckCircle2 size={18} className="text-emerald-700" aria-hidden /> },
};

export function Callout({ tone = 'info', title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  const t = TONES[tone];
  return (
    <div className={`lx-rise flex items-start gap-3 rounded-xl border p-4 text-sm leading-6 ${t.box}`}>
      <span className="mt-0.5 shrink-0">{t.icon}</span>
      <div>
        {title && <p className="font-semibold">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}

export const LearningTip = (props: { title?: string; children: ReactNode }) => <Callout tone="tip" {...props} />;
export const LearningWarning = (props: { title?: string; children: ReactNode }) => <Callout tone="warning" {...props} />;
export const LearningSuccess = (props: { title?: string; children: ReactNode }) => <Callout tone="success" {...props} />;

export function LearningDefinition({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3 text-sm">
      <dt className="font-semibold text-slate-900 dark:text-slate-100">{term}</dt>
      <dd className="mt-0.5 leading-6 text-slate-600 dark:text-slate-400">{children}</dd>
    </div>
  );
}

export function LearningExample({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-sm">
      <figcaption className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</figcaption>
      <div className="mt-1 leading-6 text-slate-700 dark:text-slate-300">{children}</div>
    </figure>
  );
}

/** Numbered step indicator: current step is exposed with aria-current, progress is never conveyed by colour alone. */
export function ProgressIndicator({ steps, current, label }: { steps: string[]; current: number; label: (n: number, total: number) => string }) {
  return (
    <nav aria-label={label(current + 1, steps.length)}>
      <p className="text-xs font-medium text-slate-600 dark:text-slate-400" aria-live="polite">{label(current + 1, steps.length)} · {steps[current]}</p>
      <ol className="mt-2 flex gap-1.5">
        {steps.map((step, index) => (
          <li key={step} aria-current={index === current ? 'step' : undefined} className="flex-1">
            <span className={`block h-1.5 rounded-full transition-colors motion-reduce:transition-none ${index < current ? 'bg-(--lx-accent)' : index === current ? 'bg-(--lx-accent) opacity-70' : 'bg-slate-200 dark:bg-slate-700'}`} />
            <span className="sr-only">{step}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PrimaryButton({ children, onClick, disabled, type = 'button' }: { children: ReactNode; onClick?: () => void; disabled?: boolean; type?: 'button' | 'submit' }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-(--lx-accent) px-5 py-2.5 text-sm font-semibold text-white shadow-sm outline-offset-2 hover:brightness-95 focus-visible:outline-2 focus-visible:outline-(--lx-accent) disabled:cursor-not-allowed disabled:opacity-40">
      {children}
    </button>
  );
}

export function SecondaryButton({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-offset-2 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-(--lx-accent)">
      {children}
    </button>
  );
}
