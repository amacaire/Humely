import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { eq, isNull } from 'drizzle-orm';
import { DatabaseService } from './database.service';
import { sanitizeTemplateHtml } from '../common/html-sanitizer';
import {
  campaignEvents,
  campaignRecipients,
  campaigns,
  emailTemplates,
  employeeGroups,
  employees,
  groups,
  organizations,
  pageTemplates,
  scenarios,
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
    await this.seedDemoOrganization();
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

  private async seedSystemScenarios() {
    const [existing] = await this.database.client
      .select({ id: scenarios.id })
      .from(scenarios)
      .where(isNull(scenarios.organizationId));
    if (existing) return;

    await this.database.client.insert(scenarios).values(
      SYSTEM_SCENARIOS.map((scenario) => ({ ...scenario, source: 'SYSTEM' as const })),
    );
    this.logger.log('Seeded system scenario library.');
  }

  private async seedSystemTrainings() {
    const [existing] = await this.database.client
      .select({ id: trainingModules.id })
      .from(trainingModules)
      .where(isNull(trainingModules.organizationId));
    if (existing) return;

    await this.database.client.insert(trainingModules).values(SYSTEM_TRAININGS);
    this.logger.log('Seeded system training modules.');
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
      industry: 'Services numériques',
      companySize: '11-50',
      country: 'FR',
      timezone: 'Europe/Paris',
      onboardingCompletedAt: new Date(),
    });

    const passwordHash = await bcrypt.hash(demoPassword, 10);
    const [owner, , ] = await this.database.client
      .insert(users)
      .values([
        { organizationId: demoOrganizationId, email: 'clara@humely.io', name: 'Clara Dupont', passwordHash, role: 'OWNER', isPlatformAdmin: true },
        { organizationId: demoOrganizationId, email: 'admin@humely.io', name: 'Adam Petit', passwordHash, role: 'ADMIN' },
        { organizationId: demoOrganizationId, email: 'analyst@humely.io', name: 'Ana Leroy', passwordHash, role: 'ANALYST' },
      ])
      .returning();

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
      trainingId: training.id,
      status: 'DRAFT',
      createdBy: ownerId,
    });
  }
}
