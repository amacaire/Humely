"use client";

import { useMutation } from '@tanstack/react-query';
import { Loader2, Monitor, Send, Smartphone } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import type { TemplateBlockDocument } from '../../lib/template-blocks';
import { Modal } from '../ui/Modal';
import { fieldClass } from './controls';
import type { MessagePreview } from './use-message-preview';

type Tab = 'inbox' | 'message' | 'html' | 'text';
const TABS: { id: Tab; label: string }[] = [{ id: 'inbox', label: 'Boîte de réception' }, { id: 'message', label: 'Message' }, { id: 'html', label: 'Code HTML' }, { id: 'text', label: 'Texte brut' }];

/** One line of a mailbox list, the way a recipient meets the message first: sender, subject, then the start of the preheader. */
function InboxRow({ preview, narrow }: { preview: MessagePreview; narrow: boolean }) {
  const sender = preview.sender?.name || preview.sender?.email || 'Expéditeur';
  const initial = sender.trim().charAt(0).toUpperCase() || '?';
  return (
    <div className={`mx-auto overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900 ${narrow ? 'max-w-[22rem]' : 'max-w-2xl'}`}>
      <div className="flex items-start gap-3 px-4 py-3">
        <span aria-hidden className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-100 text-sm font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-200">{initial}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">{sender}</p>
          <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-200">{preview.subject || '(sans objet)'}</p>
          <p className={`text-xs text-slate-500 dark:text-slate-400 ${narrow ? 'line-clamp-2' : 'truncate'}`}>{preview.preheader || 'Aucun texte d’aperçu : le client affichera le début du message.'}</p>
        </div>
      </div>
    </div>
  );
}

/**
 * The preview of the message: what it looks like in a mailbox list, rendered at desktop / mobile / a chosen width, its HTML and its plain
 * text. It is the exact HTML Humely would send, with fictitious data — NOT a simulation of Gmail, Outlook or Apple Mail, which can each
 * display the same HTML differently, and it says so.
 */
export function EmailPreviewDialog({ open, onClose, preview, loading, error }: { open: boolean; onClose: () => void; preview: MessagePreview | null; loading: boolean; error: string | null }) {
  const [tab, setTab] = useState<Tab>('inbox');
  const [width, setWidth] = useState(640);
  const narrow = width <= 480;
  return (
    <Modal open={open} onClose={onClose} title="Aperçu du message" description="Données fictives : aucune personne réelle, aucun envoi." width="xl">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="tablist" aria-label="Type d’aperçu" className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
            {TABS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`h-8 rounded-md px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${tab === t.id ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300' : 'text-slate-500'}`}>{t.label}</button>)}
          </div>
          {(tab === 'inbox' || tab === 'message') && (
            <div className="flex items-center gap-2">
              <div role="radiogroup" aria-label="Largeur d’affichage" className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {([['Ordinateur', 640, Monitor], ['Mobile', 375, Smartphone]] as const).map(([label, w, Icon]) => <button key={label} type="button" role="radio" aria-checked={width === w} aria-label={label} title={`${label} · ${w} px`} onClick={() => setWidth(w)} className={`flex h-8 w-9 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${width === w ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900' : 'text-slate-500'}`}><Icon size={15} aria-hidden /></button>)}
              </div>
              <label className="flex items-center gap-1 text-[11px] text-slate-500"><span className="sr-only">Largeur en pixels</span><input type="number" min={280} max={900} value={width} onChange={(e) => { const n = Number(e.target.value); if (!Number.isNaN(n)) setWidth(Math.min(900, Math.max(280, Math.round(n)))); }} className={`${fieldClass} h-8 w-[4.5rem] text-right tabular-nums`} />px</label>
            </div>
          )}
        </div>

        {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">Aperçu indisponible : {error}</p>}
        {!preview && !error && <p className="flex items-center gap-2 py-10 text-sm text-slate-500"><Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />Préparation de l’aperçu…</p>}

        {preview && (
          <div className={loading ? 'opacity-70 transition-opacity' : ''} aria-busy={loading}>
            {tab === 'inbox' && (
              <div className="space-y-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-950">
                <InboxRow preview={preview} narrow={narrow} />
                <p className="text-center text-[11px] text-slate-500">{preview.sender ? `Expéditeur : ${preview.sender.name ?? ''} <${preview.sender.email ?? ''}>` : 'Aucune messagerie n’est configurée : l’expéditeur sera défini dans Paramètres › Messagerie.'}</p>
              </div>
            )}
            {tab === 'message' && (
              <div className="overflow-auto rounded-xl bg-slate-100 p-3 dark:bg-slate-950">
                <iframe title="Aperçu du message" sandbox="" srcDoc={preview.html} style={{ width, maxWidth: '100%' }} className="mx-auto block h-[28rem] border-0 bg-white shadow-sm" />
              </div>
            )}
            {tab === 'html' && <pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap break-all rounded-xl bg-slate-900 p-4 font-mono text-[11px] leading-5 text-slate-100">{preview.html}</pre>}
            {tab === 'text' && (preview.text.trim() ? <pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 font-mono text-xs leading-5 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">{preview.text}</pre> : <p className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">La version texte est vide : ajoutez du contenu au message.</p>)}
          </div>
        )}

        <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-4 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
          Cet aperçu montre le HTML exact qui serait envoyé. Il ne reproduit pas Gmail, Outlook ou Apple Mail, qui peuvent afficher le même message différemment : seul un envoi de test, ouvert dans votre messagerie, le vérifie.
        </p>
      </div>
    </Modal>
  );
}

/** Sends a real test message to yourself or a member of the organisation: not a campaign, no tracking, clearly marked as a test. */
export function TestSendDialog({ open, onClose, doc, subject, language, hasSender }: { open: boolean; onClose: () => void; doc: TemplateBlockDocument; subject: string; language: string; hasSender: boolean | null }) {
  const { user } = useAuth();
  const toast = useToast();
  const [to, setTo] = useState('');
  const recipient = to || user?.email || '';
  const send = useMutation({
    mutationFn: () => apiFetch<{ to: string }>('/email-templates/send-test', { method: 'POST', body: JSON.stringify({ blocks: doc, subject, language, to: recipient }) }),
    onSuccess: (r) => { toast.success(`Message de test envoyé à ${r.to}.`); onClose(); },
  });
  return (
    <Modal open={open} onClose={onClose} title="Envoyer un e-mail de test" description="Pour voir le message dans une vraie messagerie." width="md"
      footer={<><button type="button" onClick={onClose} className="h-10 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">Fermer</button>
        <button type="button" onClick={() => send.mutate()} disabled={send.isPending || !recipient || !subject.trim() || hasSender === false} className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50">{send.isPending ? <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Send size={15} aria-hidden />}Envoyer le test</button></>}>
      <div className="space-y-4">
        <div>
          <label htmlFor="test-to" className="mb-1 block text-[11px] font-semibold text-slate-500">Destinataire</label>
          <input id="test-to" type="email" data-autofocus value={recipient} onChange={(e) => { send.reset(); setTo(e.target.value); }} className={`${fieldClass} h-10`} />
          <p className="mt-1 text-[11px] text-slate-500">Vous-même ou un membre de votre organisation.</p>
        </div>
        {hasSender === false && <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Aucune messagerie n’est configurée : l’envoi est impossible. <Link href="/settings/smtp" className="underline">Configurer l’envoi</Link></p>}
        {!subject.trim() && <p role="alert" className="text-xs font-medium text-rose-600">Renseignez l’objet du message avant d’envoyer un test.</p>}
        {send.isError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{send.error instanceof Error ? send.error.message : 'Envoi impossible'}</p>}
        <ul className="list-disc space-y-1 pl-4 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
          <li>L’objet commence par « [TEST] » et un bandeau signale le test.</li>
          <li>Les variables sont remplacées par des données fictives ; le lien {'{{link}}'} ne mène nulle part.</li>
          <li>Ce n’est pas une campagne : aucun suivi, aucune statistique, aucun événement.</li>
          <li>Chaque envoi est consigné dans le journal d’audit ; la quantité est limitée.</li>
        </ul>
      </div>
    </Modal>
  );
}
