"use client";

import { AlertTriangle, Link2, Paperclip, Plus, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import {
  INBOX_ATTACHMENT_KINDS, INBOX_ATTACHMENT_KIND_LABEL, MAX_INBOX_ATTACHMENTS, MAX_INBOX_EMAILS, MAX_INBOX_LINKS,
  createInboxAttachment, createInboxEmail, createInboxLink,
  type InboxAttachment, type InboxAttachmentKind, type InboxEmail, type InboxInvestigationItem, type InboxLink,
} from '../../lib/course-content';
import { fieldClass, hintClass, labelClass } from './field-styles';

/** Mirrors EmailHotspotEditor's TogglePill: a binary property flipped by clicking, never a checkbox. */
function TogglePill({ active, onClick, icon: Icon, activeLabel, inactiveLabel, activeClass }: { active: boolean; onClick: () => void; icon: React.ElementType; activeLabel: string; inactiveLabel: string; activeClass: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`inline-flex min-h-7 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${active ? activeClass : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'}`}>
      <Icon size={12} aria-hidden />{active ? activeLabel : inactiveLabel}
    </button>
  );
}

function AttachmentRow({ attachment, onChange, onRemove }: { attachment: InboxAttachment; onChange: (patch: Partial<InboxAttachment>) => void; onRemove: () => void }) {
  return (
    <li className="flex items-start gap-2 rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
      <Paperclip size={14} className="mt-2 shrink-0 text-slate-300 dark:text-slate-600" aria-hidden />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-center gap-2">
          <input value={attachment.name} onChange={(e) => onChange({ name: e.target.value })} maxLength={200} placeholder="Nom du fichier, ex. RIB_Fournisseur.pdf" className={`${fieldClass} flex-1 text-[13px]`} />
          <select value={attachment.kind} onChange={(e) => onChange({ kind: e.target.value as InboxAttachmentKind })} className={`${fieldClass} w-auto shrink-0 text-[13px]`}>
            {INBOX_ATTACHMENT_KINDS.map((k) => <option key={k} value={k}>{INBOX_ATTACHMENT_KIND_LABEL[k]}</option>)}
          </select>
        </div>
        <textarea value={attachment.preview} onChange={(e) => onChange({ preview: e.target.value })} maxLength={2000} rows={2} placeholder="Contenu simulé de la pièce jointe (il n’y a pas de vrai fichier) — ce que l’apprenant doit lire en l’ouvrant." className={`${fieldClass} w-full text-[13px]`} />
      </div>
      <button type="button" onClick={onRemove} aria-label="Supprimer cette pièce jointe" className="shrink-0 rounded-lg p-1.5 text-slate-300 dark:text-slate-600 hover:text-rose-600"><Trash2 size={14} /></button>
    </li>
  );
}

function LinkRow({ link, onChange, onRemove }: { link: InboxLink; onChange: (patch: Partial<InboxLink>) => void; onRemove: () => void }) {
  return (
    <li className="flex items-start gap-2 rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
      <Link2 size={14} className="mt-2 shrink-0 text-slate-300 dark:text-slate-600" aria-hidden />
      <div className="min-w-0 flex-1 space-y-2">
        <input value={link.text} onChange={(e) => onChange({ text: e.target.value })} maxLength={200} placeholder="Texte du lien, ex. Voir les détails de l’opération" className={`${fieldClass} w-full text-[13px]`} />
        <input value={link.displayUrl} onChange={(e) => onChange({ displayUrl: e.target.value })} maxLength={2000} placeholder="Adresse révélée à l’inspection, ex. secure-transfer-entreprise-groupe.fr/op4521" className={`${fieldClass} w-full font-mono text-[12.5px]`} />
        <TogglePill active={link.suspicious} onClick={() => onChange({ suspicious: !link.suspicious })} icon={link.suspicious ? ShieldAlert : ShieldCheck} activeLabel="Lien suspect" inactiveLabel="Lien anodin" activeClass="bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300" />
      </div>
      <button type="button" onClick={onRemove} aria-label="Supprimer ce lien" className="shrink-0 rounded-lg p-1.5 text-slate-300 dark:text-slate-600 hover:text-rose-600"><Trash2 size={14} /></button>
    </li>
  );
}

function EmailCard({ email, number, onChange, onRemove, onMakeFraudulent, canRemove }: {
  email: InboxEmail; number: number; onChange: (patch: Partial<InboxEmail>) => void; onRemove: () => void; onMakeFraudulent: () => void; canRemove: boolean;
}) {
  const addAttachment = () => email.attachments.length < MAX_INBOX_ATTACHMENTS && onChange({ attachments: [...email.attachments, createInboxAttachment()] });
  const updateAttachment = (id: string, patch: Partial<InboxAttachment>) => onChange({ attachments: email.attachments.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  const removeAttachment = (id: string) => onChange({ attachments: email.attachments.filter((a) => a.id !== id) });
  const addLink = () => email.links.length < MAX_INBOX_LINKS && onChange({ links: [...email.links, createInboxLink()] });
  const updateLink = (id: string, patch: Partial<InboxLink>) => onChange({ links: email.links.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  const removeLink = (id: string) => onChange({ links: email.links.filter((l) => l.id !== id) });

  return (
    <li className={`rounded-xl border p-4 space-y-3 ${email.isFraudulent ? 'border-rose-200 dark:border-rose-900/50 bg-rose-50/30 dark:bg-rose-500/5' : 'border-slate-200 dark:border-slate-800'}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 dark:bg-slate-700 text-[11px] font-bold text-white">{number}</span>
        <div className="flex flex-1 flex-wrap items-center justify-end gap-1.5">
          <TogglePill active={email.isFraudulent} onClick={onMakeFraudulent} icon={email.isFraudulent ? ShieldAlert : ShieldCheck} activeLabel="Email frauduleux" inactiveLabel="Email légitime" activeClass="bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300" />
          <button type="button" onClick={onRemove} disabled={!canRemove} aria-label="Supprimer cet email" className="rounded-lg p-1.5 text-slate-300 dark:text-slate-600 hover:text-rose-600 disabled:opacity-0"><Trash2 size={15} /></button>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <input value={email.fromName} onChange={(e) => onChange({ fromName: e.target.value })} maxLength={200} placeholder="Nom de l’expéditeur" className={`${fieldClass} text-[13px]`} />
        <input value={email.fromEmail} onChange={(e) => onChange({ fromEmail: e.target.value })} maxLength={200} placeholder="Adresse, ex. a.petit@entreprise-groupe.fr" className={`${fieldClass} font-mono text-[12.5px]`} />
        <input value={email.subject} onChange={(e) => onChange({ subject: e.target.value })} maxLength={200} placeholder="Objet" className={`${fieldClass} text-[13px] sm:col-span-2`} />
        <input value={email.preview} onChange={(e) => onChange({ preview: e.target.value })} maxLength={300} placeholder="Aperçu affiché dans la liste des messages" className={`${fieldClass} text-[13px] sm:col-span-2`} />
        <input value={email.date} onChange={(e) => onChange({ date: e.target.value })} maxLength={60} placeholder="Date affichée, ex. Aujourd’hui, 14:52" className={`${fieldClass} text-[13px]`} />
      </div>

      <textarea value={email.body} onChange={(e) => onChange({ body: e.target.value })} maxLength={4000} rows={5} placeholder="Corps du message, en texte simple (un paragraphe par ligne vide)." className={`${fieldClass} w-full text-[13px]`} />

      <div>
        <div className="flex items-center justify-between">
          <span className={labelClass}>Pièces jointes</span>
          {email.attachments.length < MAX_INBOX_ATTACHMENTS && <button type="button" onClick={addAttachment} className="inline-flex min-h-6 items-center gap-1 rounded-lg bg-violet-50 dark:bg-violet-500/15 px-2 text-[10.5px] font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/25"><Plus size={11} aria-hidden />Ajouter</button>}
        </div>
        {email.attachments.length > 0 && <ul className="mt-2 space-y-2">{email.attachments.map((a) => <AttachmentRow key={a.id} attachment={a} onChange={(patch) => updateAttachment(a.id, patch)} onRemove={() => removeAttachment(a.id)} />)}</ul>}
      </div>

      <div>
        <div className="flex items-center justify-between">
          <span className={labelClass}>Liens à inspecter</span>
          {email.links.length < MAX_INBOX_LINKS && <button type="button" onClick={addLink} className="inline-flex min-h-6 items-center gap-1 rounded-lg bg-violet-50 dark:bg-violet-500/15 px-2 text-[10.5px] font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/25"><Plus size={11} aria-hidden />Ajouter</button>}
        </div>
        {email.links.length > 0 && <ul className="mt-2 space-y-2">{email.links.map((l) => <LinkRow key={l.id} link={l} onChange={(patch) => updateLink(l.id, patch)} onRemove={() => removeLink(l.id)} />)}</ul>}
      </div>

      <div>
        <label className={labelClass}>Explication {email.isFraudulent ? '— pourquoi c’est le piège' : '— pourquoi c’est légitime'}</label>
        <textarea value={email.explanation} onChange={(e) => onChange({ explanation: e.target.value })} maxLength={2000} rows={2} placeholder={email.isFraudulent ? 'Les indices qui le trahissent…' : 'Ce qui permet de vérifier qu’il est authentique…'} className={`${fieldClass} mt-1.5 w-full text-[13px]`} />
      </div>
    </li>
  );
}

/**
 * A free-exploration inbox: several emails, exactly one fraudulent (enforced at publish, see validateForPublish) — the
 * learner reads freely and flags the one they believe is the trap (InboxInvestigationView in the player). "Email
 * frauduleux" is single-select by construction: turning it on for one email turns it off on every other.
 */
export function InboxInvestigationEditor({ item, onChange }: { item: InboxInvestigationItem; onChange: (item: InboxInvestigationItem) => void }) {
  const updateEmail = (id: string, patch: Partial<InboxEmail>) => onChange({ ...item, emails: item.emails.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  const makeFraudulent = (id: string) => onChange({ ...item, emails: item.emails.map((e) => ({ ...e, isFraudulent: e.id === id })) });
  const removeEmail = (id: string) => item.emails.length > 2 && onChange({ ...item, emails: item.emails.filter((e) => e.id !== id) });
  const addEmail = () => item.emails.length < MAX_INBOX_EMAILS && onChange({ ...item, emails: [...item.emails, createInboxEmail()] });
  const fraudulentCount = item.emails.filter((e) => e.isFraudulent).length;

  return (
    <div className="space-y-5 p-6 sm:p-8">
      <div>
        <label htmlFor="inbox-title" className={labelClass}>Titre</label>
        <input id="inbox-title" value={item.title} onChange={(e) => onChange({ ...item, title: e.target.value })} maxLength={200} placeholder="Ex. Votre messagerie : une fraude se cache parmi ces 5 emails" className={`mt-1.5 ${fieldClass} text-base font-semibold`} />
      </div>

      <div>
        <label htmlFor="inbox-instruction" className={labelClass}>Consigne</label>
        <input id="inbox-instruction" value={item.instruction} onChange={(e) => onChange({ ...item, instruction: e.target.value })} maxLength={2000} placeholder="Ex. Explorez librement votre boîte de réception, puis signalez le message frauduleux." className={`mt-1.5 ${fieldClass}`} />
      </div>

      <div>
        <div className="flex items-center justify-between">
          <span className={labelClass}>Les emails {fraudulentCount === 1 && <span className="font-normal text-slate-400 dark:text-slate-500">— 1 marqué frauduleux</span>}</span>
          {item.emails.length < MAX_INBOX_EMAILS && <button type="button" onClick={addEmail} className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-lg bg-violet-50 dark:bg-violet-500/15 px-2.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/25"><Plus size={12} aria-hidden />Ajouter un email</button>}
        </div>
        <p className={hintClass}>Au moins deux emails, exactement un marqué frauduleux. Variez les situations (RH, un collègue, une notification automatique, une communication administrative…) pour que le vrai piège reste discret parmi des messages crédibles.</p>

        {fraudulentCount !== 1 && (
          <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold leading-4 text-amber-600 dark:text-amber-400"><AlertTriangle size={12} className="shrink-0" aria-hidden />{fraudulentCount === 0 ? 'Aucun email n’est marqué frauduleux.' : 'Plusieurs emails sont marqués frauduleux.'} Exactement un est requis pour publier.</p>
        )}

        <ul className="mt-3 space-y-3">
          {item.emails.map((email, i) => (
            <EmailCard key={email.id} email={email} number={i + 1} onChange={(patch) => updateEmail(email.id, patch)} onRemove={() => removeEmail(email.id)} onMakeFraudulent={() => makeFraudulent(email.id)} canRemove={item.emails.length > 2} />
          ))}
        </ul>
      </div>

      <div>
        <label htmlFor="inbox-debrief" className={labelClass}>Rappel final (affiché après la décision, quel que soit l’email choisi)</label>
        <textarea id="inbox-debrief" value={item.debriefReflex} onChange={(e) => onChange({ ...item, debriefReflex: e.target.value })} maxLength={2000} rows={2} placeholder="Ex. Face à un virement inhabituel : on vérifie toujours par un canal déjà connu avant d’agir." className={`mt-1.5 ${fieldClass} w-full`} />
      </div>
    </div>
  );
}
