import { expect, test, type APIRequestContext } from '@playwright/test';

// End-to-end flows of the Cyber League. Needs the API in non-production mode (launch then exposes `_devTrackingUrls`)
// and the web app. Written to be run with `npx playwright test e2e/gamification.spec.ts`; NOT executed in the development sandbox.
const API = process.env.E2E_API_URL ?? 'http://localhost:3001';

async function json(res: Awaited<ReturnType<APIRequestContext['post']>>) {
  expect(res.ok(), await res.text()).toBeTruthy();
  return res.json();
}

async function bootstrap(request: APIRequestContext) {
  const stamp = Date.now();
  const session = await json(await request.post(`${API}/api/v1/auth/signup`, { data: { name: 'E2E Owner', organizationName: `League ${stamp}`, email: `league-${stamp}@example.com`, password: 'Password123!' } }));
  const headers = { Authorization: `Bearer ${session.accessToken}` };
  const employee = await json(await request.post(`${API}/api/v1/employees`, { headers, data: { email: `l-${stamp}@example.com`, firstName: 'Camille', lastName: 'E2E' } }));
  const scenarios = await (await request.get(`${API}/api/v1/scenarios`, { headers })).json();
  const campaign = await json(await request.post(`${API}/api/v1/campaigns`, { headers, data: { name: `League ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0].id, employeeIds: [employee.id] } }));
  const launch = await json(await request.post(`${API}/api/v1/campaigns/${campaign.id}/launch`, { headers }));
  const roster = await (await request.get(`${API}/api/v1/campaigns/${campaign.id}/report/recipients`, { headers })).json();
  const url = launch._devTrackingUrls.find((u: { recipientId: string }) => u.recipientId === roster.items[0].recipientId).trackingUrl as string;
  return { headers, token: url.split('/t/')[1] };
}

test.describe('Cyber League', () => {
  test('report → XP → personal page → badge progress', async ({ page, request }) => {
    const { token } = await bootstrap(request);
    const report = await json(await request.post(`${API}/api/v1/public/simulation/${token}/report`));
    expect(report.reward.xp).toBe(30);

    // A replay is not rewarded twice.
    const replay = await json(await request.post(`${API}/api/v1/public/simulation/${token}/report`));
    expect(replay.reward).toBeNull();

    await page.goto(`/league/${token}`);
    await expect(page.getByRole('heading', { name: /Bonjour Camille/ })).toBeVisible();
    await expect(page.getByLabel('Votre niveau')).toContainText('Initié');
    await expect(page.getByLabel('Votre niveau')).toContainText('30');
    await expect(page.getByText('Bienvenue dans la Cyber League')).toBeVisible();
    // Locked secret badges never reveal their name.
    await expect(page.getByText('???').first()).toBeVisible();
    // Nothing negative, ever.
    await expect(page.locator('body')).not.toContainText(/cliqu|erreur|risque/i);
  });

  test('privacy: individual ranking is off by default, then anonymous when enabled', async ({ page, request }) => {
    const { headers, token } = await bootstrap(request);
    await request.post(`${API}/api/v1/public/simulation/${token}/report`);
    const closed = await (await request.get(`${API}/api/v1/gamification/leaderboard?period=all-time`, { headers })).json();
    expect(closed.disabled).toBe('INDIVIDUAL_OFF');
    await json(await request.put(`${API}/api/v1/settings/gamification`, { headers, data: { leaderboardIndividual: true } }));
    const open = await (await request.get(`${API}/api/v1/gamification/leaderboard?period=all-time`, { headers })).json();
    expect(JSON.stringify(open)).not.toContain('Camille');

    await page.goto(`/league/${token}`);
    await page.getByRole('button', { name: 'Individuel' }).click();
    await expect(page.getByText('Vous', { exact: true })).toBeVisible();
  });

  test('a bad or expired link gets a calm message', async ({ page }) => {
    await page.goto('/league/not-a-real-token');
    await expect(page.getByRole('status')).toContainText(/n’est plus valide/);
  });

  test('the badge catalogue is served to admins', async ({ request }) => {
    const { headers } = await bootstrap(request);
    const badges = await (await request.get(`${API}/api/v1/gamification/badges`, { headers })).json();
    expect(badges.badges.length).toBeGreaterThanOrEqual(24);
  });
});
