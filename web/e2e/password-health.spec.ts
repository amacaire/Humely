import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

// End-to-end privacy check of Password Health. Needs the API and the web app running. Written to be run with
// `npx playwright test e2e/password-health.spec.ts`; NOT executed in the development sandbox (no browser available).
const API = process.env.E2E_API_URL ?? 'http://localhost:3001';
const sha1 = (s: string) => createHash('sha1').update(s, 'utf8').digest('hex').toUpperCase();

async function login(page: Page) {
  const stamp = Date.now();
  const res = await page.request.post(`${API}/api/v1/auth/signup`, { data: { name: 'PH Owner', organizationName: `PH ${stamp}`, email: `ph-${stamp}@example.com`, password: 'Password123!' } });
  const session = await res.json();
  await page.addInitScript(([token, user]) => { window.localStorage.setItem('humely_access_token', token); window.localStorage.setItem('humely_user', user); }, [session.accessToken, JSON.stringify(session.user)] as const);
}

/** Records every request that is NOT to the app itself, and answers HIBP from a fake dataset. */
async function watch(page: Page, hibp: (prefix: string) => string | number) {
  const seen: { url: string; body: string | null; headers: Record<string, string> }[] = [];
  await page.route('https://api.pwnedpasswords.com/range/*', async (route) => {
    const url = route.request().url();
    seen.push({ url, body: route.request().postData(), headers: route.request().headers() });
    const r = hibp(url.split('/range/')[1]);
    if (typeof r === 'number') return route.fulfill({ status: r, body: '' });
    return route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'access-control-allow-origin': '*' }, body: r });
  });
  page.on('request', (request) => { if (request.url().startsWith(API)) seen.push({ url: request.url(), body: request.postData(), headers: request.headers() }); });
  return seen;
}

const type = async (page: Page, value: string) => { await page.getByLabel('Mot de passe', { exact: true }).fill(value); };

test.describe('Password Health', () => {
  test('strong but compromised → replace immediately; nothing leaks; nothing persisted', async ({ page }) => {
    const PASSWORD = 'correct horse battery staple';
    const full = sha1(PASSWORD);
    await login(page);
    const seen = await watch(page, (prefix) => (prefix === full.slice(0, 5) ? `${full.slice(5)}:391\n0018A45C4D1DEF81644B54AB7F969B88D65:0` : '0018A45C4D1DEF81644B54AB7F969B88D65:2'));
    await page.goto('/password-health');
    await expect(page.getByText('Analyse locale').first()).toBeVisible();
    await type(page, PASSWORD);
    await page.getByRole('button', { name: 'Analyser la sécurité' }).click();
    await expect(page.getByText('À remplacer immédiatement')).toBeVisible();
    await expect(page.getByText('Mot de passe déjà exposé')).toBeVisible();
    await expect(page.getByText('391')).toBeVisible();
    await expect(page.getByText('Choisissez un nouveau mot de passe')).toBeVisible();

    const hibpCalls = seen.filter((r) => r.url.includes('pwnedpasswords'));
    expect(hibpCalls).toHaveLength(1);
    expect(hibpCalls[0].url).toBe(`https://api.pwnedpasswords.com/range/${full.slice(0, 5)}`);
    expect(hibpCalls[0].headers['add-padding']).toBe('true');
    const everything = JSON.stringify(seen);
    for (const secret of [PASSWORD, encodeURIComponent(PASSWORD), full, full.slice(5)]) expect(everything).not.toContain(secret);

    const storage = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
    expect(storage).not.toContain(PASSWORD);
    expect(page.url()).not.toContain(encodeURIComponent(PASSWORD));
  });

  test('typing triggers NO request; only the explicit analysis does', async ({ page }) => {
    await login(page);
    const seen = await watch(page, () => '');
    await page.goto('/password-health');
    await page.getByLabel('Mot de passe', { exact: true }).pressSequentially('abcdefghijkl', { delay: 20 });
    await expect(page.getByText('Robustesse')).toBeVisible(); // live LOCAL feedback
    expect(seen.filter((r) => r.url.includes('pwnedpasswords'))).toHaveLength(0);
  });

  test('weak but not compromised', async ({ page }) => {
    await login(page);
    await watch(page, () => '0018A45C4D1DEF81644B54AB7F969B88D65:2');
    await page.goto('/password-health');
    await type(page, 'abc123');
    await page.getByRole('button', { name: 'Analyser la sécurité' }).click();
    await expect(page.getByText('Aucun résultat trouvé dans la base Pwned Passwords').first()).toBeVisible();
    await expect(page.getByText('Très faible').first()).toBeVisible();
    await expect(page.getByText('À améliorer')).toBeVisible();
  });

  test('HIBP unavailable: local analysis stays, exposure is "unavailable", never "safe"', async ({ page }) => {
    await login(page);
    await watch(page, () => 503);
    await page.goto('/password-health');
    await type(page, 'Tr0ub4dor&3-long-enough');
    await page.getByRole('button', { name: 'Analyser la sécurité' }).click();
    await expect(page.getByText('Vérification d’exposition indisponible')).toBeVisible();
    await expect(page.getByText('Robustesse').first()).toBeVisible();
    await expect(page.getByText('Aucun résultat trouvé')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Réessayer' })).toBeVisible();
  });

  test('"Effacer" clears the field and the result', async ({ page }) => {
    await login(page);
    await watch(page, () => '');
    await page.goto('/password-health');
    await type(page, 'abc123');
    await page.getByRole('button', { name: 'Analyser la sécurité' }).click();
    await expect(page.getByText('Votre niveau de sécurité')).toBeVisible();
    await page.getByRole('button', { name: 'Effacer' }).click();
    await expect(page.getByLabel('Mot de passe', { exact: true })).toHaveValue('');
    await expect(page.getByText('Votre niveau de sécurité')).toHaveCount(0);
  });

  test('the page is served with a strict CSP and no referrer', async ({ page }) => {
    await login(page);
    const response = await page.goto('/password-health');
    const csp = response?.headers()['content-security-policy'] ?? '';
    expect(csp).toContain('https://api.pwnedpasswords.com');
    expect(csp).not.toMatch(/connect-src[^;]*\s\*(\s|;|$)/);
    expect(response?.headers()['referrer-policy']).toBe('no-referrer');
  });
});
