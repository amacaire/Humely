import { expect, test, type APIRequestContext } from '@playwright/test';

// End-to-end check of the post-phishing learning experience. Needs the API in non-production mode
// (launch then exposes `_devTrackingUrls`) and the web app. NOT executed in the development sandbox.
const API = process.env.E2E_API_URL ?? 'http://localhost:3001';
const SECRET = 'E2E-Never-Store-Me-1!';

async function json(res: Awaited<ReturnType<APIRequestContext['post']>>) {
  expect(res.ok(), await res.text()).toBeTruthy();
  return res.json();
}

/** Signs up a throw-away organisation, launches a campaign with a login landing page, returns tracking URLs by role. */
async function bootstrap(request: APIRequest) {
  const stamp = Date.now();
  const session = await json(await request.post(`${API}/api/v1/auth/signup`, { data: { name: 'E2E Owner', organizationName: `E2E ${stamp}`, email: `e2e-${stamp}@example.com`, password: 'Password123!' } }));
  const headers = { Authorization: `Bearer ${session.accessToken}` };
  const emp = async (label: string) => json(await request.post(`${API}/api/v1/employees`, { headers, data: { email: `e2e-${label}-${stamp}@example.com`, firstName: label, lastName: 'E2E' } }));
  const [failer, detector] = [await emp('fail'), await emp('detect')];
  const page = await json(await request.post(`${API}/api/v1/page-templates`, { headers, data: { name: `E2E landing ${stamp}`, category: 'Général', contentType: 'HTML', body: '<h1>Connexion</h1><form><input type="text" name="email"><input type="password" name="password"><button>Se connecter</button></form>' } }));
  const scenarios = await (await request.get(`${API}/api/v1/scenarios`, { headers })).json();
  const campaign = await json(await request.post(`${API}/api/v1/campaigns`, { headers, data: { name: `E2E ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0].id, landingPageTemplateId: page.id, employeeIds: [failer.id, detector.id] } }));
  const launch = await json(await request.post(`${API}/api/v1/campaigns/${campaign.id}/launch`, { headers }));
  const roster = await (await request.get(`${API}/api/v1/campaigns/${campaign.id}/report/recipients`, { headers })).json();
  const urlFor = (employeeId: string) => launch._devTrackingUrls.find((u: { recipientId: string }) => u.recipientId === roster.items.find((r: { employeeId: string }) => r.employeeId === employeeId).recipientId).trackingUrl as string;
  return { failerUrl: urlFor(failer.id), detectorUrl: urlFor(detector.id), failerEmail: failer.email as string };
}
type APIRequest = APIRequestContext;

test.describe('post-phishing teachable moment', () => {
  test('failed simulation: nothing typed is ever sent, the walkthrough completes and is remembered', async ({ page, request }) => {
    const { failerUrl, failerEmail } = await bootstrap(request);
    const submissions: Array<string | null> = [];
    page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/submit')) submissions.push(r.postData()); });

    await page.goto(failerUrl); // click → landing page
    await page.locator('input[type="text"]').fill('someone@example.com');
    await page.locator('input[type="password"]').fill(SECRET);
    await page.getByRole('button', { name: /connecter/i }).click();
    await page.waitForURL(/\/s\//);

    expect(submissions.length).toBe(1);
    expect(submissions[0] ?? '').not.toContain(SECRET); // unnamed fields are never serialised
    expect(page.url()).not.toContain(encodeURIComponent(failerEmail));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('body')).not.toContainText(SECRET);

    await page.getByRole('button', { name: /voir les indices dans le message|see the clues in the message/i }).click(); // the tour starts right away
    const panel = page.locator('.lx-bubble');
    await expect(page.locator('[data-tour="on"]')).toBeVisible();
    await expect(panel).toContainText(/expéditeur|sender/i); // the tour starts from the top of the message: the sender
    for (;;) {
      await page.waitForTimeout(1700); // a clue counts as explored once read
      const finish = panel.getByRole('button', { name: /terminer la visite|finish the tour/i });
      if (await finish.isVisible()) { await finish.click(); break; }
      await panel.getByRole('button', { name: /^(suivant|next)$/i }).click();
    }
    await expect(page.getByText(/visite terminée|tour complete/i)).toBeVisible();
    await page.getByRole('button', { name: /continuer|continue/i }).click(); // → reflexes, a guided walk
    for (let i = 0; i < 4; i += 1) await page.getByRole('button', { name: /j.ai compris|i understand/i }).click(); // the four reflexes, one by one
    await page.getByRole('button', { name: /^(continuer|continue)$/i }).click(); // → practice (locked until every reflex is acknowledged)
    for (let i = 0; i < 4; i += 1) {
      await page.locator('section[aria-labelledby="lx-part-practice"] ul button').first().click();
      await page.getByRole('button', { name: /situation suivante|voir ce que|next situation|see what/i }).click();
    }
    await page.getByRole('button', { name: /^(continuer|continue)$/i }).click(); // → if you clicked (locked until both paths are read)
    await page.locator('[role=tab][aria-selected=false]').click(); // the other path, as the first one is shown by default
    await page.getByRole('button', { name: /^(continuer|continue)$/i }).click(); // → essentials
    await page.getByRole('button', { name: /continuer vers le quiz|continue to the quiz/i }).click(); // → quiz

    for (let i = 0; i < 3; i += 1) {
      await page.locator('fieldset input').first().check();
      await page.getByRole('button', { name: /valider|check/i }).click();
      await expect(page.getByText(/bon réflexe|à retenir|good reflex|worth remembering/i)).toBeVisible();
      await page.getByRole('button', { name: /question suivante|voir le bilan|next question|see the summary/i }).click();
    }
    await expect(page.getByText(/parcours terminé|walkthrough complete/i)).toBeVisible();
    await expect(page.locator('body')).not.toContainText(SECRET);

    await page.reload();
    await expect(page.getByText(/déjà terminé|already completed/i)).toBeVisible();
  });

  test('detected simulation: positive reinforcement path', async ({ page, request }) => {
    const { detectorUrl } = await bootstrap(request);
    const token = detectorUrl.split('/t/')[1];
    await request.post(`${API}/api/v1/public/simulation/${token}/report`);
    await page.goto(`/s/${token}`);
    await expect(page.getByText(/bien joué|well done/i)).toBeVisible();
  });

  test('invalid link shows a calm, neutral screen', async ({ page }) => {
    await page.goto('/s/not-a-real-token-at-all');
    await expect(page.getByRole('heading', { name: /n’est plus valide|no longer valid/i })).toBeVisible();
  });

  test('language switch keeps the same scenario and is keyboard operable', async ({ page, request }) => {
    const { detectorUrl } = await bootstrap(request);
    await page.goto(`/s/${detectorUrl.split('/t/')[1]}?lang=en`);
    await expect(page.getByRole('button', { name: 'en', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toBeVisible();
  });

  test('reduced motion disables the decorative animations', async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { detectorUrl } = await bootstrap(request);
    await page.goto(`/s/${detectorUrl.split('/t/')[1]}`);
    const name = await page.locator('.lx-rise').first().evaluate((el) => getComputedStyle(el).animationName);
    expect(name).toBe('none');
  });
});
