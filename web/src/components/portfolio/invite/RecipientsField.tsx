"use client";

import { AlertCircle, X } from 'lucide-react';
import { useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { MAX_ADDRESSES, addAddresses, isReadableAddress, plural, readable, removeAddress, unreadable } from '../../../lib/invite-form';

/**
 * The addresses of the people to invite. Typing an address and pressing Enter (or a comma, a semicolon, a space) turns it into a chip; pasting a list — one per line, a
 * spreadsheet column, a mail header — turns it into as many chips at once. An unreadable address stays as a red chip WITH an icon, and a click on it brings it back into the
 * field to be corrected. Doubles are ignored and said so; the 25th readable address closes the door and says what was not added — nothing is dropped silently.
 * The text still being typed is the caller's (`draft`): it counts as an address-to-be, so the form never looks empty while an address is waiting for its Enter.
 */
export function RecipientsField({ list, draft, onList, onDraft }: { list: string[]; draft: string; onList: (next: string[]) => void; onDraft: (next: string) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<{ tone: 'info' | 'warn'; text: string } | null>(null);
  const valid = readable(list);
  const bad = unreadable(list);
  const full = valid.length >= MAX_ADDRESSES;

  function commit(text: string) {
    if (!text.trim()) return;
    const result = addAddresses(list, text);
    onList(result.list);
    onDraft('');
    const parts: string[] = [];
    if (result.duplicates.length) parts.push(`${result.duplicates.length > 1 ? `${result.duplicates.length} doublons ignorés` : 'Doublon ignoré'} : ${result.duplicates.slice(0, 2).join(', ')}${result.duplicates.length > 2 ? '…' : ''}`);
    if (result.overflow.length) parts.push(`${plural(result.overflow.length, 'adresse non ajoutée', 'adresses non ajoutées')} : la limite de ${MAX_ADDRESSES} est atteinte (${result.overflow.slice(0, 2).join(', ')}${result.overflow.length > 2 ? '…' : ''})`);
    if (parts.length) setNotice({ tone: result.overflow.length ? 'warn' : 'info', text: parts.join(' · ') });
    else if (result.added.length > 1) setNotice({ tone: 'info', text: `${plural(result.added.length, 'adresse ajoutée', 'adresses ajoutées')}.` });
    else setNotice(null);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',' || e.key === ';' || (e.key === ' ' && draft.trim())) { e.preventDefault(); commit(draft); return; }
    // Backspace on an empty field takes the last chip back for editing instead of deleting it for good.
    if (e.key === 'Backspace' && draft === '' && list.length > 0) { e.preventDefault(); const last = list[list.length - 1]; onList(list.slice(0, -1)); onDraft(last); }
  }
  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData('text');
    if (!/[\n\r\t;, ]/.test(text.trim())) return; // a single address pasted: let the field take it, Enter or blur will turn it into a chip
    e.preventDefault();
    commit(`${draft} ${text}`);
  }
  function edit(email: string) { onList(removeAddress(list, email)); onDraft(email); input.current?.focus(); }

  const count = readable(addAddresses(list, draft).list).length;

  return (
    <div>
      <label htmlFor={`${id}-input`} className="block text-sm font-semibold text-slate-950 dark:text-slate-100">Adresses e-mail</label>
      <p id={`${id}-help`} className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Collez une liste ou tapez une adresse puis Entrée : une par ligne, ou séparées par des virgules.</p>
      <div
        onClick={(e) => { if (e.target === e.currentTarget) input.current?.focus(); }}
        className={`mt-2 flex min-h-[7rem] cursor-text flex-wrap content-start items-start gap-1.5 rounded-xl border bg-white p-2.5 transition-colors focus-within:border-violet-400 focus-within:ring-4 focus-within:ring-violet-500/10 motion-reduce:transition-none dark:bg-slate-900 ${bad.length ? 'border-rose-300 dark:border-rose-500/50' : 'border-slate-200 dark:border-slate-700'}`}
      >
        {list.map((email) => {
          const ok = isReadableAddress(email);
          return (
            <span key={email} className={`lx-panel-in inline-flex max-w-full items-center gap-1 rounded-lg py-0.5 pl-2.5 pr-0.5 text-[13px] ${ok ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100' : 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-200 dark:bg-rose-500/10 dark:text-rose-200 dark:ring-rose-500/30'}`} style={{ transformOrigin: 'left center' }}>
              {!ok && <AlertCircle size={13} aria-hidden className="shrink-0" />}
              {ok ? <span className="min-w-0 truncate">{email}</span> : <button type="button" onClick={() => edit(email)} title="Corriger cette adresse" className="min-w-0 truncate rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-rose-500"><span className="sr-only">Adresse illisible, corriger : </span>{email}</button>}
              <button type="button" onClick={() => onList(removeAddress(list, email))} aria-label={`Retirer ${email}`} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 outline-none hover:bg-black/5 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"><X size={13} aria-hidden /></button>
            </span>
          );
        })}
        <input
          ref={input} id={`${id}-input`} type="text" inputMode="email" autoComplete="off" autoCapitalize="off" spellCheck={false}
          value={draft} onChange={(e) => onDraft(e.target.value)} onKeyDown={onKeyDown} onPaste={onPaste} onBlur={() => commit(draft)}
          aria-describedby={`${id}-help ${id}-status`}
          placeholder={list.length === 0 ? 'marie.dupont@cabinet.fr, jean.martin@cabinet.fr' : full ? 'Limite atteinte' : 'Ajouter une adresse'}
          className="min-h-8 min-w-[10rem] flex-1 bg-transparent px-1 text-base text-slate-900 outline-none placeholder:text-slate-400 sm:text-sm dark:text-slate-100"
        />
      </div>
      <div id={`${id}-status`} className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs">
        <div aria-live="polite" className="space-y-0.5">
          {bad.length > 0 && <p className="font-medium text-rose-700 dark:text-rose-300">{plural(bad.length, 'adresse illisible', 'adresses illisibles')} : cliquez dessus pour la corriger, ou retirez-la.</p>}
          {notice && <p className={notice.tone === 'warn' ? 'font-medium text-amber-800 dark:text-amber-300' : 'text-slate-600 dark:text-slate-400'}>{notice.text}</p>}
        </div>
        <p className="flex items-baseline gap-3 tabular-nums text-slate-600 dark:text-slate-400">
          {list.length > 1 && <button type="button" onClick={() => { onList([]); setNotice(null); input.current?.focus(); }} className="inline-flex min-h-8 items-center rounded px-1 font-semibold text-slate-600 underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-300">Tout effacer</button>}
          <span className={full ? 'font-semibold text-amber-800 dark:text-amber-300' : ''}>{count} sur {MAX_ADDRESSES} adresses{full ? ' · limite atteinte' : ''}</span>
        </p>
      </div>
    </div>
  );
}
