// Copy of the password tester page. Every sentence about privacy describes what the implementation does (PasswordLab.tsx: no form, no field
// name, no request, no storage, no analytics event carrying the input); every figure comes from the engine at run time, none is written here.

import { ATTACK_SCENARIOS } from '../../../lib/password-simulator/time';

/** Made-up examples the visitor can put in the field with one click. */
export const QUICK_EXAMPLES = [
  { label: 'Une suite classique', value: '123456' },
  { label: 'Mot courant + chiffres', value: 'azerty123' },
  { label: 'Mot + année + symbole', value: 'Bonjour2026!' },
  { label: 'Avec substitutions', value: 'P@ssw0rd!' },
  { label: 'Quatre mots, avec espaces', value: 'girafe tonnerre mardi cuivre' },
];

/** The comparison of the « length and unpredictability » lesson: made-up passwords, measured live by the same engine. */
export const BENCH = [
  { value: 'soleil', label: 'Un mot courant', note: '6 caractères' },
  { value: 'Soleil2026!', label: 'Le même, « complexifié »', note: 'majuscule, année, symbole' },
  { value: 'P@ssw0rd2026!', label: 'Long et « complexe », mais prévisible', note: '13 caractères, tous les types' },
  { value: 'girafe tonnerre mardi cuivre', label: 'Quatre mots sans lien', note: 'minuscules et espaces seulement' },
  { value: 'q7#Vm2!xLp9@Rt4z', label: 'Seize caractères tirés au hasard', note: 'ce que produit un gestionnaire' },
];

export const PRIVACY_FACTS = [
  { title: 'Calculé dans votre navigateur', text: 'Le moteur d’analyse est téléchargé avec la page. Votre saisie lui est confiée sur place : aucune requête ne la contient.' },
  { title: 'Rien n’est conservé', text: 'Ni base de données, ni journal, ni stockage du navigateur, ni cookie. Effacer le champ ou quitter la page vide la mémoire du testeur.' },
  { title: 'Rien n’est partagé', text: 'Votre saisie n’apparaît ni dans l’adresse de la page, ni dans la mesure d’audience, et n’est transmise à aucun service tiers, pas même une base de fuites.' },
];
export const PRIVACY_CHECK = 'Pour le vérifier vous-même : ouvrez l’onglet Réseau des outils de développement de votre navigateur, ou coupez votre connexion après un premier test : le testeur continue de fonctionner, puisque tout se calcule sur place.';

/** The attack scenarios, worded for the comparison (the speeds themselves live in lib/password-simulator/time.ts). */
export const SCENARIO_COPY: Record<string, { short: string; family: string }> = {
  online: { short: 'Sur la page de connexion', family: 'En ligne' },
  'offline-slow': { short: 'Base volée, procédé lent', family: 'Hors ligne' },
  'offline-fast': { short: 'Base volée, procédé rapide', family: 'Hors ligne' },
};
export const SCENARIO_ORDER = ['online', 'offline-slow', 'offline-fast'] as const;
export const FAST = ATTACK_SCENARIOS.find((s) => s.id === 'offline-fast')!;

export const MFA_LADDER = [
  { name: 'Code par SMS ou par e-mail', text: 'Mieux que rien, mais un faux site peut vous le demander et l’utiliser aussitôt.' },
  { name: 'Application d’authentification', text: 'Plus sûre que le SMS. Un code saisi sur un faux site reste toutefois récupérable.' },
  { name: 'Clé de sécurité ou passkey', text: 'Liée au vrai site : elle ne fonctionne pas sur une imitation. C’est la protection la plus résistante au phishing.' },
];

export const MANAGER_POINTS = [
  'Il crée un secret long et aléatoire pour chaque service.',
  'Il retient tout à votre place : vous ne mémorisez plus qu’une phrase.',
  'Il évite la réutilisation, sans effort.',
  'Il ne remplit pas vos identifiants sur un site qui imite le vrai.',
];

export const FAQ = [
  { q: 'Comment fonctionne ce testeur de mot de passe ?', a: 'Il estime combien de tentatives un attaquant avisé ferait avant de trouver votre mot de passe, avec le moteur open source zxcvbn (créé par Dropbox) et des dictionnaires français et anglais : mots de passe courants, mots, prénoms, dates, suites, touches voisines du clavier, substitutions. Humely y ajoute la reconnaissance d’expressions connues et des phrases de passe. Ce nombre de tentatives donne le niveau et, divisé par une vitesse d’attaque supposée, le temps estimé.' },
  { q: 'Mon mot de passe est-il envoyé à un serveur ?', a: 'Non. L’analyse se fait dans votre navigateur. Aucune requête ne contient votre saisie : ni vers Humely, ni vers un service tiers. Vous pouvez le vérifier dans l’onglet Réseau de votre navigateur, ou en coupant votre connexion après un premier test : le testeur continue de fonctionner.' },
  { q: 'Est-ce que Humely enregistre les mots de passe testés ?', a: 'Non. Rien n’est écrit en base, dans un journal, dans le stockage du navigateur ou dans un cookie, et la mesure d’audience du site ne reçoit jamais votre saisie. Le mot de passe reste en mémoire le temps de l’analyse, puis disparaît quand vous effacez le champ ou quittez la page. Par prudence, testez de préférence un mot de passe construit comme le vôtre plutôt que celui d’un compte sensible.' },
  { q: 'Comment le niveau de robustesse est-il calculé ?', a: 'À partir du nombre estimé de tentatives, pas du nombre de types de caractères. Les cinq niveaux, de « très faible » à « très fort », correspondent à des seuils de cette estimation ; « très fort » signifie au moins un an dans le pire de nos scénarios. S’y ajoute un plancher : sous 8 caractères le niveau reste « très faible », sous 12 il ne dépasse pas « moyen ». Le testeur le signale quand ce plancher s’applique.' },
  { q: 'Le temps estimé pour deviner mon mot de passe est-il garanti ?', a: 'Non. C’est un ordre de grandeur, calculé avec des vitesses d’attaque hypothétiques affichées à côté de chaque résultat. Le temps réel dépend du matériel de l’attaquant, de la façon dont le service protège les mots de passe et de sa stratégie. Un mot de passe estimé solide peut aussi être volé autrement : phishing, logiciel espion, fuite d’un service où il est réutilisé.' },
  { q: 'Pourquoi le temps varie-t-il selon les scénarios d’attaque ?', a: 'Parce que la vitesse à laquelle un attaquant peut essayer des mots de passe change du tout au tout. Sur la page de connexion d’un service, il est freiné par les limites d’essais. Sur une base de mots de passe volée, il essaie sans limite, à une vitesse qui dépend du procédé de protection utilisé par le service.' },
  { q: 'Quelle différence entre une attaque en ligne et une attaque hors ligne ?', a: 'En ligne, l’attaquant passe par le service lui-même, qui peut ralentir, bloquer ou détecter les essais. Hors ligne, il a déjà volé les empreintes des mots de passe et les teste sur ses propres machines, sans que personne ne le voie. Un procédé lent et moderne (de type bcrypt ou Argon2) rend chaque essai coûteux ; un procédé rapide et ancien (de type MD5) laisse l’attaquant aller des millions de fois plus vite.' },
  { q: 'Un mot de passe long est-il forcément sécurisé ?', a: 'Non : la longueur protège, à condition d’être imprévisible. Une phrase connue, un mot répété ou une suite de touches restent devinables, même longs. Et un mot de passe robuste réutilisé sur plusieurs services devient vulnérable dès que l’un d’eux fuit.' },
  { q: 'Pourquoi faut-il utiliser un mot de passe différent pour chaque service ?', a: 'Quand un service est piraté, les identifiants volés sont essayés automatiquement sur d’autres sites : c’est le bourrage d’identifiants. Un mot de passe unique limite les dégâts au seul service touché.' },
  { q: 'Faut-il utiliser un gestionnaire de mots de passe ?', a: 'C’est le moyen le plus simple d’avoir un mot de passe long, aléatoire et unique pour chaque service sans avoir à les retenir. Vous ne mémorisez plus qu’une phrase de passe solide, celle qui ouvre le gestionnaire, à protéger elle aussi par l’authentification multifacteur.' },
  { q: 'L’authentification multifacteur protège-t-elle contre tous les risques ?', a: 'Non, mais elle bloque la plupart des connexions avec un mot de passe volé. Toutes les méthodes ne se valent pas : un code reçu par SMS ou affiché par une application peut être demandé par un faux site. Les clés de sécurité et les passkeys, liées au vrai site, résistent au phishing.' },
  { q: 'Peut-on utiliser une phrase de passe ?', a: 'Oui, c’est même recommandé : quatre ou cinq mots choisis au hasard, sans lien entre eux, sont longs, imprévisibles et faciles à retenir. Évitez les phrases connues, les citations et les paroles de chansons, que les attaquants essaient en premier.' },
];
