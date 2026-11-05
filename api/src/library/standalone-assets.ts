import type { TemplateContext } from './types';
import { field, foot, mark4Msft, submit } from './landing-kit';
import { renderClassicEmail } from './classic-email';
import { simulationAddress } from './simulation-domain';

/**
 * One-off, standalone landing page + e-mail pair that lives directly in the "Pages de destination" and "E-mails"
 * libraries (not part of the ten-template scenario library — no quiz, no scenario). Fixes the historical "Connexion
 * Microsoft 365" page (its stored HTML had lost its `<style>` block from a past manual edit) with a close, professional
 * approximation of the real Microsoft 365 sign-in page's layout, typography and colours — drawn from scratch with our
 * own markup (no downloaded trademark asset, no real Microsoft domain), plus a matching notification e-mail.
 */
export function buildMicrosoft365Standalone(ctx: TemplateContext) {
  const senderEmail = simulationAddress(ctx.domain, 'identite', 'securite-microsoft365');
  const landingBody = `<div class="hx-page hx-t-msft"><div class="hx-shell"><div class="hx-center"><div class="hx-card">
<div class="hx-brand">${mark4Msft}<span class="hx-wordmark">Microsoft 365</span></div>
<h1 class="hx-title">Se connecter</h1>
<p class="hx-sub">pour continuer vers {{company_name}}</p>
<form class="hx-form">${field('Adresse e-mail professionnelle', 'email', 'quelqu’un@exemple.com')}${field('Mot de passe', 'password', 'Mot de passe')}
<p style="margin-top:0px;margin-bottom:20px"><a href="#" class="hx-link" style="font-size:13px">Vous ne pouvez pas accéder à votre compte ?</a></p>${submit('Se connecter')}</form>
<hr class="hx-hr" /><p class="hx-muted" style="font-size:13px">Options de connexion</p></div></div>
${foot(['Conditions d’utilisation', 'Confidentialité et cookies', '···'])}
</div></div>`;

  const emailHtml = renderClassicEmail({
    brand: { name: 'Microsoft 365', color: '#0067b6' },
    preheader: 'Votre mot de passe expire aujourd’hui. Renouvelez-le pour continuer à utiliser vos services.',
    paragraphs: [
      'Le mot de passe associé à votre compte professionnel expire aujourd’hui.',
      'Pour éviter toute interruption d’accès à votre messagerie et à vos documents, merci de le renouveler dès que possible.',
    ],
    cta: { label: 'Se connecter et renouveler' },
    help: { lead: 'Besoin d’aide ? Consultez notre', linkLabel: 'centre de sécurité' },
    signoff: 'L’équipe Microsoft 365',
    footer: ['© Microsoft 365 — Tous droits réservés', 'Microsoft Corporation, One Microsoft Way, Redmond, WA 98052'],
  });

  return {
    page: { slug: 'microsoft-365-signin', legacyName: 'Connexion Microsoft 365', name: 'Connexion Microsoft 365', description: 'Réplique pédagogique de la page de connexion Microsoft 365 (visuel proche, aucune ressource ni domaine Microsoft réel), formulaire neutralisé.', category: 'Microsoft 365', body: landingBody },
    email: { slug: 'mail-microsoft-365', name: 'Microsoft 365 — Vérification de compte', subject: 'Action requise : votre mot de passe expire aujourd’hui', category: 'Microsoft 365', senderEmail, html: emailHtml },
  };
}
