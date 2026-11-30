// Pure module: the help centre's articles, VERSIONED with the product — reviewed in the same pull request as the feature they
// describe, and published on every environment by HelpCenterSyncService at boot (an empty database gets them too). Each one
// is keyed by its `slug` (its URL: /help/<slug>); `order` sorts it inside its category. Bodies are HTML (sanitised on sync);
// links to other articles use /help/<slug>, links into the app use its real path. Never describe a label that the interface
// does not show: check the screen before changing a sentence.
import type { HelpCategory } from './categories';

export type HelpArticleSource = { slug: string; category: HelpCategory; order: number; title: string; summary: string; body: string };

export const HELP_ARTICLES: HelpArticleSource[] = [
  // ---------------------------------------------------------------- Prise en main ----------------------------------------------------------------
  {
    slug: 'demarrer-avec-humely',
    category: 'Prise en main',
    order: 1,
    title: 'Démarrer avec Humely : les 4 étapes avant votre première simulation',
    summary: 'Ce qu’il faut configurer, dans quel ordre, pour envoyer une première campagne et en lire les résultats.',
    body: `<p>Une première simulation demande quatre étapes. Comptez une trentaine de minutes, dont l’essentiel pour le serveur d’envoi.</p>
<h2>1. Configurer le serveur d’envoi</h2>
<p>Humely envoie les simulations depuis <strong>votre</strong> serveur e-mail (SMTP) : sans lui, aucune campagne ne peut être créée. <a href="/help/configurer-serveur-envoi">Configurer le serveur d’envoi</a>, puis vérifiez que vos simulations ne seront pas bloquées par votre propre messagerie : <a href="/help/delivrabilite-simulations">autorisation, SPF et DKIM</a>.</p>
<h2>2. Ajouter vos collaborateurs</h2>
<p>Un fichier CSV, Microsoft 365, ou une personne à la fois. <a href="/help/importer-collaborateurs">Importer vos collaborateurs</a>.</p>
<h2>3. Lancer une première campagne</h2>
<p>Un modèle Humely prêt à l’emploi, un groupe test, et c’est parti. <a href="/help/premiere-campagne">Créer et lancer votre première campagne</a>.</p>
<h2>4. Installer le bouton « Signaler »</h2>
<p>Le bon réflexe à mesurer : signaler un message suspect. <a href="/help/bouton-signaler">Installer le bouton « Signaler »</a>.</p>
<blockquote>Le bouton fusée, en haut de l’écran, rouvre à tout moment le « Démarrage rapide » : il vérifie les étapes déjà faites et propose les suivantes.</blockquote>
<h2>Et ensuite ?</h2>
<p>Les résultats d’une campagne deviennent définitifs <strong>à la fin de sa période d’observation</strong> (7 jours après son dernier envoi par défaut, réglable dans Paramètres → Human Risk : le temps que chacun réagisse) : le tableau de bord les compte à partir de là. Pour aller plus loin : <a href="/help/lire-tableau-de-bord">lire le tableau de bord</a>, <a href="/help/assigner-formation">assigner une formation</a>, <a href="/help/automatisations-et-programmes">automatiser les campagnes</a>.</p>`,
  },
  {
    slug: 'configurer-serveur-envoi',
    category: 'Prise en main',
    order: 2,
    title: 'Configurer le serveur d’envoi (SMTP)',
    summary: 'Indispensable avant toute campagne : depuis quel serveur et quelle adresse partent vos simulations, et comment vérifier que ça marche.',
    body: `<p>Les e-mails de simulation partent de <strong>votre</strong> infrastructure d’envoi. Tant qu’aucun serveur n’est configuré, la création d’une campagne est bloquée avec le message « Configurez le serveur SMTP avant de créer la campagne ».</p>
<h2>Prérequis</h2>
<ul><li>La permission de gérer le SMTP (propriétaires et administrateurs par défaut).</li><li>Les paramètres de votre serveur ou de votre service d’envoi : hôte, port, chiffrement, identifiant et mot de passe.</li></ul>
<h2>Étapes</h2>
<ol><li>Ouvrez <a href="/settings/smtp">Configuration → E-mail (SMTP)</a>.</li>
<li>Renseignez <strong>Hôte SMTP</strong>, <strong>Port</strong> et <strong>Chiffrement</strong> (en général : port 587 avec STARTTLS, ou 465 avec TLS).</li>
<li>Saisissez le <strong>Nom d’utilisateur</strong> et le <strong>Mot de passe</strong> du compte d’envoi. Le mot de passe est chiffré et n’est jamais réaffiché : la page indique seulement « (déjà configuré) ».</li>
<li>Choisissez l’<strong>Adresse d’expédition</strong> et le <strong>Nom de l’expéditeur</strong> par défaut.</li>
<li>Cliquez sur <strong>Tester la connexion</strong>, puis sur <strong>Envoyer un e-mail de test</strong> : vous le recevez sur votre propre adresse.</li>
<li>Enregistrez.</li></ol>
<h2>Si le test échoue</h2>
<ul><li><strong>Connexion refusée ou délai dépassé</strong> : vérifiez l’hôte et le port, et que votre serveur accepte les connexions depuis Internet.</li>
<li><strong>Authentification refusée</strong> : identifiant ou mot de passe incorrect, ou compte qui exige un mot de passe d’application.</li>
<li><strong>Le test part mais n’arrive pas</strong> : regardez les courriers indésirables, puis la section suivante.</li></ul>
<h2>Pour que les simulations arrivent en boîte de réception</h2>
<p>Une simulation ressemble, par construction, à un e-mail suspect : votre propre messagerie peut la bloquer, ou son antivirus cliquer sur les liens à la place du destinataire. Avant la première vraie campagne, suivez <a href="/help/delivrabilite-simulations">Faire arriver vos simulations : autorisation, SPF et DKIM</a>.</p>`,
  },
  {
    slug: 'importer-collaborateurs',
    category: 'Prise en main',
    order: 3,
    title: 'Importer vos collaborateurs',
    summary: 'Fichier CSV, Microsoft 365 ou ajout manuel : comment remplir la liste des personnes à sensibiliser, et ce que deviennent les doublons.',
    body: `<p>Les collaborateurs sont les personnes qui reçoivent les simulations et les formations. Ils n’ont <strong>aucun compte</strong> à créer : chacun reçoit ses liens par e-mail.</p>
<h2>Trois façons de les ajouter</h2>
<h3>Un fichier CSV</h3>
<ol><li>Ouvrez <a href="/employees">Employés</a>, puis <strong>Importer un CSV</strong>.</li>
<li>Cliquez sur <strong>Télécharger le modèle</strong> : il contient les bonnes colonnes et deux lignes d’exemple.</li>
<li>Remplissez-le : <code>email</code> est obligatoire ; <code>first_name</code>, <code>last_name</code>, <code>department</code> et <code>groups</code> sont facultatives.</li>
<li>Glissez le fichier dans la zone de dépôt (ou choisissez-le), puis cliquez sur <strong>Analyser le fichier</strong>. Rien n’est enregistré à ce stade.</li>
<li>L’étape <strong>Vérification</strong> dit si le fichier est prêt, ce qui va se passer à la confirmation, et détaille chaque ligne : nouvelle personne, déjà présente, point à vérifier ou erreur, avec ce qu’il faut corriger. Les lignes en erreur ne sont pas importées ; les autres peuvent l’être.</li>
<li>Cliquez sur <strong>Confirmer l’import</strong> : le bilan indique ce qui a réellement été fait.</li></ol>
<p>Une personne déjà présente n’est jamais recréée, remplacée ni supprimée (seuls son département et les groupes du fichier peuvent être mis à jour). La colonne <code>department</code> range automatiquement chaque personne dans le groupe de son département. Dans <code>groups</code>, séparez les groupes existants par <code>|</code> : un groupe inconnu est signalé et ignoré.</p>
<h3>Microsoft 365</h3>
<p>Depuis <a href="/employees">Employés</a>, <strong>Connecter Microsoft 365</strong> (un administrateur Microsoft donne son accord), puis <strong>Importer depuis Microsoft 365</strong> pour choisir qui importer.</p>
<h3>Une personne à la fois</h3>
<p><strong>Ajouter un employé</strong>, depuis la même page.</p>
<h2>Les groupes</h2>
<p>Les groupes (<a href="/employees/groups">Employés → Groupes</a>) servent à cibler une campagne ou une formation, et à lire les résultats par équipe. Un groupe de moins de personnes que le seuil de confidentialité de votre organisation n’affiche jamais de résultat agrégé.</p>`,
  },
  {
    slug: 'premiere-campagne',
    category: 'Prise en main',
    order: 4,
    title: 'Créer et lancer votre première campagne',
    summary: 'Les cinq étapes de l’assistant, le choix entre lancement immédiat, programmé ou brouillon, et quand lire les résultats.',
    body: `<p>Une campagne envoie une simulation de phishing à une audience choisie et mesure qui ouvre, clique, saisit ses identifiants ou signale le message.</p>
<h2>Prérequis</h2>
<ul><li>Un <a href="/help/configurer-serveur-envoi">serveur d’envoi configuré</a> et des <a href="/help/importer-collaborateurs">collaborateurs</a>.</li><li>Les permissions de créer et de lancer des campagnes (propriétaires et administrateurs par défaut).</li></ul>
<h2>L’assistant, étape par étape</h2>
<ol><li><a href="/campaigns?create=1">Campagnes → Nouvelle campagne</a>.</li>
<li><strong>Contenu de la simulation</strong> : le plus rapide est un modèle Humely complet (e-mail et page). Pour une première campagne, préférez un niveau Facile ou Moyen (<a href="/help/niveaux-difficulte">les niveaux de difficulté</a>).</li>
<li><strong>Audience</strong> : des groupes, des personnes, ou les deux. Commencez par un petit groupe test.</li>
<li><strong>Nom et objectif</strong> : par exemple « Réduire les clics » ou « Améliorer le signalement ».</li>
<li><strong>Options</strong> (facultatif) : une formation proposée aux personnes qui cliquent, et le moment de l’envoi.</li>
<li><strong>Récapitulatif</strong> : <strong>Créer la campagne</strong>, ou <strong>Créer un brouillon</strong> à lancer vous-même plus tard.</li></ol>
<p>Une campagne programmée part seule à la date choisie. Un brouillon se lance depuis la liste des campagnes, après une confirmation : <strong>les envois ne peuvent pas être rappelés une fois partis</strong>.</p>
<h2>Lire les résultats</h2>
<p>Chaque campagne a son rapport, ouvert depuis la liste. Les premiers clics arrivent vite, mais les résultats ne deviennent <strong>définitifs qu’à la fin de la période d’observation</strong> (7 jours après le dernier envoi par défaut, réglable dans Paramètres → Human Risk) : avant, le tableau de bord indique « mesure en cours » plutôt qu’un score trompeur.</p>`,
  },
  {
    slug: 'bouton-signaler',
    category: 'Prise en main',
    order: 5,
    title: 'Installer le bouton « Signaler » et traiter les signalements',
    summary: 'Le bouton Outlook ou Gmail qui permet à chacun de signaler un e-mail suspect, et le tri des signalements réels.',
    body: `<p>Signaler un message suspect est le réflexe que Humely cherche à installer. Le bouton « Signaler » ajoute ce geste à la messagerie de vos collaborateurs : un signalement sur une simulation est compté comme une réussite, un signalement sur un vrai e-mail arrive dans votre file de tri.</p>
<h2>Installer le bouton</h2>
<p>Tout se trouve dans <a href="/settings/report-button">Configuration → Bouton « Signaler »</a>, avec les liens à copier. Le lien du manifeste Outlook et le script Gmail contiennent la <strong>clé de votre organisation</strong> : c’est elle qui rattache un signalement de vrai phishing à votre organisation. Un bouton installé sans cette clé ne transmet plus ces signalements (les simulations restent reconnues). Si la clé a circulé hors de l’organisation, créez-en une nouvelle depuis la même page, puis mettez le bouton à jour.</p>
<h3>Outlook (Microsoft 365)</h3>
<p>Depuis le centre d’administration Microsoft 365 → Paramètres → Applications intégrées → Charger une application personnalisée, collez l’URL du manifeste indiquée par Humely. Le bouton apparaît dans le ruban de lecture de tous les employés de votre organisation (Microsoft indique jusqu’à 24 heures de délai de déploiement).</p>
<h3>Gmail (Google Workspace)</h3>
<p>Créez un projet sur script.google.com à partir des fichiers fournis, remplacez l’URL d’API et la clé de l’organisation par celles indiquées sur la page, puis déployez-le comme module complémentaire Gmail pour tout le domaine (ou pour vous seul, pour un premier test).</p>
<h2>Traiter les signalements réels</h2>
<p>Les signalements qui ne correspondent à aucune simulation arrivent dans <a href="/phishing-reports">Simulateur → Signalements</a>, avec le statut <strong>À qualifier</strong>. Qualifiez chacun : <strong>Phishing confirmé</strong>, <strong>Spam / indésirable</strong> ou <strong>Légitime</strong>. Le tableau de bord rappelle ceux qui attendent encore un verdict.</p>
<p>Un phishing confirmé peut rapporter des points Cyber League à la personne qui l’a signalé, dans la limite d’un plafond hebdomadaire.</p>`,
  },
  {
    slug: 'delivrabilite-simulations',
    category: 'Campagnes',
    order: 1,
    title: 'Faire arriver vos simulations : autorisation, SPF et DKIM',
    summary: 'Une simulation ressemble à un vrai phishing : sans réglage côté messagerie, elle peut finir en indésirables ou être « cliquée » par l’antivirus. Quoi configurer, et comment vérifier.',
    body: `<p>Par construction, une simulation ressemble à un e-mail malveillant, et les filtres de votre messagerie font leur travail en la bloquant. Le problème : un message arrivé en indésirables ne se distingue pas d’un message ignoré, ce qui <strong>améliore artificiellement</strong> vos résultats. À l’inverse, un antivirus qui ouvre les liens pour les analyser crée des clics que personne n’a faits.</p>
<h2>Ce que Humely envoie</h2>
<ul><li>Les simulations partent de <strong>votre</strong> serveur SMTP, avec l’<strong>Adresse d’expédition</strong> de <a href="/settings/smtp">Configuration → E-mail (SMTP)</a>. Un scénario change le nom affiché, l’objet et le contenu, jamais l’adresse : Humely n’usurpe aucun domaine.</li>
<li>Chaque simulation porte l’en-tête technique <code>X-PhishAware-Report-Token</code>, qui permet au bouton « Signaler » de la reconnaître.</li>
<li>Les liens pointent vers le domaine de Humely : c’est celui que vous voyez en survolant un lien de l’e-mail de test.</li></ul>
<h2>1. SPF et DKIM de votre adresse d’expédition</h2>
<p>Les messageries vérifient que le serveur qui envoie a le droit d’envoyer pour le domaine de l’adresse d’expédition. Ces réglages se font chez vous (DNS et fournisseur d’envoi), pas dans Humely :</p>
<ul><li><strong>SPF</strong> : l’enregistrement SPF du domaine doit inclure votre serveur SMTP. Votre fournisseur d’envoi indique la valeur à ajouter.</li>
<li><strong>DKIM</strong> : votre serveur doit signer les messages pour ce domaine. Activez la signature chez votre fournisseur, puis publiez sa clé dans votre DNS.</li>
<li><strong>DMARC</strong> : si votre domaine a une politique DMARC stricte, un message dont ni SPF ni DKIM ne correspond au domaine est rejeté.</li></ul>
<p>Pour vérifier, envoyez l’e-mail de test depuis la page SMTP, puis affichez ses en-têtes (« Afficher l’original » dans Gmail, détails du message dans Outlook). La ligne <code>Authentication-Results</code> doit indiquer <code>spf=pass</code> et <code>dkim=pass</code>.</p>
<h2>2. Une exception dans votre messagerie</h2>
<h3>Microsoft 365</h3>
<p>Microsoft Defender a un réglage prévu pour les simulations de phishing d’un outil tiers : la <strong>remise avancée</strong> (Advanced delivery), onglet <strong>Simulation d’hameçonnage</strong>. Déclarez-y le domaine de votre adresse d’expédition, l’adresse IP de votre serveur SMTP et le domaine des liens de simulation. Les messages correspondants sont remis sans filtrage, et leurs liens ne sont ni bloqués ni ouverts par l’analyse. Guide Microsoft : <a href="https://learn.microsoft.com/fr-fr/defender-office-365/advanced-delivery-policy-configure">configurer la remise avancée</a>.</p>
<h3>Google Workspace</h3>
<p>Dans la console d’administration (Gmail → Spam, phishing et logiciels malveillants), ajoutez l’adresse IP de votre serveur SMTP à la liste d’autorisation. Guide Google : <a href="https://support.google.com/a/answer/60751">ajouter des adresses IP aux listes d’autorisation</a>.</p>
<h3>Autres passerelles (Mimecast, Proofpoint, Vade…)</h3>
<p>Autorisez l’adresse IP de votre serveur SMTP et désactivez la réécriture et l’analyse des liens pour ces messages. Une règle peut aussi reconnaître l’en-tête <code>X-PhishAware-Report-Token</code>, mais <strong>toujours combiné à l’adresse IP de votre serveur</strong> : un en-tête seul peut être ajouté par n’importe quel expéditeur.</p>
<h2>3. Tester avant une vraie campagne</h2>
<ol><li>Lancez une campagne sur un petit groupe test (vous et deux collègues), avec des boîtes de votre domaine.</li>
<li>Vérifiez que l’e-mail arrive en boîte de réception, sans bandeau d’avertissement.</li>
<li>Ne touchez à rien pendant quelques minutes, puis ouvrez le rapport de la campagne. Un clic que personne n’a fait signifie qu’un antivirus analyse les liens : revoyez l’étape 2.</li></ol>
<h2>Et la vérification du domaine ?</h2>
<p><a href="/settings/organization/domains">Configuration → Domaines</a> vérifie, par un enregistrement TXT, que votre domaine d’envoi vous appartient : c’est une étape du démarrage rapide. Elle ne remplace ni SPF ni DKIM, et n’améliore pas à elle seule l’arrivée des messages.</p>`,
  },
  // ---------------------------------------------------------------- Campagnes ----------------------------------------------------------------
  {
    slug: 'niveaux-difficulte',
    category: 'Campagnes',
    order: 2,
    title: 'Comprendre les niveaux de difficulté d’un scénario',
    summary: 'Du plus simple au plus réaliste : comment Humely calibre une simulation, et comment choisir le bon niveau pour votre équipe.',
    body: `<p>Chaque scénario de la bibliothèque Humely porte un niveau de difficulté : <strong>Facile</strong>, <strong>Moyen</strong>, <strong>Difficile</strong> ou <strong>Expert</strong>. Ce niveau reflète à quel point les signaux d’alerte (expéditeur, lien, urgence…) sont subtils à repérer — pas la gravité du sujet traité.</p>
<h2>Les quatre niveaux</h2>
<ul><li><strong>Facile</strong> — des signaux évidents, pour une première campagne ou pour reprendre en douceur après une difficulté.</li>
<li><strong>Moyen</strong> — un scénario plausible, avec un ou deux indices à repérer activement.</li>
<li><strong>Difficile</strong> — un contexte professionnel réaliste, où les signaux demandent une vraie vigilance.</li>
<li><strong>Expert</strong> — les techniques les plus abouties, proches de ce que rencontrent des collaborateurs expérimentés.</li></ul>
<h2>Qui choisit le niveau ?</h2>
<p>Pour une campagne créée à la main, c’est vous. Une <a href="/automatisation">automatisation</a> commence au niveau Facile, puis ajuste le niveau après chaque campagne, à partir de ses résultats — seulement si elle a touché au moins 5 personnes : un taux de clic de 40 % ou plus fait redescendre d’un niveau, une amélioration régulière sur 3 campagnes fait monter d’un niveau ; sinon, le niveau est maintenu. Le détail : <a href="/help/automatisations-et-programmes">automatiser les campagnes et les formations</a>.</p>
<blockquote>Débutez toujours une nouvelle population (nouveaux arrivants, nouvelle filiale) par un scénario Facile ou Moyen : l’objectif est d’installer un réflexe, pas de sanctionner une inattention.</blockquote>`,
  },
  {
    slug: 'automatisations-et-programmes',
    category: 'Campagnes',
    order: 3,
    title: 'Automatiser les campagnes et les formations',
    summary: 'Une simulation ou une formation à cadence régulière, choisie selon vos résultats : comment Humely décide, ce que fait une approbation, et comment tout arrêter.',
    body: `<p>Deux écrans, un même principe : un cycle à cadence régulière, préparé par Humely à partir de vos résultats.</p>
<ul><li><a href="/automatisation">Simulateur → Automatisation</a> : une campagne de simulation à chaque cycle.</li>
<li><a href="/programs">Académie → Programmes de formation</a> : des formations assignées à chaque cycle, sans simulation.</li></ul>
<h2>Créer une automatisation de campagnes</h2>
<ol><li><strong>Nouvelle automatisation</strong> : un nom et un objectif.</li>
<li><strong>Audience</strong> : toute l’organisation, ou des groupes et des personnes.</li>
<li><strong>Fréquence des campagnes</strong> (chaque semaine, toutes les 2 semaines, chaque mois ou chaque trimestre) et date de la première campagne. Les suivantes partent à la même heure.</li>
<li><strong>Formation après simulation</strong> : après un clic ou une saisie, pour tous les destinataires, ou aucune.</li>
<li>Facultatif : <strong>Envoyer le rapport par e-mail</strong> à des destinataires.</li>
<li><strong>Approbation</strong> : manuelle (par défaut) ou automatique, voir plus bas.</li></ol>
<p>L’automatisation est créée en brouillon : vérifiez l’aperçu de la première campagne, puis activez-la.</p>
<h2>Ce que Humely choisit à chaque cycle</h2>
<ul><li><strong>La difficulté</strong> : Facile pour la première campagne. Ensuite, elle s’ajuste sur la campagne précédente, à condition qu’elle ait touché au moins 5 personnes : un niveau en dessous si 40 % ou plus ont cliqué, un niveau au-dessus après une amélioration régulière sur 3 campagnes. Sinon, elle est maintenue (<a href="/help/niveaux-difficulte">les niveaux</a>).</li>
<li><strong>Le scénario</strong> : au niveau retenu, différent du précédent quand c’est possible.</li>
<li><strong>La formation associée</strong> : choisie selon le thème du scénario.</li>
<li><strong>Un retest anticipé</strong> : quand trop de personnes ont cliqué (25 % ou plus), la campagne suivante arrive 14 jours plus tard au lieu d’attendre la cadence normale, pour vérifier l’effet de la formation.</li></ul>
<p>Chaque décision est expliquée en clair sous « Pourquoi cette campagne ? ».</p>
<h2>Ce que fait une approbation</h2>
<p>En approbation <strong>manuelle</strong>, rien ne part sans vous. À chaque cycle, Humely prépare une <strong>proposition</strong> (scénario, difficulté, formation, nombre de destinataires), affichée dans « Propositions en attente ».</p>
<ul><li><strong>Approuver et programmer</strong> crée la campagne proposée et <strong>lance l’envoi immédiatement</strong>, à l’audience telle qu’elle est au moment de l’approbation. Les e-mails partis ne peuvent pas être rappelés.</li>
<li><strong>Écarter</strong> annule la proposition ; le cycle suivant en préparera une nouvelle.</li>
<li>Tant qu’une proposition attend, aucune autre n’est créée.</li></ul>
<p>En approbation <strong>automatique</strong>, chaque campagne part sans validation. Seul un <strong>propriétaire</strong> peut l’activer, avec une confirmation explicite.</p>
<h2>Mettre en pause, tout arrêter</h2>
<p><strong>Mettre en pause</strong> arrête une automatisation. Pour changer sa cadence, son audience ou sa formation, mettez-la d’abord en pause.</p>
<p>En cas d’incident, <strong>Tout suspendre</strong> met en pause tous les programmes actifs et empêche toute nouvelle campagne ou proposition jusqu’à la reprise. Reprendre ne réactive aucun programme : chacun se réactive à la main. <strong>Lancer maintenant</strong> reste possible pendant la suspension, car c’est une action humaine délibérée.</p>
<h2>Programmes de formation</h2>
<p>Même fonctionnement (audience, cadence, approbation manuelle ou automatique), avec des formations au lieu des campagnes :</p>
<ul><li><strong>Sélection des formations</strong> : la même pour tous (la première de votre liste), une rotation (la suivante à chaque cycle) ou un tirage aléatoire sans répéter la précédente. Les formations sont prises dans votre liste, ou dans toute la bibliothèque publiée.</li>
<li><strong>Une formation réussie n’est jamais reproposée.</strong> Une formation terminée sous 50 % de bonnes réponses est reproposée après le délai choisi (« Reproposer après »), jusqu’à 3 tentatives au total.</li>
<li><strong>Maximum par semaine</strong> (1 à 3 formations) évite de submerger les personnes ; <strong>Échéance</strong> et <strong>Relance si non terminée</strong> règlent le délai pour terminer et la relance.</li></ul>`,
  },
  // ---------------------------------------------------------------- Formations ----------------------------------------------------------------
  {
    slug: 'assigner-formation',
    category: 'Formations',
    order: 1,
    title: 'Assigner une formation à vos employés',
    summary: 'Les cours Humely et les vôtres, comment les assigner, suivre qui a terminé, et les réglages qui s’appliquent à tous les cours.',
    body: `<p>L’Académie propose deux bibliothèques : les <strong>cours Humely</strong>, prêts à l’emploi et entretenus par notre équipe, et <strong>vos propres cours</strong>, créés et publiés depuis le Studio de formation.</p>
<h2>Assigner un cours</h2>
<ol><li>Ouvrez le cours dans <a href="/formations">Formations Humely</a> ou <a href="/formations/mes-cours">Mes formations</a>.</li>
<li>Cliquez sur <strong>Assigner à des employés</strong>, puis choisissez des personnes, un ou plusieurs groupes, ou toute l’organisation.</li>
<li>Chaque personne reçoit un lien personnel par e-mail : aucun compte à créer, aucun mot de passe à retenir.</li></ol>
<p>Une personne déjà assignée au même cours n’est jamais assignée deux fois : les doublons sont ignorés.</p>
<h2>Suivre et relancer</h2>
<p>La page du cours liste les personnes assignées, leur statut et leur meilleur score. Pour une personne qui n’a pas terminé : <strong>Renvoyer l’e-mail</strong> (avec un nouveau lien : l’ancien cesse de fonctionner) ou <strong>Nouveau lien</strong>. Une personne qui a terminé a son <strong>Certificat</strong> à télécharger. Le <a href="/formations/reports">Rapport de formation</a> donne la vue d’ensemble, par cours et par personne.</p>
<p>Republier un cours ne change jamais ce qu’ont vu les personnes déjà assignées : chaque assignation reste sur la version publiée au moment où elle a été faite.</p>
<h2>Les réglages communs à tous les cours</h2>
<p>Dans <a href="/settings/training">Configuration → Paramètres de formation</a>, pour toute l’organisation :</p>
<ul><li><strong>Note de réussite minimale</strong> : sous le pourcentage choisi, la personne doit recommencer le cours, sans limite de tentatives. Son assignation reste ouverte jusqu’à la réussite.</li>
<li><strong>Délai d’attente pour les diapositives</strong> : un nombre minimum de secondes avant de passer à la diapositive suivante. Il s’ajoute aux délais fixés par l’auteur d’un cours : le plus long des deux s’applique.</li>
<li><strong>Rappels de cours</strong> : un rappel automatique tous les 1, 3, 7, 14 ou 30 jours, pour les cours assignés à la main depuis au moins 7 jours et pas encore terminés. <strong>Envoyer un rappel unique maintenant</strong> relance tout de suite les mêmes personnes. Les cours assignés par un <a href="/help/automatisations-et-programmes">programme de formation</a> suivent la relance de leur programme, jamais les deux.</li>
<li><strong>Cours obligatoires</strong> : assignés instantanément à chaque nouvel employé, qu’il soit créé à la main ou importé par CSV.</li></ul>
<p>Une personne qui a désactivé « Recevoir les rappels par e-mail » dans son espace personnel n’en reçoit aucun.</p>
<h2>Vos propres cours</h2>
<p>Pour créer un cours sur mesure : <a href="/help/creer-cours-studio">Créer et publier un cours dans le Studio</a>.</p>`,
  },
  {
    slug: 'creer-cours-studio',
    category: 'Formations',
    order: 2,
    title: 'Créer et publier un cours dans le Studio',
    summary: 'De la fiche du cours à la publication : les types de contenu, la vérification avant publication, et ce qui se passe quand vous modifiez un cours déjà assigné.',
    body: `<p>Les cours Humely couvrent les sujets courants. Le <strong>Studio</strong> sert à créer les vôtres : une procédure interne, un incident réel, un rappel propre à votre secteur.</p>
<h2>1. Créer la fiche du cours</h2>
<ol><li><a href="/formations/mes-cours">Académie → Mes formations</a>, puis <strong>Créer un cours</strong>.</li>
<li>Renseignez le <strong>Nom de la formation</strong> (seul champ obligatoire), une description d’une ou deux phrases, la catégorie, la difficulté, la durée estimée et, si vous voulez, une image.</li>
<li><strong>Créer le cours</strong> : le Studio s’ouvre sur un brouillon que personne ne voit encore.</li></ol>
<h2>2. Ajouter le contenu</h2>
<p><strong>Ajouter du contenu</strong> propose :</p>
<ul><li><strong>Diapositive</strong>, <strong>Point clé</strong>, <strong>Conseil sécurité</strong>, <strong>Checklist</strong> et <strong>Résumé</strong>, pour expliquer ;</li>
<li><strong>Question</strong>, pour vérifier la compréhension, avec la bonne réponse et une explication ;</li>
<li><strong>Email à analyser</strong> : un e-mail où la personne doit cliquer sur les zones suspectes ;</li>
<li><strong>Enquête boîte mail</strong> : plusieurs e-mails, dont un seul frauduleux, à retrouver.</li></ul>
<p>Ajoutez aussi les <strong>Objectifs pédagogiques</strong> : ce que la personne saura faire à la fin. Le Studio enregistre automatiquement (le bouton d’enregistrement automatique, en haut, le désactive si besoin). <strong>Prévisualiser</strong> montre le cours tel que vos collaborateurs le verront.</p>
<h2>3. Publier</h2>
<p><strong>Publier</strong> ouvre une vérification :</p>
<ul><li><strong>Bloquant</strong> (à corriger avant de publier) : un cours sans contenu, une question sans intitulé, sans bonne réponse ou avec une réponse vide, un e-mail à analyser sans zone cliquable, une enquête avec moins de 2 e-mails ou sans exactement un e-mail frauduleux.</li>
<li><strong>Recommandé</strong> (vous pouvez passer outre) : aucun objectif pédagogique, aucune question, une question sans explication.</li></ul>
<p>Une fois publié, le cours passe de Brouillon à Publié dans Mes formations, prêt à être <a href="/help/assigner-formation">assigné</a>.</p>
<h2>Modifier un cours déjà publié</h2>
<p>Vos modifications créent une nouvelle version, qui ne compte qu’une fois republiée. Les personnes déjà assignées gardent la version qu’elles ont reçue ; la nouvelle s’applique aux assignations suivantes.</p>
<blockquote>Un bon cours tient en 5 à 10 minutes : quelques diapositives, un exercice concret (e-mail à analyser ou enquête), et 2 ou 3 questions pour ancrer le réflexe.</blockquote>`,
  },
  // ---------------------------------------------------------------- Risque humain ----------------------------------------------------------------
  {
    slug: 'lire-risque-humain',
    category: 'Risque humain',
    order: 1,
    title: 'Lire le tableau de bord du risque humain',
    summary: 'Score, confiance, tendance : ce que mesure réellement Humely, et comment agir à partir des recommandations.',
    body: `<p>Le score de risque humain résume, pour une personne ou un groupe, le comportement observé face aux simulations et aux formations. Il va de 0 (risque très faible) à 100 (risque élevé) : <strong>plus il est bas, mieux c’est</strong> — à l’inverse du score de vigilance du tableau de bord.</p>
<h2>Trois informations à lire ensemble</h2>
<ul><li><strong>Le score</strong> — une photographie du comportement récent, jamais un jugement définitif.</li>
<li><strong>La confiance</strong> — à quel point le score repose sur assez de données. Une confiance faible signifie : pas encore assez de simulations pour conclure.</li>
<li><strong>La tendance</strong> — le score évolue-t-il, et depuis combien de temps.</li></ul>
<h2>Que faire d’une recommandation ?</h2>
<p>Chaque recommandation est accompagnée de sa raison, en clair. Les plus courantes :</p>
<ul><li>Un taux de signalement faible → une formation ciblée sur le réflexe de signalement.</li>
<li>Des échecs répétés sur le même type de piège → une formation, puis un retest sur une simulation différente.</li>
<li>Une amélioration confirmée → réduire la pression plutôt que la maintenir.</li></ul>
<blockquote>Le score d’une personne ne lui est jamais montré. Son espace personnel reformule la même information de façon positive, sans note ni comparaison.</blockquote>
<h2>À l’échelle d’un groupe</h2>
<p>Un groupe qui compte moins de personnes mesurées que le <strong>seuil de confidentialité</strong> de votre organisation (5 par défaut) n’affiche pas de score agrégé : en dessous, une moyenne désignerait trop facilement une personne précise. Ce seuil se règle dans <a href="/settings/organization/data">Configuration → Données &amp; confidentialité</a>.</p>`,
  },
  // ---------------------------------------------------------------- Rapports ----------------------------------------------------------------
  {
    slug: 'lire-tableau-de-bord',
    category: 'Rapports',
    order: 1,
    title: 'Lire le tableau de bord',
    summary: 'Le score de vigilance, la période d’observation, la couverture, les formations et les équipes à suivre : ce que montre chaque chiffre, et ce qu’il ne montre pas.',
    body: `<p>Le <a href="/dashboard">tableau de bord</a> répond à une question : où en est la vigilance de vos équipes face au phishing ? Choisissez la période en haut : 7, 30 ou 90 derniers jours. Ses chiffres de campagne sont exactement ceux de la page Rapports pour la même période.</p>
<h2>Le score de vigilance</h2>
<p>Chaque destinataire reçoit des points selon son comportement le plus révélateur : <strong>a signalé = 100</strong>, aucune réaction = 90, a seulement ouvert = 75, a cliqué ou visité la page = 40, a saisi ses identifiants = 0. Le score est la moyenne, sur 100 : <strong>plus il est haut, mieux c’est</strong>. Vigilance fragile sous 40, à renforcer de 40 à 75, solide à partir de 75.</p>
<p>C’est un indicateur pédagogique, pour comparer vos campagnes entre elles. Ce n’est pas une probabilité d’être piraté. Ne le confondez pas avec le <a href="/help/lire-risque-humain">score de risque humain</a>, où plus bas signifie mieux.</p>
<h2>Pourquoi « Mesure en cours » ?</h2>
<p>Une campagne n’est comptée qu’<strong>à la fin de sa période d’observation</strong> (7 jours après son dernier envoi par défaut, réglable dans Paramètres → Human Risk). Avant, chaque personne qui n’a pas encore ouvert sa boîte compterait comme « aucune réaction » (90 points), et le score paraîtrait meilleur qu’il ne l’est. Les campagnes récentes sont donc listées comme « en cours de mesure » plutôt que mélangées aux résultats définitifs. Une campagne appartient à la période de son envoi.</p>
<h2>Les autres indicateurs</h2>
<ul><li><strong>« Face à un faux message, que font vos équipes ? »</strong> : chaque envoi y est compté une seule fois, selon sa réaction finale. Une personne qui a saisi son mot de passe puis signalé le message compte dans « Ont signalé » ; le taux de saisie réel est rappelé sous le graphique.</li>
<li><strong>Couverture</strong> : la part des collaborateurs actifs qui ont reçu au moins une simulation sur les <strong>90 derniers jours</strong>, quelle que soit la période affichée.</li>
<li><strong>Formations terminées</strong> : parmi les formations assignées pendant la période. Une formation <strong>en retard</strong> a dépassé son échéance sans être terminée, quelle que soit la période.</li>
<li><strong>« Où agir en priorité ? »</strong> : les équipes à suivre, selon le moteur de risque humain (si votre accès l’inclut).</li>
<li><strong>« À faire maintenant »</strong> : les signalements réels encore à qualifier, et les campagnes qui demandent votre attention.</li></ul>
<h2>Résultats masqués</h2>
<p>Quand moins de personnes que le <strong>seuil de confidentialité</strong> de votre organisation ont été testées, les scores et les taux sont masqués pour les personnes qui n’ont pas le droit de voir les résultats individuels : sur un très petit effectif, une moyenne désignerait quelqu’un. Un membre limité à certains groupes ne voit que ses équipes.</p>
<h2>Partager</h2>
<p><strong>Exporter (PDF)</strong> télécharge le rapport de la période, avec les mêmes chiffres. Pour un envoi régulier sans y penser : <a href="/help/envoi-automatique-rapports">programmer l’envoi automatique des rapports</a>.</p>`,
  },
  {
    slug: 'envoi-automatique-rapports',
    category: 'Rapports',
    order: 2,
    title: 'Programmer l’envoi automatique de vos rapports',
    summary: 'Un rapport mensuel ou trimestriel figé, et le rapport de chaque campagne, envoyés par e-mail sans y penser.',
    body: `<p>Les <a href="/reports#rapports">Rapports périodiques</a>, en bas de la page Rapports, conservent des rapports figés, mois par mois ou trimestre par trimestre : leurs chiffres ne changent plus, même si d’autres campagnes se terminent ensuite. Chaque rapport s’exporte en PDF à tout moment.</p>
<h2>Activer l’envoi automatique</h2>
<ol><li>Dans <a href="/reports#rapports">Rapports → Rapports périodiques</a>, cliquez sur <strong>Programmer l’envoi</strong>.</li>
<li>Ajoutez une ou plusieurs adresses dans <strong>Destinataires</strong>.</li>
<li>Activez le <strong>Rapport périodique</strong>, choisissez la fréquence (mensuelle ou trimestrielle) et enregistrez. La phrase <em>« Ce qui sera envoyé »</em> résume ce qui partira, à qui et quand.</li></ol>
<p>Le rapport de la période écoulée est alors généré automatiquement le 1<sup>er</sup> du mois (ou du trimestre), dès 4 h, heure de votre organisation, puis envoyé aux destinataires. <strong>Sans destinataire, ou rapport périodique désactivé, rien n’est généré ni envoyé</strong> : la page l’indique (« Programmé mais inactif »). Vous pouvez toujours créer un rapport vous-même avec <strong>Créer un rapport</strong>, pour une période terminée.</p>
<h2>Savoir si le rapport est bien parti</h2>
<p>Chaque rapport indique où en est son envoi : <strong>envoyé</strong>, <strong>envoi partiel</strong>, <strong>échec</strong> ou <strong>non envoyé</strong>. <strong>Voir qui l’a reçu</strong> détaille, destinataire par destinataire, les tentatives et leur raison. Un envoi refusé est retenté automatiquement quelques fois, puis signalé ; <strong>Renvoyer</strong> relance uniquement les personnes qui n’ont pas reçu le rapport, sans jamais écrire deux fois à quelqu’un.</p>
<h2>Le rapport de chaque campagne</h2>
<p>L’option <strong>Rapport de campagne</strong> envoie aussi aux mêmes destinataires le rapport PDF de chaque campagne, <strong>à la fin de sa période d’observation</strong> (7 jours après la fin de son envoi par défaut) — le temps que les destinataires réagissent.</p>`,
  },
  // ---------------------------------------------------------------- Cyber League ----------------------------------------------------------------
  {
    slug: 'activer-cyber-league',
    category: 'Cyber League',
    order: 1,
    title: 'Activer la Cyber League pour vos équipes',
    summary: 'XP, niveaux, badges, classements : les réglages à connaître avant d’activer la gamification, et pourquoi les valeurs par défaut sont prudentes.',
    body: `<p>La Cyber League récompense les bons réflexes — signaler un message suspect, terminer une formation, progresser après une difficulté — avec de l’expérience (XP), des niveaux et des badges.</p>
<h2>Les réglages par défaut</h2>
<ul><li>Le classement par équipes est activé.</li><li>Le classement individuel est désactivé.</li><li>Le mode d’affichage est anonyme (« Sentinelle #3 » plutôt qu’un nom).</li></ul>
<p>Un classement individuel nommé, mal utilisé, peut transformer un outil de progression en outil de pression. Activez-le seulement si la culture de votre organisation s’y prête, et gardez le mode anonyme si vous hésitez. Tout se règle dans <a href="/settings/gamification">Configuration → Cyber League</a>.</p>
<h2>Ce que l’XP ne mesure pas</h2>
<p>L’XP mesure l’engagement, jamais le risque. Une personne très engagée peut rester à risque, et inversement : l’un ne remplace jamais l’autre.</p>
<h2>Où les employés la retrouvent</h2>
<p>Chacun accède à sa progression depuis le lien reçu après une simulation, ou depuis son espace personnel — sans compte, le lien suffit.</p>`,
  },
  // ---------------------------------------------------------------- Organisation ----------------------------------------------------------------
  {
    slug: 'roles-et-permissions',
    category: 'Organisation',
    order: 1,
    title: 'Comprendre les rôles et les permissions',
    summary: 'Qui peut faire quoi : les trois rôles, les rôles personnalisés, et comment ajuster une permission sans changer de rôle.',
    body: `<p>Chaque membre de votre organisation a un rôle, qui fixe ses permissions par défaut. Tout se gère dans <a href="/settings/organization/users">Configuration → Membres &amp; rôles</a>.</p>
<h2>Les trois rôles</h2>
<ul><li><strong>Propriétaire (OWNER)</strong> — accès complet, y compris les leviers les plus sensibles : automatisation sans validation, gestion des rôles, politique de sécurité.</li>
<li><strong>Administrateur (ADMIN)</strong> — accès complet à l’usage courant, sauf les leviers réservés aux propriétaires.</li>
<li><strong>Analyste (ANALYST)</strong> — lecture des campagnes, rapports, formations, employés et risque humain, sans droit de création ni de modification.</li></ul>
<h2>Les rôles personnalisés</h2>
<p>L’onglet <strong>Rôles</strong> crée des rôles sur mesure (par exemple « Support RH », qui voit les employés et les formations mais pas les campagnes), à attribuer ensuite à des membres.</p>
<h2>Ajuster une permission précise</h2>
<p>Depuis la fiche d’un membre, vous pouvez accorder ou retirer une permission précise sans changer son rôle. Un retrait l’emporte toujours sur un octroi. Personne ne peut modifier ses propres droits : c’est le rôle d’une autre personne habilitée.</p>
<h2>Limiter un membre à certains groupes</h2>
<p>Un membre peut être limité à certains groupes : il ne voit alors que les résultats et les personnes de ces groupes.</p>`,
  },
  {
    slug: 'donnees-et-rgpd',
    category: 'Organisation',
    order: 2,
    title: 'Vos données : export, effacement d’un collaborateur, suppression de l’organisation',
    summary: 'Exporter toutes les données, répondre à une demande d’accès ou d’effacement d’un collaborateur (RGPD), et ce que déclenche la suppression de l’organisation.',
    body: `<p>Tout se trouve dans <a href="/settings/organization/data">Configuration → Données &amp; confidentialité</a>, sauf les droits d’un collaborateur, qui se gèrent depuis sa fiche.</p>
<h2>Exporter toutes les données</h2>
<p><strong>Exporter</strong> télécharge un fichier JSON avec l’organisation, ses membres, ses employés, ses groupes, ses campagnes et ses formations (portabilité). Il faut aussi la permission « Exporter les données employés ». Le fichier contient des données personnelles : conservez-le en lieu sûr. Chaque export est inscrit au journal d’audit.</p>
<h2>Les droits d’un collaborateur (RGPD)</h2>
<p>Ouvrez sa fiche depuis <a href="/employees">Employés</a>, onglet <strong>Paramètres</strong>, section « Données personnelles (RGPD) » :</p>
<ul><li><strong>Exporter les données</strong> répond à une demande d’accès : tout ce que Humely conserve sur cette personne.</li>
<li><strong>Effacer les données</strong> répond à une demande d’effacement, de façon <strong>irréversible</strong>. Pour confirmer, tapez son adresse e-mail.
<ul><li>Le nom et l’adresse e-mail sont anonymisés.</li>
<li>La photo, les groupes, l’historique et les points Cyber League sont supprimés.</li>
<li>Ses liens personnels (formations, Mon espace, Cyber League) cessent de fonctionner.</li>
<li>Les statistiques globales des campagnes déjà envoyées sont conservées, sans nom.</li></ul>
Exportez d’abord ses données si la personne les a aussi demandées.</li></ul>
<p>À ne pas confondre avec <strong>Supprimer l’employé</strong> (départ de l’entreprise, par exemple) : la personne rejoint les « Archivés » avec tout son historique, et peut être restaurée à tout moment.</p>
<h2>Supprimer l’organisation</h2>
<p>Seul un <strong>propriétaire</strong> peut le demander, dans la « Zone de danger ». Il tape le nom de l’organisation et son mot de passe.</p>
<ul><li>Tous les administrateurs sont prévenus.</li>
<li>Pendant <strong>30 jours</strong>, un propriétaire peut annuler la demande depuis la même page.</li>
<li>Passé ce délai, l’équipe Humely peut supprimer définitivement toutes les données : employés, campagnes, résultats, formations, réglages.</li></ul>
<p>Pensez à exporter les données avant.</p>
<h2>Seuil de confidentialité</h2>
<p>Sur la même page, le <strong>seuil de confidentialité</strong> fixe la taille minimale d’un groupe dont les résultats sont affichés (rapports, risque humain, Cyber League). En dessous, une moyenne désignerait trop facilement une personne.</p>`,
  },
  // ---------------------------------------------------------------- Compte & sécurité ----------------------------------------------------------------
  {
    slug: 'securiser-compte',
    category: 'Compte & sécurité',
    order: 1,
    title: 'Sécuriser votre compte : double authentification, mot de passe, adresse',
    summary: 'Activer la double authentification, l’imposer à toute l’organisation, retrouver l’accès après un mot de passe oublié, corriger une adresse.',
    body: `<h2>Activer la double authentification (MFA)</h2>
<ol><li>Ouvrez <a href="/settings/account/security">Mon compte → Sécurité</a>.</li>
<li>Dans <strong>Authentification à deux facteurs</strong>, scannez le QR code avec une application d’authentification (ou saisissez la clé affichée), puis saisissez le code à 6 chiffres.</li>
<li>Conservez les codes de secours dans un endroit sûr : ils remplacent l’application si vous la perdez.</li></ol>
<p>Un propriétaire peut rendre la MFA <strong>obligatoire pour toute l’organisation</strong> dans <a href="/settings/organization/security">Configuration → Sécurité</a> : les membres sans MFA voient leurs sessions fermées et configurent la MFA en se reconnectant ; les autres propriétaires sont prévenus du changement.</p>
<h2>Mot de passe oublié</h2>
<p>Sur la page de connexion, <strong>Mot de passe oublié ?</strong> envoie un lien à l’adresse du compte. Il fonctionne <strong>une seule fois, pendant 30 minutes</strong> ; une nouvelle demande annule le précédent. Après le changement, toutes les sessions ouvertes sont fermées et un e-mail de confirmation est envoyé. La double authentification reste demandée à la connexion suivante.</p>
<h2>Corriger une adresse de connexion</h2>
<p>Une adresse mal saisie ou un changement de domaine se corrige depuis la fiche du membre, dans <a href="/settings/organization/users">Membres &amp; rôles</a>, par une personne qui peut modifier les membres (elle retape son propre mot de passe). L’ancienne et la nouvelle adresse sont prévenues, et les sessions du membre sont fermées : il se reconnecte avec la nouvelle adresse.</p>`,
  },
];
