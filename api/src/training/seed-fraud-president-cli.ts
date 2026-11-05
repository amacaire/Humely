import { eq } from 'drizzle-orm';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { DatabaseService } from '../db/database.service';
import { users } from '../db/schema';
import { TrainingService } from './training.service';
import type { CourseDocument } from './course-content';

/**
 * One-off script that creates the "Déjouer la fraude au président et au faux RIB" Humely-catalog
 * course through the real TrainingService (same validation/publish logic the admin Course Studio
 * uses), rather than inserting rows by hand. Run once via:
 *   npx ts-node -r tsconfig-paths/register src/training/seed-fraud-president-cli.ts
 * Safe to delete after the course exists — it is not wired into package.json's db:seed:* scripts.
 */

const content: CourseDocument = {
  version: 1,
  objectives: [
    'Reconnaître les deux ressorts de la fraude au président : l’urgence et la rupture du circuit habituel.',
    'Repérer les indices visuels d’un email ou d’un changement de RIB frauduleux.',
    'Appliquer le réflexe de contre-vérification par un canal indépendant avant tout virement inhabituel.',
  ],
  sections: [
    {
      id: 'sec-amorce',
      title: 'Le signal d’alerte',
      items: [
        {
          id: 'amorce-1',
          type: 'SLIDE',
          title: 'Un mail « urgent » du PDG arrive à 17h30. Vous faites quoi ?',
          content:
            '<p><b>17h30, juste avant la clôture comptable.</b> Un email arrive, signé du Président. Objet : « Virement confidentiel — strictement personnel ». Il vous demande de régler en urgence une facture de 48&nbsp;000&nbsp;€ à un nouveau fournisseur stratégique, sans en parler à personne, avant la fin de journée.</p><p>Le même jour, un autre message vous informe que les coordonnées bancaires d’un fournisseur habituel ont changé.</p><p><b>Un geste pressé peut coûter des dizaines de milliers d’euros à votre entreprise. Sauriez-vous repérer le piège ?</b></p>',
        },
      ],
    },
    {
      id: 'sec-contexte',
      title: 'Comprendre le piège',
      items: [
        {
          id: 'contexte-1',
          type: 'EMAIL_HOTSPOT',
          title: 'Repérez les indices qui trahissent ce piège',
          instruction:
            'La fraude au président joue sur deux ressorts : l’urgence, qui coupe votre réflexion, et une demande qui sort du circuit habituel (nouveau RIB, dérogation à la procédure). Cliquez sur les éléments du message qui auraient dû vous alerter.',
          mode: 'explore',
          zones: [
            {
              id: 'z1',
              text: 'De : J. Dupont — Président <j.dupont@entreprise-groupe.fr>',
              field: 'sender',
              clickable: true,
              suspicious: true,
              label: 'Adresse de l’expéditeur',
              explanation: 'Le vrai domaine de l’entreprise est entreprise-groupe.com, pas .fr. Un simple changement d’extension suffit à tromper l’œil.',
            },
            {
              id: 'z2',
              text: 'Merci de traiter ce virement en priorité absolue, sans en parler à l’équipe avant la fin de journée. Je compte sur votre discrétion.',
              field: 'body',
              clickable: true,
              suspicious: true,
              label: 'Urgence et confidentialité',
              explanation: 'L’urgence et le secret imposé court-circuitent volontairement les vérifications habituelles — un vrai dirigeant ne contourne jamais la procédure interne.',
            },
            {
              id: 'z3',
              text: 'Je vous autorise exceptionnellement à déroger à la double validation pour ce virement.',
              clickable: true,
              suspicious: true,
              label: 'Dérogation à la procédure',
              explanation: 'Aucune urgence ne justifie de contourner le contrôle à deux personnes : c’est précisément ce que cette procédure est censée empêcher.',
            },
            {
              id: 'z4',
              text: 'Nouveau RIB à utiliser dès ce virement : IBAN LT12 3456 7890 1234 5678 (Lituanie).',
              clickable: true,
              suspicious: true,
              label: 'Coordonnées bancaires inhabituelles',
              explanation: 'Un fournisseur français qui bascule soudain vers un compte à l’étranger, sans préavis ni échange téléphonique, est un signal fort de fraude.',
            },
            {
              id: 'z5',
              text: 'Cordialement, Direction Générale',
              clickable: true,
              suspicious: false,
              label: 'Signature standard',
              explanation: 'Une signature classique ne garantit rien : les fraudeurs la copient aussi. Ce n’est pas elle qui doit vous rassurer.',
            },
          ],
        },
      ],
    },
    {
      id: 'sec-test',
      title: 'Passer à l’action',
      items: [
        {
          id: 'test-1',
          type: 'QUESTION',
          kind: 'SINGLE',
          prompt: 'Que faites-vous face à cette demande ?',
          description:
            'Vous recevez un message de « Jean Dupont » sur Teams : « Je suis en déplacement, injoignable par téléphone. Merci de valider le virement de 48 000 € avant 18h, c’est confidentiel. »',
          options: [
            { id: 'a', text: 'Je valide le virement : c’est le président, il doit avoir ses raisons.' },
            { id: 'b', text: 'Je réponds sur Teams pour demander une confirmation écrite avant d’agir.' },
            { id: 'c', text: 'Je stoppe le virement et je vérifie l’identité de l’expéditeur par un canal que je connais déjà (téléphone direct, en personne).' },
          ],
          correctOptionIds: ['c'],
          explanationCorrect:
            'Indice clé : une demande confidentielle et urgente qui évite tout contact direct est le schéma classique de la fraude au président. Réflexe métier : avant tout virement inhabituel, on vérifie toujours par un canal indépendant déjà connu, jamais par celui utilisé pour la demande.',
          explanationIncorrect:
            'Indice clé : la vraie alerte n’était pas « qui écrit » mais « comment on vous empêche de vérifier » — urgence, secret, canal unique. Réflexe métier : avant tout virement inhabituel, on vérifie toujours par un canal indépendant déjà connu (téléphone direct, visite), jamais en restant sur le canal utilisé pour la demande.',
        },
        {
          id: 'test-2',
          type: 'QUESTION',
          kind: 'SINGLE',
          prompt: 'Comment vérifiez-vous l’information en toute sécurité ?',
          description:
            'Vous décidez de vérifier avant d’agir. Vous avez le numéro de portable personnel du Président, enregistré dans votre téléphone depuis 3 ans. La signature du mail reçu indique un numéro différent.',
          options: [
            { id: 'a', text: 'J’appelle le numéro indiqué dans la signature du mail, c’est plus rapide.' },
            { id: 'b', text: 'J’appelle le Président sur le numéro que j’ai déjà dans mon téléphone, celui que j’utilise habituellement.' },
            { id: 'c', text: 'Je réponds au mail pour poser la question et j’attends sa réponse avant d’agir.' },
          ],
          correctOptionIds: ['b'],
          explanationCorrect:
            'Indice clé : un numéro fourni dans le message suspect n’a aucune valeur de preuve, il peut renvoyer directement au fraudeur. Réflexe métier : on vérifie toujours via une coordonnée que l’on connaissait déjà avant, jamais via celle donnée dans le message à vérifier.',
          explanationIncorrect:
            'Indice clé : un numéro ou une adresse fournis dans le message lui-même ne prouvent rien, ils peuvent appartenir au fraudeur. Réflexe métier : on vérifie toujours via une coordonnée connue à l’avance (répertoire interne, annuaire), jamais via celle indiquée dans la demande suspecte.',
        },
      ],
    },
    {
      id: 'sec-empreinte',
      title: 'Vos réflexes',
      items: [
        {
          id: 'empreinte-1',
          type: 'SUMMARY',
          title: 'Vos réflexes sécurité',
          points: [
            'Bloquer toute demande de virement urgente et confidentielle, même signée d’un dirigeant.',
            'Appeler pour vérifier, toujours via un numéro déjà connu — jamais celui fourni dans le message.',
            'Signaler immédiatement la tentative à votre référent sécurité, sans attendre d’être sûr à 100 %.',
          ],
        },
      ],
    },
    {
      id: 'sec-diagnostic',
      title: 'Vérifiez vos acquis',
      items: [
        {
          id: 'diag-1',
          type: 'QUESTION',
          kind: 'SINGLE',
          prompt: 'Quelle est la bonne pratique avant de mettre à jour ses coordonnées bancaires ?',
          description:
            'Un fournisseur habituel vous écrit pour signaler un changement de RIB, à utiliser dès la prochaine facture. Le mail semble identique aux précédents échanges.',
          options: [
            { id: 'a', text: 'Mettre à jour le RIB immédiatement, le mail vient de la bonne adresse habituelle.' },
            { id: 'b', text: 'Confirmer le changement par téléphone, en appelant le contact habituel sur un numéro déjà connu, avant toute modification.' },
            { id: 'c', text: 'Attendre la prochaine facture pour voir si le nouveau RIB est confirmé.' },
            { id: 'd', text: 'Demander au fournisseur de renvoyer un mail de confirmation.' },
          ],
          correctOptionIds: ['b'],
          explanationCorrect:
            'Un changement de coordonnées bancaires se confirme toujours de vive voix, via un contact déjà connu — jamais seulement par écrit, même si l’adresse mail semble correcte.',
          explanationIncorrect:
            'Une adresse mail qui semble familière ne garantit rien : elle peut être usurpée ou légèrement modifiée. Un changement de RIB se confirme toujours par téléphone, via un contact déjà connu.',
        },
        {
          id: 'diag-2',
          type: 'QUESTION',
          kind: 'SINGLE',
          prompt: 'Quelle est la meilleure réaction à adopter ?',
          description:
            'Votre collègue vous confie avoir reçu une demande similaire la semaine dernière et l’avoir traitée sans vérifier, car elle semblait urgente et venait, pensait-elle, de sa direction.',
          options: [
            { id: 'a', text: 'Ne rien dire, l’erreur est déjà faite et il est trop tard pour agir.' },
            { id: 'b', text: 'Lui reprocher de ne pas avoir vérifié avant d’agir.' },
            { id: 'c', text: 'L’encourager à signaler immédiatement l’incident à son référent sécurité, sans attendre d’avoir une certitude.' },
            { id: 'd', text: 'Lui conseiller de surveiller discrètement son compte bancaire personnel sans rien signaler.' },
          ],
          correctOptionIds: ['c'],
          explanationCorrect:
            'Un signalement rapide permet de limiter les conséquences (blocage du virement, alerte à la banque) et d’améliorer la vigilance collective. Il n’y a aucune honte à se faire piéger : l’important est de réagir vite.',
          explanationIncorrect:
            'Il n’y a aucune honte à se faire piéger par une fraude bien construite. Le seul geste qui compte est de signaler vite, sans attendre d’être sûr, pour permettre de limiter les dégâts.',
        },
      ],
    },
  ],
};

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const database = app.get(DatabaseService);
    const [admin] = await database.client.select().from(users).where(eq(users.isPlatformAdmin, true)).limit(1);
    if (!admin) throw new Error('No platform admin user found to attribute this course to.');

    const trainings = app.get(TrainingService);
    const draft = await trainings.createDraft(null, admin.id, {
      title: 'Comment déjouer la fraude au président et le faux RIB ?',
      description:
        'Un mail « urgent » signé du PDG, un changement de RIB de dernière minute : apprenez à repérer les deux ressorts de la fraude au président et à adopter le réflexe de contre-vérification avant tout virement inhabituel. Formation destinée aux équipes Comptabilité, Finance, RH et Assistanat de direction.',
      category: 'Vigilance en ligne & Pièges humains',
      difficulty: 'INTERMEDIATE',
      durationMinutes: 6,
    });
    console.log('draft created', draft.id, draft.slug);

    const current = await trainings.getContent(null, draft.id);
    await trainings.updateContent(null, draft.id, current.revision, content);
    console.log('content written');

    const published = await trainings.publish(null, admin.id, draft.id);
    console.log('published', published);
  } finally {
    await app.close();
  }
}

void main();
