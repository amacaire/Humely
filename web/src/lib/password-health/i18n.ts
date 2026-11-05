import type { PasswordCharacteristic, PasswordStrengthLevel } from './strength/password-strength.types';
import type { RecommendationType, Verdict } from './password-health.types';

export type PhLocale = 'fr' | 'en';
export const isPhLocale = (v: unknown): v is PhLocale => v === 'fr' || v === 'en';

// Every string of the Password Health UI. Nothing textual is hard-coded in the components.
export type PhDict = {
  title: string; subtitle: string; localBadge: string; privacyLine: string;
  label: string; show: string; hide: string; clear: string; analyze: string; localOnly: string;
  emptyTitle: string; emptyBody: string;
  phaseAnalyzing: string; phaseChecking: string; phaseDone: string;
  strengthTitle: string; strengthLevels: Record<PasswordStrengthLevel, string>; crackTime: (t: string) => string;
  exposureTitle: string; exposureNotFound: string; exposureFoundTitle: string; exposureFoundBody: string; occurrences: string; occurrencesNote: string;
  exposureUnavailableTitle: string; exposureUnavailableBody: string; exposureSkipped: string; retry: string;
  verdictTitle: string; verdicts: Record<Verdict, { title: string; body: string }>; verdictPartial: string;
  whyTitle: string; characteristics: Record<PasswordCharacteristic, string>;
  recoTitle: string; recos: Record<RecommendationType, { title: string; body: string }>; priorities: Record<'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', string>;
  compromisedActionsTitle: string; compromisedActions: string[];
  privacyTitle: string; privacyBody: string; howTitle: string; how: string[]; limits: string; attribution: string; docs: string;
  disabledTitle: string; disabledBody: string; errorTitle: string; errorBody: string; language: string; loading: string;
};

export const PH: Record<PhLocale, PhDict> = {
  fr: {
    title: 'Password Health',
    subtitle: 'Évaluez la robustesse d’un mot de passe et vérifiez s’il a déjà été exposé dans une fuite de données.',
    localBadge: 'Analyse locale',
    privacyLine: 'Votre mot de passe reste dans votre navigateur.',
    label: 'Mot de passe', show: 'Afficher le mot de passe', hide: 'Masquer le mot de passe', clear: 'Effacer', analyze: 'Analyser la sécurité', localOnly: 'Analyse locale uniquement (aucune requête externe)',
    emptyTitle: 'Votre mot de passe reste dans votre navigateur.',
    emptyBody: 'Nous analysons sa robustesse localement et pouvons vérifier son exposition connue via Pwned Passwords, sans transmettre le mot de passe.',
    phaseAnalyzing: 'Analyse locale…', phaseChecking: 'Vérification de l’exposition…', phaseDone: 'Analyse terminée',
    strengthTitle: 'Robustesse',
    strengthLevels: { VERY_WEAK: 'Très faible', WEAK: 'Faible', FAIR: 'Moyenne', STRONG: 'Forte', VERY_STRONG: 'Très forte' },
    crackTime: (t) => `Estimation locale du temps pour le retrouver (attaque hors ligne, hachage lent) : ${t}.`,
    exposureTitle: 'Mot de passe compromis',
    exposureNotFound: 'Aucun résultat trouvé dans la base Pwned Passwords',
    exposureFoundTitle: 'Mot de passe déjà exposé',
    exposureFoundBody: 'Ce mot de passe apparaît dans des données issues de fuites connues.',
    occurrences: 'Occurrences connues',
    occurrencesNote: 'Nombre d’occurrences dans les données Pwned Passwords : ce n’est pas un nombre de personnes.',
    exposureUnavailableTitle: 'Vérification d’exposition indisponible',
    exposureUnavailableBody: 'Nous n’avons pas pu contacter le service de vérification. Votre mot de passe n’a pas été envoyé à Humely. Réessayez dans quelques instants.',
    exposureSkipped: 'Vérification d’exposition non effectuée (mode local).',
    retry: 'Réessayer',
    verdictTitle: 'Votre niveau de sécurité',
    verdicts: {
      CRITICAL: { title: 'Critique', body: 'Ce mot de passe est compromis. Choisissez immédiatement un nouveau mot de passe unique.' },
      REPLACE_NOW: { title: 'À remplacer immédiatement', body: 'Il est robuste, mais il apparaît dans des fuites connues : il doit être remplacé.' },
      REPLACE: { title: 'À remplacer', body: 'Ce mot de passe est trop facile à deviner. Remplacez-le par un mot de passe long et unique.' },
      IMPROVE: { title: 'À améliorer', body: 'Ce mot de passe peut être trouvé trop facilement. Un mot de passe plus long et moins prévisible est préférable.' },
      GOOD: { title: 'Bon niveau', body: 'Bonne robustesse estimée. Gardez-le unique : un mot de passe par service.' },
      VERY_GOOD: { title: 'Très bon niveau', body: 'Très bonne robustesse estimée. Gardez-le unique : un mot de passe par service.' },
    },
    verdictPartial: 'Ce résultat repose sur la robustesse seule : l’exposition n’a pas été vérifiée.',
    whyTitle: 'Pourquoi ce résultat ?',
    characteristics: {
      TOO_SHORT: 'Longueur insuffisante (moins de 8 caractères)', SHORT: 'Longueur limitée (8 à 11 caractères)', LONG_ENOUGH: 'Bonne longueur (12 à 15 caractères)', VERY_LONG: 'Très bonne longueur (16 caractères ou plus)',
      REPEATED_PATTERN: 'Motif répétitif', SEQUENCE: 'Séquence courante (ex. 123 ou abc)', COMMON_WORD: 'Mot ou nom courant', KEYBOARD_PATTERN: 'Suite de touches du clavier', DATE_PATTERN: 'Date facile à deviner', COMMON_PASSWORD: 'Mot de passe très répandu',
    },
    recoTitle: 'Recommandations',
    recos: {
      CHANGE_PASSWORD: { title: 'Choisissez un nouveau mot de passe', body: 'Remplacez-le partout où il est utilisé par un mot de passe long et unique.' },
      CHECK_REUSE: { title: 'Vérifiez sa réutilisation', body: 'Si vous l’avez utilisé sur plusieurs services, changez-le sur chacun d’eux.' },
      ENABLE_MFA: { title: 'Activez la double authentification', body: 'Lorsque le service la propose, activez la MFA : elle protège même si un mot de passe fuite.' },
      PASSWORD_MANAGER: { title: 'Utilisez un gestionnaire de mots de passe', body: 'Il génère et mémorise des mots de passe uniques, longs et aléatoires.' },
      LONGER_PASSWORD: { title: 'Allongez votre mot de passe', body: 'Préférez une phrase de passe longue : la longueur compte plus que les symboles.' },
      AVOID_PATTERNS: { title: 'Évitez les mots et séquences courants', body: 'Mots du dictionnaire, prénoms, dates, suites de touches et répétitions sont testés en premier par les attaquants.' },
      RETRY_EXPOSURE_CHECK: { title: 'Relancez la vérification d’exposition', body: 'Elle n’a pas pu aboutir : réessayez pour savoir si ce mot de passe a fuité.' },
      KEEP_UNIQUE: { title: 'Gardez-le unique', body: 'N’utilisez jamais le même mot de passe sur plusieurs services.' },
    },
    priorities: { CRITICAL: 'Critique', HIGH: 'Important', MEDIUM: 'Conseillé', LOW: 'Bonne pratique' },
    compromisedActionsTitle: 'Action recommandée',
    compromisedActions: ['Ne plus utiliser ce mot de passe.', 'Le remplacer sur les services concernés.', 'Vérifier s’il a été réutilisé ailleurs.', 'Activer la MFA.', 'Utiliser un gestionnaire de mots de passe.'],
    privacyTitle: 'Votre mot de passe reste privé',
    privacyBody: 'Humely n’envoie jamais votre mot de passe ni son empreinte complète. Pour vérifier une éventuelle exposition, votre navigateur calcule localement une empreinte SHA-1 puis transmet uniquement un court préfixe (5 caractères) à Have I Been Pwned. La comparaison finale est effectuée directement dans votre navigateur.',
    howTitle: 'Comment ça marche ?',
    how: ['Votre mot de passe est analysé localement.', 'Son empreinte est calculée dans votre navigateur.', 'Seul un préfixe de cette empreinte est utilisé pour la recherche HIBP.', 'La comparaison finale est effectuée localement.', 'Humely ne reçoit jamais votre mot de passe.'],
    limits: 'Cette analyse vérifie plusieurs indicateurs de sécurité, notamment la robustesse estimée et la présence dans la base Pwned Passwords. Aucun outil ne peut garantir à lui seul qu’un mot de passe est totalement sûr.',
    attribution: 'Vérification d’exposition fournie par Have I Been Pwned.', docs: 'Documentation officielle Pwned Passwords',
    disabledTitle: 'Password Health est désactivé', disabledBody: 'Votre organisation n’a pas activé cette fonctionnalité. Contactez un administrateur.',
    errorTitle: 'L’analyse a échoué', errorBody: 'Une erreur est survenue pendant l’analyse locale. Votre mot de passe n’a pas été envoyé à Humely.', language: 'Langue', loading: 'Chargement…',
  },
  en: {
    title: 'Password Health',
    subtitle: 'Assess how strong a password is and whether it has already been exposed in a data breach.',
    localBadge: 'Local analysis',
    privacyLine: 'Your password stays in your browser.',
    label: 'Password', show: 'Show password', hide: 'Hide password', clear: 'Clear', analyze: 'Analyze security', localOnly: 'Local analysis only (no external request)',
    emptyTitle: 'Your password stays in your browser.',
    emptyBody: 'We estimate its strength locally and can check its known exposure through Pwned Passwords, without sending the password.',
    phaseAnalyzing: 'Local analysis…', phaseChecking: 'Checking exposure…', phaseDone: 'Analysis complete',
    strengthTitle: 'Strength',
    strengthLevels: { VERY_WEAK: 'Very weak', WEAK: 'Weak', FAIR: 'Fair', STRONG: 'Strong', VERY_STRONG: 'Very strong' },
    crackTime: (t) => `Local estimate of the time to crack it (offline attack, slow hashing): ${t}.`,
    exposureTitle: 'Compromised password',
    exposureNotFound: 'No match found in the Pwned Passwords dataset',
    exposureFoundTitle: 'Password already exposed',
    exposureFoundBody: 'This password appears in data from known breaches.',
    occurrences: 'Known occurrences',
    occurrencesNote: 'Number of occurrences in the Pwned Passwords data — not a number of people.',
    exposureUnavailableTitle: 'Exposure check unavailable',
    exposureUnavailableBody: 'We could not reach the checking service. Your password was not sent to Humely. Please try again in a moment.',
    exposureSkipped: 'Exposure check not performed (local mode).',
    retry: 'Try again',
    verdictTitle: 'Your security level',
    verdicts: {
      CRITICAL: { title: 'Critical', body: 'This password is compromised. Choose a new, unique password right away.' },
      REPLACE_NOW: { title: 'Replace immediately', body: 'It is strong, but it appears in known breaches: it must be replaced.' },
      REPLACE: { title: 'Replace', body: 'This password is too easy to guess. Replace it with a long, unique one.' },
      IMPROVE: { title: 'Needs improvement', body: 'This password could be found too easily. A longer, less predictable one is better.' },
      GOOD: { title: 'Good level', body: 'Good estimated strength. Keep it unique: one password per service.' },
      VERY_GOOD: { title: 'Very good level', body: 'Very good estimated strength. Keep it unique: one password per service.' },
    },
    verdictPartial: 'This result rests on strength only: exposure was not checked.',
    whyTitle: 'Why this result?',
    characteristics: {
      TOO_SHORT: 'Too short (under 8 characters)', SHORT: 'Limited length (8–11 characters)', LONG_ENOUGH: 'Good length (12–15 characters)', VERY_LONG: 'Very good length (16 characters or more)',
      REPEATED_PATTERN: 'Repeated pattern', SEQUENCE: 'Common sequence (e.g. 123 or abc)', COMMON_WORD: 'Common word or name', KEYBOARD_PATTERN: 'Keyboard pattern', DATE_PATTERN: 'Easy-to-guess date', COMMON_PASSWORD: 'Very common password',
    },
    recoTitle: 'Recommendations',
    recos: {
      CHANGE_PASSWORD: { title: 'Choose a new password', body: 'Replace it everywhere it is used with a long, unique password.' },
      CHECK_REUSE: { title: 'Check where it was reused', body: 'If you used it on several services, change it on each of them.' },
      ENABLE_MFA: { title: 'Turn on multi-factor authentication', body: 'When a service offers MFA, enable it: it protects you even if a password leaks.' },
      PASSWORD_MANAGER: { title: 'Use a password manager', body: 'It generates and remembers unique, long, random passwords.' },
      LONGER_PASSWORD: { title: 'Make it longer', body: 'Prefer a long passphrase: length matters more than symbols.' },
      AVOID_PATTERNS: { title: 'Avoid common words and sequences', body: 'Dictionary words, names, dates, keyboard runs and repeats are what attackers try first.' },
      RETRY_EXPOSURE_CHECK: { title: 'Run the exposure check again', body: 'It could not complete: try again to learn whether this password has leaked.' },
      KEEP_UNIQUE: { title: 'Keep it unique', body: 'Never reuse the same password across services.' },
    },
    priorities: { CRITICAL: 'Critical', HIGH: 'Important', MEDIUM: 'Advised', LOW: 'Good practice' },
    compromisedActionsTitle: 'Recommended action',
    compromisedActions: ['Stop using this password.', 'Replace it on the affected services.', 'Check whether it was reused elsewhere.', 'Turn on MFA.', 'Use a password manager.'],
    privacyTitle: 'Your password stays private',
    privacyBody: 'Humely never sends your password or its full hash. To check for exposure, your browser computes a SHA-1 fingerprint locally and sends only a short prefix (5 characters) to Have I Been Pwned. The final comparison happens right in your browser.',
    howTitle: 'How does it work?',
    how: ['Your password is analyzed locally.', 'Its fingerprint is computed in your browser.', 'Only a prefix of that fingerprint is used for the HIBP lookup.', 'The final comparison is done locally.', 'Humely never receives your password.'],
    limits: 'This analysis checks several security indicators, including estimated strength and presence in the Pwned Passwords dataset. No tool alone can guarantee that a password is completely safe.',
    attribution: 'Exposure check provided by Have I Been Pwned.', docs: 'Official Pwned Passwords documentation',
    disabledTitle: 'Password Health is turned off', disabledBody: 'Your organization has not enabled this feature. Contact an administrator.',
    errorTitle: 'The analysis failed', errorBody: 'An error occurred during local analysis. Your password was not sent to Humely.', language: 'Language', loading: 'Loading…',
  },
};
