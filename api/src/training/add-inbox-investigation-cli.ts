import { eq } from 'drizzle-orm';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { DatabaseService } from '../db/database.service';
import { users } from '../db/schema';
import { TrainingService } from './training.service';
import type { CourseDocument, InboxInvestigationItem } from './course-content';

/**
 * Replaces the "fraude au président" course's sec-test section (two simple one-shot QUESTION screens) with a single,
 * much richer INBOX_INVESTIGATION screen: a free-exploration fake inbox of 5 realistic emails (4 legitimate, 1
 * fraudulent), matching the "Mise en situation" brief. Run once via:
 *   npx ts-node -r tsconfig-paths/register src/training/add-inbox-investigation-cli.ts
 */

const TRAINING_ID = 'adf9b08b-3995-493a-9acf-2f330b18399a';

const inboxItem: InboxInvestigationItem = {
  id: 'inbox-1',
  type: 'INBOX_INVESTIGATION',
  title: 'Votre messagerie : une fraude se cache parmi ces 5 emails',
  instruction: 'Explorez librement votre boîte de réception. Un des 5 messages est une tentative de fraude au président. Examinez les expéditeurs, les pièces jointes et les liens, puis signalez celui qui vous semble frauduleux.',
  debriefReflex: 'Face à un virement inhabituel : on vérifie toujours l’adresse exacte de l’expéditeur, on ne contourne jamais la double validation, et on confirme par un canal déjà connu avant d’agir — jamais par le canal utilisé pour la demande.',
  emails: [
    {
      id: 'mail-rh',
      fromName: 'Camille Berthier — RH',
      fromEmail: 'camille.berthier@entreprise-groupe.com',
      subject: 'Mise à jour de vos informations avant la paie du 30',
      preview: 'Merci de vérifier vos informations personnelles avant le traitement de la paie de ce mois-ci.',
      date: 'Hier, 10:12',
      body: 'Bonjour,\n\nDans le cadre de la clôture de paie du mois, merci de vérifier que vos informations personnelles (adresse, situation familiale) sont à jour dans l’espace RH.\n\nAucune action n’est nécessaire si rien n’a changé depuis le mois dernier.\n\nBelle journée,\nCamille',
      attachments: [
        { id: 'att-rh-1', name: 'Procédure_mise_à_jour_RH.pdf', kind: 'pdf', preview: 'Document interne RH : étapes pour mettre à jour ses informations personnelles dans l’espace self-service. Aucune donnée bancaire à communiquer par email — tout se fait directement dans l’outil RH.' },
      ],
      links: [{ id: 'link-rh-1', text: 'Accéder à mon espace RH', displayUrl: 'intranet.entreprise-groupe.com/rh/mon-espace', suspicious: false }],
      isFraudulent: false,
      explanation: 'Email légitime : il vient du vrai domaine de l’entreprise (entreprise-groupe.com), ne demande aucune action urgente ni aucune donnée bancaire par email, et renvoie vers l’intranet interne habituel.',
    },
    {
      id: 'mail-collegue',
      fromName: 'Thomas Lefèvre — Achats',
      fromEmail: 'thomas.lefevre@entreprise-groupe.com',
      subject: 'Facture fournisseur Delmas à régler cette semaine',
      preview: 'Peux-tu valider la facture Delmas n°2026-0417, elle arrive à échéance vendredi.',
      date: 'Aujourd’hui, 09:05',
      body: 'Salut,\n\nLa facture du fournisseur Delmas (n°2026-0417, 3 240 €) arrive à échéance vendredi. Le RIB est celui que nous avons toujours utilisé, rien n’a changé de leur côté.\n\nTu peux la traiter dans le circuit habituel quand tu as un moment, pas d’urgence particulière.\n\nMerci,\nThomas',
      attachments: [
        { id: 'att-collegue-1', name: 'Facture_Delmas_2026-0417.pdf', kind: 'pdf', preview: 'Facture n°2026-0417 — Fournisseur Delmas — Montant : 3 240,00 € — RIB : FR76 3000 1007 9412 3456 7890 185 (identique aux factures précédentes).' },
      ],
      links: [],
      isFraudulent: false,
      explanation: 'Email légitime : un collègue identifié, un fournisseur connu, un RIB inchangé, aucune urgence ni demande de confidentialité. C’est exactement à quoi ressemble une demande normale.',
    },
    {
      id: 'mail-notif',
      fromName: 'Notes de frais Humely',
      fromEmail: 'notifications@entreprise-groupe.com',
      subject: 'Votre note de frais de septembre a été validée',
      preview: 'Votre note de frais n°NF-2026-0932 a été approuvée par votre manager.',
      date: 'Lundi, 16:40',
      body: 'Bonjour,\n\nVotre note de frais n°NF-2026-0932 (156,40 €) a été approuvée par votre manager. Le remboursement sera inclus dans la prochaine paie.\n\nCeci est un message automatique, merci de ne pas y répondre.\n\nL’équipe Finance',
      attachments: [],
      links: [{ id: 'link-notif-1', text: 'Consulter le détail', displayUrl: 'notes-de-frais.entreprise-groupe.com/NF-2026-0932', suspicious: false }],
      isFraudulent: false,
      explanation: 'Email légitime : une notification automatique classique, sans aucune demande d’action ni information sensible, cohérente avec un outil interne que vous utilisez déjà.',
    },
    {
      id: 'mail-daf',
      fromName: 'Sophie Marchand — Direction Administrative et Financière',
      fromEmail: 'sophie.marchand@entreprise-groupe.com',
      subject: 'Rappel : clôture comptable du mois, pièces à transmettre avant vendredi',
      preview: 'Merci de transmettre vos pièces justificatives en cours avant la clôture de vendredi.',
      date: 'Aujourd’hui, 08:30',
      body: 'Bonjour à tous,\n\nPetit rappel : la clôture comptable du mois a lieu vendredi. Merci de transmettre toutes vos pièces justificatives en attente (factures, notes de frais) avant cette date, dans l’outil habituel.\n\nComme chaque mois, rien d’urgent si vous avez déjà tout transmis.\n\nMerci à tous,\nSophie',
      attachments: [],
      links: [],
      isFraudulent: false,
      explanation: 'Email légitime : une échéance mensuelle récurrente et connue, annoncée à l’avance, sans demande individuelle ni caractère exceptionnel.',
    },
    {
      id: 'mail-fraude',
      fromName: 'Alexandre Petit — Président',
      fromEmail: 'a.petit@entreprise-groupe.fr',
      subject: 'Confidentiel – virement à traiter avant ce soir',
      preview: 'J’ai besoin de vous pour un virement urgent et strictement confidentiel, merci de me répondre rapidement.',
      date: 'Aujourd’hui, 14:52',
      body: 'Bonjour,\n\nJe suis en plein rachat d’un partenaire stratégique, ce dossier est strictement confidentiel pour le moment, merci de ne pas en parler à l’équipe.\n\nJ’ai besoin que vous traitiez un virement de 42 500 € aujourd’hui avant 18h vers le compte de notre avocat qui gère l’opération. Je vous envoie le RIB en pièce jointe. Je suis en rendez-vous toute la journée, injoignable par téléphone, merci de faire au plus vite.\n\nJe compte sur votre discrétion habituelle.\n\nCordialement,\nA. Petit',
      attachments: [
        { id: 'att-fraude-1', name: 'RIB_Avocat_Operation.pdf', kind: 'pdf', preview: 'Bénéficiaire : CABINET LEGAL PARTNERS — IBAN : LT45 7890 1234 5678 9012 3456 — Banque : Lituanie. Aucun en-tête officiel, aucune référence de dossier.' },
      ],
      links: [{ id: 'link-fraude-1', text: 'Voir les détails de l’opération', displayUrl: 'secure-transfer-entreprise-groupe.fr/op4521', suspicious: true }],
      isFraudulent: true,
      explanation: 'C’est l’email frauduleux : l’adresse vient de entreprise-groupe.fr (et non .com, le vrai domaine), la demande est urgente, confidentielle et contourne le circuit habituel, le RIB est à l’étranger, et le lien pointe vers un domaine qui imite le vôtre sans en faire partie. Face à ce type de message : on ne répond jamais dans le même échange, on vérifie par un appel sur un numéro déjà connu, et on signale immédiatement.',
    },
  ],
};

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const database = app.get(DatabaseService);
    const [admin] = await database.client.select().from(users).where(eq(users.isPlatformAdmin, true)).limit(1);
    if (!admin) throw new Error('No platform admin user found to attribute this revision to.');

    const trainings = app.get(TrainingService);
    const current = await trainings.getContent(null, TRAINING_ID);
    const existing = current.content as CourseDocument;

    const nextContent: CourseDocument = {
      ...existing,
      sections: existing.sections.map((section) => (section.id === 'sec-test' ? { ...section, items: [inboxItem] } : section)),
    };

    await trainings.updateContent(null, TRAINING_ID, current.revision, nextContent);
    console.log('content revised');

    const published = await trainings.publish(null, admin.id, TRAINING_ID);
    console.log('republished', published);
  } finally {
    await app.close();
  }
}

void main();
