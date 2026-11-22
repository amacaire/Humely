"use client";

import { TEMPLATE_LANGUAGES } from '../../lib/template-languages';
import { Field, inputClass } from '../campaign-wizard/ui';
import { CATEGORIES } from './creator-model';

export type Identity = { name: string; subject: string; category: string; language: string; /** A page only: the line shown under its name in the library. */ description?: string };

/**
 * What identifies the template, in the order a person thinks of it: how the team will call it, what the readers will see in their inbox, where it is filed, in which language. The same four
 * fields for the three ways of creating — so nothing is learned twice. Errors appear only once the person asked to continue (`showErrors`), never while they are still typing.
 */
export function IdentityFields({ value, onChange, showErrors, autoFocusName = false, kind = 'email', namePlaceholder }: { value: Identity; onChange: (patch: Partial<Identity>) => void; showErrors: boolean; autoFocusName?: boolean; kind?: 'email' | 'page'; /** Overrides the example shown in the empty name field (e.g. the name a starting point will give). */ namePlaceholder?: string }) {
  const nameMissing = showErrors && !value.name.trim();
  const subjectMissing = kind === 'email' && showErrors && !value.subject.trim();
  return (
    <div className="space-y-5">
      <Field label="Nom du modèle" hint="Visible seulement par votre équipe : il sert à retrouver ce modèle dans la liste." error={nameMissing ? 'Donnez un nom à ce modèle pour le retrouver.' : undefined}>
        {({ id, describedBy, invalid }) => <input id={id} aria-describedby={describedBy} aria-invalid={invalid} autoFocus={autoFocusName} value={value.name} onChange={(e) => onChange({ name: e.target.value })} maxLength={255} placeholder={namePlaceholder ?? (kind === 'page' ? 'Ex. Connexion au portail RH' : 'Ex. Alerte de connexion inhabituelle')} className={inputClass} />}
      </Field>
      {kind === 'page' ? (
        <Field label="Description" optional hint="Une ligne visible dans la bibliothèque, pour retrouver cette page.">
          {({ id, describedBy }) => <input id={id} aria-describedby={describedBy} value={value.description ?? ''} onChange={(e) => onChange({ description: e.target.value })} maxLength={500} placeholder="Ex. Fausse page de connexion à l’espace RH, ton sobre" className={inputClass} />}
        </Field>
      ) : (
      <Field label="Objet de l’e-mail" hint="Ce que les collaborateurs verront dans leur boîte de réception." error={subjectMissing ? 'Indiquez l’objet du message : sans lui, l’e-mail ne ressemblerait à rien.' : undefined}>
        {({ id, describedBy, invalid }) => <input id={id} aria-describedby={describedBy} aria-invalid={invalid} value={value.subject} onChange={(e) => onChange({ subject: e.target.value })} maxLength={255} placeholder="Ex. Action requise sur votre compte" className={inputClass} />}
      </Field>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Catégorie">
          {({ id, describedBy }) => <select id={id} aria-describedby={describedBy} value={value.category} onChange={(e) => onChange({ category: e.target.value })} className={inputClass}>{[...new Set([...CATEGORIES, value.category])].map((c) => <option key={c}>{c}</option>)}</select>}
        </Field>
        <Field label={kind === 'page' ? 'Langue de la page' : 'Langue du message'}>
          {({ id, describedBy }) => <select id={id} aria-describedby={describedBy} value={value.language} onChange={(e) => onChange({ language: e.target.value })} className={inputClass}>{TEMPLATE_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</select>}
        </Field>
      </div>
    </div>
  );
}
