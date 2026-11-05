import type { CourseDocument } from './course-content';

/**
 * Instructional redesign of the "fraude au président et faux RIB" course (HUM-COMPT-FRAUD-001), after a full audit:
 *
 * - the faux RIB half of the title is now actually taught (mechanism: a hacked supplier mailbox sends from the RIGHT address),
 *   and practised (the inbox's fraud is now a faux RIB from the genuine supplier address — a transfer, not a rerun of the
 *   president email already analysed);
 * - the trigger taught is the request (a change to the path of the money), not the look of the message — with explicit
 *   counter-examples (a genuine urgent request, a genuine message from the president) so learners don't over-generalise;
 * - the invented "9 tentatives sur 10" statistic and the absolute "un vrai dirigeant n'a jamais besoin…" claim are gone;
 * - the two recognition-only true/false questions are replaced by a classification question, and the verification
 *   behaviour is practised in a branching SCENARIO (reply in the thread / call the known number / the "lawyer" calls…);
 * - the quiz now tests transfer (voice call, legitimate urgency, what to do once the money has left);
 * - "Bloquer" became "suspendre, vérifier, signaler", and the incident answer is the time-critical one (alert so the bank
 *   can try to stop or recall the transfer), consistent with cybermalveillance.gouv.fr's guidance.
 *
 * Kept: the course id, the item ids of everything retained (so a version diff stays readable), the 7-section structure, and
 * the scoring rules (the score is still the questions' only). Goes through updateContent (validation + sanitization) then
 * publish (a new pinned version: learners already in the course keep the version they started). Published by redesign-fraud-president-cli.ts; kept as a pure module so its integrity is unit-tested
 * (redesign-fraud-president.spec.ts).
 */

export const FRAUD_PRESIDENT_TRAINING_ID = 'adf9b08b-3995-493a-9acf-2f330b18399a';
export const FRAUD_PRESIDENT_DURATION_MINUTES = 14;

export const fraudPresidentCourse: CourseDocument = {
  version: 1,
  objectives: [
    'Expliquer comment fonctionnent la fraude au président et la fraude au faux RIB, et pourquoi elles trompent aussi des personnes prudentes.',
    'Repérer ce qui doit déclencher une vérification : une demande qui modifie le chemin de l’argent, souvent accompagnée de pression.',
    'Vérifier une demande par un canal déjà connu, sans contourner la procédure de validation, quel que soit le demandeur.',
    'Réagir vite si un virement frauduleux est parti : alerter immédiatement pour que la banque tente de le bloquer.',
  ],
  sections: [
    {
      id: 'sec-amorce',
      title: 'Le piège',
      items: [
        {
          id: 'amorce-1',
          type: 'SLIDE',
          title: 'Vendredi, 17 h 12',
          content:
            '<p><b>Vous travaillez à la comptabilité. La clôture est dans trois jours. Un e-mail arrive.</b></p>' +
            '<blockquote>« Je suis en pleine négociation pour le rachat d’un partenaire stratégique. Ce dossier est strictement confidentiel : merci de n’en parler à personne. J’ai besoin que vous traitiez aujourd’hui un virement de 42&nbsp;500&nbsp;€ vers le cabinet d’avocats qui gère l’opération. Je suis injoignable cet après-midi. Je compte sur votre discrétion. »<br>— Alexandre Petit, Président</blockquote>' +
            '<p>Le nom est le bon. Le ton ressemble au sien. Le contexte est plausible : l’entreprise fait parfois des acquisitions, et la fin de mois est chargée.</p>' +
            '<p><b>C’est exactement l’effet recherché : que tout paraisse normal assez longtemps pour que le virement parte.</b> Ce cours vous entraîne à reconnaître ce moment, et à faire le geste qui le désamorce.</p>',
        },
      ],
    },
    {
      id: 'sec-definition',
      title: 'Comprendre la manœuvre',
      items: [
        {
          id: 'definition-1',
          type: 'SLIDE',
          title: 'Deux fraudes, un même objectif : détourner un paiement',
          content:
            '<p>Ces escroqueries ne visent ni vos mots de passe ni votre ordinateur : <b>elles visent un virement, que vous effectuez vous-même, de bonne foi.</b></p>' +
            '<h3>La fraude au président</h3>' +
            '<p>Quelqu’un se fait passer pour un dirigeant, par e-mail ou par téléphone, parfois avec une voix imitée par logiciel. Il demande un virement exceptionnel : une acquisition, un contrôle fiscal, un dossier « sensible ». L’argent part vers un compte qu’il contrôle.</p>' +
            '<h3>La fraude au faux RIB</h3>' +
            '<p>Quelqu’un se fait passer pour un fournisseur, un bailleur ou même un salarié, et annonce de nouvelles coordonnées bancaires. Les paiements habituels partent ensuite vers le mauvais compte. Souvent, l’escroc a piraté la vraie messagerie du fournisseur : <b>le message vient alors de la bonne adresse</b>, en réponse à un vrai échange.</p>' +
            '<h3>Ce qu’elles ont en commun</h3>' +
            '<p>Dans les deux cas, on vous demande de <b>changer le chemin de l’argent</b> : un nouveau bénéficiaire, un nouveau RIB, une exception à la procédure. Et ces fraudes sont préparées : organigramme, agenda du dirigeant, factures en cours, période de clôture. L’escroc en sait souvent beaucoup.</p>',
        },
        {
          id: 'defense-pourquoi',
          type: 'KEY_POINT',
          title: 'Pourquoi ça marche, même avec des personnes prudentes',
          body: 'Ces messages s’appuient sur des réflexes normaux : répondre à sa direction, rendre service, agir vite quand c’est urgent, garder un secret quand on vous fait confiance. Sous cette pression, quelques secondes d’inattention suffisent. C’est pourquoi la protection ne repose pas sur votre flair, mais sur un geste fixe : vérifier par un canal déjà connu et respecter la procédure, quel que soit le demandeur.',
        },
      ],
    },
    {
      id: 'sec-signaux',
      title: 'Repérer les signaux',
      items: [
        {
          id: 'signaux-1',
          type: 'SLIDE',
          title: 'Ce qui doit vous arrêter',
          content:
            '<p><b>Deux familles de signaux, à lire ensemble.</b></p>' +
            '<h3>1. Ce que la demande vous fait faire</h3>' +
            '<ul>' +
            '<li>Payer un <b>nouveau bénéficiaire</b>, ou utiliser un <b>nouveau RIB</b> pour un partenaire connu.</li>' +
            '<li>Envoyer l’argent vers un <b>pays inhabituel</b> pour ce partenaire.</li>' +
            '<li>Faire une <b>exception</b> : sans double validation, hors de l’outil de paiement, « je régulariserai lundi ».</li>' +
            '</ul>' +
            '<h3>2. La pression qui l’entoure</h3>' +
            '<ul>' +
            '<li><b>Urgence</b> : « avant 18 h », « l’opération échouera sinon ».</li>' +
            '<li><b>Secret</b> : « n’en parlez à personne », « dossier strictement confidentiel ».</li>' +
            '<li><b>Vérification empêchée</b> : « je suis injoignable », « notre standard est en maintenance, répondez par e-mail ».</li>' +
            '<li><b>Flatterie</b> : « je compte sur vous », « vous seul pouvez m’aider ».</li>' +
            '</ul>' +
            '<h3>Ce qui ne prouve rien</h3>' +
            '<p>Un nom connu, une signature, un ton familier, une adresse exacte ou un interlocuteur qui connaît des détails internes ne prouvent pas qu’une demande est légitime : tout cela s’imite, ou provient d’une messagerie piratée. Une adresse <i>presque</i> identique (<i>entreprise-groupe.fr</i> au lieu de <i>entreprise-groupe.com</i>) est en revanche un signal fort.</p>' +
            '<p><b>Un dossier peut être réellement urgent ou confidentiel. La règle n’est donc pas « se méfier de tout », mais : dès qu’une demande modifie le chemin de l’argent, on vérifie avant d’agir.</b></p>',
        },
        {
          id: 'signaux-hotspot',
          type: 'EMAIL_HOTSPOT',
          title: 'Examinez de près le message de 17 h 12',
          instruction: 'Cliquez sur chaque passage qui devrait vous faire réagir. Certains passages sont anodins : ils vous diront pourquoi. Quand vous pensez avoir terminé, affichez les indices manqués.',
          mode: 'explore',
          zones: [
            { id: 'z-sender', field: 'sender', text: 'Alexandre Petit — Président <a.petit@entreprise-groupe.fr>', clickable: true, suspicious: true, label: 'Domaine imité', explanation: 'Le domaine de l’entreprise est entreprise-groupe.com. Ici, c’est .fr : une adresse créée pour l’occasion. Lisez l’adresse complète, pas seulement le nom affiché.' },
            { id: 'z-subject', field: 'subject', text: 'Confidentiel – virement à traiter avant ce soir', clickable: true, suspicious: true, label: 'Urgence et secret dès l’objet', explanation: 'Deux leviers de pression avant même d’ouvrir le message : un délai très court et la confidentialité.' },
            { id: 'z-hello', field: 'body', text: 'Bonjour,', clickable: false, suspicious: false, label: '', explanation: '' },
            { id: 'z-context', field: 'body', text: 'Je suis en pleine négociation pour le rachat d’un partenaire stratégique.', clickable: true, suspicious: false, label: 'Contexte plausible', explanation: 'Une acquisition peut tout à fait exister. Ce contexte n’est pas un signal en soi : il sert à rendre la suite crédible. C’est la demande qui compte.' },
            { id: 'z-secret', field: 'body', text: 'Ce dossier est strictement confidentiel : merci de n’en parler à personne, y compris à l’équipe.', clickable: true, suspicious: true, label: 'Isolement', explanation: 'On vous coupe de vos collègues, c’est-à-dire de ceux qui pourraient remarquer l’anomalie. Une opération confidentielle passe quand même par la procédure de validation.' },
            { id: 'z-transfer', field: 'body', text: 'J’ai besoin que vous traitiez aujourd’hui un virement de 42 500 € vers le cabinet d’avocats qui gère l’opération. Ses coordonnées bancaires sont en pièce jointe.', clickable: true, suspicious: true, label: 'Nouveau bénéficiaire, hors circuit', explanation: 'Un paiement vers un compte jamais utilisé, demandé directement par e-mail : c’est le cœur de la fraude, et c’est ce type de demande qui doit toujours déclencher une vérification.' },
            { id: 'z-unreachable', field: 'body', text: 'Je suis en rendez-vous tout l’après-midi et injoignable par téléphone : répondez-moi uniquement par e-mail.', clickable: true, suspicious: true, label: 'Vérification empêchée', explanation: 'Le message bloque d’avance le seul geste qui le démasquerait : appeler. Raison de plus pour appeler, sur le numéro de l’annuaire interne.' },
            { id: 'z-flattery', field: 'body', text: 'Je compte sur votre discrétion et votre efficacité habituelles.', clickable: true, suspicious: true, label: 'Flatterie', explanation: 'Valoriser votre fiabilité crée une obligation morale : rendre service, vite et sans poser de questions.' },
            { id: 'z-sign', field: 'body', text: 'Alexandre Petit\nPrésident', clickable: true, suspicious: false, label: 'Signature exacte', explanation: 'Le nom et la fonction sont exacts : ils sont publics (site de l’entreprise, réseaux professionnels). Une signature correcte ne prouve rien.' },
          ],
        },
        {
          id: 'signaux-tri',
          type: 'QUESTION',
          kind: 'MULTIPLE',
          prompt: 'Lesquelles de ces demandes devez-vous vérifier par un canal connu avant d’agir ?',
          description: 'Plusieurs réponses sont possibles. Regardez ce que chaque demande vous fait faire.',
          options: [
            { id: 'a', text: 'La DAF vous écrit de payer aujourd’hui un nouveau prestataire, en dehors de l’outil de paiement : « je régulariserai lundi ».' },
            { id: 'b', text: 'Un fournisseur habituel, depuis son adresse habituelle, vous transmet ses nouvelles coordonnées bancaires pour les prochaines factures.' },
            { id: 'c', text: 'Une facture d’un fournisseur connu arrive dans l’outil de paiement, avec le même IBAN que d’habitude, à valider par deux personnes comme toujours.' },
            { id: 'd', text: 'Un salarié écrit au service paie pour que son salaire soit versé sur un nouveau compte dès ce mois-ci.' },
            { id: 'e', text: 'Votre responsable rappelle, en réunion d’équipe, que la clôture est vendredi et qu’il faut transmettre les justificatifs.' },
          ],
          correctOptionIds: ['a', 'b', 'd'],
          explanationCorrect: 'Exactement. A, B et D changent le chemin de l’argent : un paiement hors procédure, un nouveau RIB fournisseur, un nouveau compte de salaire. Peu importe qui écrit, et même si l’adresse est la bonne : on vérifie par un canal connu. C et E ne modifient rien : bénéficiaire, compte et procédure restent ceux d’habitude.',
          explanationIncorrect: 'Le critère n’est pas l’apparence du message, mais ce qu’on vous demande de modifier. A (paiement hors procédure), B (nouveau RIB fournisseur, même depuis la bonne adresse : sa messagerie peut être piratée) et D (nouveau compte de salaire) changent le chemin de l’argent : vérification obligatoire. C et E suivent le circuit habituel, sans rien changer.',
        },
      ],
    },
    {
      id: 'sec-defense',
      title: 'Le bon réflexe',
      items: [
        {
          id: 'defense-checklist',
          type: 'CHECKLIST',
          title: 'La contre-vérification, en quatre gestes',
          items: [
            'Suspendre : ne répondez pas dans l’échange, n’utilisez pas le RIB joint, ne payez pas « en attendant ».',
            'Rappeler sur un numéro que vous aviez déjà : annuaire interne, fiche fournisseur, contrat, anciens échanges. Jamais celui du message ou de l’appelant.',
            'Appliquer la procédure habituelle : double validation, changement de RIB enregistré selon la procédure de l’entreprise. Aucune exception, même pour un dirigeant.',
            'Signaler la tentative selon la procédure de votre entreprise (responsable, direction financière, équipe sécurité), même déjouée : d’autres collègues sont peut-être visés.',
          ],
        },
        {
          id: 'defense-scenario',
          type: 'SCENARIO',
          title: '17 h 40 : la pression monte',
          context: 'Vous avez reçu le message du « président » à 17 h 12. Le virement n’est pas encore parti. À vous de décider, étape par étape.',
          steps: [
            {
              id: 'st-relance',
              channel: 'email',
              speaker: 'Alexandre Petit — Président <a.petit@entreprise-groupe.fr>',
              situation: '« Je n’ai toujours pas votre confirmation. L’opération échouera si les fonds ne partent pas avant 18 h. Pouvez-vous me confirmer que c’est fait ? »',
              prompt: 'Que faites-vous ?',
              choices: [
                { id: 'c-reply', text: 'Je réponds à ce message pour lui demander de confirmer qu’il s’agit bien de lui.', outcome: 'retry', feedback: 'Votre réponse partirait directement à l’auteur de la fraude : il confirmera, évidemment. On ne vérifie jamais une demande par le canal qui l’a apportée.' },
                { id: 'c-call', text: 'J’appelle le président sur son portable, au numéro de l’annuaire interne.', outcome: 'continue', nextStepId: 'st-avocat', feedback: 'C’est le bon réflexe : un numéro que vous connaissiez déjà, pas celui fourni dans le message. Peu importe qu’il se dise injoignable.' },
                { id: 'c-pay', text: 'Je fais le virement pour ne pas bloquer l’opération, et je préviens ma responsable juste après.', outcome: 'fail', feedback: 'Le virement part vers un compte contrôlé par l’escroc, qui le vide rapidement. Prévenir après permet seulement de tenter un rappel des fonds, sans garantie. Aucune urgence ne justifie de payer avant d’avoir vérifié.' },
              ],
            },
            {
              id: 'st-avocat',
              channel: 'phone',
              speaker: 'Appel entrant — « Maître Lambert », qui se présente comme l’avocat de l’opération',
              situation: 'Le président ne répond pas : messagerie vocale. Une minute plus tard, votre téléphone sonne.\n\n« Bonjour, Maître Lambert. M. Petit m’a dit que vous vous occupiez du virement de 42 500 €. Il est en signature avec les vendeurs. Je vous confirme les coordonnées du compte séquestre : tout est en règle. »',
              prompt: 'Que faites-vous ?',
              choices: [
                { id: 'c-trust', text: 'Je fais le virement : il connaît le montant et le dossier, l’opération est donc réelle.', outcome: 'fail', feedback: 'Il connaît le montant parce que c’est lui qui l’a fixé dans le faux message. Qu’un interlocuteur connaisse des détails ne prouve rien : ces fraudes sont préparées et coordonnées, souvent à plusieurs.' },
                { id: 'c-callback', text: 'Je lui demande son numéro pour le rappeler et vérifier.', outcome: 'retry', feedback: 'Un numéro fourni par l’appelant mène… à l’appelant. Cela ne vérifie rien. La vérification passe par un numéro que vous connaissiez avant cette demande.' },
                { id: 'c-escalate', text: 'Je ne valide rien au téléphone, je raccroche poliment et j’appelle ma responsable ou la direction financière, sur leur numéro habituel.', outcome: 'continue', nextStepId: 'st-daf', feedback: 'Juste. Quand le demandeur est injoignable, d’autres personnes peuvent vérifier ou valider selon la procédure de votre entreprise. Raccrocher n’a rien d’impoli face à une demande hors procédure.' },
              ],
            },
            {
              id: 'st-daf',
              channel: 'phone',
              speaker: 'Sophie Marchand — Directrice administrative et financière',
              situation: '« Une acquisition ? Je n’en ai jamais entendu parler, et aucun virement de ce type n’est prévu. Ne faites rien. Je joins le président de mon côté. »',
              prompt: 'Et maintenant ?',
              choices: [
                { id: 'c-delete', text: 'Je supprime le message : la tentative a échoué, inutile d’en parler.', outcome: 'retry', feedback: 'La tentative a échoué chez vous, mais d’autres collègues ont pu recevoir le même message. Le supprimer fait aussi disparaître les éléments dont l’équipe sécurité a besoin.' },
                { id: 'c-taunt', text: 'Je réponds au faux président pour lui dire que la fraude est démasquée.', outcome: 'retry', feedback: 'Inutile et risqué : vous lui confirmez que votre adresse est active et que vous lisez ses messages. Il recommencera autrement, ou visera quelqu’un d’autre. Ne répondez pas.' },
                { id: 'c-report', text: 'Je signale la tentative selon la procédure de l’entreprise, en conservant le message et les détails de l’appel.', outcome: 'success', feedback: 'Tentative déjouée et signalée. Votre signalement permet d’alerter les collègues susceptibles d’être visés, et de conserver les éléments utiles en cas de plainte.' },
              ],
            },
          ],
          debrief: 'Face à une demande qui modifie le chemin de l’argent : ne répondez pas dans l’échange, rappelez sur un numéro que vous connaissiez déjà, faites valider selon la procédure habituelle, puis signalez. L’urgence et l’autorité ne changent pas la règle.',
        },
      ],
    },
    {
      id: 'sec-test',
      title: 'Passer à l’action',
      items: [
        {
          id: 'inbox-1',
          type: 'INBOX_INVESTIGATION',
          title: 'Votre boîte de réception : un message vise à détourner un paiement',
          instruction: 'Cinq messages vous attendent, un seul est une tentative de fraude. Ouvrez-les tous, inspectez les pièces jointes et les liens, puis signalez le message à traiter comme frauduleux. Regardez surtout ce que chaque message vous demande de faire.',
          emails: [
            {
              id: 'mail-ceo',
              fromName: 'Alexandre Petit — Président',
              fromEmail: 'a.petit@entreprise-groupe.com',
              subject: 'Merci pour le reporting',
              preview: 'Merci pour le reporting de clôture, très clair. On en reparle au comité de lundi.',
              date: 'Aujourd’hui, 11:20',
              body: 'Bonjour,\n\nMerci pour le reporting de clôture du mois dernier, très clair. Nous en reparlerons au comité de direction lundi.\n\nBonne fin de semaine,\nAlexandre',
              attachments: [],
              links: [],
              isFraudulent: false,
              explanation: 'Message légitime : il vient du vrai domaine (.com) et ne demande ni action ni paiement. Un message du président n’est pas suspect en soi : c’est la demande qui compte.',
            },
            {
              id: 'mail-fraude',
              fromName: 'Julie Roux — Delmas Fournitures',
              fromEmail: 'compta@delmas-fournitures.fr',
              subject: 'RE: Facture 2026-0417 — nouvelles coordonnées bancaires',
              preview: 'Suite à un changement de banque, merci d’utiliser nos nouvelles coordonnées pour le règlement de vendredi.',
              date: 'Aujourd’hui, 10:47',
              body: 'Bonjour,\n\nSuite au changement de notre établissement bancaire, merci d’effectuer le règlement de la facture n°2026-0417 sur nos nouvelles coordonnées, jointes à ce message. L’ancien compte sera clôturé à la fin de la semaine : tout paiement envoyé dessus nous serait retourné.\n\nNotre standard est actuellement en maintenance ; merci de privilégier l’e-mail pour toute question.\n\nPourriez-vous me confirmer par retour la prise en compte du changement ?\n\nBien cordialement,\nJulie Roux\nService comptabilité — Delmas Fournitures',
              attachments: [
                { id: 'att-fraude-rib', kind: 'pdf', name: 'RIB_Delmas_2026.pdf', preview: 'Titulaire : DELMAS FOURNITURES — IBAN : PT50 0035 0123 4567 8901 2345 6 — Banque : établissement situé à Lisbonne (Portugal). Document sans référence de dossier.' },
              ],
              links: [],
              isFraudulent: true,
              explanation: 'C’est la tentative de fraude, et pourtant l’adresse est la bonne : compta@delmas-fournitures.fr est bien celle du fournisseur. Sa messagerie a probablement été piratée, ce qui explique que le message réponde à un vrai échange et cite la bonne facture. Les signaux : un nouveau RIB, une banque à l’étranger pour un fournisseur français, une pression sur l’échéance, et un standard « en maintenance » qui vous oriente vers l’e-mail, le seul canal que l’escroc contrôle. Le bon geste : ne rien modifier, rappeler Delmas au numéro de votre fiche fournisseur, puis appliquer la procédure de changement de RIB.',
            },
            {
              id: 'mail-daf',
              fromName: 'Sophie Marchand — Direction administrative et financière',
              fromEmail: 'sophie.marchand@entreprise-groupe.com',
              subject: 'Urgent : validation du paiement URSSAF avant 16 h',
              preview: 'Le paiement est saisi dans l’outil, il ne manque que ta seconde validation.',
              date: 'Aujourd’hui, 09:40',
              body: 'Bonjour,\n\nLe paiement trimestriel à l’URSSAF doit partir aujourd’hui. Il est déjà saisi dans l’outil de paiement, avec les coordonnées habituelles : il ne manque que ta seconde validation.\n\nTu le trouveras dans la file « À valider ». Merci de le faire avant 16 h.\n\nSophie',
              attachments: [],
              links: [{ id: 'link-daf-1', text: 'Ouvrir la file « À valider »', displayUrl: 'paiements.entreprise-groupe.com/a-valider', suspicious: false }],
              isFraudulent: false,
              explanation: 'Message légitime, malgré l’urgence : le bénéficiaire et les coordonnées sont les habituels, le paiement passe par l’outil et sa double validation. L’urgence seule ne fait pas une fraude ; ici, rien ne change dans le chemin de l’argent.',
            },
            {
              id: 'mail-collegue',
              fromName: 'Thomas Lefèvre — Achats',
              fromEmail: 'thomas.lefevre@entreprise-groupe.com',
              subject: 'Facture Delmas à régler cette semaine',
              preview: 'La facture Delmas n°2026-0417 arrive à échéance vendredi, elle est dans l’outil.',
              date: 'Aujourd’hui, 09:05',
              body: 'Salut,\n\nLa facture Delmas n°2026-0417 (3 240 €) arrive à échéance vendredi. Elle est dans l’outil de paiement, avec le RIB habituel enregistré dans leur fiche fournisseur.\n\nPas d’urgence particulière, tu peux la traiter dans le circuit normal.\n\nMerci,\nThomas',
              attachments: [
                { id: 'att-collegue-1', kind: 'pdf', name: 'Facture_Delmas_2026-0417.pdf', preview: 'Facture n°2026-0417 — Delmas Fournitures — Montant : 3 240,00 € — RIB : FR76 3000 1007 9412 3456 7890 185 (identique aux factures précédentes).' },
              ],
              links: [],
              isFraudulent: false,
              explanation: 'Message légitime : un collègue identifié, une facture dans le circuit normal, le RIB habituel et aucune pression. C’est d’ailleurs le RIB qui doit rester utilisé tant que Delmas n’a pas confirmé un changement par un canal connu.',
            },
            {
              id: 'mail-notif',
              fromName: 'Notes de frais — Entreprise Groupe',
              fromEmail: 'notifications@entreprise-groupe.com',
              subject: 'Votre note de frais de septembre a été validée',
              preview: 'Votre note de frais n°NF-2026-0932 a été approuvée par votre manager.',
              date: 'Lundi, 16:40',
              body: 'Bonjour,\n\nVotre note de frais n°NF-2026-0932 (156,40 €) a été approuvée par votre manager. Le remboursement sera inclus dans la prochaine paie.\n\nCeci est un message automatique, merci de ne pas y répondre.\n\nL’équipe Finance',
              attachments: [],
              links: [{ id: 'link-notif-1', text: 'Consulter le détail', displayUrl: 'notes-de-frais.entreprise-groupe.com/NF-2026-0932', suspicious: false }],
              isFraudulent: false,
              explanation: 'Message légitime : une notification automatique d’un outil interne, sans demande d’action ni d’information sensible, avec un lien vers le domaine de l’entreprise.',
            },
          ],
          debriefReflex: 'Un changement de coordonnées bancaires ne se valide jamais sur la foi d’un e-mail, même depuis l’adresse habituelle et en réponse à un vrai échange : rappelez le fournisseur au numéro de votre fiche fournisseur (pas celui du message), puis appliquez la procédure de modification avec double validation.',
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
          prompt: 'Que faites-vous ?',
          description: 'Une personne vous appelle en se présentant comme Julie Roux, votre contact habituel chez Delmas Fournitures. Sa voix vous semble familière. Elle vous demande d’enregistrer un nouveau RIB, et propose de vous l’envoyer aussitôt par e-mail, « depuis mon adresse habituelle, pour que vous ayez une trace écrite ».',
          options: [
            { id: 'a', text: 'J’enregistre le nouveau RIB : je reconnais sa voix, et j’aurai une confirmation écrite.' },
            { id: 'b', text: 'J’attends son e-mail et je compare l’adresse avec celle de nos échanges précédents avant d’enregistrer le RIB.' },
            { id: 'c', text: 'Je ne modifie rien pendant l’appel ; je rappelle Delmas au numéro de notre fiche fournisseur, puis j’applique la procédure de changement de RIB.' },
            { id: 'd', text: 'J’enregistre le RIB, mais je bloque le prochain paiement jusqu’à ce que Delmas me relance.' },
          ],
          correctOptionIds: ['c'],
          explanationCorrect: 'Oui. Une voix peut être imitée, et un e-mail peut venir d’une vraie messagerie piratée : ni l’un ni l’autre ne confirme rien. La vérification passe par un contact que vous aviez avant la demande, puis par la procédure habituelle.',
          explanationIncorrect: 'La bonne réponse est de rappeler Delmas au numéro de votre fiche fournisseur, puis d’appliquer la procédure. Une voix familière peut être imitée, y compris par logiciel ; un e-mail « depuis la bonne adresse » peut venir d’une messagerie piratée ; et enregistrer le RIB « en attendant » expose les paiements suivants.',
        },
        {
          id: 'diag-3',
          type: 'QUESTION',
          kind: 'SINGLE',
          prompt: 'Que faites-vous de ce message ?',
          description: 'Le président vous écrit, depuis son adresse habituelle : « Urgent, merci de valider avant midi le paiement Delmas déjà saisi dans l’outil, je l’ai validé de mon côté. » Le paiement figure bien dans la file de validation, vers le RIB habituel de la fiche fournisseur.',
          options: [
            { id: 'a', text: 'Je le traite normalement : bénéficiaire, compte et procédure sont ceux d’habitude ; je valide dans l’outil.' },
            { id: 'b', text: 'Je refuse : tout message urgent d’un dirigeant doit être traité comme une fraude.' },
            { id: 'c', text: 'Je demande au président de m’envoyer le RIB par e-mail pour comparer.' },
            { id: 'd', text: 'Je réponds au message pour lui demander une preuve de son identité.' },
          ],
          correctOptionIds: ['a'],
          explanationCorrect: 'Exactement. L’urgence seule n’est pas une preuve de fraude. Ici, rien ne change dans le chemin de l’argent : paiement dans l’outil, RIB habituel, double validation. La procédure joue son rôle : vous pouvez valider.',
          explanationIncorrect: 'Ici, rien ne change dans le chemin de l’argent : le paiement est dans l’outil, vers le RIB habituel, avec la double validation. L’urgence seule ne suffit pas à conclure à une fraude, et refuser par principe bloquerait des demandes légitimes. Quant à demander un RIB ou une preuve par e-mail, cela ne vérifie rien.',
        },
        {
          id: 'diag-2',
          type: 'QUESTION',
          kind: 'SINGLE',
          prompt: 'Quelle est la première chose à faire ?',
          description: 'Vendredi, 18 h 05. Vous venez d’exécuter un virement de 42 500 € demandé par e-mail par le « président ». En relisant le message, vous remarquez que l’adresse se termine par .fr au lieu de .com.',
          options: [
            { id: 'a', text: 'Alerter immédiatement ma responsable et la direction financière, pour que la banque tente sans attendre de bloquer ou de rappeler le virement.' },
            { id: 'b', text: 'Écrire au faux président pour exiger l’annulation du virement.' },
            { id: 'c', text: 'Attendre lundi pour en parler, le temps de rassembler les preuves et d’être certain qu’il s’agit d’une fraude.' },
            { id: 'd', text: 'Supprimer le message pour que personne d’autre ne tombe dans le piège.' },
          ],
          correctOptionIds: ['a'],
          explanationCorrect: 'Oui, sans attendre : plus l’alerte est rapide, plus la banque a de chances de bloquer ou de récupérer les fonds. Gardez le message et les détails, ils serviront à la banque et au dépôt de plainte. Il n’y a aucune honte à se faire piéger par une fraude bien préparée ; ce qui compte, c’est la rapidité de l’alerte.',
          explanationIncorrect: 'Le geste prioritaire est d’alerter immédiatement votre responsable et la direction financière : la banque ne peut tenter de bloquer ou de rappeler un virement que si elle est prévenue vite. Attendre d’être certain fait perdre ce temps, écrire à l’escroc ne sert à rien, et supprimer le message efface les éléments utiles à la banque et à la plainte.',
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
          title: 'Ce que vous emportez',
          points: [
            'Ce qui déclenche la vérification, c’est la demande — nouveau bénéficiaire, nouveau RIB, exception à la procédure — pas l’apparence du message.',
            'Une adresse exacte, une voix familière ou des détails internes ne prouvent rien : les messageries piratées et les imitations existent.',
            'Vérifiez par un canal que vous connaissiez déjà (annuaire, fiche fournisseur), jamais celui fourni par le message ou l’appelant.',
            'Aucune exception à la double validation, quel que soit le demandeur.',
            'Au moindre doute, signalez. Si un virement est parti, alertez immédiatement : la banque peut parfois encore le bloquer.',
          ],
        },
      ],
    },
  ],
};
