import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { DatabaseService } from '../db/database.service';
import { eq } from 'drizzle-orm';
import { users } from '../db/schema';
import { TrainingService } from './training.service';
import type { CourseDocument } from './course-content';

/**
 * Revises the "fraude au président" course created by seed-fraud-president-cli.ts: adds an opening
 * "qu'est-ce que c'est / quel est le principe" explanation screen (Ancre-Analogie-Application) ahead
 * of the situational amorce, and lightly polishes the following screens' wording now that the
 * mechanism is explained up front instead of only after the scenario. Run once via:
 *   npx ts-node -r tsconfig-paths/register src/training/revise-fraud-president-cli.ts
 */

const TRAINING_ID = 'adf9b08b-3995-493a-9acf-2f330b18399a';

const content: CourseDocument = {
  version: 1,
  objectives: [
    'Comprendre le principe de la fraude au président : usurpation d’autorité, urgence fabriquée, contournement de procédure.',
    'Repérer les indices visuels d’un email ou d’un changement de RIB frauduleux.',
    'Appliquer le réflexe de contre-vérification par un canal indépendant avant tout virement inhabituel.',
  ],
  sections: [
    {
      id: 'sec-definition',
      title: 'Comprendre le principe',
      items: [
        {
          id: 'definition-1',
          type: 'SLIDE',
          title: 'Qu’est-ce que la fraude au président ?',
          content:
            '<p><b>La fraude au président, c’est une arnaque où quelqu’un se fait passer pour votre dirigeant ou un partenaire de confiance afin d’obtenir un virement urgent et confidentiel.</b></p>' +
            '<h3>Le principe</h3>' +
            '<p>Imaginez un faux agent qui vous appelle en urgence, en se faisant passer pour une autorité, pour vous pousser à agir avant d’avoir le temps de réfléchir. La fraude au président fonctionne exactement sur ce ressort.</p>' +
            '<ul>' +
            '<li><b>Une autorité usurpée</b> — un nom connu, un ton assuré, parfois une voix imitée.</li>' +
            '<li><b>Une urgence fabriquée</b> — « avant ce soir », « en toute confidentialité », « n’en parlez à personne ».</li>' +
            '<li><b>Un circuit habituel contourné</b> — un nouveau RIB, une dérogation à la double validation.</li>' +
            '</ul>' +
            '<p>Ces trois ingrédients ont un seul objectif : vous faire agir avant de vérifier. <b>C’est précisément ce réflexe de vérification que cette formation va muscler.</b></p>',
        },
      ],
    },
    {
      id: 'sec-amorce',
      title: 'Le cas concret',
      items: [
        {
          id: 'amorce-1',
          type: 'SLIDE',
          title: 'Un cas bien réel : le mail de 17h30',
          content:
            '<p><b>Voici à quoi ça ressemble en pratique.</b></p>' +
            '<p>17h30, juste avant la clôture comptable. Un email arrive, signé du Président. Objet : « Virement confidentiel — strictement personnel ». Il vous demande de régler en urgence une facture de 48&nbsp;000&nbsp;€ à un nouveau fournisseur stratégique, sans en parler à personne, avant la fin de journée.</p>' +
            '<p>Le même jour, un autre message vous informe que les coordonnées bancaires d’un fournisseur habituel ont changé.</p>' +
            '<p><b>Un geste pressé peut coûter des dizaines de milliers d’euros à votre entreprise. Sauriez-vous repérer le piège ?</b></p>',
        },
      ],
    },
    {
      id: 'sec-contexte',
      title: 'Décoder les indices',
      items: [
        {
          id: 'contexte-1',
          type: 'EMAIL_HOTSPOT',
          title: 'À vous de jouer : repérez les indices',
          instruction: 'Vous venez de voir le principe. Voici le mail et le RIB reçus : cliquez sur les éléments qui auraient dû vous alerter.',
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
    if (!admin) throw new Error('No platform admin user found to attribute this revision to.');

    const trainings = app.get(TrainingService);
    const current = await trainings.getContent(null, TRAINING_ID);
    await trainings.updateContent(null, TRAINING_ID, current.revision, content);
    console.log('content revised');

    const published = await trainings.publish(null, admin.id, TRAINING_ID);
    console.log('republished', published);
  } finally {
    await app.close();
  }
}

void main();
