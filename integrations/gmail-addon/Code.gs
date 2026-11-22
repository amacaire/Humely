/**
 * Humely — bouton "Signaler un phishing" pour Gmail (Google Workspace Add-on).
 *
 * Avant déploiement : remplacez la constante ci-dessous par l'URL réelle de votre API Humely
 * (la même que celle utilisée dans le manifest Outlook), et faites la même substitution dans
 * appsscript.json (logoUrl). Voir docs/integrations/report-button.md pour la procédure complète
 * de déploiement (Apps Script → Google Workspace Marketplace privé, ou installation individuelle
 * pour test).
 */
var HUMELY_API_URL = 'https://REPLACE_WITH_YOUR_HUMELY_API_URL';
// La clé de votre organisation (Humely → Configuration → Bouton « Signaler »). Sans elle, un signalement de vrai phishing n'est pas
// transmis : c'est elle qui le rattache à votre organisation.
var HUMELY_REPORT_KEY = 'REPLACE_WITH_YOUR_REPORT_KEY';

var REPORT_TOKEN_HEADER = 'X-PhishAware-Report-Token';

/** Contextual trigger — runs every time an employee opens an email in Gmail. */
function onGmailMessageOpen(e) {
  var button = CardService.newTextButton()
    .setText('Signaler ce message')
    .setBackgroundColor('#7c3aed')
    .setOnClickAction(CardService.newAction().setFunctionName('reportPhishing'));

  var section = CardService.newCardSection()
    .setHeader('Humely')
    .addWidget(CardService.newTextParagraph().setText('Simulation ou menace réelle ? Signalez ce message en un clic.'))
    .addWidget(button);

  var card = CardService.newCardBuilder().addSection(section).build();
  return [card];
}

/** Button handler. Reads only the currently-open message (least-privilege scope,
 * gmail.addons.current.message.metadata — never the full mailbox) to find our own correlation
 * header, then reports exactly like the Outlook add-in does, against the same backend endpoint. */
function reportPhishing(e) {
  var messageId = e.gmail.messageId;
  var accessToken = e.gmail.accessToken;
  GmailApp.setCurrentMessageAccessToken(accessToken);
  var message = GmailApp.getMessageById(messageId);

  var payload = {
    reporterEmail: Session.getActiveUser().getEmail(),
    reportToken: fetchReportTokenHeader(messageId, accessToken),
    reportKey: HUMELY_REPORT_KEY,
    subject: message.getSubject(),
    senderEmail: extractEmailAddress(message.getFrom()),
    messageId: messageId,
    source: 'GMAIL',
  };

  var resultMessage;
  try {
    var response = UrlFetchApp.fetch(HUMELY_API_URL + '/api/v1/report-button/report', {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
    var body = JSON.parse(response.getContentText());
    resultMessage = body.message || 'Signalement envoyé.';
  } catch (err) {
    resultMessage = "Le signalement n'a pas pu être envoyé. Réessayez dans un instant.";
  }

  return CardService.newActionResponseBuilder()
    .setNotification(CardService.newNotification().setText(resultMessage))
    .build();
}

/** GmailApp's basic service has no generic getHeader(); reads it via the Gmail REST API directly
 * with the same message-scoped access token the contextual trigger already grants — no Advanced
 * Service needs enabling, no broader OAuth scope than "metadata of the currently open message." */
function fetchReportTokenHeader(messageId, accessToken) {
  try {
    var url = 'https://www.googleapis.com/gmail/v1/users/me/messages/' + messageId
      + '?format=metadata&metadataHeaders=' + encodeURIComponent(REPORT_TOKEN_HEADER);
    var response = UrlFetchApp.fetch(url, {
      headers: { Authorization: 'Bearer ' + accessToken },
      muteHttpExceptions: true,
    });
    var data = JSON.parse(response.getContentText());
    var headers = (data.payload && data.payload.headers) || [];
    for (var i = 0; i < headers.length; i++) {
      if (headers[i].name === REPORT_TOKEN_HEADER) return headers[i].value;
    }
    return undefined;
  } catch (err) {
    return undefined;
  }
}

function extractEmailAddress(fromHeader) {
  var match = /<([^>]+)>/.exec(fromHeader || '');
  return match ? match[1] : fromHeader;
}
