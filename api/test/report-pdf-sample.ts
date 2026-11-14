// Writes ONE organisation report built from a large SYNTHETIC data set (no database, no network, nothing real): 14 campaigns over the
// 90 days, 10 groups, ~90 people per campaign, mixed scenarios and difficulties, a pilot too small to conclude, a campaign without a
// simulation page, a comparison with the previous period, follow-up trainings and excluded interactions. To see what a rich report looks like.
//
//   cd api && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node10","ignoreDeprecations":"6.0","resolvePackageJsonExports":false,"resolvePackageJsonImports":false}' \
//     npx ts-node --transpile-only test/report-pdf-sample.ts /chemin/rapport-exemple.pdf
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildReportModel } from '../src/reports/pdf/report-content';
import { buildOverviewFixture, type FixtureCampaign, type FixtureScenario } from '../src/reports/pdf/fixtures';
import { renderReport } from '../src/reports/pdf/render';
import { brandAsset } from '../src/reports/pdf/theme';

const out = resolve(process.argv[2] ?? 'rapport-exemple-donnees-fictives.pdf');
const generatedAt = new Date('2026-11-14T15:21:00Z');

const lure = (name: string, category: string, difficulty: string, subject: string, senderName: string, redFlags: string[]): FixtureScenario => ({ name, category, difficulty, subject, senderName, redFlags });
const LURES = {
  facture: lure('Facture fournisseur à valider', 'FACTURATION', 'MEDIUM', 'Facture n° 2026-0412 en attente de validation', 'Comptabilité fournisseurs', ['Adresse d’expéditeur au domaine modifié', 'Urgence de paiement', 'Lien vers un domaine inconnu']),
  colis: lure('Colis en attente de livraison', 'LIVRAISON', 'EASY', 'Votre colis est bloqué en entrepôt', 'Service Livraison', ['URL suspecte', 'Frais de douane inattendus']),
  m365: lure('Mise à jour de votre messagerie', 'MICROSOFT_365', 'HARD', 'Action requise : votre boîte aux lettres arrive à saturation', 'Support Microsoft 365', ['Demande de connexion depuis un lien', 'Ton alarmiste']),
  rh: lure('Revalorisation salariale — document à signer', 'RH', 'HARD', 'Votre avenant de revalorisation est disponible', 'Ressources humaines', ['Document à signer hors outil habituel', 'Sujet très attractif']),
  direction: lure('Demande urgente de la direction', 'DIRECTION', 'EXPERT', 'Urgent — merci de traiter avant midi', 'Direction générale', ['Demande de virement confidentielle', 'Contournement des procédures', 'Adresse d’expédition externe']),
  partage: lure('Document partagé à consulter', 'COLLABORATION', 'EASY', 'Marie vous a partagé un document', 'Partage de documents', ['Lien de partage non attendu']),
  it: lure('Réinitialisation de mot de passe', 'IT', 'MEDIUM', 'Votre mot de passe expire dans 24 h', 'Support informatique', ['Expiration imminente', 'Formulaire de connexion sur un domaine inconnu']),
  banque: lure('Alerte sur votre compte professionnel', 'FINANCE', 'MEDIUM', 'Activité inhabituelle détectée sur votre compte', 'Banque entreprise', ['Menace de blocage', 'Lien vers une fausse page de connexion']),
};

const GROUPS: Array<[string, number]> = [['Comptabilité', 9], ['Commercial', 14], ['Support client', 12], ['Direction', 6], ['Ressources humaines', 6], ['Bureau d’études', 10], ['Logistique', 12], ['Marketing', 7], ['Juridique', 5], ['Informatique', 9]];
const ordered: string[][] = GROUPS.flatMap(([name, n]) => Array.from({ length: n }, () => [name]));
// Recipients are mixed (deterministic shuffle): the campaigns' outcomes are spread by position, so groups must not be contiguous.
let seed = 20260514;
const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const people: string[][] = [...ordered].sort(() => rand() - 0.5);
// A few people belong to two groups, as in real life.
people[3] = [...people[3], 'Direction'].filter((g, i, a) => a.indexOf(g) === i);
people[40] = [...people[40], 'Support client'].filter((g, i, a) => a.indexOf(g) === i);

const days = (n: number) => new Date(Date.UTC(2026, 7, 17, 9, 30) + n * 86400000).toISOString();
const campaign = (i: number, name: string, scenario: FixtureScenario, over: Partial<FixtureCampaign>): FixtureCampaign => ({
  id: `s${i}`, name, startedAt: days(i * 6 + (i % 3)), scenario, landing: true, recipients: people.length, groups: people, spread: {},
  clickDelays: [2, 4, 7, 11, 15, 22, 35, 48, 75, 130, 260, 640, 1500], reportDelays: [6, 12, 19, 28, 45, 70, 110, 240, 600], ...over,
});

const campaigns: FixtureCampaign[] = [
  campaign(0, 'Rentrée — facture fournisseur', LURES.facture, { spread: { reportedFirst: 6, clickedThenReported: 3, clicked: 22, submittedThenReported: 1, submitted: 6, openedOnly: 24 } }),
  campaign(1, 'Colis de fin d’été', LURES.colis, { spread: { reportedFirst: 8, clickedThenReported: 4, clicked: 18, submittedThenReported: 1, submitted: 4, openedOnly: 22 } }),
  campaign(2, 'Messagerie saturée', LURES.m365, { spread: { reportedFirst: 7, clickedThenReported: 3, clicked: 20, submittedThenReported: 2, submitted: 7, openedOnly: 20 } }),
  campaign(3, 'Document RH à signer', LURES.rh, { spread: { reportedFirst: 9, clickedThenReported: 5, clicked: 24, submittedThenReported: 2, submitted: 8, openedOnly: 18 } }),
  campaign(4, 'Demande urgente du directeur', LURES.direction, { recipients: 60, groups: people.slice(0, 60), spread: { reportedFirst: 7, clickedThenReported: 2, clicked: 11, submittedThenReported: 1, submitted: 3, openedOnly: 14 } }),
  campaign(5, 'Partage de document', LURES.partage, { spread: { reportedFirst: 12, clickedThenReported: 4, clicked: 14, submittedThenReported: 0, submitted: 2, openedOnly: 24 } }),
  campaign(6, 'Mot de passe expiré', LURES.it, { spread: { reportedFirst: 14, clickedThenReported: 5, clicked: 15, submittedThenReported: 1, submitted: 3, openedOnly: 22 } }),
  campaign(7, 'Alerte compte professionnel', LURES.banque, { landing: false, spread: { reportedFirst: 13, clickedThenReported: 4, clicked: 16, openedOnly: 24 } }),
  campaign(8, 'Facture fournisseur — 2e vague', LURES.facture, { spread: { reportedFirst: 16, clickedThenReported: 6, clicked: 12, submittedThenReported: 1, submitted: 2, openedOnly: 26 } }),
  campaign(9, 'Colis de Noël', LURES.colis, { spread: { reportedFirst: 18, clickedThenReported: 5, clicked: 9, submittedThenReported: 0, submitted: 1, openedOnly: 28 } }),
  campaign(10, 'Messagerie — version renforcée', LURES.m365, { spread: { reportedFirst: 17, clickedThenReported: 6, clicked: 13, submittedThenReported: 1, submitted: 3, openedOnly: 24 } }),
  campaign(11, 'Revalorisation salariale', LURES.rh, { recipients: 24, groups: people.slice(0, 24), spread: { reportedFirst: 6, clickedThenReported: 2, clicked: 6, submitted: 1, openedOnly: 7 } }),
  campaign(12, 'Alerte direction — comité exécutif', LURES.direction, { recipients: 14, groups: people.slice(0, 14), spread: { reportedFirst: 5, clickedThenReported: 1, clicked: 2, openedOnly: 4 } }),
  campaign(13, 'Pilote — équipe projet', LURES.partage, { recipients: 4, groups: [['Bureau d’études']], spread: { clicked: 1, reportedFirst: 1 } }),
];

const overview = buildOverviewFixture({
  organization: 'Delmas Ingénierie',
  campaigns,
  previous: { sent: 410, participants: 82, campaigns: 6, clickRate: 0.31, submissionRate: 0.09, reportRate: 0.07, awarenessScore: 66 },
  followUp: [
    { title: 'Reconnaître un e-mail frauduleux', assigned: 48, completed: 39 },
    { title: 'Mots de passe et double authentification', assigned: 31, completed: 22 },
    { title: 'Que faire en cas de doute ?', assigned: 26, completed: 24 },
  ],
  excluded: { automated: 41, late: 9, afterReveal: 5 },
});

async function main() {
  const model = buildReportModel(overview, { generatedAt });
  const pdf = await renderReport(model, { logo: null, generatedAt, timeZone: overview.timeZone, organizationName: overview.organization.name });
  writeFileSync(out, pdf);
  console.log(`${out} — ${pdf.length} octets, sections : ${model.sections.map((s) => s.id).join(', ')} (logos de marque : ${brandAsset('humely-logo-shield.png') ? 'ok' : 'absents'})`);
}
void main();
