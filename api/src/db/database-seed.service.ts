import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { eq, isNull } from 'drizzle-orm';
import { DatabaseService } from './database.service';
import { slugify } from '../training/slug';
import { sanitizeTemplateHtml } from '../common/html-sanitizer';
import {
  campaignEvents,
  campaignRecipients,
  campaigns,
  emailTemplates,
  employeeGroups,
  employees,
  groups,
  organizationMembers,
  organizations,
  pageTemplates,
  scenarios,
  scenarioVersions,
  trainingAssignments,
  trainingModules,
  users,
} from './schema';

const demoOrganizationId = '00000000-0000-0000-0000-000000000001';
const demoPassword = 'password';

const SYSTEM_PAGE_TEMPLATES = [
  {
    name: 'Connexion Microsoft 365',
    description: 'Réplique pédagogique d’une page de connexion Microsoft 365, formulaire neutralisé.',
    category: 'Microsoft 365',
    contentType: 'HTML' as const,
    body: `<div style="max-width:400px;margin:60px auto;padding:32px;border:1px solid #d1d1d1;border-radius:4px;font-family:Segoe UI,Arial,sans-serif;">
  <p style="font-size:20px;color:#1b1b1b;margin-bottom:24px;">Se connecter</p>
  <p style="color:#1b1b1b;margin-bottom:16px;">{{first_name}}, votre session a expiré sur le compte de {{company_name}}.</p>
  <form>
    <input type="email" name="email" placeholder="Adresse e-mail professionnelle" style="width:100%;padding:10px;margin-bottom:12px;border:1px solid #666;border-radius:2px;" />
    <input type="password" name="password" placeholder="Mot de passe" style="width:100%;padding:10px;margin-bottom:16px;border:1px solid #666;border-radius:2px;" />
    <button type="submit" style="background-color:#0067b8;color:#ffffff;padding:10px 24px;border-radius:2px;">Se connecter</button>
  </form>
</div>`,
  },
  {
    name: 'Portail RH — Authentification requise',
    description: 'Page de vérification imitant un portail RH interne, formulaire neutralisé.',
    category: 'RH',
    contentType: 'HTML' as const,
    body: `<div style="max-width:420px;margin:60px auto;padding:32px;border-radius:8px;background-color:#f4f6f8;font-family:Arial,sans-serif;">
  <p style="font-size:18px;color:#1f2937;margin-bottom:8px;">Portail RH — {{company_name}}</p>
  <p style="color:#4b5563;margin-bottom:20px;">Bonjour {{first_name}}, merci de confirmer votre identité pour accéder au document.</p>
  <form>
    <input type="text" name="employee_id" placeholder="Identifiant salarié" style="width:100%;padding:10px;margin-bottom:12px;border-radius:4px;border:1px solid #9ca3af;" />
    <input type="password" name="password" placeholder="Mot de passe" style="width:100%;padding:10px;margin-bottom:16px;border-radius:4px;border:1px solid #9ca3af;" />
    <button type="submit" style="background-color:#111827;color:#ffffff;padding:10px 24px;border-radius:4px;">Accéder au document</button>
  </form>
</div>`,
  },
  {
    name: 'Général — Vérification de compte',
    description: 'Page de vérification générique, sans identité visuelle particulière.',
    category: 'Général',
    contentType: 'HTML' as const,
    body: `<div style="max-width:420px;margin:60px auto;padding:32px;border:1px solid #e5e7eb;border-radius:8px;font-family:Arial,sans-serif;text-align:center;">
  <p style="font-size:18px;color:#111827;margin-bottom:12px;">Vérification requise</p>
  <p style="color:#4b5563;margin-bottom:20px;">{{first_name}}, merci de confirmer vos informations pour continuer.</p>
  <form>
    <input type="email" name="email" placeholder="Adresse e-mail" style="width:100%;padding:10px;margin-bottom:12px;border-radius:4px;border:1px solid #d1d5db;" />
    <button type="submit" style="background-color:#2563eb;color:#ffffff;padding:10px 24px;border-radius:4px;">Continuer</button>
  </form>
</div>`,
  },
];

const SYSTEM_EMAIL_TEMPLATES = [
  {
    name: 'Alerte sécurité générique',
    subject: 'Action requise concernant votre compte {{company_name}}',
    category: 'Général',
    contentType: 'HTML' as const,
    body: '<p>Bonjour {{first_name}},</p><p>Une activité inhabituelle a été détectée sur votre compte. Merci de vérifier votre accès dès que possible.</p><p>{{link}}</p><p>— Support {{company_name}}</p>',
  },
  {
    name: 'Facture fournisseur en attente',
    subject: 'Facture en attente — {{campaign_name}}',
    category: 'Finance',
    contentType: 'HTML' as const,
    body: '<p>Bonjour {{first_name}},</p><p>Une facture fournisseur est en attente de validation avant blocage du compte. Merci de la consulter rapidement.</p><p>{{link}}</p>',
  },
];

const SYSTEM_SCENARIOS = [
  {
    name: 'Microsoft 365 — Vérification de compte',
    category: 'Microsoft 365',
    subject: 'Action requise : votre mot de passe expire aujourd’hui',
    senderName: 'Support Microsoft 365',
    senderEmail: 'security-noreply@m1cr0soft-online.com',
    bodyHtml:
      '<p>Bonjour,</p><p>Votre mot de passe expire aujourd’hui. Pour éviter la suspension de votre compte, veuillez le renouveler immédiatement.</p><p>{{link}}</p>',
    redFlags: [
      'Nom de domaine expéditeur trompeur (m1cr0soft-online.com)',
      'Urgence artificielle ("aujourd’hui")',
      'Demande de connexion via un lien externe',
    ],
  },
  {
    name: 'Finance — Facture à valider',
    category: 'Finance',
    subject: 'Facture en attente de validation - FAC-2026-0export',
    senderName: 'Service Comptabilité',
    senderEmail: 'compta@facturation-pro-service.com',
    bodyHtml:
      '<p>Bonjour,</p><p>Une facture est en attente de validation avant blocage du compte fournisseur. Merci de la consulter avant 17h.</p><p>{{link}}</p>',
    redFlags: [
      'Expéditeur externe inhabituel pour la comptabilité',
      'Délai très court ("avant 17h")',
      'Pièce jointe ou lien non attendu',
    ],
  },
  {
    name: 'RH — Mise à jour du règlement intérieur',
    category: 'RH',
    subject: 'Nouveau document RH à signer avant vendredi',
    senderName: 'Ressources Humaines',
    senderEmail: 'rh-documents@entreprise-portail-rh.com',
    bodyHtml:
      '<p>Bonjour,</p><p>Merci de consulter et signer le nouveau règlement intérieur avant vendredi via le portail sécurisé.</p><p>{{link}}</p>',
    redFlags: [
      'Domaine externe imitant un portail RH',
      'Demande de signature électronique inhabituelle',
      'Aucune mention du nom de l’entreprise',
    ],
  },
  {
    name: 'IT — Mise à jour de sécurité critique',
    category: 'IT',
    subject: 'Alerte : mise à jour de sécurité requise sur votre poste',
    senderName: 'Support Informatique',
    senderEmail: 'it-support@helpdesk-secure-update.com',
    bodyHtml:
      '<p>Bonjour,</p><p>Une vulnérabilité critique a été détectée sur votre poste. Installez le correctif immédiatement en suivant ce lien.</p><p>{{link}}</p>',
    redFlags: [
      'Ton alarmiste ("vulnérabilité critique")',
      'Lien externe au lieu d’un déploiement centralisé habituel',
      'Adresse expéditeur hors domaine de l’entreprise',
    ],
  },
  {
    name: 'Général — Notification urgente',
    category: 'Général',
    subject: 'Notification urgente concernant votre compte',
    senderName: 'Centre de notifications',
    senderEmail: 'notifications@alertes-compte-service.com',
    bodyHtml:
      '<p>Bonjour,</p><p>Une action est requise sur votre compte. Cliquez ici pour éviter toute interruption de service.</p><p>{{link}}</p>',
    redFlags: [
      'Message générique sans nom du destinataire',
      'Vague sur la nature de l’action requise',
      'Sentiment d’urgence non justifié',
    ],
  },
];

const SYSTEM_TRAININGS = [
  {
    title: 'Reconnaître un email de phishing',
    description: 'Apprenez à repérer les signaux qui trahissent un message frauduleux : expéditeur, urgence artificielle, liens trompeurs.',
    difficulty: 'BEGINNER' as const,
    category: 'Fondamentaux',
    durationMinutes: 5,
    content: {
      steps: [
        { title: 'Vérifiez l’expéditeur', body: 'Contrôlez le domaine réel de l’expéditeur, pas seulement le nom affiché.' },
        { title: 'Repérez l’urgence artificielle', body: 'Les messages qui imposent une action immédiate sont un signal d’alerte classique.' },
        { title: 'Survolez les liens', body: 'Passez la souris sur un lien avant de cliquer pour vérifier sa véritable destination.' },
      ],
    },
    quiz: {
      questions: [
        {
          question: 'Quel est le signal le plus fiable pour détecter un email suspect ?',
          options: ['Le logo de l’entreprise', 'Le domaine réel de l’expéditeur', 'La couleur du bouton'],
          correctIndex: 1,
        },
        {
          question: 'Que faire avant de cliquer sur un lien reçu par email ?',
          options: ['Cliquer rapidement pour vérifier', 'Survoler le lien pour voir sa vraie destination', 'Transférer à un collègue'],
          correctIndex: 1,
        },
      ],
    },
  },
  {
    title: 'Bien réagir face à un email suspect',
    description: 'Les bons gestes quand un doute existe : ne pas cliquer, signaler, ne pas transférer.',
    difficulty: 'BEGINNER' as const,
    category: 'Fondamentaux',
    durationMinutes: 4,
    content: {
      steps: [
        { title: 'Ne cliquez pas', body: 'Ne cliquez sur aucun lien ni pièce jointe si un doute existe.' },
        { title: 'Signalez le message', body: 'Utilisez le bouton de signalement pour alerter l’équipe sécurité.' },
        { title: 'Ne transférez pas', body: 'Ne transférez pas le message à des collègues, cela peut propager le risque.' },
      ],
    },
    quiz: {
      questions: [
        {
          question: 'Que faire en premier si un email vous semble suspect ?',
          options: ['Le transférer à toute l’équipe', 'Ne pas cliquer et le signaler', 'Répondre pour vérifier'],
          correctIndex: 1,
        },
      ],
    },
  },
  {
    title: 'Comprendre le phishing',
    description: 'Ce qu’est le phishing, pourquoi il fonctionne et comment une attaque se déroule de l’e-mail piégé au vol d’identifiants.',
    difficulty: 'BEGINNER' as const,
    category: 'Phishing',
    durationMinutes: 6,
    content: {
      steps: [
        { title: 'Une arnaque qui vise les personnes', body: 'Le phishing (hameçonnage) consiste à se faire passer pour un tiers de confiance afin d’obtenir un clic, un mot de passe ou un paiement. Il exploite la confiance et la hâte, pas une faille technique.' },
        { title: 'Le déroulé typique', body: 'Un message crédible arrive, il crée une urgence, un lien mène vers une fausse page de connexion, puis les identifiants saisis sont récupérés et réutilisés pour accéder à vos comptes.' },
        { title: 'Pourquoi tout le monde peut être piégé', body: 'Les messages sont de plus en plus soignés et personnalisés. Se faire piéger n’est pas une faute : c’est pourquoi le réflexe de vérifier et de signaler compte plus que la vigilance parfaite.' },
      ],
    },
    quiz: {
      questions: [
        { question: 'Que cherche à obtenir un message de phishing ?', options: ['Un clic, des identifiants ou un paiement', 'Une mise à jour de votre navigateur', 'Un simple accusé de lecture'], correctIndex: 0 },
        { question: 'Pourquoi le phishing fonctionne-t-il si souvent ?', options: ['Il exploite une faille du réseau', 'Il joue sur la confiance et l’urgence', 'Il ne concerne que les débutants'], correctIndex: 1 },
      ],
    },
  },
  {
    title: 'Sécuriser ses mots de passe',
    description: 'Créer des mots de passe robustes, ne pas les réutiliser et adopter un gestionnaire de mots de passe.',
    difficulty: 'BEGINNER' as const,
    category: 'Mots de passe',
    durationMinutes: 6,
    content: {
      steps: [
        { title: 'Longueur avant complexité', body: 'Une phrase de passe longue (quatre mots au hasard ou plus) est plus difficile à deviner qu’un mot court rempli de symboles.' },
        { title: 'Un mot de passe par service', body: 'Réutiliser un mot de passe transforme une fuite chez un site en accès à tous vos comptes. Chaque service doit avoir son propre mot de passe.' },
        { title: 'Utilisez un gestionnaire', body: 'Un gestionnaire de mots de passe génère et retient des mots de passe uniques à votre place, et ne les remplit que sur le bon site, ce qui limite aussi le phishing.' },
      ],
    },
    quiz: {
      questions: [
        { question: 'Quel mot de passe est le plus robuste ?', options: ['P@ssw0rd!', 'Une phrase de passe longue de plusieurs mots aléatoires', 'Le prénom de votre enfant suivi d’un chiffre'], correctIndex: 1 },
        { question: 'Pourquoi ne pas réutiliser un mot de passe ?', options: ['Il expire plus vite', 'Une fuite sur un site expose tous vos autres comptes', 'Cela ralentit la connexion'], correctIndex: 1 },
      ],
    },
  },
  {
    title: 'Comprendre le MFA',
    description: 'L’authentification multifacteur : pourquoi elle bloque la plupart des prises de contrôle de compte et comment l’utiliser sans se faire piéger.',
    difficulty: 'BEGINNER' as const,
    category: 'Authentification (MFA)',
    durationMinutes: 5,
    content: {
      steps: [
        { title: 'Une deuxième preuve', body: 'Le MFA ajoute à votre mot de passe une seconde preuve (application, clé de sécurité, code). Même avec votre mot de passe, un attaquant ne peut pas se connecter.' },
        { title: 'Préférez l’application ou la clé', body: 'Les codes reçus par SMS sont mieux que rien, mais une application d’authentification ou une clé de sécurité est bien plus résistante.' },
        { title: 'Refusez les demandes inattendues', body: 'Si vous recevez une demande de validation que vous n’avez pas déclenchée, refusez-la et prévenez l’équipe sécurité : quelqu’un connaît probablement votre mot de passe.' },
      ],
    },
    quiz: {
      questions: [
        { question: 'Que protège le MFA ?', options: ['Il empêche l’accès même si le mot de passe est volé', 'Il chiffre vos e-mails', 'Il supprime les virus'], correctIndex: 0 },
        { question: 'Vous recevez une demande de validation MFA que vous n’avez pas lancée. Que faites-vous ?', options: ['Vous acceptez pour que ça s’arrête', 'Vous refusez et vous prévenez la sécurité', 'Vous ignorez sans rien dire'], correctIndex: 1 },
      ],
    },
  },
  {
    title: 'Les risques de l’ingénierie sociale',
    description: 'Comment les attaquants manipulent par téléphone, message ou en personne, et comment garder la main sur une demande inhabituelle.',
    difficulty: 'INTERMEDIATE' as const,
    category: 'Ingénierie sociale',
    durationMinutes: 7,
    content: {
      steps: [
        { title: 'Manipuler plutôt que pirater', body: 'L’ingénierie sociale exploite l’autorité, l’urgence, la sympathie ou la peur pour obtenir une information ou une action, par téléphone, message ou même en face à face.' },
        { title: 'Repérez la pression', body: 'Un interlocuteur qui impose de faire vite, de garder le secret ou de contourner la procédure vous met sous pression volontairement : c’est le signal d’alerte.' },
        { title: 'Vérifiez par un autre canal', body: 'Face à une demande inhabituelle (virement, accès, données), rappelez la personne sur un numéro connu ou passez par un autre canal avant d’agir.' },
      ],
    },
    quiz: {
      questions: [
        { question: 'Quel est le signal d’alerte le plus courant d’une manipulation ?', options: ['Une demande polie', 'Une pression pour agir vite et en secret', 'Un message avec une pièce jointe'], correctIndex: 1 },
        { question: 'Une demande de virement urgent arrive de la « direction ». Que faites-vous ?', options: ['Vous exécutez pour ne pas la retarder', 'Vous vérifiez par un autre canal avant d’agir', 'Vous répondez par e-mail pour confirmer'], correctIndex: 1 },
      ],
    },
  },
];

@Injectable()
export class DatabaseSeedService implements OnModuleInit {
  private readonly logger = new Logger(DatabaseSeedService.name);

  constructor(private readonly database: DatabaseService) {}

  async onModuleInit() {
    if (!this.database.enabled) return;

    await this.seedSystemScenarios();
    await this.seedSystemTrainings();
    await this.seedSystemPageTemplates();
    await this.seedSystemEmailTemplates();
    // The demo organisation comes with a platform-admin account whose password is in this file: local development only, never
    // by default — a fresh production database must not get it. SEED_DEMO_DATA=true opts in (api/.env in development).
    if (process.env.SEED_DEMO_DATA === 'true') await this.seedDemoOrganization();
  }

  private async seedSystemPageTemplates() {
    const [existing] = await this.database.client.select({ id: pageTemplates.id }).from(pageTemplates).where(isNull(pageTemplates.organizationId));
    if (existing) return;

    await this.database.client.insert(pageTemplates).values(
      SYSTEM_PAGE_TEMPLATES.map((template) => ({ ...template, body: sanitizeTemplateHtml(template.body) })),
    );
    this.logger.log('Seeded system page template library.');
  }

  private async seedSystemEmailTemplates() {
    const [existing] = await this.database.client.select({ id: emailTemplates.id }).from(emailTemplates).where(isNull(emailTemplates.organizationId));
    if (existing) return;

    await this.database.client.insert(emailTemplates).values(
      SYSTEM_EMAIL_TEMPLATES.map((template) => ({ ...template, body: sanitizeTemplateHtml(template.body) })),
    );
    this.logger.log('Seeded system email template library.');
  }

  /** Every seeded scenario needs a real, immutable v1 PUBLISHED version the moment it exists —
   * campaign creation now refuses any scenario without one (see CampaignsService.create), so a
   * scenario seeded without a version would be silently unusable on a fresh database. Mirrors
   * exactly what migration 0006's backfill did for pre-existing data. */
  private async seedSystemScenarios() {
    const [existing] = await this.database.client
      .select({ id: scenarios.id })
      .from(scenarios)
      .where(isNull(scenarios.organizationId));
    if (existing) return;

    const inserted = await this.database.client
      .insert(scenarios)
      .values(SYSTEM_SCENARIOS.map((scenario) => ({ ...scenario, source: 'SYSTEM' as const, status: 'PUBLISHED' as const })))
      .returning();

    for (const scenario of inserted) {
      const [version] = await this.database.client
        .insert(scenarioVersions)
        .values({
          scenarioId: scenario.id,
          versionNumber: 1,
          status: 'PUBLISHED',
          name: scenario.name,
          category: scenario.category,
          difficulty: scenario.difficulty,
          objective: scenario.objective,
          subject: scenario.subject,
          senderName: scenario.senderName,
          senderEmail: scenario.senderEmail,
          bodyHtml: scenario.bodyHtml,
          redFlags: scenario.redFlags,
          trainingId: scenario.trainingId,
          publishedAt: scenario.createdAt,
        })
        .returning();
      await this.database.client.update(scenarios).set({ publishedVersionId: version.id }).where(eq(scenarios.id, scenario.id));
    }
    this.logger.log('Seeded system scenario library.');
  }

  /** Idempotent: a Humely course is matched by title, so re-running never duplicates one, and a course already in place is only completed, never overwritten. */
  private async seedSystemTrainings() {
    const platform = await this.database.client
      .select({ id: trainingModules.id, title: trainingModules.title, description: trainingModules.description, difficulty: trainingModules.difficulty })
      .from(trainingModules)
      .where(isNull(trainingModules.organizationId));
    const byTitle = new Map(platform.map((row) => [row.title, row]));

    let created = 0;
    for (const training of SYSTEM_TRAININGS) {
      const existing = byTitle.get(training.title);
      if (existing) {
        if (existing.description === '' || existing.difficulty === null) {
          await this.database.client
            .update(trainingModules)
            .set({ description: existing.description === '' ? training.description : existing.description, difficulty: existing.difficulty ?? training.difficulty })
            .where(eq(trainingModules.id, existing.id));
        }
        continue;
      }
      await this.database.client.insert(trainingModules).values({
        organizationId: null,
        scope: 'PLATFORM',
        status: 'PUBLISHED',
        publishedAt: new Date(),
        slug: slugify(training.title),
        ...training,
      });
      created += 1;
    }
    if (created > 0) this.logger.log(`Seeded ${created} Humely training course(s).`);
  }

  private async seedDemoOrganization() {
    const [organization] = await this.database.client
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.id, demoOrganizationId));

    if (organization) return;

    await this.database.client.insert(organizations).values({
      id: demoOrganizationId,
      name: 'Humely Demo',
      slug: 'humely-demo',
      country: 'FR',
      timezone: 'Europe/Paris',
      onboardingCompletedAt: new Date(),
    });

    const passwordHash = await bcrypt.hash(demoPassword, 10);
    const [owner, admin, analyst] = await this.database.client
      .insert(users)
      .values([
        { organizationId: demoOrganizationId, email: 'clara@humely.io', name: 'Clara Dupont', firstName: 'Clara', lastName: 'Dupont', passwordHash, role: 'OWNER', isPlatformAdmin: true, canCreateOrganizations: true },
        { organizationId: demoOrganizationId, email: 'admin@humely.io', name: 'Adam Petit', firstName: 'Adam', lastName: 'Petit', passwordHash, role: 'ADMIN' },
        { organizationId: demoOrganizationId, email: 'analyst@humely.io', name: 'Ana Leroy', firstName: 'Ana', lastName: 'Leroy', passwordHash, role: 'ANALYST' },
      ])
      .returning();

    // Every account needs a matching organization_members row — see docs/architecture/multi-tenancy.md
    // §3/§10: role/permissions are resolved from this table, not from users.role, on every request.
    await this.database.client.insert(organizationMembers).values([
      { organizationId: demoOrganizationId, userId: owner.id, role: 'OWNER' },
      { organizationId: demoOrganizationId, userId: admin.id, role: 'ADMIN' },
      { organizationId: demoOrganizationId, userId: analyst.id, role: 'ANALYST' },
    ]);

    const [financeGroup, itGroup, directionGroup] = await this.database.client
      .insert(groups)
      .values([
        { organizationId: demoOrganizationId, name: 'Finance' },
        { organizationId: demoOrganizationId, name: 'IT' },
        { organizationId: demoOrganizationId, name: 'Direction' },
      ])
      .returning();

    const employeeSeed = [
      { email: 'alice.martin@humely-demo.fr', firstName: 'Alice', lastName: 'Martin', groupId: financeGroup.id },
      { email: 'bruno.roux@humely-demo.fr', firstName: 'Bruno', lastName: 'Roux', groupId: financeGroup.id },
      { email: 'chloe.simon@humely-demo.fr', firstName: 'Chloé', lastName: 'Simon', groupId: itGroup.id },
      { email: 'david.morel@humely-demo.fr', firstName: 'David', lastName: 'Morel', groupId: itGroup.id },
      { email: 'emma.girard@humely-demo.fr', firstName: 'Emma', lastName: 'Girard', groupId: directionGroup.id },
      { email: 'felix.bonnet@humely-demo.fr', firstName: 'Félix', lastName: 'Bonnet', groupId: directionGroup.id },
      { email: 'gabrielle.dupuis@humely-demo.fr', firstName: 'Gabrielle', lastName: 'Dupuis', groupId: financeGroup.id },
      { email: 'hugo.lefevre@humely-demo.fr', firstName: 'Hugo', lastName: 'Lefèvre', groupId: itGroup.id },
      { email: 'ines.faure@humely-demo.fr', firstName: 'Inès', lastName: 'Faure', groupId: null },
      { email: 'julien.blanc@humely-demo.fr', firstName: 'Julien', lastName: 'Blanc', groupId: null },
    ];

    const insertedEmployees = await this.database.client
      .insert(employees)
      .values(employeeSeed.map(({ email, firstName, lastName }) => ({ organizationId: demoOrganizationId, email, firstName, lastName })))
      .returning();

    await this.database.client.insert(employeeGroups).values(
      insertedEmployees
        .map((employee, index) => ({ employeeId: employee.id, groupId: employeeSeed[index].groupId }))
        .filter((row): row is { employeeId: string; groupId: string } => Boolean(row.groupId)),
    );

    const [msScenario] = await this.database.client
      .select()
      .from(scenarios)
      .where(isNull(scenarios.organizationId))
      .limit(1);
    const [training] = await this.database.client
      .select()
      .from(trainingModules)
      .where(isNull(trainingModules.organizationId))
      .limit(1);

    await this.seedCampaignHistory(insertedEmployees, msScenario, training, owner.id);

    this.logger.log('Seeded demo organization with employees, groups and campaign history.');
  }

  private async seedCampaignHistory(
    demoEmployees: (typeof employees.$inferSelect)[],
    scenario: typeof scenarios.$inferSelect,
    training: typeof trainingModules.$inferSelect,
    ownerId: string,
  ) {
    const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);

    const [completedCampaign] = await this.database.client
      .insert(campaigns)
      .values({
        organizationId: demoOrganizationId,
        name: 'Campagne rentrée — Microsoft 365',
        objective: 'REDUCE_CLICKS',
        scenarioId: scenario.id,
        scenarioVersionId: scenario.publishedVersionId,
        trainingId: training.id,
        status: 'COMPLETED',
        createdBy: ownerId,
        startedAt: daysAgo(20),
        completedAt: daysAgo(20),
      })
      .returning();

    const recipients = await this.database.client
      .insert(campaignRecipients)
      .values(
        demoEmployees.map((employee) => ({
          campaignId: completedCampaign.id,
          employeeId: employee.id,
          status: 'SENT' as const,
          trackingTokenHash: `seed-${employee.id}`,
          sentAt: daysAgo(20),
        })),
      )
      .returning();

    const events: (typeof campaignEvents.$inferInsert)[] = [];
    recipients.forEach((recipient, index) => {
      const sentAt = daysAgo(20);
      events.push({
        organizationId: demoOrganizationId,
        campaignId: completedCampaign.id,
        campaignRecipientId: recipient.id,
        employeeId: recipient.employeeId,
        eventType: 'SENT',
        occurredAt: sentAt,
      });

      // Roughly a third click, and about a third of those go on to report it — enough
      // variance for the dashboard trend chart to look like a real, imperfect cohort.
      if (index % 3 === 0) {
        events.push({
          organizationId: demoOrganizationId,
          campaignId: completedCampaign.id,
          campaignRecipientId: recipient.id,
          employeeId: recipient.employeeId,
          eventType: 'CLICKED',
          occurredAt: daysAgo(19),
        });
      } else if (index % 2 === 0) {
        events.push({
          organizationId: demoOrganizationId,
          campaignId: completedCampaign.id,
          campaignRecipientId: recipient.id,
          employeeId: recipient.employeeId,
          eventType: 'REPORTED',
          occurredAt: daysAgo(19),
        });
      }
    });
    await this.database.client.insert(campaignEvents).values(events);

    await this.database.client.insert(trainingAssignments).values(
      recipients.slice(0, 6).map((recipient, index) => ({
        organizationId: demoOrganizationId,
        trainingId: training.id,
        employeeId: recipient.employeeId,
        campaignId: completedCampaign.id,
        status: index < 5 ? ('COMPLETED' as const) : ('ASSIGNED' as const),
        completedAt: index < 5 ? daysAgo(18) : null,
        score: index < 5 ? 80 + index * 3 : null,
        createdAt: daysAgo(19),
      })),
    );

    await this.database.client.insert(campaigns).values({
      organizationId: demoOrganizationId,
      name: 'Sensibilisation RH — vague 2',
      objective: 'IMPROVE_REPORTING',
      scenarioId: scenario.id,
      scenarioVersionId: scenario.publishedVersionId,
      trainingId: training.id,
      status: 'DRAFT',
      createdBy: ownerId,
    });
  }
}
