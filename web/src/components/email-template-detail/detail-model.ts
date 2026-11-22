// What the e-mail template page decides, as pure functions: which edited fields differ from what is stored, how dates and the content are said in words.
// No React here.

import { variablesOf } from '../email-creator/creator-model';
import { EMAIL_VARIABLES } from '../email-creator/variables';
import type { TemplateBlock, TemplateBlockDocument } from '../../lib/template-blocks';

/** The fields of the page that a person edits. Content (blocks) is never one of them: it belongs to the Studio. */
export type Fields = { name: string; subject: string; category: string; language: string; isActive: boolean; contentType: 'PLAINTEXT' | 'HTML'; body: string };

/** The names of the fields whose edited value differs from the stored one. */
export function changedFields(edited: Fields, stored: Fields): Array<keyof Fields> {
  return (Object.keys(stored) as Array<keyof Fields>).filter((key) => edited[key] !== stored[key]);
}

/** A field is only valid when it is not blank: the page refuses to save a template without a name or a subject (and a code template without content). */
export function fieldProblems(fields: Fields, opts: { code: boolean }): Partial<Record<'name' | 'subject' | 'body', string>> {
  return {
    ...(fields.name.trim() ? {} : { name: 'Donnez un nom à ce modèle pour le retrouver.' }),
    ...(fields.subject.trim() ? {} : { subject: 'Indiquez l’objet du message : sans lui, l’e-mail ne ressemblerait à rien.' }),
    ...(opts.code && !fields.body.trim() ? { body: 'Le contenu est vide : écrivez votre message.' } : {}),
  };
}

const DAY = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const TIME = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
export const formatDay = (iso: string) => DAY.format(new Date(iso));
export const formatDayTime = (iso: string) => `${DAY.format(new Date(iso))} à ${TIME.format(new Date(iso))}`;

/** « à l’instant », « il y a 5 minutes », « hier », then the date once it is no longer recent. */
export function sinceWords(iso: string, now: number): string {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return 'à l’instant';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `il y a ${minutes} minute${minutes > 1 ? 's' : ''}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours} heure${hours > 1 ? 's' : ''}`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'hier';
  if (days < 8) return `il y a ${days} jours`;
  return `le ${formatDay(iso)}`;
}

const countBlocks = (blocks: TemplateBlock[]): number => blocks.reduce((n, b) => n + 1 + (b.type === 'COLUMNS' ? b.props.columns.reduce((m, col) => m + col.length, 0) : 0), 0);

/** The words under the preview: how many blocks a visual e-mail holds, and which variables it uses. */
export function contentSummary(doc: TemplateBlockDocument | null, body: string): { blocks: number | null; variables: string[] } {
  if (doc) return { blocks: countBlocks(doc.blocks), variables: variablesOf(doc, EMAIL_VARIABLES).used.map((v) => v.token) };
  return { blocks: null, variables: variablesOf(body, EMAIL_VARIABLES).used.map((v) => v.token) };
}

/** What the status means for the people who build campaigns. */
export const statusWords = (isActive: boolean) => (isActive ? { label: 'Actif', meaning: 'Proposé quand vous créez une campagne.' } : { label: 'Brouillon', meaning: 'Masqué lors de la création d’une campagne.' });

export const usageWords = (count: number) => (count === 0 ? 'Pas encore utilisé dans une campagne' : count === 1 ? 'Utilisé dans 1 campagne' : `Utilisé dans ${count} campagnes`);
