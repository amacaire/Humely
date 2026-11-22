// The downloadable model of the employee import. The column names are the ones the API reads (email, first_name, last_name, department, groups):
// having them in a file to fill in is what prevents a misspelled header.

import { tx } from './i18n';

export const IMPORT_COLUMNS = [
  { name: 'email', required: true, example: 'marie.dupont@votre-entreprise.fr', hint: tx('Adresse e-mail professionnelle. Une personne déjà présente n’est pas recréée (seul son département peut être mis à jour).') },
  { name: 'first_name', required: false, example: 'Marie', hint: tx('Prénom. Sans prénom ni nom, la fiche est créée « à compléter » (« — » en attendant).') },
  { name: 'last_name', required: false, example: 'Dupont', hint: tx('Nom de famille.') },
  { name: 'department', required: false, example: 'Finance', hint: tx('Département ou service. Range la personne dans le groupe automatique de ce département.') },
  { name: 'groups', required: false, example: 'Équipe A | Site Lyon', hint: tx('Groupes existants, séparés par « | ». Un groupe inconnu est signalé et ignoré ; les groupes automatiques suivent le département.') },
] as const;

const EXAMPLES = [
  ['marie.dupont@votre-entreprise.fr', 'Marie', 'Dupont', 'Finance', ''],
  ['jean.martin@votre-entreprise.fr', 'Jean', 'Martin', 'Ressources humaines', ''],
];

const quote = (cell: string) => (/[";\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell);

/**
 * The template as text: a byte-order mark (so Excel reads the accents correctly), semicolons (what a French Excel splits on;
 * the import accepts commas as well) and two example lines to replace.
 */
export function buildImportTemplate(): string {
  const lines = [IMPORT_COLUMNS.map((c) => c.name), ...EXAMPLES].map((cells) => cells.map(quote).join(';'));
  return `﻿${lines.join('\r\n')}\r\n`;
}

export const IMPORT_TEMPLATE_FILENAME = 'modele-import-employes.csv';
