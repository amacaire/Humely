// The words of a gallery, per kind of template. The two galleries (simulation pages, e-mail templates) work the same way and differ only by what they hold: a page is feminine, a template
// masculine, and an e-mail has a subject where a page has a description. Everything a component says that depends on that comes from here, so the layout code never branches on the kind.

import type { SortKey } from '../TemplateGalleryFilters';

export type GalleryVocab = {
  one: string;
  many: string;
  /** "Mes pages" / "Mes modèles". */
  mine: string;
  searchLabel: string;
  searchPlaceholder: string;
  sorts: Array<[SortKey, string]>;
  /** The miniature: an e-mail is laid out at its real width (and a short plain one again narrower); a page keeps the landscape frame. */
  thumbnail: { designWidth?: number; reflowPlain?: boolean };
  modified: (date: string) => string;
  neverUsed: string;
  usedBy: (n: number) => string;
  favoriteAdded: (name: string) => string;
  favoriteRemoved: (name: string) => string;
  count: (shown: number, total: number) => string;
  showRest: (n: number) => string;
  seeAll: string;
  loadError: string;
  emptyMineTitle: string;
  emptyMineText: string;
  emptyLibraryTitle: string;
  emptyLibraryText: string;
  create: string;
  libraryHint: string;
  noFavoriteText: string;
  noResult: string;
  noResultText: string;
  duplicated: (name: string) => string;
  deleted: string;
  deleteTitle: string;
  deleteConsequences: string[];
  deleteBlocked: (n: number) => string;
  previous: string;
  next: string;
  browse: string;
  previewNote: string;
  previewError: string;
  activeLabel: string;
};

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

export const PAGE_VOCAB: GalleryVocab = {
  one: 'page', many: 'pages', mine: 'Mes pages',
  searchLabel: 'Rechercher une page', searchPlaceholder: 'Une marque, un portail, un thème…',
  sorts: [['newest', 'Plus récentes'], ['modified', 'Modifiées récemment'], ['oldest', 'Plus anciennes'], ['name', 'Nom (A → Z)'], ['popular', 'Plus utilisées']],
  thumbnail: {},
  modified: (d) => `Modifiée le ${d}`, neverUsed: 'Jamais utilisée', usedBy: (n) => `Utilisée par ${plural(n, 'campagne', 'campagnes')}`,
  favoriteAdded: (n) => `« ${n} » ajoutée aux favoris.`, favoriteRemoved: (n) => `« ${n} » retirée des favoris.`,
  count: (shown, total) => `${plural(shown, 'page', 'pages')}${shown < total ? ` sur ${total}` : ''}`,
  showRest: (n) => (n > 1 ? `Afficher les ${n} pages restantes` : 'Afficher la page restante'),
  seeAll: 'Voir toutes les pages', loadError: 'Les pages n’ont pas pu se charger.',
  emptyMineTitle: 'Aucune page pour le moment', emptyMineText: 'Créez votre première page de simulation, ou partez d’une page de la bibliothèque Humely : dupliquez-la, puis adaptez-la.',
  emptyLibraryTitle: 'Aucune page dans la bibliothèque', emptyLibraryText: 'La bibliothèque Humely ne propose aucune page pour l’instant.',
  create: 'Créer une page', libraryHint: 'Dupliquez une page pour l’adapter : la copie rejoint « Mes pages », la page d’origine reste intacte.',
  noFavoriteText: 'Touchez l’étoile d’une page pour la garder ici : vous la retrouverez en un clic, sans refaire votre recherche.',
  noResult: 'Aucune page ne correspond à votre recherche.', noResultText: 'Essayez un autre mot, une autre catégorie ou une autre langue.',
  duplicated: (n) => `Page dupliquée : « ${n} ». Retrouvez-la dans « Mes pages ».`, deleted: 'Page supprimée.', deleteTitle: 'Supprimer cette page ?',
  deleteConsequences: ['Jamais utilisée par une campagne : aucun contenu déjà envoyé n’est concerné.', 'Cette suppression est définitive.'],
  deleteBlocked: (n) => `Utilisée par ${plural(n, 'campagne', 'campagnes')} — désactivez-la au lieu de la supprimer.`,
  previous: 'Page précédente', next: 'Page suivante', browse: 'Parcourir les pages',
  previewNote: 'Page inerte : rien ne peut être saisi ni envoyé depuis cet aperçu.', previewError: 'Cette page n’a pas pu être chargée.', activeLabel: 'Actives',
};

export const EMAIL_VOCAB: GalleryVocab = {
  one: 'modèle', many: 'modèles', mine: 'Mes modèles',
  searchLabel: 'Rechercher un modèle', searchPlaceholder: 'Un expéditeur, un objet, un thème…',
  sorts: [['newest', 'Plus récents'], ['modified', 'Modifiés récemment'], ['oldest', 'Plus anciens'], ['name', 'Nom (A → Z)'], ['popular', 'Plus utilisés']],
  thumbnail: { designWidth: 640, reflowPlain: true },
  modified: (d) => `Modifié le ${d}`, neverUsed: 'Jamais utilisé', usedBy: (n) => `Utilisé par ${plural(n, 'campagne', 'campagnes')}`,
  favoriteAdded: (n) => `« ${n} » ajouté aux favoris.`, favoriteRemoved: (n) => `« ${n} » retiré des favoris.`,
  count: (shown, total) => `${plural(shown, 'modèle', 'modèles')}${shown < total ? ` sur ${total}` : ''}`,
  showRest: (n) => (n > 1 ? `Afficher les ${n} modèles restants` : 'Afficher le modèle restant'),
  seeAll: 'Voir tous les modèles', loadError: 'Les modèles n’ont pas pu se charger.',
  emptyMineTitle: 'Aucun modèle pour le moment', emptyMineText: 'Créez votre premier modèle d’e-mail, ou partez d’un modèle de la bibliothèque Humely : dupliquez-le, puis adaptez-le.',
  emptyLibraryTitle: 'Aucun modèle dans la bibliothèque', emptyLibraryText: 'La bibliothèque Humely ne propose aucun modèle pour l’instant.',
  create: 'Créer un modèle', libraryHint: 'Dupliquez un modèle pour l’adapter : la copie rejoint « Mes modèles », le modèle d’origine reste intact.',
  noFavoriteText: 'Touchez l’étoile d’un modèle pour le garder ici : vous le retrouverez en un clic, sans refaire votre recherche.',
  noResult: 'Aucun modèle ne correspond à votre recherche.', noResultText: 'Essayez un autre mot, une autre catégorie ou une autre langue.',
  duplicated: (n) => `Modèle dupliqué : « ${n} ». Retrouvez-le dans « Mes modèles ».`, deleted: 'Modèle supprimé.', deleteTitle: 'Supprimer ce modèle ?',
  deleteConsequences: ['Jamais utilisé par une campagne : aucun e-mail déjà envoyé n’est concerné.', 'Cette suppression est définitive.'],
  deleteBlocked: (n) => `Utilisé par ${plural(n, 'campagne', 'campagnes')} — désactivez-le au lieu de le supprimer.`,
  previous: 'Modèle précédent', next: 'Modèle suivant', browse: 'Parcourir les modèles',
  previewNote: 'Aperçu inerte : rien n’est envoyé depuis cet aperçu.', previewError: 'Ce modèle n’a pas pu être chargé.', activeLabel: 'Actifs',
};
