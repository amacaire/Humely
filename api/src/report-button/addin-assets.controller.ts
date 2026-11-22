import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';

const OFFICE_JS_ORIGIN = 'https://appsforoffice.microsoft.com';

/** The organisation's key (ReportButtonService.installationKey) as it may appear in a URL: anything else is ignored, never interpolated. */
const REPORT_KEY = /^[A-Za-z0-9_-]{20,200}$/;

function apiUrl() {
  return (process.env.API_URL ?? 'http://localhost:3001').replace(/\/$/, '');
}

/** Serves the Outlook add-in's manifest + command-runner page. Dynamic (not static files) purely
 * to interpolate API_URL per deployment — everything else here is fixed markup. Icons themselves
 * are plain static files (see main.ts's useStaticAssets), nothing to interpolate there. */
@Controller('addins/outlook')
export class AddinAssetsController {
  /** `?k=`: the organisation's key, carried on to the add-in's page so that its real-phishing reports count for that organisation. */
  @Get('manifest.xml')
  manifest(@Query('k') k: string | undefined, @Res() res: Response) {
    const base = apiUrl();
    const keyParam = typeof k === 'string' && REPORT_KEY.test(k) ? `?k=${k}` : '';
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<OfficeApp xmlns="http://schemas.microsoft.com/office/appforoffice/1.1"
           xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
           xmlns:bt="http://schemas.microsoft.com/office/officeappbasictypes/1.0"
           xmlns:mailappor="http://schemas.microsoft.com/office/mailappversionoverrides/1.0"
           xsi:type="MailApp">
  <Id>3f6b2f2e-7c1a-4b8e-9d4a-humely-report-button</Id>
  <Version>1.0.0.0</Version>
  <ProviderName>Humely</ProviderName>
  <DefaultLocale>fr-FR</DefaultLocale>
  <DisplayName DefaultValue="Humely — Signaler un phishing" />
  <Description DefaultValue="Signale un email suspect (simulation Humely ou menace réelle) directement depuis Outlook." />
  <IconUrl DefaultValue="${base}/addins/outlook/icons/icon-32.png" />
  <HighResolutionIconUrl DefaultValue="${base}/addins/outlook/icons/icon-80.png" />
  <SupportUrl DefaultValue="${base}" />
  <AppDomains>
    <AppDomain>${base}</AppDomain>
  </AppDomains>
  <Hosts>
    <Host Name="Mailbox" />
  </Hosts>
  <Requirements>
    <Sets>
      <Set Name="Mailbox" MinVersion="1.9" />
    </Sets>
  </Requirements>
  <FormSettings>
    <Form xsi:type="ItemRead">
      <DesktopSettings>
        <SourceLocation DefaultValue="${base}/addins/outlook/commands.html${keyParam}" />
      </DesktopSettings>
    </Form>
  </FormSettings>
  <Permissions>ReadItem</Permissions>
  <Rule xsi:type="RuleCollection" Mode="Or">
    <Rule xsi:type="ItemIs" ItemType="Message" FormType="Read" />
  </Rule>
  <DisableEntityHighlighting>false</DisableEntityHighlighting>
  <VersionOverrides xmlns="http://schemas.microsoft.com/office/mailappversionoverrides" xsi:type="VersionOverridesV1_0">
    <Requirements>
      <bt:Sets DefaultMinVersion="1.9">
        <bt:Set Name="Mailbox" />
      </bt:Sets>
    </Requirements>
    <Hosts>
      <Host xsi:type="MailHost">
        <DesktopFormFactor>
          <FunctionFile resid="commands.url" />
          <ExtensionPoint xsi:type="MessageReadCommandSurface">
            <OfficeTab id="TabDefault">
              <Group id="humelyReportGroup">
                <Label resid="groupLabel" />
                <Control xsi:type="Button" id="humelyReportButton">
                  <Label resid="buttonLabel" />
                  <Supertip>
                    <Title resid="buttonLabel" />
                    <Description resid="buttonTooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="icon16" />
                    <bt:Image size="32" resid="icon32" />
                    <bt:Image size="80" resid="icon80" />
                  </Icon>
                  <Action xsi:type="ExecuteFunction">
                    <FunctionName>reportPhishing</FunctionName>
                  </Action>
                </Control>
              </Group>
            </OfficeTab>
          </ExtensionPoint>
        </DesktopFormFactor>
      </Host>
    </Hosts>
    <Resources>
      <bt:Images>
        <bt:Image id="icon16" DefaultValue="${base}/addins/outlook/icons/icon-16.png" />
        <bt:Image id="icon32" DefaultValue="${base}/addins/outlook/icons/icon-32.png" />
        <bt:Image id="icon80" DefaultValue="${base}/addins/outlook/icons/icon-80.png" />
      </bt:Images>
      <bt:Urls>
        <bt:Url id="commands.url" DefaultValue="${base}/addins/outlook/commands.html${keyParam}" />
      </bt:Urls>
      <bt:ShortStrings>
        <bt:String id="groupLabel" DefaultValue="Humely" />
        <bt:String id="buttonLabel" DefaultValue="Signaler" />
      </bt:ShortStrings>
      <bt:LongStrings>
        <bt:String id="buttonTooltip" DefaultValue="Signaler ce message comme suspect (simulation ou menace réelle)" />
      </bt:LongStrings>
    </Resources>
  </VersionOverrides>
</OfficeApp>`;
    res.set('Content-Type', 'application/xml; charset=utf-8');
    // The manifest of an organisation carries its key: never kept by a shared cache.
    res.set('Cache-Control', 'no-store');
    res.send(xml);
  }

  @Get('commands.html')
  commandsHtml(@Res() res: Response) {
    // Scoped CSP override, this page only — allows loading Office.js from Microsoft's CDN without
    // loosening the strict default helmet() policy applied to the rest of the app (in particular
    // the sanitized-HTML tracking/landing pages, which rely on that default as defense-in-depth).
    res.set(
      'Content-Security-Policy',
      `default-src 'self'; script-src 'self' ${OFFICE_JS_ORIGIN}; connect-src 'self' ${apiUrl()}; style-src 'self' 'unsafe-inline'; img-src 'self' data:;`,
    );
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Humely — Signaler</title>
<script src="${OFFICE_JS_ORIGIN}/lib/1/hosted/office.js"></script>
<script src="/addins/outlook/commands.js"></script>
</head>
<body></body>
</html>`);
  }

  @Get('commands.js')
  commandsJs(@Res() res: Response) {
    res.set('Content-Type', 'application/javascript; charset=utf-8');
    res.send(`const HUMELY_API_URL = ${JSON.stringify(apiUrl())};
// The organisation's key, given by the manifest to this page's URL (commands.html?k=…): without it a real report is not filed.
const HUMELY_REPORT_KEY = (function () {
  try {
    var key = new URLSearchParams(window.location.search).get('k');
    return key && /^[A-Za-z0-9_-]{20,200}$/.test(key) ? key : undefined;
  } catch (e) {
    return undefined;
  }
})();

Office.onReady(() => {
  // Office.js requires this global to exist before the ribbon button can invoke it.
});

function readReportToken(item) {
  return new Promise((resolve) => {
    item.getAllInternetHeadersAsync((result) => {
      if (result.status !== Office.AsyncResultStatus.Succeeded || !result.value) {
        resolve(undefined);
        return;
      }
      const match = /^X-PhishAware-Report-Token:\\s*(.+)$/im.exec(result.value);
      resolve(match ? match[1].trim() : undefined);
    });
  });
}

async function reportPhishing(event) {
  const item = Office.context.mailbox.item;
  const reporterEmail = Office.context.mailbox.userProfile.emailAddress;
  const reportToken = await readReportToken(item);

  try {
    const response = await fetch(HUMELY_API_URL + '/api/v1/report-button/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reporterEmail,
        reportToken,
        reportKey: HUMELY_REPORT_KEY,
        subject: item.subject,
        senderEmail: item.from && item.from.emailAddress,
        messageId: item.internetMessageId,
        source: 'OUTLOOK',
      }),
    });
    const body = await response.json();
    item.notificationMessages.addAsync('humely-report-result', {
      type: Office.MailboxEnums.ItemNotificationMessageType.InformationalMessage,
      message: body.message || 'Signalement envoyé.',
      icon: 'icon-16',
      persistent: false,
    });
  } catch (error) {
    item.notificationMessages.addAsync('humely-report-error', {
      type: Office.MailboxEnums.ItemNotificationMessageType.ErrorMessage,
      message: "Le signalement n'a pas pu être envoyé. Réessayez dans un instant.",
    });
  } finally {
    event.completed();
  }
}

// Registered for the manifest's ExecuteFunction action (FunctionName: reportPhishing).
Office.actions.associate('reportPhishing', reportPhishing);
`);
  }
}
