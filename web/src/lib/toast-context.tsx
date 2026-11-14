"use client";

import { CheckCircle2, X, XCircle } from 'lucide-react';
import Link from 'next/link';
import { createContext, useCallback, useContext, useState } from 'react';

/** A call to action shown under the message, e.g. a link to the page that fixes the problem. */
export type ToastAction = { label: string; href: string };
/** A button on a success message that takes the action back ("Annuler"). The message stays long enough to be used. */
export type ToastUndo = { label: string; onClick: () => void };
type Toast = { id: number; kind: 'success' | 'error'; message: string; action?: ToastAction; undo?: ToastUndo };

type ToastContextValue = {
  success: (message: string, undo?: ToastUndo) => void;
  error: (message: string, action?: ToastAction) => void;
};

const ToastContext = createContext<ToastContextValue>({ success: () => {}, error: () => {} });

let nextId = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const push = useCallback((kind: Toast['kind'], message: string, action?: ToastAction, undo?: ToastUndo) => {
    const id = nextId++;
    setToasts((current) => [...current, { id, kind, message, action, undo }]);
    // Time to read it: 5 s for a success, 10 s for an error, and an error that carries an action (a link that fixes the problem)
    // stays until it is used or closed — gone after 5 s, it could not be acted on.
    if (!action) setTimeout(() => dismiss(id), kind === 'error' ? 10_000 : undo ? 8000 : 5000);
  }, [dismiss]);

  const value: ToastContextValue = {
    success: (message, undo) => push('success', message, undefined, undo),
    error: (message, action) => push('error', message, action),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Two live regions, always in the page (a region added together with its message is often not read out): successes are
          announced politely, errors interrupt. Screen-reader users were told nothing at all before. */}
      {/* Top right, under the top bar: at the bottom they covered the sticky "Enregistrer" bar — an error hid the very button
          to try again. */}
      <div className="pointer-events-none fixed right-4 top-20 z-[100] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2">
        <div role="status" aria-live="polite" aria-atomic="false" className="flex flex-col gap-2">
          {toasts.filter((t) => t.kind === 'success').map((toast) => <ToastCard key={toast.id} toast={toast} onDismiss={dismiss} />)}
        </div>
        <div role="alert" aria-live="assertive" aria-atomic="false" className="flex flex-col gap-2">
          {toasts.filter((t) => t.kind === 'error').map((toast) => <ToastCard key={toast.id} toast={toast} onDismiss={dismiss} />)}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

function ToastCard({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  return (
    <div
      className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lg ${
        toast.kind === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300' : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
      }`}
    >
      {toast.kind === 'success' ? <CheckCircle2 size={17} aria-hidden className="mt-0.5 shrink-0" /> : <XCircle size={17} aria-hidden className="mt-0.5 shrink-0" />}
      <div className="flex-1">
        <span>{toast.message}</span>
        {toast.undo && <button type="button" onClick={() => { toast.undo?.onClick(); onDismiss(toast.id); }} className="mt-2 inline-flex rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white outline-none hover:bg-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-400">{toast.undo.label}</button>}
        {toast.action && <Link href={toast.action.href} onClick={() => onDismiss(toast.id)} className="mt-2 inline-flex rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500">{toast.action.label}</Link>}
      </div>
      <button type="button" onClick={() => onDismiss(toast.id)} aria-label="Fermer la notification" className="flex h-6 w-6 shrink-0 items-center justify-center rounded opacity-60 outline-none hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-current"><X size={15} aria-hidden /></button>
    </div>
  );
}
