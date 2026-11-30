import { Children, cloneElement, isValidElement, useId } from 'react';

// A labelled field in the compact, uppercase-caption style of the settings forms (moved here from the old template editor's
// properties panel, which the Creator Studio replaced; the Studio has its own controls in components/studio/controls.tsx).
// The label is bound to the first control among the children (input, textarea or select), so that a screen reader announces it.
const CONTROLS = new Set(['input', 'textarea', 'select']);

type ControlProps = { id?: string };
const isControl = (child: React.ReactNode): child is React.ReactElement<ControlProps> => isValidElement(child) && typeof child.type === 'string' && CONTROLS.has(child.type);

export function PropertyField({ label, children }: { label: string; children: React.ReactNode }) {
  const generated = useId();
  const items = Children.toArray(children);
  const first = items.findIndex(isControl);
  const control = first >= 0 ? (items[first] as React.ReactElement<ControlProps>) : undefined;
  const controlId = control ? control.props.id ?? generated : undefined;
  const bound = items.map((child, index) => (index === first && control && !control.props.id ? cloneElement(control, { id: controlId }) : child));
  return (
    <div>
      <label htmlFor={controlId} className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">{label}</label>
      {bound}
    </div>
  );
}

export const inputCls = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-violet-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-800/50 dark:disabled:text-slate-400';
