"use client";

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ChevronDown, GraduationCap, Mail, MonitorSmartphone, SendHorizontal, SquarePen } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { streamAssistantMessage } from '../../lib/ai-assistant';
import { tr, tx, useLocale, useT } from '../../lib/i18n';

type CourseDraftCard = { kind: 'course'; trainingId: string; title: string; sectionsCount: number; itemsCount: number; editPath: string };
type TemplateDraftCard = { kind: 'template'; templateId: string; name: string; templateKind: 'EMAIL' | 'LANDING_PAGE'; blocksCount: number; editPath: string };
type DraftCard = CourseDraftCard | TemplateDraftCard;
type Message = { id: number; from: 'user' | 'assistant'; text: string; at: Date; cards?: DraftCard[] };

/** Turns a `create_course_draft`/`create_template_draft` tool result (shape mirrors
 * api/src/ai/tools/create-course-draft.tool.ts and create-template-draft.tool.ts's own return values —
 * hand-synced, same convention as every other client/server pair in this codebase) into a card, or
 * `null` for anything else (a failed call, an unrelated tool) — those stay plain text in the bubble. */
function toDraftCard(tool: string, data: unknown): DraftCard | null {
  if (typeof data !== 'object' || data === null || 'error' in data) return null;
  const d = data as Record<string, unknown>;
  if (tool === 'create_course_draft' && typeof d.trainingId === 'string' && typeof d.editPath === 'string') {
    return { kind: 'course', trainingId: d.trainingId, title: typeof d.title === 'string' ? d.title : '', sectionsCount: Number(d.sectionsCount) || 0, itemsCount: Number(d.itemsCount) || 0, editPath: d.editPath };
  }
  if (tool === 'create_template_draft' && typeof d.templateId === 'string' && typeof d.editPath === 'string') {
    return { kind: 'template', templateId: d.templateId, name: typeof d.name === 'string' ? d.name : '', templateKind: d.kind === 'LANDING_PAGE' ? 'LANDING_PAGE' : 'EMAIL', blocksCount: Number(d.blocksCount) || 0, editPath: d.editPath };
  }
  return null;
}

function DraftCardView({ card }: { card: DraftCard }) {
  const t = useT();
  const isCourse = card.kind === 'course';
  const Icon = isCourse ? GraduationCap : card.templateKind === 'LANDING_PAGE' ? MonitorSmartphone : Mail;
  const title = isCourse ? card.title || t('Cours sans titre') : card.name || t('Template sans nom');
  const subtitle = isCourse
    ? t('{sections, plural, one {# partie} other {# parties}} · {items, plural, one {# élément} other {# éléments}} · brouillon', { sections: card.sectionsCount, items: card.itemsCount })
    : card.templateKind === 'LANDING_PAGE'
      ? t('Fausse page · {blocks, plural, one {# bloc} other {# blocs}} · brouillon', { blocks: card.blocksCount })
      : t('Faux e-mail · {blocks, plural, one {# bloc} other {# blocs}} · brouillon', { blocks: card.blocksCount });
  return (
    <Link href={card.editPath} className="group flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-left shadow-sm outline-none transition-colors hover:border-violet-300 focus-visible:ring-2 focus-visible:ring-violet-400">
      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300"><Icon size={18} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</span>
        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</span>
      </span>
      <ArrowRight size={16} className="shrink-0 text-slate-300 dark:text-slate-600 transition-colors group-hover:text-violet-500" aria-hidden />
    </Link>
  );
}

const SUGGESTIONS = [
  tx('Comment interpréter mon score de vigilance ?'),
  tx('Résume les résultats de ma dernière campagne'),
  tx('Que dois-je prioriser en ce moment ?'),
  tx('Comment lancer ma première campagne ?'),
];

function Avatar({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-violet-100 to-indigo-100 ${size === 'sm' ? 'h-7 w-7' : 'h-10 w-10'}`}>
      <Image src="/brand/mascot/mascot-assistant-avatar.png" alt="" width={512} height={512} unoptimized className="h-full w-full object-cover" />
    </span>
  );
}

/**
 * Floating assistant, bottom right of every signed-in page. Streams real replies from
 * POST /api/v1/ai/assistant/message (api/src/ai/ai-assistant.service.ts) — the conversation itself
 * stays in this component's own state and is resent in full each turn, since the API is stateless.
 */
export function AssistantWidget({ firstName }: { firstName?: string }) {
  const t = useT();
  const locale = useLocale();
  const time = useMemo(() => new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }), [locale]);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const idRef = useRef(0);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // The panel only becomes focusable once its visibility transition has started, so focus a beat after opening.
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [open]);
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' }); }, [messages, typing, open]);
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [draft]);

  const close = useCallback(() => { setOpen(false); launcherRef.current?.focus(); }, []);

  const send = useCallback(async (raw: string) => {
    const text = raw.trim();
    if (!text || typing) return;
    const userMessage: Message = { id: ++idRef.current, from: 'user', text, at: new Date() };
    const history = [...messages, userMessage].map((m) => ({ role: m.from, content: m.text }));
    setMessages((m) => [...m, userMessage]);
    setDraft('');
    setTyping(true);

    const assistantId = ++idRef.current;
    let started = false;
    let bubbleText = '';
    const ensureBubble = () => {
      if (started) return;
      started = true;
      setTyping(false);
      setMessages((m) => [...m, { id: assistantId, from: 'assistant', text: '', at: new Date() }]);
    };
    // Tracks the bubble's text outside React state too — state updates are async/batched, so reading
    // `messages` back here could see a stale value from before this turn's own appends landed.
    const appendToBubble = (chunk: string, separator = false) => {
      bubbleText = bubbleText ? `${bubbleText}${separator ? '\n\n' : ''}${chunk}` : chunk;
      const text = bubbleText;
      setMessages((m) => m.map((msg) => (msg.id === assistantId ? { ...msg, text } : msg)));
    };

    try {
      for await (const event of streamAssistantMessage(history)) {
        if (event.type === 'text_delta') {
          ensureBubble();
          appendToBubble(event.text);
        } else if (event.type === 'error') {
          ensureBubble();
          appendToBubble(event.message, bubbleText.length > 0);
        } else if (event.type === 'tool_result') {
          const card = toDraftCard(event.tool, event.data);
          if (card) {
            ensureBubble();
            setMessages((m) => m.map((msg) => (msg.id === assistantId ? { ...msg, cards: [...(msg.cards ?? []), card] } : msg)));
          }
        }
      }
    } catch (cause) {
      ensureBubble();
      appendToBubble(cause instanceof Error ? cause.message : tr('Une erreur est survenue. Réessayez.'), bubbleText.length > 0);
    } finally {
      setTyping(false);
    }
  }, [typing, messages]);

  const reset = () => {
    setMessages([]);
    setTyping(false);
    setDraft('');
    inputRef.current?.focus();
  };

  return (
    <>
      <div
        id="assistant-panel"
        role="dialog"
        aria-label={t('Assistant Humely')}
        aria-hidden={!open}
        inert={!open}
        onKeyDown={(e) => { if (e.key === 'Escape') close(); }}
        className={`fixed bottom-24 right-3 z-50 flex h-[min(620px,calc(100dvh-7.5rem))] w-[calc(100vw-1.5rem)] max-w-[400px] origin-bottom-right flex-col overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl shadow-slate-900/20 transition-[opacity,transform,visibility] duration-200 motion-reduce:transition-none sm:right-6 ${open ? 'visible translate-y-0 scale-100 opacity-100' : 'invisible translate-y-3 scale-95 opacity-0'}`}
      >
        <header className="flex items-center gap-2.5 bg-gradient-to-br from-violet-600 via-violet-600 to-indigo-600 px-4 py-4 text-white sm:gap-3 sm:px-5">
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white dark:bg-slate-900 ring-2 ring-white/40"><Image src="/brand/mascot/mascot-assistant-avatar.png" alt="" width={512} height={512} unoptimized className="h-full w-full object-cover" /></span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold leading-tight">{t('Assistant Humely')}</p>
            <p className="mt-0.5 truncate text-xs text-violet-100">{t('Interprétation de vos résultats')}</p>
          </div>
          <button type="button" onClick={reset} disabled={messages.length === 0 && !draft} title={t('Nouvelle conversation')} aria-label={t('Nouvelle conversation')} className="flex h-9 w-9 items-center justify-center rounded-full text-violet-100 outline-none transition-colors hover:bg-white/15 dark:hover:bg-slate-900 focus-visible:ring-2 focus-visible:ring-white disabled:opacity-40 disabled:hover:bg-transparent"><SquarePen size={17} aria-hidden /></button>
          <button type="button" onClick={close} title={t('Réduire')} aria-label={t('Réduire l’assistant')} className="flex h-9 w-9 items-center justify-center rounded-full text-violet-100 outline-none transition-colors hover:bg-white/15 dark:hover:bg-slate-900 focus-visible:ring-2 focus-visible:ring-white"><ChevronDown size={19} aria-hidden /></button>
        </header>

        <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50/70 dark:bg-slate-800 px-4 py-5" aria-live="polite">
          <div className="flex items-end gap-2.5">
            <Avatar size="sm" />
            <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-sm leading-6 text-slate-700 dark:text-slate-300 shadow-sm">
              {firstName
                ? t('Bonjour {name}, je suis l’assistant Humely. Je peux vous aider à lancer une campagne, comprendre un rapport ou configurer votre organisation.', { name: firstName })
                : t('Bonjour, je suis l’assistant Humely. Je peux vous aider à lancer une campagne, comprendre un rapport ou configurer votre organisation.')}
            </div>
          </div>

          {messages.length === 0 && (
            <div className="pl-[38px]">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{t('Par où commencer ?')}</p>
              <ul className="flex flex-col items-start gap-2">
                {SUGGESTIONS.map((s) => (
                  <li key={s}>
                    <button type="button" onClick={() => send(t(s))} className="rounded-full border border-violet-200 bg-white dark:bg-slate-900 px-3 py-1.5 text-left text-[11px] font-medium text-violet-700 outline-none transition-colors hover:border-violet-300 hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400">{t(s)}</button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className={`flex items-end gap-2.5 ${m.from === 'user' ? 'flex-row-reverse' : ''}`}>
              {m.from === 'assistant' && <Avatar size="sm" />}
              <div className={`flex max-w-[85%] flex-col ${m.from === 'user' ? 'items-end' : 'items-start'}`}>
                {(m.text || !m.cards?.length) && (
                  <div className={`whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm ${m.from === 'user' ? 'rounded-br-md bg-gradient-to-br from-violet-600 to-indigo-600 text-white' : 'rounded-bl-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'}`}>{m.text}</div>
                )}
                {m.cards && m.cards.length > 0 && (
                  <div className="mt-2 flex w-full flex-col gap-2">
                    {m.cards.map((card, i) => <DraftCardView key={i} card={card} />)}
                  </div>
                )}
                <span className="mt-1 px-1 text-[10px] text-slate-400 dark:text-slate-500">{time.format(m.at)}</span>
              </div>
            </div>
          ))}

          {typing && (
            <div className="flex items-end gap-2.5" role="status" aria-label={t('L’assistant écrit')}>
              <Avatar size="sm" />
              <div className="flex gap-1 rounded-2xl rounded-bl-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3.5 shadow-sm" aria-hidden>
                {[0, 150, 300].map((delay) => <span key={delay} className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 motion-reduce:animate-none" style={{ animationDelay: `${delay}ms` }} />)}
              </div>
            </div>
          )}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); send(draft); }} className="border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 pb-3 pt-3">
          <div className="flex items-end gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 py-1.5 pl-4 pr-1.5 transition-colors focus-within:border-violet-400 focus-within:bg-white dark:focus-within:bg-slate-900 focus-within:ring-2 focus-within:ring-violet-100">
            <textarea
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(draft); } }}
              rows={1}
              placeholder={t('Posez votre question…')}
              aria-label={t('Votre message')}
              className="max-h-28 min-h-[32px] flex-1 resize-none bg-transparent py-1.5 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
            <button type="submit" disabled={!draft.trim() || typing} aria-label={t('Envoyer')} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white outline-none transition-colors hover:bg-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:bg-slate-200 dark:disabled:bg-slate-700 disabled:text-slate-400 dark:disabled:text-slate-500"><SendHorizontal size={16} aria-hidden /></button>
          </div>
          <p className="mt-2 text-center text-[10px] text-slate-400 dark:text-slate-500">{t('L’assistant peut se tromper — vérifiez les informations importantes.')}</p>
        </form>
      </div>

      <button
        ref={launcherRef}
        type="button"
        data-tour="assistant"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-controls="assistant-panel"
        aria-label={open ? t('Fermer l’assistant Humely') : t('Ouvrir l’assistant Humely')}
        className="group fixed bottom-5 right-3 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-transparent p-0 text-white outline-none transition-transform hover:scale-[1.04] focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:scale-100 sm:right-6"
      >
        {open ? <ChevronDown size={22} aria-hidden /> : <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white dark:bg-slate-900 ring-2 ring-white/50"><Image src="/brand/mascot/mascot-assistant-avatar.png" alt="" width={512} height={512} unoptimized className="h-full w-full object-cover" /></span>}
      </button>
    </>
  );
}
