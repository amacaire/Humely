import { eq } from 'drizzle-orm';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { DatabaseService } from '../db/database.service';
import { users } from '../db/schema';
import { TrainingService } from './training.service';
import type { CourseDocument } from './course-content';

/**
 * Full rebuild of the "fraude au président" course for coherence: removes the EMAIL_HOTSPOT screen entirely (its
 * teaching content — the 4 warning signs — is folded into a new plain-taught slide instead, so nothing is lost),
 * adds a genuine "how to defend yourself" block (the literal answer to "comment déjouer une attaque au président",
 * which nothing in the course spelled out explicitly before), and keeps the mailbox mise en situation as the
 * course's ONE hands-on practice moment instead of two different interactive formats doing overlapping jobs. Written
 * for someone who has never heard of this attack: plain words, one idea per screen, a concrete example on every
 * claim. Run once via:
 *   npx ts-node -r tsconfig-paths/register src/training/rebuild-fraud-president-cli.ts
 */

const TRAINING_ID = 'adf9b08b-3995-493a-9acf-2f330b18399a';

const content: CourseDocument = {
  version: 1,
  objectives: [
    'Comprendre le principe de la fraude au président : usurpation d’autorité, urgence fabriquée, contournement de procédure.',
    'Reconnaître les signaux d’alerte dans un email ou une demande de virement suspecte.',
    'Appliquer les réflexes qui déjouent une attaque au président : ralentir, vérifier par un canal connu, signaler.',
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
      id: 'sec-signaux',
      title: 'Reconnaître les signaux d’alerte',
      items: [
        {
          id: 'signaux-1',
          type: 'SLIDE',
          title: 'Comment reconnaître une tentative de fraude au président ?',
          content:
            '<p><b>Il existe 4 signaux qui reviennent presque à chaque fois. Les connaître suffit déjà à repérer 9 tentatives sur 10.</b></p>' +
            '<h3>1. Une adresse qui ressemble, mais qui n’est pas la bonne</h3>' +
            '<p>Exemple : <i>j.dupont@entreprise-groupe.fr</i> au lieu du vrai <i>entreprise-groupe.com</i>. Un simple changement d’extension ou une lettre modifiée suffit à tromper l’œil si on ne vérifie pas.</p>' +
            '<h3>2. Une urgence fabriquée</h3>' +
            '<p>Exemple : « avant ce soir », « je pars en réunion, injoignable ». L’urgence sert à vous empêcher de réfléchir et de vérifier.</p>' +
            '<h3>3. Une demande de confidentialité</h3>' +
            '<p>Exemple : « n’en parlez à personne pour l’instant », « dossier strictement confidentiel ». Un vrai dirigeant n’a jamais besoin de vous isoler de vos collègues pour un virement.</p>' +
            '<h3>4. Une demande de contourner la procédure habituelle</h3>' +
            '<p>Exemple : un nouveau RIB à l’étranger, une dérogation « exceptionnelle » à la double validation. C’est justement ce que ces procédures existent pour empêcher.</p>' +
            '<p><b>Un seul de ces signaux peut arriver par hasard. Deux ou trois réunis dans le même message : c’est le moment de s’arrêter.</b></p>',
        },
        {
          id: 'signaux-q1',
          type: 'QUESTION',
          kind: 'TRUE_FALSE',
          prompt: 'Un message qui demande de ne pas en parler à l’équipe « pour l’instant » est un signal d’alerte.',
          description: '',
          options: [],
          correctOptionIds: ['true'],
          explanationCorrect: 'Exactement : un vrai dirigeant n’a jamais besoin de vous isoler de vos collègues pour un virement légitime. La confidentialité imposée est un classique de la fraude au président.',
          explanationIncorrect: 'En réalité, c’est bien un signal d’alerte : un vrai dirigeant n’a jamais besoin de vous isoler de vos collègues pour un virement légitime.',
        },
        {
          id: 'signaux-q2',
          type: 'QUESTION',
          kind: 'TRUE_FALSE',
          prompt: 'Si l’adresse de l’expéditeur vous semble familière, vous pouvez agir sans vérifier davantage.',
          description: '',
          options: [],
          correctOptionIds: ['false'],
          explanationCorrect: 'Exactement : une adresse familière ne suffit pas, un détail peut avoir changé (une lettre, une extension) sans qu’on le remarque. On vérifie toujours par un autre canal avant d’agir.',
          explanationIncorrect: 'En réalité, non : une adresse familière ne suffit pas, un détail peut avoir changé (une lettre, une extension) sans qu’on le remarque. On vérifie toujours par un autre canal avant d’agir.',
        },
      ],
    },
    {
      id: 'sec-defense',
      title: 'Comment vous défendre',
      items: [
        {
          id: 'defense-pourquoi',
          type: 'KEY_POINT',
          title: 'Pourquoi ça marche, même sur des gens prudents ?',
          body: 'Ce n’est pas une question d’inattention. Ces messages exploitent deux réflexes humains normaux : obéir à une autorité (le président, le patron) et agir vite sous la pression. Même les personnes les plus rigoureuses peuvent y laisser leur vigilance quelques secondes — c’est précisément pour ça qu’il faut une procédure, pas seulement de l’attention.',
        },
        {
          id: 'defense-checklist',
          type: 'CHECKLIST',
          title: 'Comment déjouer une attaque au président ?',
          items: [
            'Ralentir, même sous pression : l’urgence est l’arme du fraudeur, pas une vraie contrainte.',
            'Vérifier par un canal déjà connu : appeler un numéro enregistré depuis longtemps, jamais celui indiqué dans le message.',
            'Ne jamais contourner un contrôle à deux personnes, même « à titre exceptionnel ».',
            'Signaler immédiatement au moindre doute : mieux vaut une fausse alerte qu’un virement perdu.',
          ],
        },
      ],
    },
    {
      id: 'sec-test',
      title: 'Passer à l’action',
      items: [
        {
          id: 'inbox-briefing',
          type: 'SLIDE',
          title: 'Votre mission : retrouvez l’email piégé parmi 5',
          content:
            '<p><b>Mettez-vous à la place de la personne qui vient d’ouvrir sa messagerie professionnelle.</b> Cinq emails attendent dans la boîte de réception.</p>' +
            '<h3>Le contexte</h3>' +
            '<p>Un seul de ces cinq messages est une tentative de fraude au président. Les quatre autres sont des échanges professionnels tout à fait normaux — RH, un collègue, une notification automatique, un rappel administratif.</p>' +
            '<h3>Votre mission</h3>' +
            '<ul>' +
            '<li>Ouvrez les cinq emails, dans l’ordre de votre choix.</li>' +
            '<li>Examinez l’expéditeur, le corps du message, les pièces jointes et les liens.</li>' +
            '<li>Une fois les cinq consultés, signalez celui qui vous semble frauduleux.</li>' +
            '</ul>' +
            '<p>Aucun indice ne sera mis en évidence pour vous : c’est exactement comme dans une vraie boîte mail. <b>À vous de jouer.</b></p>',
        },
        {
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
    await trainings.updateMetadata(null, TRAINING_ID, { durationMinutes: 9 });
    console.log('content revised');

    const published = await trainings.publish(null, admin.id, TRAINING_ID);
    console.log('republished', published);
  } finally {
    await app.close();
  }
}

void main();
