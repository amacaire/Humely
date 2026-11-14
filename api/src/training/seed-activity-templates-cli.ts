import { and, eq } from 'drizzle-orm';
import { db, pgClient } from '../db';
import { courseActivityTemplates, trainingModules, trainingVersions } from '../db/schema';
import { instantiateActivity, validateParameters, type ActivityParameter } from './course-activity';
import type { CourseDocument, CourseItem } from './course-content';

/**
 * One-off, idempotent: the interactive activities already published in Humely's own courses become the first templates of the library, PUBLISHED, so organisations can
 * pick them without being able to edit them. The content is copied exactly as it is in the course; the few customisable values are named from the literal text they stand for
 * (training/course-activity.ts). A template whose title already exists is left alone. Dry run by default; --apply to write.
 *   npx ts-node -r dotenv/config -r tsconfig-paths/register src/training/seed-activity-templates-cli.ts [--apply]
 */

type Seed = {
  course: string;
  itemId: string;
  title: string;
  description: string;
  objective: string;
  category: string;
  difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  durationMinutes: number;
  parameters: unknown[];
};

const FRAUD = 'Comment déjouer la fraude au président et le faux RIB ?';
const PHISHING = 'Comprendre le phishing';
const PASSWORDS = 'Comment créer une phrase de passe solide et facile à retenir ?';

const president = { key: 'dirigeant', label: 'Nom du dirigeant', hint: 'Le « président » dont le message est imité.', kind: 'person', defaultValue: 'Alexandre Petit', aliases: [{ literal: 'a.petit', pattern: '{initial:lower}.{last:ascii:lower}' }] };
const domain = { key: 'domaine', label: 'Nom de domaine de votre entreprise', hint: 'Sans extension, par exemple « acme » pour acme.fr.', kind: 'text', defaultValue: 'entreprise-groupe', maxLength: 40, aliases: [] };

const SEEDS: Seed[] = [
  { course: PHISHING, itemId: 'hotspot-email', title: 'E-mail « du service RH » à examiner', description: 'Un e-mail urgent qui prétend venir des RH : l’apprenant clique sur ce qui lui paraît suspect et découvre pourquoi.', objective: 'Repérer les indices d’un e-mail de phishing : adresse de l’expéditeur, urgence, menace, lien trompeur.', category: 'Phishing', difficulty: 'BEGINNER', durationMinutes: 3, parameters: [] },
  { course: PHISHING, itemId: 'hotspot-email-tour', title: 'Les indices d’un e-mail piégé, pas à pas', description: 'Une visite guidée et animée du même e-mail, indice par indice, pour comprendre ce qui aurait dû alerter.', objective: 'Comprendre pourquoi chaque indice d’un e-mail piégé aurait dû alerter.', category: 'Phishing', difficulty: 'BEGINNER', durationMinutes: 2, parameters: [] },
  { course: FRAUD, itemId: 'signaux-hotspot', title: 'Fraude au président : le message de 17 h 12', description: 'Un e-mail du « président » qui réclame un virement urgent et confidentiel : l’apprenant clique sur chaque passage qui devrait le faire réagir.', objective: 'Reconnaître les leviers d’une fraude au président : urgence, secret, nouveau bénéficiaire, vérification empêchée.', category: 'Ingénierie sociale', difficulty: 'INTERMEDIATE', durationMinutes: 4, parameters: [president, domain] },
  { course: FRAUD, itemId: 'defense-scenario', title: 'Fraude au président : décider sous pression', description: 'Une situation en plusieurs étapes, où l’on relance, on contourne la procédure ou on vérifie : chaque choix a sa conséquence.', objective: 'Savoir résister à la pression et vérifier par un autre canal avant tout virement inhabituel.', category: 'Ingénierie sociale', difficulty: 'INTERMEDIATE', durationMinutes: 5, parameters: [president, { key: 'comptable', label: 'Nom de la personne qui traite les paiements', hint: '', kind: 'person', defaultValue: 'Sophie Marchand', aliases: [] }, domain] },
  { course: FRAUD, itemId: 'inbox-1', title: 'Boîte mail : le paiement à détourner', description: 'Cinq messages dans une boîte de réception, dont une tentative de détournement de paiement : l’apprenant ouvre, inspecte les pièces jointes et les liens, puis signale.', objective: 'Repérer, parmi plusieurs messages, la demande de paiement frauduleuse, en inspectant adresses, pièces jointes et liens.', category: 'Ingénierie sociale', difficulty: 'INTERMEDIATE', durationMinutes: 8, parameters: [
    { ...president, aliases: [{ literal: 'a.petit', pattern: '{initial:lower}.{last:ascii:lower}' }, { literal: 'Alexandre', pattern: '{first}' }] },
    { key: 'comptable', label: 'Nom de la personne qui traite les paiements', hint: '', kind: 'person', defaultValue: 'Sophie Marchand', aliases: [{ literal: 'sophie.marchand', pattern: '{first:ascii:lower}.{last:ascii:lower}' }, { literal: 'Sophie', pattern: '{first}' }] },
    { key: 'entreprise', label: 'Nom de votre entreprise', hint: 'Tel qu’il apparaît dans les messages.', kind: 'text', defaultValue: 'Entreprise Groupe', maxLength: 40, aliases: [] },
    domain,
  ] },
  { course: PASSWORDS, itemId: 'game_secrets_familles', title: 'Solide ou piégé ? Les familles de mots de passe', description: 'Six exemples à relier à la famille de secret à laquelle ils appartiennent : du mot court plein de symboles à la phrase de passe.', objective: 'Distinguer un mot de passe réellement solide d’un mot de passe qui n’en a que l’air.', category: 'Mots de passe', difficulty: 'BEGINNER', durationMinutes: 4, parameters: [] },
  { course: PASSWORDS, itemId: 'simulateur-mdp', title: 'Combien de temps pour trouver un mot de passe ?', description: 'Un simulateur qui compare trois secrets et montre le temps nécessaire pour les deviner.', objective: 'Comprendre pourquoi la longueur d’un mot de passe compte plus que sa complexité apparente.', category: 'Mots de passe', difficulty: 'BEGINNER', durationMinutes: 3, parameters: [] },
];

async function main() {
  const apply = process.argv.includes('--apply');
  let failures = 0;
  try {
    for (const seed of SEEDS) {
      const [course] = await db.select({ versionId: trainingModules.publishedVersionId }).from(trainingModules).where(and(eq(trainingModules.scope, 'PLATFORM'), eq(trainingModules.title, seed.course), eq(trainingModules.status, 'PUBLISHED')));
      const [version] = course?.versionId ? await db.select({ content: trainingVersions.content }).from(trainingVersions).where(eq(trainingVersions.id, course.versionId)) : [];
      const item = (version?.content as CourseDocument | undefined)?.sections.flatMap((s) => s.items).find((i) => i.id === seed.itemId);
      if (!item) { console.log(`- "${seed.title}": NOT FOUND (${seed.course} / ${seed.itemId})`); failures += 1; continue; }
      let parameters: ActivityParameter[];
      try {
        parameters = validateParameters(seed.parameters, item);
        instantiateActivity(item as CourseItem, parameters, {}, 'preview');
      } catch (error) { console.log(`- "${seed.title}": INVALID — ${(error as Error).message}`); failures += 1; continue; }
      const [existing] = await db.select({ id: courseActivityTemplates.id }).from(courseActivityTemplates).where(eq(courseActivityTemplates.title, seed.title));
      if (existing) { console.log(`- "${seed.title}": already in the library.`); continue; }
      console.log(`- "${seed.title}": ${item.type}, ${parameters.length} parameter(s)${apply ? ' — creating' : ''}`);
      if (!apply) continue;
      await db.insert(courseActivityTemplates).values({ kind: item.type, title: seed.title, description: seed.description, objective: seed.objective, category: seed.category, difficulty: seed.difficulty, durationMinutes: seed.durationMinutes, status: 'PUBLISHED', content: item, parameters, publishedAt: new Date() });
    }
    if (!apply) console.log('Dry run: nothing changed. Re-run with --apply.');
  } finally {
    await pgClient.end({ timeout: 5 });
  }
  if (failures > 0) { console.error(`${failures} template(s) could not be prepared.`); process.exitCode = 1; }
}

void main();
