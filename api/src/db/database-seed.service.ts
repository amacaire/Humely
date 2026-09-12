import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { eq, isNull } from 'drizzle-orm';
import { DatabaseService } from './database.service';
import {
  campaignEvents,
  campaignRecipients,
  campaigns,
  employeeGroups,
  employees,
  groups,
  organizations,
  scenarios,
  trainingAssignments,
  trainingModules,
  users,
} from './schema';

const demoOrganizationId = '00000000-0000-0000-0000-000000000001';
const demoPassword = 'password';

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
    await this.seedDemoOrganization();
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
      name: 'PhishAware Demo',
      slug: 'phishaware-demo',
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
        { organizationId: demoOrganizationId, email: 'clara@phishaware.fr', name: 'Clara Dupont', passwordHash, role: 'OWNER' },
        { organizationId: demoOrganizationId, email: 'admin@phishaware.fr', name: 'Adam Petit', passwordHash, role: 'ADMIN' },
        { organizationId: demoOrganizationId, email: 'analyst@phishaware.fr', name: 'Ana Leroy', passwordHash, role: 'ANALYST' },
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
      { email: 'alice.martin@phishaware-demo.fr', firstName: 'Alice', lastName: 'Martin', groupId: financeGroup.id },
      { email: 'bruno.roux@phishaware-demo.fr', firstName: 'Bruno', lastName: 'Roux', groupId: financeGroup.id },
      { email: 'chloe.simon@phishaware-demo.fr', firstName: 'Chloé', lastName: 'Simon', groupId: itGroup.id },
      { email: 'david.morel@phishaware-demo.fr', firstName: 'David', lastName: 'Morel', groupId: itGroup.id },
      { email: 'emma.girard@phishaware-demo.fr', firstName: 'Emma', lastName: 'Girard', groupId: directionGroup.id },
      { email: 'felix.bonnet@phishaware-demo.fr', firstName: 'Félix', lastName: 'Bonnet', groupId: directionGroup.id },
      { email: 'gabrielle.dupuis@phishaware-demo.fr', firstName: 'Gabrielle', lastName: 'Dupuis', groupId: financeGroup.id },
      { email: 'hugo.lefevre@phishaware-demo.fr', firstName: 'Hugo', lastName: 'Lefèvre', groupId: itGroup.id },
      { email: 'ines.faure@phishaware-demo.fr', firstName: 'Inès', lastName: 'Faure', groupId: null },
      { email: 'julien.blanc@phishaware-demo.fr', firstName: 'Julien', lastName: 'Blanc', groupId: null },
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
