import fs from 'node:fs';
import path from 'node:path';

/**
 * Single registry of the product visuals used on the marketing site (see BRIEF_VISUELS.md at the repository root).
 *
 * To replace or add a visual: drop the file in `web/public/marketing/` under the exact `file` name below and rebuild
 * (or restart the dev server). A slot whose file is absent is simply not rendered: no empty frame, no placeholder UI.
 * The intrinsic size is read from the file itself, so a replacement never needs a code change, whatever its dimensions.
 *
 * Every visual must be a real capture of the application taken from a demonstration organization; the caption says so.
 */
type AssetDef = { file: string; alt: string; caption: string };

const DEMO = 'Organisation de démonstration, données fictives.';
const PARTNER_DEMO = 'Cabinet et organisations de démonstration, logo et données fictifs.';

export const MARKETING_ASSETS = {
  'hero-indices': {
    file: 'hero-indices.jpg',
    alt: 'L’enquête guidée de Humely après un clic : à gauche, l’indice « Le domaine des notifications » expliqué en quatre parties (où dans le message, pourquoi c’est suspect, le risque, ce qu’il fallait faire) ; à droite, le message reçu avec le domaine de l’expéditeur surligné.',
    caption: `Capture de l’application : l’enquête guidée affichée après un clic sur une simulation (aperçu administrateur). ${DEMO}`,
  },
  'post-simulation': {
    file: 'post-simulation.jpg',
    alt: 'La page « C’était une simulation de phishing » : le message reçu, puis la liste des signaux à vérifier.',
    caption: `Capture de l’application : la page affichée juste après le clic. ${DEMO}`,
  },
  'campaign-library': {
    file: 'campaign-library.jpg',
    alt: 'Extrait de la bibliothèque de modèles de campagnes : trois simulations avec leur aperçu, leur difficulté, leur durée et leur nombre d’indices à repérer.',
    caption: 'Capture de l’application : extrait de la bibliothèque de modèles de campagnes (3 modèles sur 20).',
  },
  'program-automation': {
    file: 'program-automation.jpg',
    alt: 'Le détail d’un programme automatique : sa cadence, son audience et ses étapes.',
    caption: `Capture de l’application : un programme automatique. ${DEMO}`,
  },
  'risk-overview': {
    file: 'risk-overview.jpg',
    alt: 'La vue d’ensemble du risque humain : maturité cyber humaine de 65 sur 100, bande « À pratiquer », personnes mesurées, fiabilité de la mesure, comportement à renforcer en priorité et courbe d’évolution sur 90 jours.',
    caption: `Capture de l’application : la vue d’ensemble du risque humain. ${DEMO}`,
  },
  'employee-space-mobile': {
    file: 'employee-space-mobile.png',
    alt: 'L’espace d’un collaborateur sur téléphone : une seule prochaine étape et sa progression.',
    caption: `Capture de l’application : l’espace d’un collaborateur, sans compte. ${DEMO}`,
  },
  'partner-portfolio': {
    file: 'partner-portfolio.jpg',
    alt: 'Le portefeuille d’un cabinet : la liste de ses clients et leur état.',
    caption: `Capture de l’application : le portefeuille d’un cabinet. ${DEMO}`,
  },
  'report-pdf': {
    file: 'report-pdf.jpg',
    alt: 'La première page d’un rapport de campagne exporté en PDF.',
    caption: `Un rapport exporté en PDF. ${DEMO}`,
  },
  'course-player': {
    file: 'course-player.jpg',
    alt: 'Une étape interactive d’une formation Humely.',
    caption: `Capture de l’application : une étape de formation (aperçu administrateur). ${DEMO}`,
  },
  'sentinel-findings': {
    file: 'sentinel-findings.jpg',
    alt: 'La liste des constats Sentinel d’un tenant de démonstration.',
    caption: `Capture de l’application : les constats Sentinel. ${DEMO}`,
  },
  'simulation-report': {
    file: 'simulation-report.jpg',
    alt: 'Les résultats de simulation : les points de vigilance à traiter, le score de sensibilisation et son évolution, puis les taux de clic, de saisie d’identifiants et de signalement comparés à leur repère.',
    caption: `Capture de l’application : les résultats de simulation. ${DEMO}`,
  },
  'dashboard-overview': {
    file: 'dashboard-overview.png',
    alt: 'Le tableau de bord de Humely : score de vigilance, actions à mener, groupes les plus exposés, couverture, formations et niveau de risque humain.',
    caption: `Capture de l’application : le tableau de bord. ${DEMO}`,
  },
  'sim-wizard': {
    file: 'sim-wizard.jpg',
    alt: 'L’assistant « Nouvelle campagne » de Humely : quatre étapes (simulation, destinataires, envoi, vérification), et le choix entre un scénario Humely et vos propres modèles.',
    caption: 'Capture de l’application : la création d’une campagne.',
  },
  'sim-picker': {
    file: 'sim-picker.jpg',
    alt: 'Le choix du scénario dans une nouvelle campagne : 21 modèles avec leur e-mail en miniature, leur catégorie, leur difficulté et les boutons Aperçu, Dupliquer et Choisir.',
    caption: 'Capture de l’application : le choix d’un scénario prêt à l’emploi.',
  },
  'sim-studio': {
    file: 'sim-studio.jpg',
    alt: 'L’éditeur visuel d’e-mail de Humely : à gauche les blocs (titre, paragraphe, image, bouton, encadré d’information…), au centre l’e-mail en cours d’édition, en haut les vues ordinateur et mobile, l’assistant et le contrôle qualité.',
    caption: `Capture de l’application : l’éditeur visuel d’e-mail. ${DEMO}`,
  },
  'sim-automation': {
    file: 'sim-automation.jpg',
    alt: 'L’assistant « Nouvelle automatisation » : quatre étapes (rythme, audience, fonctionnement, vérification) et le choix de la fréquence, de chaque semaine à chaque trimestre.',
    caption: 'Capture de l’application : la création d’une automatisation (offre Pro).',
  },
  'sim-report': {
    file: 'sim-report.jpg',
    alt: 'La synthèse du rapport d’une campagne : le point de vigilance à traiter, ce qui fonctionne, ce qu’il faut faire en premier et le score de sensibilisation, avec les exports CSV et PDF.',
    caption: `Capture de l’application : le rapport d’une campagne. ${DEMO}`,
  },
  'sim-behaviours': {
    file: 'sim-behaviours.jpg',
    alt: 'Ce que chacun a fait pendant une campagne : ont signalé avant tout clic, aucune action constatée, ont cliqué sans saisir d’identifiants, ont saisi des identifiants.',
    caption: `Capture de l’application : les comportements observés pendant une campagne. ${DEMO}`,
  },
  'hero-dashboard': {
    file: 'hero-dashboard.jpg',
    alt: 'Le tableau de bord de Humely sur 90 jours : score de vigilance de 60 sur 100 et ce qui l’explique (saisies de mot de passe, clics, signalements), les actions à mener et les équipes où agir en priorité.',
    caption: `Capture de l’application : le tableau de bord. ${DEMO}`,
  },
  'course-detail': {
    file: 'course-detail.jpg',
    alt: 'La fiche d’un cours de la bibliothèque : illustration, thème, durée de 8 minutes, niveau débutant, description et actions « Assigner à des employés », « Voir les résultats » et « Commencer le cours ».',
    caption: `Capture de l’application : la fiche d’un cours de la bibliothèque. ${DEMO}`,
  },
  /* Humely Sensibilisation page. Learner captures are previews of a Humely course (no organisation data); admin
     captures come from a throwaway demonstration organisation (« Atelier Démo », fictitious people at @example.com). */
  'sen-portal': {
    file: 'sen-portal.jpg',
    alt: 'L’espace personnel d’une collaboratrice, Camille : trois formations terminées sur quatre, la prochaine à faire (« Comment déjouer la fraude au président et le faux RIB ? », à terminer avant le 18 décembre), ses formations terminées avec leur certificat, son niveau « Vigilant » et ses réflexes.',
    caption: `Capture de l’application : l’espace personnel d’un collaborateur, ouvert par un lien, sans mot de passe. ${DEMO}`,
  },
  'sen-portal-m': {
    file: 'sen-portal-m.jpg',
    alt: 'Le même espace personnel sur téléphone : « Bonjour Camille », la progression et la formation à faire maintenant, avec le bouton « Commencer la formation ».',
    caption: `Capture de l’application : l’espace d’un collaborateur sur téléphone. ${DEMO}`,
  },
  'sen-slide': {
    file: 'sen-slide.jpg',
    alt: 'Une page de texte d’une formation Humely : « Deux fraudes, un même objectif : détourner un paiement », avec la progression par parties en haut et les boutons Précédent et Suivant en bas.',
    caption: 'Capture de l’application : un texte d’une formation Humely, côté collaborateur (aperçu).',
  },
  'sen-quiz': {
    file: 'sen-quiz.jpg',
    alt: 'Une question d’une formation Humely : la bonne réponse choisie est marquée « Bonne réponse », et son explication s’affiche dessous.',
    caption: 'Capture de l’application : une question et son explication, côté collaborateur (aperçu).',
  },
  'sen-hotspot': {
    file: 'sen-hotspot.jpg',
    alt: 'L’exercice « Examinez de près le message de 17 h 12 » : un faux e-mail du président dans une messagerie fictive ; le passage demandant un virement est surligné avec l’explication « Indice trouvé : nouveau bénéficiaire, hors circuit ».',
    caption: 'Capture de l’application : un e-mail à analyser, exercice d’une formation Humely (aperçu).',
  },
  'sen-scenario': {
    file: 'sen-scenario.jpg',
    alt: 'Une mise en situation « 17 h 40 : la pression monte » : un message du faux président, la question « Que faites-vous ? » et trois choix ; le choix « J’appelle le président au numéro de l’annuaire interne » est validé avec l’explication « Bon réflexe ».',
    caption: 'Capture de l’application : un scénario à choix, exercice d’une formation Humely (aperçu).',
  },
  'sen-inbox': {
    file: 'sen-inbox.jpg',
    alt: 'L’enquête dans une boîte de réception fictive : cinq messages, dont un e-mail d’un fournisseur annonçant de nouvelles coordonnées bancaires, ouvert à droite ; le bouton Signaler s’active une fois les cinq messages ouverts.',
    caption: 'Capture de l’application : une enquête dans une boîte mail, exercice d’une formation Humely (aperçu).',
  },
  'sen-library': {
    file: 'sen-library.jpg',
    alt: 'La bibliothèque de formations Humely : recherche, filtre par catégorie, tri, et les cartes des formations avec leur illustration, leur thème, leur durée, leur niveau et le bouton Assigner.',
    caption: `Capture de l’application : la bibliothèque des formations Humely. ${DEMO}`,
  },
  'sen-studio': {
    file: 'sen-studio.jpg',
    alt: 'Le studio de création d’une formation : la liste des contenus (checklist, scénario à choix, enquête boîte mail, questions) et le menu « Ajouter du contenu » avec Texte, Vidéo, Document, Checklist, Question et Éléments à relier.',
    caption: `Capture de l’application : le studio de création, sur une formation copiée d’un modèle Humely (offre Pro). ${DEMO}`,
  },
  'sen-ai': {
    file: 'sen-ai.jpg',
    alt: 'La fenêtre « Générer avec l’IA » du studio : des contenus ou des questions, le sujet de la formation, le public visé, le niveau et la durée ; rien n’est ajouté ni publié sans accord.',
    caption: 'Capture de l’application : la génération d’un brouillon avec l’IA, dans le studio.',
  },
  'sen-assign': {
    file: 'sen-assign.jpg',
    alt: 'La fenêtre « Assigner une formation » : huit personnes cochées, une échéance « Dans 14 jours » et le bouton « Assigner à 8 personnes et envoyer l’e-mail ».',
    caption: `Capture de l’application : l’assignation d’une formation. ${DEMO}`,
  },
  'sen-program': {
    file: 'sen-program.jpg',
    alt: 'L’assistant « Nouveau programme de formation » : sept étapes (nom, cadence, audience, formations, règles, validation, récap) ; à l’étape Formations, le choix entre une liste composée par vous et une sélection par Humely, puis les formations par thème.',
    caption: `Capture de l’application : la création d’un programme automatique (offre Pro). ${DEMO}`,
  },
  'sen-settings': {
    file: 'sen-settings.jpg',
    alt: 'Les règles de formation de l’organisation : réussite à 70 % minimum, 5 secondes de lecture par diapositive, rappels tous les 7 jours et une formation obligatoire à l’embauche.',
    caption: `Capture de l’application : les règles de formation d’une organisation. ${DEMO}`,
  },
  'sen-report': {
    file: 'sen-report.jpg',
    alt: 'Le rapport de formation : 41 % des assignations terminées (13 sur 32), une note moyenne de 87 % et personne à relancer depuis 14 jours ou plus.',
    caption: `Capture de l’application : le rapport de formation. ${DEMO}`,
  },
  /* Humely Risque humain page: the « Humely Demo » organisation (23 fictitious people, collective threshold set to 3
     there). Individual and settings screens were taken with an authorised account; no real name appears in any crop. */
  'rh-overview': {
    file: 'rh-overview.jpg',
    alt: 'La vue d’ensemble du risque humain : population et période de comparaison (30 jours à 1 an), maturité cyber humaine de 65 sur 100 « À pratiquer », 12 personnes mesurées sur 23, fiabilité de la mesure faible, comportement à renforcer en priorité, et la courbe de maturité sur 90 jours avec les jours de campagne et les interventions mesurées.',
    caption: `Capture de l’application : la vue d’ensemble du risque humain. ${DEMO}`,
  },
  'rh-behaviours': {
    file: 'rh-behaviours.jpg',
    alt: 'Les quatre comportements qui composent la maturité : reconnaître les leurres, protéger ses identifiants, signaler les menaces, se former et progresser, chacun avec sa maîtrise sur 100, le constat chiffré et le nombre de personnes mesurées.',
    caption: `Capture de l’application : les quatre comportements mesurés. ${DEMO}`,
  },
  'rh-trust': {
    file: 'rh-trust.jpg',
    alt: 'Le bloc « Peut-on s’y fier ? » : la fiabilité de la mesure, ce qui l’explique, comment la renforcer, la couverture par comportement et les limites de la méthode.',
    caption: `Capture de l’application : la fiabilité et les limites de la mesure. ${DEMO}`,
  },
  'rh-groups': {
    file: 'rh-groups.jpg',
    alt: 'La comparaison des groupes : trois groupes comparés sur la même échelle de 0 à 100, avec leur évolution, le comportement à travailler, le taux de signalement et la couverture ; trois autres groupes n’ont pas assez de données pour être comparés.',
    caption: `Capture de l’application : la comparaison des groupes. ${DEMO}`,
  },
  'rh-groups-history': {
    file: 'rh-groups-history.jpg',
    alt: 'L’évolution des groupes dans le temps : la courbe d’un groupe en couleur, les autres en gris et l’organisation en pointillés, sur 90 jours.',
    caption: `Capture de l’application : l’évolution d’un groupe dans le temps. ${DEMO}`,
  },
  'rh-actions': {
    file: 'rh-actions.jpg',
    alt: 'Les actions prioritaires : sept actions actives classées par priorité ; la première dépliée montre ce qui a été observé, pourquoi c’est important, l’effet attendu non garanti, comment vérifier et le bouton pour agir.',
    caption: `Capture de l’application : les actions prioritaires. ${DEMO}`,
  },
  'rh-priority': {
    file: 'rh-priority.jpg',
    alt: 'La fenêtre « Comment est calculée la priorité ? » : quatre critères (gravité, part du score en jeu, confiance, portée), la formule en une ligne et les quatre niveaux de priorité.',
    caption: 'Capture de l’application : le calcul de la priorité, expliqué dans le produit.',
  },
  'rh-effects': {
    file: 'rh-effects.jpg',
    alt: 'Ce que les interventions ont produit : évolution moyenne de la maturité de +14 points pour les personnes ayant terminé une formation, 7 personnes sur 8 ayant progressé, 8 cas mesurés sur 365 jours, avec la mention qu’il s’agit d’une évolution observée et non d’une preuve.',
    caption: `Capture de l’application : les effets observés après les formations. ${DEMO}`,
  },
  'rh-person': {
    file: 'rh-person.jpg',
    alt: 'La fiche d’accompagnement d’une collaboratrice fictive, Alice Martin : « Sur la bonne voie », indice de risque de 27 sur 100 en baisse, fiabilité de l’évaluation, puis le bilan comportemental : ce qui fonctionne et ce qui peut être renforcé, avec le réflexe à travailler.',
    caption: `Capture de l’application : la fiche d’accompagnement d’une personne, réservée aux personnes habilitées. ${DEMO}`,
  },
  'rh-plan': {
    file: 'rh-plan.jpg',
    alt: 'Le plan d’accompagnement d’une personne : prévoir une nouvelle simulation ou l’inclure dans un programme de formation, des idées pour accompagner, et « Préparer l’échange » en trois temps.',
    caption: `Capture de l’application : le plan d’accompagnement d’une personne. ${DEMO}`,
  },
  'rh-denied': {
    file: 'rh-denied.jpg',
    alt: 'Le message « Accès réservé » affiché à un utilisateur sans droit d’accès aux évaluations individuelles.',
    caption: 'Capture de l’application : une fiche individuelle ouverte sans la permission nécessaire.',
  },
  'rh-threshold': {
    file: 'rh-threshold.jpg',
    alt: 'Le réglage « Taille minimale d’un groupe affiché » : en dessous de ce nombre de personnes mesurées, les chiffres collectifs ne sont pas affichés ; réglable de 3 à 50, 5 recommandé ; il s’applique aux rapports, au risque humain et à la Cyber League.',
    caption: `Capture de l’application : le seuil de confidentialité, réglé à 3 dans l’organisation de démonstration (5 par défaut). ${DEMO}`,
  },
  'rh-audit': {
    file: 'rh-audit.jpg',
    alt: 'Le journal d’audit filtré sur le risque : consultations de scores de risque individuels, export du rapport de risque, consultation de la liste individuelle, chaque ligne avec la date, l’auteur et la cible.',
    caption: `Capture de l’application : le journal d’audit, filtré sur le risque humain. ${DEMO}`,
  },
  'training-report': {
    file: 'training-report.jpg',
    alt: 'La synthèse du rapport de formation : part des assignations terminées, note moyenne et nombre de personnes à relancer.',
    caption: `Capture de l’application : le rapport de formation. ${DEMO}`,
  },
  'risk-actions': {
    file: 'risk-actions.jpg',
    alt: 'Les actions prioritaires du risque humain : le nombre d’actions actives par priorité, puis la première action avec ce qui a été observé, pourquoi c’est important et l’effet attendu.',
    caption: `Capture de l’application : les actions prioritaires. ${DEMO}`,
  },
  'risk-people': {
    file: 'risk-people.jpg',
    alt: 'La liste des personnes à suivre, classées par priorité d’intervention.',
    caption: `Capture de l’application : les personnes à suivre. ${DEMO}`,
  },
  'sentinel-overview': {
    file: 'sentinel-overview.jpg',
    alt: 'La vue d’ensemble de Sentinel : ce qui a été vérifié, ce qui ne peut pas l’être, et quoi faire en premier.',
    caption: `Capture de l’application : la vue d’ensemble de Sentinel. ${DEMO}`,
  },
  'sentinel-privileged': {
    file: 'sentinel-privileged.jpg',
    alt: 'La liste des comptes privilégiés observés par Sentinel.',
    caption: `Capture de l’application : les comptes privilégiés. ${DEMO}`,
  },
  // ---- Partner page: a disposable demonstration cabinet (« Cabinet Vigie », fictitious logo) and its demonstration clients.
  'pt-clients': {
    file: 'pt-clients-v2.jpg',
    alt: 'La liste « Mes organisations » d’un cabinet : 7 clients, 1 à traiter, 7 en essai, 0 paiement en retard ; la Clinique des Tilleuls est en tête avec « Risque en hausse : +6 pts en 30 j », puis Atelier Lefort (34 sur 100, en baisse) et Brasserie Aubry.',
    caption: `Capture de l’application : la liste des clients d’un cabinet. ${PARTNER_DEMO}`,
  },
  'pt-clients-list': {
    file: 'pt-clients-list-v2.jpg',
    alt: 'Le tableau des clients d’un cabinet trié par priorité : pour chaque organisation, ce qui est à surveiller, l’abonnement, le score de risque et son évolution, l’équipe et un bouton « Ouvrir ».',
    caption: `Capture de l’application : le tableau des clients, trié par priorité. ${PARTNER_DEMO}`,
  },
  'pt-switcher': {
    file: 'pt-switcher.jpg',
    alt: 'Le sélecteur d’organisation ouvert : l’espace du cabinet puis chaque organisation cliente, avec le rôle du compte dans chacune, et les entrées « Créer une organisation » et « Mes organisations ».',
    caption: `Capture de l’application : passer d’une organisation à l’autre. ${PARTNER_DEMO}`,
  },
  'pt-client': {
    file: 'pt-client.jpg',
    alt: 'La fiche d’un client vue depuis le cabinet : « À traiter : risque en hausse de 6 points en 30 jours », niveau de risque modéré (58), 42 collaborateurs, abonnement en essai.',
    caption: `Capture de l’application : la fiche d’un client. ${PARTNER_DEMO}`,
  },
  'pt-report': {
    file: 'pt-report-v2.jpg',
    alt: 'Le rapport consolidé du portefeuille : 5 clients mesurés sur 7, risque médian de 47 sur 100, répartition des niveaux de risque et des tendances sur 30 jours ; les taux de clic et de signalement restent vides faute de campagne.',
    caption: `Capture de l’application : le rapport consolidé du portefeuille. ${PARTNER_DEMO}`,
  },
  'pt-report-clients': {
    file: 'pt-report-clients-v2.jpg',
    alt: 'La suite du rapport consolidé : les clients à accompagner en priorité, puis les chiffres de chaque client mesuré (risque, évolution sur 30 jours) ; les clients sans chiffre exploitable sont regroupés à part.',
    caption: `Capture de l’application : les chiffres de chaque client dans le rapport consolidé. ${PARTNER_DEMO}`,
  },
  'pt-alerts': {
    file: 'pt-alerts.jpg',
    alt: 'Les alertes du cabinet : deux alertes en cours, « Critique » chez Transports Carel (risque 66 sur 100, seuil 60) et « À surveiller » à la Clinique des Tilleuls (risque en hausse de 6 points), avec le résumé quotidien par e-mail.',
    caption: `Capture de l’application : les alertes d’un cabinet sur ses clients. ${PARTNER_DEMO}`,
  },
  'pt-brand': {
    file: 'pt-brand-v2.jpg',
    alt: 'La page « Marque du cabinet » : l’organisation qui porte la marque, le nom d’expéditeur des e-mails, l’application aux nouveaux clients, et l’aperçu « Ce que voient vos clients » avec la liste des endroits où la marque apparaît.',
    caption: `Capture de l’application : la marque du cabinet. ${PARTNER_DEMO}`,
  },
  'pt-portal-before': {
    file: 'pt-portal-before.jpg',
    alt: 'L’espace personnel d’un collaborateur sans la marque du cabinet : l’en-tête affiche le nom de son organisation, « Brasserie Aubry ».',
    caption: `Capture de l’application : l’espace d’un collaborateur, sans la marque du cabinet. ${PARTNER_DEMO}`,
  },
  'pt-portal-after': {
    file: 'pt-portal-after.jpg',
    alt: 'Le même espace personnel avec la marque du cabinet : l’en-tête affiche le logo du cabinet à la place du nom de l’organisation.',
    caption: `Capture de l’application : le même espace, avec la marque du cabinet. ${PARTNER_DEMO}`,
  },
} as const satisfies Record<string, AssetDef>;

export type AssetKey = keyof typeof MARKETING_ASSETS;

export type ResolvedAsset = { src: string; width: number; height: number; alt: string; caption: string };

/** Intrinsic pixel size of a PNG or JPEG, read from its header. Returns null for anything unreadable. */
function readImageSize(file: string): { width: number; height: number } | null {
  try {
    const buf = fs.readFileSync(file);
    if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    if (buf.readUInt16BE(0) === 0xffd8) {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) { i += 1; continue; }
        const marker = buf[i + 1];
        const isSof = (marker >= 0xc0 && marker <= 0xcf) && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
        if (isSof) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        i += 2 + buf.readUInt16BE(i + 2);
      }
    }
  } catch {
    /* unreadable file: treated as absent */
  }
  return null;
}

/** The asset when its file exists and is readable, otherwise null (the caller renders nothing). Server-side only. */
export function getAsset(key: AssetKey): ResolvedAsset | null {
  const def: AssetDef = MARKETING_ASSETS[key];
  const size = readImageSize(path.join(process.cwd(), 'public', 'marketing', def.file));
  if (!size || size.width < 1 || size.height < 1) return null;
  return { src: `/marketing/${def.file}`, width: size.width, height: size.height, alt: def.alt, caption: def.caption };
}
