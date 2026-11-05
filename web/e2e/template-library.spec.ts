import { expect, test } from '@playwright/test';

// End-to-end checks of the Humely template library UI and the mandatory "no password is ever collected" test.
// Needs the API (non-production) and the web app, and the seeded demo account. NOT executed in the development sandbox
// (no browser system libraries): run it where Playwright is installed.
const API = process.env.E2E_API_URL ?? 'http://localhost:3001';
const SECRET = `E2E-Library-${Date.now()}-Never-Store-Me!`;

async function login(page: import('@playwright/test').Page) {
  await page.goto('/login');
  await page.getByLabel(/e-?mail/i).fill('clara@humely.io');
  await page.getByLabel(/mot de passe|password/i).fill('password');
  await page.getByRole('button', { name: /connexion|se connecter|log ?in/i }).click();
  await page.waitForURL(/dashboard|campaigns|risk/);
}

test.describe('template library', () => {
  test('lists the templates, previews e-mail / landing / after-click and pre-configures the wizard', async ({ page }) => {
    await login(page);
    await page.goto('/campaigns/library');
    const cards = page.locator('article');
    await expect(cards).toHaveCount(await cards.count()); // at least the ten platform templates
    expect(await cards.count()).toBeGreaterThanOrEqual(10);

    await page.getByRole('tab', { name: /^Identité/ }).click();
    await expect(cards.first()).toContainText(/Identité/);
    await page.getByRole('tab', { name: /^Tous/ }).click();

    await cards.first().getByRole('button', { name: /aperçu/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.frameLocator('iframe[title="Aperçu de l’e-mail"]').locator('body')).toContainText(/.{20,}/);
    await dialog.getByRole('tab', { name: /page de destination/i }).click();
    await dialog.getByRole('button', { name: /mobile/i }).click();
    const landing = dialog.frameLocator('iframe[title="Aperçu de la page de destination"]');
    await expect(landing.locator('input[type="password"]')).toBeVisible();
    await dialog.getByRole('tab', { name: /après le clic/i }).click();
    await expect(dialog.getByRole('heading', { level: 1 })).toBeVisible();
    await page.keyboard.press('Escape');

    await cards.first().getByRole('link', { name: /utiliser ce modèle/i }).click();
    await page.waitForURL(/\/campaigns\/new\?template=/);
    await expect(page.getByText(/page de destination/i).first()).toBeVisible(); // landing page already selected
  });

  test('CRITICAL — a synthetic password is never sent, stored or logged (network level)', async ({ page, request }) => {
    const stamp = Date.now();
    const session = await (await request.post(`${API}/api/v1/auth/signup`, { data: { name: 'Lib E2E', organizationName: `Lib E2E ${stamp}`, email: `lib-e2e-${stamp}@example.com`, password: 'Password123!' } })).json();
    const headers = { Authorization: `Bearer ${session.accessToken}` };
    const cards: Array<{ id: string; slug: string; landingPageTemplateId: string }> = await (await request.get(`${API}/api/v1/library/templates`, { headers })).json();
    const employee = await (await request.post(`${API}/api/v1/employees`, { headers, data: { email: `lib-e2e-emp-${stamp}@example.com`, firstName: 'Lib', lastName: 'E2E' } })).json();

    for (const card of cards.slice(0, 10)) {
      const campaign = await (await request.post(`${API}/api/v1/campaigns`, { headers, data: { name: `E2E ${card.slug} ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: card.id, landingPageTemplateId: card.landingPageTemplateId, employeeIds: [employee.id] } })).json();
      const launch = await (await request.post(`${API}/api/v1/campaigns/${campaign.id}/launch`, { headers })).json();
      const trackingUrl: string = launch._devTrackingUrls[0].trackingUrl;

      const posted: Array<string | null> = [];
      page.on('request', (r) => { if (r.method() === 'POST') posted.push(r.postData()); });
      await page.goto(trackingUrl); // click → landing page
      await page.locator('input[type="email"], input[type="text"]').first().fill('someone@example.com');
      await page.locator('input[type="password"]').fill(SECRET);
      await page.locator('button[type="submit"], input[type="submit"]').first().click();
      await page.waitForURL(/\/s\//);
      expect(posted.join('|')).not.toContain(SECRET);
      await expect(page.locator('body')).not.toContainText(SECRET);
      page.removeAllListeners('request');
    }
    // Database and log inspection is done by api/test/audit-no-secret.sh (needs container access): run it with SECRET's prefix.
  });
});
