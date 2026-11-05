"use client";

import { useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, CircleHelp, Lightbulb, Send, Wrench } from 'lucide-react';
import { apiFetch, HttpError } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { Modal } from '../ui/Modal';
import { UserAvatar } from '../UserAvatar';

const MIN = 10;
/** The API accepts 4000 characters; the request type line added in front takes the rest. */
const MAX = 3950;

const KINDS = [
  { value: 'question', label: 'Question', hint: 'Comment faire…', Icon: CircleHelp },
  { value: 'probleme', label: 'Problème', hint: 'Quelque chose ne marche pas', Icon: Wrench },
  { value: 'suggestion', label: 'Suggestion', hint: 'Une idée d’amélioration', Icon: Lightbulb },
] as const;
type Kind = (typeof KINDS)[number]['value'];

/**
 * "Contacter l'équipe Humely" from the help centre (POST /help-center/support). Who writes — name, address, organisation — comes
 * from the session on the server, so it is shown here, not asked; `article` (a slug) tells the team where the person was, and the
 * request type opens the message so the team can sort it. `initialMessage`: a draft to start from (e.g. the search that found
 * nothing) — read when the dialog mounts, so render it only while open to start each time from the right draft.
 */
export function SupportDialog({ open, onClose, article, articleTitle, initialMessage = '' }: { open: boolean; onClose: () => void; article?: string | null; articleTitle?: string | null; initialMessage?: string }) {
  const { user } = useAuth();
  const { data: organization } = useQuery<{ name: string }>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me'), enabled: open });
  const [kind, setKind] = useState<Kind>('question');
  const [message, setMessage] = useState(initialMessage);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ kind: Kind; excerpt: string } | null>(null);
  const ids = { kind: useId(), message: useId(), help: useId(), count: useId(), error: useId() };
  const close = () => { setMessage(''); setError(null); setSent(null); onClose(); };

  const length = message.trim().length;
  const tooShort = length < MIN;
  const kindLabel = KINDS.find((k) => k.value === kind)!.label;

  const send = useMutation({
    mutationFn: () => apiFetch('/help-center/support', { method: 'POST', body: JSON.stringify({ message: `Type de demande : ${kindLabel}\n\n${message.trim()}`, ...(article ? { article } : {}) }) }),
    onSuccess: () => { setSent({ kind, excerpt: message.trim() }); setMessage(''); },
    onError: (cause) => setError(cause instanceof HttpError && cause.status === 429 ? 'Trop de messages en peu de temps : patientez une minute avant de réessayer.' : cause instanceof HttpError ? (cause.fields?.message ?? cause.message) : 'Le message n’a pas pu être envoyé. Vérifiez votre connexion et réessayez.'),
  });
  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (tooShort || send.isPending) return;
    setError(null);
    send.mutate();
  }
  // Ctrl / ⌘ + Entrée sends, like most messaging tools; Entrée alone keeps adding lines.
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); submit(); }
  }

  if (sent) {
    return (
      <Modal open={open} onClose={close} title="Message envoyé" width="lg"
        footer={<button type="button" onClick={close} className="min-h-10 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500">Fermer</button>}>
        <div role="status" className="flex flex-col items-center px-2 py-3 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/60 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/5"><CheckCircle2 size={24} aria-hidden /></span>
          <p className="mt-5 text-base font-semibold text-slate-900 dark:text-slate-100">Merci, votre message est bien parti.</p>
          <p className="mt-1.5 max-w-sm text-sm leading-6 text-slate-600 dark:text-slate-400">L’équipe Humely vous répondra par e-mail à <strong className="font-semibold text-slate-900 dark:text-slate-100">{user?.email}</strong>.</p>
        </div>
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/40">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{KINDS.find((k) => k.value === sent.kind)!.label}{articleTitle ? ` · ${articleTitle}` : ''}</p>
          <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm leading-6 text-slate-700 dark:text-slate-300">{sent.excerpt}</p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open={open} onClose={close} title="Contacter l’équipe Humely" description="Une question, un blocage ou une idée : nous vous répondons par e-mail." width="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <p className="hidden text-xs text-slate-500 sm:block dark:text-slate-400"><kbd className="rounded border border-slate-200 bg-slate-50 px-1 font-sans text-[11px] dark:border-slate-700 dark:bg-slate-800">Ctrl</kbd> ou <kbd className="rounded border border-slate-200 bg-slate-50 px-1 font-sans text-[11px] dark:border-slate-700 dark:bg-slate-800">⌘</kbd> + <kbd className="rounded border border-slate-200 bg-slate-50 px-1 font-sans text-[11px] dark:border-slate-700 dark:bg-slate-800">Entrée</kbd> pour envoyer</p>
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={close} className="min-h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Annuler</button>
            <button type="submit" form="support-form" disabled={tooShort || send.isPending} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">
              <Send size={14} aria-hidden />{send.isPending ? 'Envoi…' : 'Envoyer'}
            </button>
          </div>
        </div>
      }>
      <form id="support-form" onSubmit={submit} className="space-y-5" noValidate>
        {/* Who will be answered — taken from the session by the server, never typed. */}
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 dark:border-slate-800 dark:bg-slate-800/40">
          <UserAvatar name={user?.name ?? user?.email ?? ''} size="md" className="bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Réponse envoyée à</p>
            {user?.name && <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{user.name}</p>}
            <p className="truncate text-sm text-slate-600 dark:text-slate-400">{user?.email}</p>
          </div>
          {organization?.name && <span className="hidden max-w-[40%] truncate rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 sm:inline dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">{organization.name}</span>}
        </div>

        {articleTitle && (
          <p className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <BookOpen size={14} aria-hidden className="shrink-0 text-violet-600 dark:text-violet-300" />
            <span className="min-w-0 truncate">À propos de <span className="font-semibold text-slate-900 dark:text-slate-100">{articleTitle}</span></span>
          </p>
        )}

        <fieldset>
          <legend id={ids.kind} className="mb-2 text-sm font-medium text-slate-900 dark:text-slate-100">Type de demande</legend>
          <div className="grid grid-cols-3 gap-2">
            {KINDS.map(({ value, label, hint, Icon }) => {
              const active = kind === value;
              return (
                <label key={value} className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-center sm:flex-row sm:items-start sm:gap-2.5 sm:px-3 sm:text-left transition-colors focus-within:ring-2 focus-within:ring-violet-400 ${active ? 'border-violet-400 bg-violet-50/70 dark:border-violet-500/60 dark:bg-violet-500/10' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/60'}`}>
                  <input type="radio" name="support-kind" value={value} checked={active} onChange={() => setKind(value)} className="sr-only" />
                  <Icon size={16} aria-hidden className={`shrink-0 sm:mt-0.5 ${active ? 'text-violet-600 dark:text-violet-300' : 'text-slate-400 dark:text-slate-500'}`} />
                  <span className="min-w-0">
                    <span className={`block text-sm font-semibold ${active ? 'text-violet-800 dark:text-violet-200' : 'text-slate-800 dark:text-slate-200'}`}>{label}</span>
                    <span className="hidden text-xs text-slate-500 sm:block dark:text-slate-400">{hint}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div>
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <label htmlFor={ids.message} className="text-sm font-medium text-slate-900 dark:text-slate-100">Votre message</label>
            <span id={ids.count} aria-live="polite" className={`text-xs tabular-nums ${length > MAX - 200 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-500 dark:text-slate-400'}`}>{length} / {MAX}</span>
          </div>
          <textarea
            id={ids.message}
            data-autofocus
            value={message}
            onChange={(e) => { setMessage(e.target.value); setError(null); }}
            onKeyDown={onKeyDown}
            rows={7}
            maxLength={MAX}
            placeholder="Décrivez ce que vous cherchez à faire, ce que vous avez déjà essayé et ce qui bloque."
            aria-describedby={`${ids.help} ${ids.count}${error ? ` ${ids.error}` : ''}`}
            aria-invalid={Boolean(error)}
            className="block w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm leading-6 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 aria-[invalid=true]:border-rose-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <p id={ids.help} className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
            {tooShort && length > 0 ? `Encore ${MIN - length} caractère${MIN - length > 1 ? 's' : ''} au moins. ` : ''}Pour une réponse rapide, précisez la page concernée et, en cas d’erreur, le message exact affiché.
          </p>
        </div>

        {error && <p id={ids.error} role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}
      </form>
    </Modal>
  );
}
