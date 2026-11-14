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
    alt: 'La vue d’ensemble du risque humain : compétences par thème en trois bandes et action prioritaire.',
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
    alt: 'Le rapport d’une campagne de simulation : envoyés, ouvertures, clics, saisies d’identifiants et signalements.',
    caption: `Capture de l’application : le rapport d’une campagne. ${DEMO}`,
  },
  'dashboard-overview': {
    file: 'dashboard-overview.png',
    alt: 'Le tableau de bord de Humely : score de vigilance, actions à mener, groupes les plus exposés, couverture, formations et niveau de risque humain.',
    caption: `Capture de l’application : le tableau de bord. ${DEMO}`,
  },
  'course-detail': {
    file: 'course-detail.jpg',
    alt: 'La fiche d’un cours de la bibliothèque : illustration, thème, durée de 8 minutes, niveau débutant, description et actions « Assigner à des employés », « Voir les résultats » et « Commencer le cours ».',
    caption: `Capture de l’application : la fiche d’un cours de la bibliothèque. ${DEMO}`,
  },
  'training-report': {
    file: 'training-report.jpg',
    alt: 'Le rapport de formation : qui a terminé, qui n’a pas commencé, et avec quelle note.',
    caption: `Capture de l’application : le rapport de formation. ${DEMO}`,
  },
  'risk-actions': {
    file: 'risk-actions.jpg',
    alt: 'Les actions prioritaires du risque humain : quoi faire, dans quel ordre, pour combien de personnes, avec les chiffres qui déclenchent chaque action.',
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
