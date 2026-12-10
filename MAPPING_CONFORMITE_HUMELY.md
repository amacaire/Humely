# MAPPING_CONFORMITE_HUMELY : ce que Humely fait réellement pour NIS2, le RGPD et ISO/IEC 27001

Rédigé le 2026-11-07. Ce document est la **référence de toutes les affirmations** des pages `/conformite`, `/conformite/nis2`, `/conformite/rgpd` et `/conformite/iso-27001`. Toute phrase des pages doit pouvoir être rattachée à une ligne de ce tableau. Une ligne « Non couvert » ne doit jamais être contournée par une formulation commerciale.

## 0. Méthode et fiabilité des sources

| Référentiel | Source lue | Niveau de preuve | Réserve |
|---|---|---|---|
| RGPD (UE) 2016/679 | CNIL, texte intégral par chapitres (cnil.fr/fr/reglement-europeen-protection-donnees/chapitre1, 2, 4, 8) | **Texte français lu mot pour mot**, articles 4(12), 5(1)(f), 5(2), 24(1), 32(1), 32(2), 32(4), 33(1), 39(1)(b), 83(4)(5) | Aucune |
| NIS2, directive (UE) 2022/2555 | EUR-Lex et ANSSI : **illisibles** par l'outil (réponse vide). Miroir anglais non officiel (nis-2-directive.com) pour les articles 20, 21, 23, 34, 41 | Texte **anglais, source secondaire** | Citer les numéros d'article et paraphraser ; ne jamais présenter une citation française comme officielle sans relecture sur EUR-Lex |
| État de la transposition française | Page d'aide ANSSI (mise à jour le 19/09/2025), directive-nis2.fr (10/04/2026), presse spécialisée jusqu'à début octobre 2026 | Concordant : loi **non promulguée**, examen en séance publique à l'Assemblée **reporté sans nouvelle date** (octobre 2026) | Aucune source officielle postérieure à septembre 2025 lue. Les pages affichent une mention datée et renvoient à l'ANSSI |
| ISO/IEC 27001:2022 | iso.org : **403** ; texte payant. Aucune source ouverte ne reproduit les clauses | Numéros et intitulés de clauses et de mesures de l'Annexe A **connus de façon stable** (édition 2022, 93 mesures en 4 thèmes) ; **libellés exacts non vérifiés** | Les pages ne citent **aucun extrait** de la norme : numéros, intitulés, explication dans nos mots, invitation à lire la norme. Date de fin de transition 2013→2022 (31 octobre 2025) : une seule source secondaire, **non utilisée sur le site** |
| uSecure | Pages /fr/framework/{nis-2,iso-27001,gdpr,compliance} lues | Structure et logique seulement | Rien n'est copié |

**À faire par un humain avant publication** : relire les citations d'articles NIS2 sur EUR-Lex, vérifier les intitulés ISO sur la norme ou le site de l'AFNOR, vérifier le statut de la loi Résilience sur le site de l'Assemblée nationale.

## 1. Inventaire des fonctions réellement utiles (vérifié dans le code)

| # | Fonction | Ce qu'elle fait vraiment | Preuve dans le code | Réserves |
|---|---|---|---|---|
| F1 | Cours (Académie) | Cours interactifs, bibliothèque de 9 cours, studio de création, versions brouillon / publié / archivé, note de réussite réglable | `api/src/training`, `training_versions` | Le rattachement d'une complétion à la version exacte du cours suivi n'est pas vérifié : ne pas l'affirmer |
| F2 | Affectation et suivi | Assignation, date limite (programmes), relances à cadence choisie (1, 3, 7, 14, 30 jours), cours obligatoires, rapport par personne et par cours : statut, score, tentatives, dates d'inscription, de début, de fin | `course-learning.controller.ts`, `training/engine/settings.ts` | « Cours obligatoires » = liste réglable ; pas de règle par rôle ou par poste |
| F3 | Exports de formation | CSV par personne, par cours, global ; **certificat PDF** nominatif (nom, cours, date, logo de l'organisation) | `training-reports/*export.csv`, `certificate-pdf.service.ts` | Le certificat atteste la complétion d'un cours Humely, rien de plus |
| F4 | Simulations | Campagnes, 20 modèles, page pédagogique après clic, comportements mesurés (ouverture indicative, clic, saisie, signalement) | `api/src/campaigns`, `learning` | Aucune simulation n'est « preuve de conformité » |
| F5 | Rapports de campagne | Rapport, PDF, CSV des destinataires, partage `/r/:token` | `reports` | |
| F6 | Archives de rapports | Instantanés **figés** mensuels ou trimestriels de la vue d'ensemble, relus tels que générés (jamais recalculés), PDF, envoi par e-mail optionnel | `report-snapshots.service.ts` | Figé dans Humely, **sans horodatage opposable** ni signature |
| F7 | Risque humain | Maturité /100 en trois bandes (100 − indice de risque) avec fiabilité, évolution, quatre comportements, actions prioritaires chiffrées, accompagnement individuel (permission distincte, consultations journalisées), rapport direction agrégé, interventions avec comparaison avant/après à 30 jours quand les données suffisent | `api/src/risk`, `docs/product/human-risk-management.md` | Modèle déterministe HRM_V1 ; 0 ne veut pas dire « aucun risque » ; seuil de confidentialité 5 personnes appliqué à l’organisation et aux groupes, avec suppression complémentaire |
| F8 | Signalement | Bouton « Signaler » Outlook / Gmail ; un e-mail réel signalé arrive sur la page Signalements | `docs/integrations/report-button.md` | **Non vérifié de bout en bout** ; nécessite HTTPS public ; ne remplace pas un processus de gestion d'incident |
| F9 | Journal d'audit | Qui a fait quoi, quand : réglages, rôles, exports, effacements, campagnes, formations, MFA, retrait de membres… ; permission dédiée `administration.audit.view` ; **conservé 12 mois** (paramètre serveur, minimum 90 jours), purge elle-même journalisée | `audit`, `audit-labels.ts` | **Aucun export du journal** (l'interface invite à « exporter » mais aucune route d'export n'existe). Durée non réglable par le client |
| F10 | Droits des personnes | Export complet des données d'un collaborateur, effacement (anonymisation), export complet de l'organisation (JSON), suppression de l'organisation avec délai de 30 jours, chaque export / effacement journalisé | `employees.controller.ts`, `data/page.tsx`, `erasure.ts` | Pas de registre des demandes ; le traitement des demandes reste manuel côté client |
| F11 | Conservation | Pseudonymisation automatique des résultats individuels après une durée choisie (nuit), compteurs conservés ; seuil de confidentialité des groupes | `results-retention.service.ts` | Pseudonymisation, pas suppression des agrégats |
| F12 | Accès | Rôles fixes et personnalisés, permissions fines vérifiées côté serveur à chaque requête, MFA TOTP avec option **obligatoire pour toute l'organisation**, isolation par organisation | `docs/security.md` | JWT valide 7 jours sans révocation individuelle (limite connue) |
| F13 | Collaborateurs | Mon espace sans compte (liens expirants, révocables), League, portail ; minimisation : e-mail, prénom, nom, groupe | `docs/security.md` | |
| F14 | Sentinel | Lecture seule de l'état des identités Microsoft 365 / Entra ID / Active Directory : MFA, comptes privilégiés, comptes inactifs, 30 contrôles avec limites affichées ; export CSV ; statuts « non vérifiable » et « données insuffisantes » assumés | `docs/integrations/sentinel.md` | **Jamais exécuté sur un vrai tenant** ni un vrai domaine ; un contrôle « PASS » n'est pas une preuve de sécurité ; ne parle pas de conformité |
| F15 | Surveillance d'exposition | Code présent | | **Ne pas évoquer** (consigne du projet) |
| F16 | Hébergement, DPA, certifications | **Rien de publié** : hébergeur non désigné, DPA « à valider » (`Todo` dans `/rgpd`) | page `/rgpd` | Les pages de conformité ne disent **rien** sur l'hébergement ni sur une certification de Humely |

## 2. Échelle de classement

- **Contribution directe** : Humely met en œuvre ou documente lui-même l'élément visé (par exemple « suivre la formation du personnel »). Cela ne signifie pas que l'exigence est satisfaite.
- **Contribution indirecte** : Humely produit une donnée, un indicateur ou une habitude utile à l'exigence, qui reste à intégrer à un dispositif plus large.
- **Non couvert** : hors du produit. La page le dit ou n'en parle pas, elle ne le suggère jamais.

## 3. NIS2 : directive (UE) 2022/2555

Entités visées : « essentielles » et « importantes » (article 3), dans des secteurs listés aux annexes. La transposition française (projet de loi relatif à la résilience des infrastructures critiques et au renforcement de la cybersécurité) n'est **pas terminée** à la date de rédaction. Échéance européenne : 17 octobre 2024 (article 41). Les obligations ne s'appliqueront en France qu'à la promulgation de la loi, des décrets et des arrêtés.

| Référence | Exigence (en substance) | Sens concret | Fonction Humely | Ce que cela permet | Données / éléments de preuve | Limites | Complémentaire | Classe |
|---|---|---|---|---|---|---|---|---|
| Art. 20(1) | La direction approuve les mesures de gestion des risques, en supervise la mise en œuvre et peut être tenue responsable | Gouvernance : la direction décide et contrôle | F7 (résumé exécutif, tendance), F6 (archives de rapports) | Donner à la direction une lecture régulière et datée de l'état du facteur humain | Archives mensuelles / trimestrielles en PDF | Humely n'organise pas l'approbation ni la décision de la direction | Procès-verbaux, validation formelle de la politique | Contribution indirecte |
| Art. 20(2) | Les membres de la direction suivent une formation ; les entités sont encouragées à proposer des formations similaires à leurs salariés, régulièrement | Direction formée aux risques ; salariés formés à intervalles réguliers | F1, F2, F3 | Assigner des cours à un groupe « direction » et à l'ensemble des salariés, relancer, suivre la complétion, exporter | Rapport de formation par personne, CSV, certificat PDF | Les cours de la bibliothèque (9) ne sont pas conçus spécifiquement pour des dirigeants au sens de l'article 20 ; le contenu « gouvernance » est à créer dans le studio | Programme de formation de la direction propre à l'entité | Contribution directe (formation des salariés) / indirecte (direction) |
| Art. 21(2)(a) | Politiques d'analyse des risques et de sécurité des systèmes d'information | Cadre de gestion du risque | F7 | Fournir une mesure du **risque humain** à intégrer à l'analyse | Score, confiance, actions | Ne couvre ni les actifs, ni les menaces techniques, ni la méthode d'analyse | EBIOS RM, ISO 27005, politiques | Contribution indirecte |
| Art. 21(2)(b) | Gestion des incidents | Détecter, traiter, notifier | F8, F4 (réflexe de signalement) | Habituer les collaborateurs à signaler ; mesurer le taux de signalement ; centraliser des signalements d'e-mails réels | Taux de signalement, page Signalements | F8 non vérifié de bout en bout ; aucune gestion d'incident, aucune notification à l'autorité (art. 23) | Procédure de gestion d'incident, SOC / prestataire | Contribution indirecte |
| Art. 21(2)(c) | Continuité, sauvegardes, reprise, gestion de crise | | | | | | | **Non couvert** |
| Art. 21(2)(d) | Sécurité de la chaîne d'approvisionnement | | | | | | | **Non couvert** |
| Art. 21(2)(e) | Sécurité de l'acquisition, du développement, de la maintenance, gestion des vulnérabilités | | | | | | | **Non couvert** |
| Art. 21(2)(f) | Politiques et procédures pour évaluer l'efficacité des mesures | Mesurer ce qui est mis en place | F7 (interventions avec avant/après à 30 jours), F4, F6 | Mesurer l'efficacité **de la sensibilisation** dans le temps | Tendance, comparaison avant/après quand les données suffisent | Ne mesure que le volet humain ; l'efficacité n'est pas affirmée quand les données sont insuffisantes | Audits, tests d'intrusion, indicateurs techniques | Contribution directe (volet sensibilisation) |
| Art. 21(2)(g) | Pratiques de base en matière de cyberhygiène et formation à la cybersécurité | C'est le cœur de la page | F1, F2, F3, F4, F7 | Former, simuler, relancer, mesurer, documenter | Rapports, CSV, certificats, archives | Une formation n'est pas une preuve de comportement ; une simulation n'est pas un contrôle | Politique de cyberhygiène, charte, contrôles techniques | Contribution directe |
| Art. 21(2)(h) | Cryptographie et chiffrement | | | | | | | **Non couvert** |
| Art. 21(2)(i) | Sécurité des ressources humaines, contrôle d'accès, gestion des actifs | Sensibilisation des personnels, accès limités | F1 (volet RH), F12 (accès, rôles, journal d'audit), F14 (comptes privilégiés Microsoft) | Former les nouveaux arrivants (cours obligatoires), contrôler les accès à Humely lui-même ; Sentinel donne une lecture des comptes privilégiés | Rôles, journal d'audit, constats Sentinel | Aucune gestion des actifs ni des habilitations de l'entité ; Sentinel jamais éprouvé en environnement réel | IAM, revues d'habilitations, inventaire | Contribution indirecte |
| Art. 21(2)(j) | AMF / authentification continue, communications sécurisées | | F14, F12 | Sentinel lit l'état de l'AMF des comptes Microsoft ; Humely propose l'AMF obligatoire pour ses propres comptes | Taux MFA Sentinel, politique MFA journalisée | Lecture seule ; ne déploie ni n'impose l'AMF chez le client | Déploiement MFA, accès conditionnel | Contribution indirecte |
| Art. 23(4) | Alerte précoce 24 h, notification 72 h, rapport final à un mois | | | | | | | **Non couvert** (Humely ne notifie pas les autorités) |
| Art. 34(4)(5) | Amendes jusqu'à 10 M€ / 2 % (essentielles), 7 M€ / 1,4 % (importantes), maxima « d'au moins » | Rappel d'enjeu | | | | **Ne pas utiliser comme argument de peur** ; pas de montant sur la page sans nuance | | Information |

## 4. RGPD : règlement (UE) 2016/679

Le RGPD ne vise pas « la formation » en tant que telle. Il impose des mesures techniques et organisationnelles appropriées (articles 24 et 32) et fait de la sensibilisation et de la formation du personnel une **mission du délégué à la protection des données** (article 39(1)(b)). Le lien est donc réel mais **indirect**. L'article 32(4) vise les personnes agissant sous l'autorité du responsable et ayant accès aux données.

| Référence | Exigence (lue sur la CNIL) | Sens concret | Fonction Humely | Ce que cela permet | Éléments de preuve | Limites | Complémentaire | Classe |
|---|---|---|---|---|---|---|---|---|
| Art. 5(1)(f) | Sécurité appropriée, y compris protection contre le traitement non autorisé ou illicite et la perte, « à l'aide de mesures techniques ou organisationnelles appropriées » (intégrité et confidentialité) | Un collaborateur qui clique sur un lien frauduleux est une cause fréquente d'accès non autorisé | F1, F4, F7 | Réduire le risque d'erreur humaine, une mesure **organisationnelle** parmi d'autres | Rapports, archives | Humely ne protège aucune donnée ; il forme ceux qui les manipulent | Mesures techniques (chiffrement, sauvegardes, accès) | Contribution indirecte |
| Art. 5(2) | Le responsable du traitement est responsable et doit être **en mesure de démontrer** le respect (responsabilité) | Documenter ce qui est fait | F3, F6, F9 | Conserver des traces de la formation dispensée et de l'état du risque humain | CSV de formation, certificats, archives, journal d'audit | Les traces de Humely ne prouvent que le volet sensibilisation | Registre des traitements, politiques, analyses d'impact | Contribution indirecte |
| Art. 24(1) | Mesures techniques et organisationnelles appropriées, démontrables, réexaminées et actualisées si nécessaire | Mesures revues dans le temps | F2, F6, F7 | Répéter la sensibilisation et en suivre l'évolution | Archives mensuelles / trimestrielles | Le réexamen global reste à la charge du responsable | | Contribution indirecte |
| Art. 32(1) | Niveau de sécurité adapté au risque ; liste non limitative (pseudonymisation, chiffrement, confidentialité / intégrité / disponibilité / résilience, rétablissement, test et évaluation régulière de l'efficacité) | | F7, F4 (test régulier du facteur humain) | Fournir une mesure régulière de l'efficacité de la **sensibilisation**, qui répond à l'esprit du (d) pour ce volet | Tendance, interventions | Le (d) vise l'ensemble des mesures : Humely n'en est qu'un élément. Chiffrement, disponibilité, rétablissement : non couverts | | Contribution indirecte (d) / **Non couvert** (a)(b)(c) |
| Art. 32(2) | Évaluer le risque (destruction, perte, altération, divulgation, accès non autorisé) | | F7 | Alimenter l'évaluation avec le risque humain | | Pas d'évaluation du risque sur les données | AIPD, analyse de risques | Contribution indirecte |
| Art. 32(4) | Mesures pour que toute personne agissant sous l'autorité du responsable ne traite les données que sur instruction | Cadrer les personnels | F1, F2 | Former et relancer, **mais** l'instruction et l'engagement de confidentialité sont des documents RH | Rapport de formation | Aucune charte, aucun engagement signé : **pas de fonction d'attestation de lecture** | Charte, clauses contractuelles, habilitations | Contribution indirecte |
| Art. 33(1) | Notification d'une violation à la CNIL sous 72 h | | | | | Humely ne gère pas les violations | Procédure de violation, registre | **Non couvert** |
| Art. 39(1)(b) | Le DPO contrôle le respect du règlement, y compris la répartition des responsabilités, **la sensibilisation et la formation du personnel** participant aux opérations de traitement, et les audits s'y rapportant | Le DPO a une mission de sensibilisation et de contrôle | F1, F2, F3, F6 | Outiller le DPO / référent : former, suivre, exporter | Rapport de formation, CSV, archives | **Mission du DPO**, pas obligation de Humely ; tous les organismes n'ont pas de DPO | Plan de sensibilisation du DPO | Contribution directe (outil de sensibilisation) |
| Art. 83(4)(5) | Amendes jusqu'à 10 M€ / 2 % (obligations des art. 25 à 39) et 20 M€ / 4 % (principes de base, art. 5 à 9, droits) | | | | | Ne pas utiliser comme épouvantail ; l'art. 5 relève du palier le plus élevé, l'art. 32 du palier inférieur | | Information |
| Droits des personnes (art. 15 à 22) | Accès, effacement… | Humely-même est un traitement de données de collaborateurs | F10, F11, F13 | **Pour les données que Humely traite**, export et effacement par personne, conservation limitée, minimisation | Entrées du journal d'audit | Ne traite pas les droits sur les autres traitements de l'entité ; hébergeur et DPA non publiés | | Contribution directe (pour Humely uniquement) |

**Point sensible.** Une simulation de phishing traite des données personnelles de collaborateurs (comportements). La page RGPD doit aider à **bien utiliser** Humely : information préalable des salariés, seuil de confidentialité, pseudonymisation, absence de classement individuel public. Elle ne doit pas affirmer que la base légale ou l'information du CSE sont réglées par le produit (une aide existe pour la Cyber League en France : `/gamification/conformite`).

## 5. ISO/IEC 27001:2022

Les libellés ci-dessous sont des **intitulés connus de l'édition 2022**, non revérifiés sur le texte payant. Les pages ne reproduisent aucun extrait de la norme. L'Annexe A est un **référentiel de mesures** dont l'applicabilité est justifiée dans la déclaration d'applicabilité ; elle n'est pas une liste à cocher.

| Référence | Sujet | Sens concret | Fonction Humely | Ce que cela permet | Éléments de preuve | Limites | Complémentaire | Classe |
|---|---|---|---|---|---|---|---|---|
| Clause 7.2 | Compétence | Déterminer les compétences nécessaires, s'assurer que les personnes sont compétentes (formation, expérience), évaluer l'efficacité des actions, conserver des informations documentées | F1, F2, F3 | Former, noter (note de réussite), exporter, conserver | Rapport de formation (score, tentatives, dates), certificat | Humely ne définit pas les compétences requises de l'organisme ; ne couvre que le volet sécurité de l'information | Matrice de compétences, évaluations RH | Contribution directe (formation, trace) |
| Clause 7.3 | Sensibilisation | Les personnes connaissent la politique de sécurité, leur contribution à l'efficacité du SMSI et les conséquences d'un non-respect | F1, F4 | Sensibiliser par cours et simulations | Complétions, résultats | **Les cours ne présentent pas la politique de l'organisme** ; c'est à l'organisme d'y relier sa politique (cours personnalisé dans le studio) | Diffusion de la politique | Contribution directe (avec réserve) |
| Clause 7.4 | Communication | Ce qui est communiqué, quand, à qui | F2 (relances), F13 | Communiquer auprès des collaborateurs | | Pas de plan de communication | | Contribution indirecte |
| Clause 7.5 | Informations documentées | Créer, mettre à jour, maîtriser | F3, F6, F9 | Produire des enregistrements datés : rapports, archives figées, journal | CSV, PDF, archives | Pas de GED ni de gestion documentaire du SMSI ; pas de signature ni d'horodatage opposable ; le journal d'audit est conservé 12 mois | Système documentaire du SMSI | Contribution indirecte |
| Clause 9.1 | Surveillance, mesure, analyse, évaluation | Définir quoi mesurer, comment, quand | F7, F4, F6 | Indicateurs de sensibilisation et de risque humain, périodiques | Tendance, archives | Indicateurs limités au facteur humain ; définition du plan de mesure par l'organisme | Plan d'indicateurs SMSI | Contribution directe (indicateurs) |
| Clause 9.2 | Audit interne | | | | Archives et exports peuvent être **fournis à l'auditeur** | Humely n'audite pas | Programme d'audit interne | Contribution indirecte |
| Clause 9.3 | Revue de direction | Entrées de la revue (résultats de mesure, retours) | F6, F7 | Alimenter la revue de direction d'un chiffre et d'une tendance sur le facteur humain | Archive trimestrielle PDF | Humely ne tient pas la revue | Compte rendu de revue | Contribution indirecte |
| Clause 10 | Amélioration continue, non-conformités | Boucle d'amélioration | F7 (actions prioritaires, interventions, retest) | Boucle « mesurer, former, retester » | Interventions mesurées | Les non-conformités du SMSI se traitent hors Humely | Registre d'actions correctives | Contribution indirecte |
| A.6.3 | Sensibilisation, éducation et formation à la sécurité de l'information | La mesure la plus directement visée | F1, F2, F3, F4 | Programme de sensibilisation suivi | Rapports, certificats | La mesure demande des mises à jour **sur la politique et les procédures de l'organisme** : à intégrer au contenu | Programme de formation de l'organisme | Contribution directe |
| A.6.8 | Signalement des événements de sécurité | | F8, F4 | Habituer au signalement | Taux de signalement | F8 non vérifié de bout en bout ; pas de gestion des événements | Procédure de signalement | Contribution indirecte |
| A.5.24 à A.5.28 | Gestion des incidents | | | | | | | **Non couvert** |
| A.5.15, A.5.16, A.5.18, A.8.2, A.8.5 | Contrôle d'accès, identités, droits, accès privilégiés, authentification sécurisée | | F12 (pour Humely), F14 (Sentinel) | Lecture de l'état de l'AMF et des comptes privilégiés Microsoft | Constats et export CSV Sentinel | Jamais exécuté sur un vrai tenant ; lecture seule ; hors Microsoft : non couvert | Gestion des identités et des accès | Contribution indirecte |
| A.6.1, A.6.2, A.6.4 | Vérification des antécédents, conditions d'emploi, processus disciplinaire | | | | | | | **Non couvert** |
| A.5.10, A.5.36, A.5.37 | Utilisation correcte, conformité aux politiques, procédures | | | | | Pas d'attestation de lecture | Charte, procédures | **Non couvert** (recommandation produit) |
| A.8.7 | Protection contre les logiciels malveillants | | F4 (vigilance) | Réflexes face à un message piégé | | Pas une protection technique | Antivirus, EDR | Contribution indirecte |
| Certification | Obtenue auprès d'un organisme accrédité après audit | | | | | **Humely ne certifie rien et n'est pas certifié ISO 27001** (aucune certification de Humely n'existe dans le dépôt) | Organisme de certification | **Non couvert** |

## 6. Ce que Humely ne couvre pas, tous référentiels confondus

Sauvegardes et continuité ; cryptographie ; chaîne d'approvisionnement ; développement sécurisé et vulnérabilités ; notification d'incident aux autorités (art. 23 NIS2, art. 33 RGPD) ; registre des traitements, AIPD, DPO ; analyse de risques de l'organisme ; gestion documentaire du SMSI ; déclaration d'applicabilité ; audit interne ; revue de direction ; attestation de lecture d'une charte ; certification.

## 7. Formulations autorisées et interdites

**Autorisées** : « Accompagnez votre démarche de conformité » ; « Contribuez à répondre à certaines exigences » ; « Documentez vos actions de formation » ; « Préparez des éléments utiles à vos démarches d'audit » ; « Suivez la formation de vos équipes » ; « Mesurez l'évolution du facteur humain ».

**Interdites** : « conforme NIS2 / RGPD / ISO 27001 grâce à Humely » ; « Humely certifie… » ; « garantit… » ; « il suffit de… » ; « preuve de conformité » ; « rapport recevable par un auditeur » ; « répond à l'article X » sans nuance ; toute allusion à l'hébergement, à une certification de Humely, ou aux fuites de données.

## 8. Écarts entre la promesse commerciale possible et le produit réel

1. **Le journal d'audit n'est pas exportable** alors que la conformité et l'audit sont précisément le cas d'usage : l'interface invite à « exporter » sans bouton. C'est le premier écart à corriger.
2. **Rien n'atteste qu'une personne a lu une charte** ou une politique : c'est le premier réflexe des auditeurs ISO et RSSI.
3. **Les archives de rapports sont figées sans être horodatées de façon opposable** : elles aident un dossier, elles ne le prouvent pas.
4. **Pas de contenu « direction »** (art. 20 NIS2) ni de cours NIS2 / RGPD / ISO dans la bibliothèque.
5. **Hébergeur et DPA non publiés** : un acheteur conformité les demandera avant tout le reste.
6. **Sentinel jamais éprouvé sur un vrai tenant** : n'est présenté qu'avec ses limites.
7. **Bouton « Signaler » non vérifié de bout en bout**.
8. La durée de conservation du journal n'est pas réglable par le client.

## 9. Recommandations d'évolution produit (pour le rapport final)

Distinguées des fonctions existantes ; **aucune n'est présentée comme disponible sur le site**.

| Priorité | Évolution | Pourquoi |
|---|---|---|
| P1 | Export CSV / PDF du journal d'audit, avec filtres de période | Écart n°1 ; indispensable à un dossier d'audit |
| P1 | Page « Dossier de preuves » : un export unique (période choisie) regroupant formation, simulations, risque humain, droits exercés | Réduit le travail du RSSI avant audit |
| P1 | Publication de l'hébergeur, du DPA, de la liste des sous-traitants | Préalable de tout achat conformité |
| P2 | Attestation de lecture d'une charte ou politique (document, version, date, personne) | Art. 32(4) RGPD, 7.3 et A.5.36 ISO |
| P2 | Parcours de formation prêts à l'emploi « direction / dirigeants » et « cyberhygiène NIS2 » | Art. 20(2) et 21(2)(g) NIS2 |
| P2 | Rattachement de chaque complétion à la version du cours suivie | Traçabilité de contenu |
| P2 | Obligations de formation par groupe ou par rôle avec échéance et rattrapage | Cours obligatoires aujourd'hui sans rôle |
| P3 | Durée de conservation du journal réglable | |
| P3 | Horodatage opposable (scellement) des archives de rapports | |
| P3 | Registre des demandes d'exercice de droits | |
| P3 | Cours et glossaire alignés sur l'Annexe A (A.6.3, A.6.8) | |

Ces évolutions sont des **hypothèses de produit**, à valider avec 3 à 5 RSSI ou DPO avant de les construire.

## 10. Positionnement face à uSecure (logique seulement)

À partir des pages /fr/framework/ lues : un menu « Cadres » listant chaque référentiel ; une page « hub » avec une carte par référentiel ; un gabarit **identique** pour toutes les pages (promesse, 3 à 5 blocs, argument de plateforme unique, FAQ, preuves sociales) ; un argumentaire « le risque humain est l'écart à documenter » ; des réponses de FAQ souvent catégoriques (« oui ») ; aucune mention « ceci n'est pas un conseil juridique » ; des titres en anglais sur des pages françaises.

**Ce que Humely fait autrement** : trois pages **différentes** (la page NIS2 part de la gouvernance et de l'échéance, la page RGPD de la responsabilité et de la preuve des mesures, la page ISO du système de management et de ses clauses) ; une section « ce que Humely ne couvre pas » sur chaque page ; des réponses nuancées ; pas de logos clients ni d'avis ; un français sans anglicisme inutile.

## 11. Réalisation (2026-11-07)

**Architecture retenue.** Un menu « Conformité ▾ » dans l'en-tête (NIS2, RGPD, ISO 27001, puis « Vue d'ensemble de la conformité »), le même bloc dans le menu mobile, une colonne « Conformité » dans le pied de page, un bandeau discret sur l'accueil (après « Vos équipes », avant les tarifs) et un « Voir aussi » croisé sur chaque page. Pages : `/conformite` (hub), `/conformite/nis2`, `/conformite/rgpd`, `/conformite/iso-27001`, ajoutées à `sitemap.ts` et à la liste autorisée de `robots.ts`.

**Pourquoi ce choix, et ses coûts.** Un point d'entrée unique « Conformité » évite d'afficher trois entrées dans une barre déjà pleine, et le hub sert aux visiteurs qui ne savent pas quel texte les concerne. Le menu à sept entrées débordait (mesuré : 1286 px pour 1280 de large). Deux décisions en découlent, à confirmer : (1) « FAQ » quitte la barre horizontale (elle reste dans le pied de page, le menu mobile et les pages) ; (2) la barre horizontale ne s'affiche qu'à partir de 1024 px (auparavant 768 px), le menu mobile couvre donc les tablettes.

**Composition.** Briques communes dans `web/src/components/marketing/compliance/parts.tsx` (héros, titres, FAQ, encadré « limites », sources, bandeau final, repères de contribution) ; chaque page garde sa composition : NIS2 (point de situation daté, directive en quatre idées, lecture article par article, direction, trois situations, pièces conservables), RGPD (chaîne d'articles, parcours « du clic à la violation », trois citations vérifiées sur la CNIL, destinataires, Humely et vos données), ISO (carte des clauses, trio 7.2 / 7.3 / A.6.3, boucle de mesure à l'amélioration, questions d'audit, rôles). FAQ distinctes (6, 6, 6, 3), données structurées WebPage + BreadcrumbList + FAQPage, Open Graph, canonical.

**Vérifié** (navigateur, base de dev, sans API) : 4 pages × 3 tailles sans débordement ; menus au clavier et à la souris ; accordéons ; ancres ; 21 liens internes par page résolus ; JSON-LD valide et FAQ cohérente avec la page ; Lighthouse accessibilité 100 sur les 4 pages, SEO 100 (92 sur une passe du hub : `robots.txt` jugé invalide, problème déjà connu et non traité), bonnes pratiques 96 (erreurs de console = API locale absente). `tsc`, `eslint`, Vitest 517/517.

**Corrections de rigueur apportées après relecture** : suppression d'une citation française de l'article 21 non vérifiée ; suppression de « aucun classement des collaborateurs » (faux : « Personnes à suivre » classe par priorité d'intervention) ; « certificat de réussite » devenu « certificat de fin de cours » ; « conservé 12 mois » devenu « par défaut » ; le hub et l'accueil n'affirment plus que les trois textes « exigent » une formation.

**À faire par un humain avant publication** : relire les articles NIS2 sur EUR-Lex, vérifier la numérotation ISO dans la norme, revérifier le statut de la loi Résilience (constante `STATUS_AS_OF` dans `nis2/page.tsx`), faire relire par un juriste ou un DPO, mesurer la performance sur une build de production au repos.

## 12. Refonte de la page NIS2 (2026-12-07)

- **Sources relues le 2026-12-06** : dossiers législatifs du Sénat (pjl24-033, mis à jour le 1er décembre 2026) et de l'Assemblée nationale (DLR5L17N50731). Projet de loi « Résilience » adopté par le Sénat le 12 mars 2025, adopté et modifié par l'Assemblée le 17 novembre 2026, commission mixte paritaire convoquée le 24 novembre 2026, **non promulgué**. MesServicesCyber : transposition « en cours », 18 secteurs (11 + 7), test d'éligibilité en ligne, ReCyF v2.5 présenté comme « version de travail ». EUR-Lex : articles 2, 3, 34 et 41 lus mot pour mot ; 20(2), 21(2) et 23(4) seulement par résumé, d'où les formulations « en substance » sur la page. cyber.gouv.fr reste illisible pour l'outil.
- **Échelle de la matrice** de la page : *directe* (= directe ci-dessus), *partielle* (une partie de l'objectif, le volet humain), *complémentaire* (= indirecte), *hors périmètre* (= non couvert). Chaque ligne de `web/src/components/marketing/nis2/content.ts` (MATRIX) reprend une ligne du §3.
- **Correction du §1 et du §8** : le journal d'audit est désormais **exportable en CSV** (bouton « Exporter en CSV », filtres appliqués), vu dans l'application le 2026-12-06. L'écart n°1 du §8 est donc levé.
- **Sentinel** : aucune capture publiée, parce que la connexion Entra de l'organisation de démonstration est un vrai tenant. La page montre une liste tirée du catalogue de 30 contrôles, présentée comme telle.
- À revérifier à chaque publication : `STATUS_AS_OF` et `TIMELINE` dans `nis2/content.ts` (issue de la CMP, promulgation, décrets).
