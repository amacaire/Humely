/**
 * The Course Studio is ONE editor used for two catalogues: an organization's own courses, and Humely's platform catalogue (edited
 * by Humely staff from /admin, published to every organization's library). Everything that differs between them is here — the API
 * root, the URLs, the wording — so the editor itself (Studio, create form, preview) never branches on who is using it.
 */
export type TrainingScopeConfig = {
  key: 'organization' | 'platform';
  /** Root of the trainings API for this catalogue. */
  apiBase: string;
  /** First element of every react-query key of this catalogue (invalidated together). */
  queryRoot: 'trainings' | 'admin-trainings';
  listHref: string;
  listLabel: string;
  editHref: (id: string) => string;
  previewHref: (id: string, start?: number) => string;
  createCopy: { subtitle: string; submitHint: string };
  editDeniedMessage: string;
  publishedToast: string;
  publishDescription: string;
};

export const ORG_SCOPE: TrainingScopeConfig = {
  key: 'organization',
  apiBase: '/trainings',
  queryRoot: 'trainings',
  listHref: '/formations/mes-cours',
  listLabel: 'Retour à mes cours',
  editHref: (id) => `/formations/${id}/edit`,
  previewHref: (id, start = 0) => `/formations/${id}/preview?start=${start}`,
  createCopy: { subtitle: 'Commencez par la carte du cours : son titre, son classement et sa couverture. Le contenu se construit ensuite dans le studio.', submitHint: 'Le cours est créé en brouillon : personne ne le voit tant que vous ne l’avez pas publié.' },
  editDeniedMessage: 'La modification de formations est réservée aux personnes qui gèrent les formations de l’organisation.',
  publishedToast: 'Formation publiée.',
  publishDescription: 'Cette version deviendra disponible dès qu’elle sera assignée. La version actuelle reste consultable dans l’historique.',
};

export const PLATFORM_SCOPE: TrainingScopeConfig = {
  key: 'platform',
  apiBase: '/admin/trainings',
  queryRoot: 'admin-trainings',
  listHref: '/admin/formations',
  listLabel: 'Retour aux formations Humely',
  editHref: (id) => `/admin/formations/${id}/edit`,
  previewHref: (id, start = 0) => `/admin/formations/${id}/preview?start=${start}`,
  createCopy: { subtitle: 'Créez une formation pour la bibliothèque Humely : une fois publiée, elle est visible par tous les clients.', submitHint: 'La formation est créée en brouillon, invisible des clients. Elle apparaît dans leur bibliothèque dès que vous la publiez.' },
  editDeniedMessage: 'La modification des formations Humely est réservée à l’équipe Humely.',
  publishedToast: 'Formation publiée : elle est maintenant dans la bibliothèque de tous les clients.',
  publishDescription: 'Une fois publiée, cette formation apparaît dans la « Bibliothèque de cours » de TOUS les clients Humely, qui pourront l’assigner à leurs collaborateurs. Les modifications suivantes n’affectent la version publiée qu’à la prochaine publication.',
};
