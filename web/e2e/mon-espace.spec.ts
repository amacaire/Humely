import { expect, test, type Page } from '@playwright/test';

// "Mon espace", on mocked API answers: every state a person can land in, without any data or e-mail. Needs only the web app.
const training = (id: string, status: string, extra: Record<string, unknown> = {}) => ({ id, title: `Formation ${id}`, category: 'Phishing', description: 'Description.', thumbnailUrl: null, difficulty: 'BEGINNER', durationMinutes: 45, status, score: status === 'COMPLETED' ? 85 : null, startedAt: null, completedAt: status === 'COMPLETED' ? '2025-10-01T10:00:00Z' : null, dueAt: null, ...extra });
const overdue = training('late', 'IN_PROGRESS', { dueAt: '2026-01-01T10:00:00Z' });
const dashboard = {
  firstName: 'Camille', branding: { name: 'Entreprise Fictive', logoUrl: null }, contacts: { security: 'securite@example.com', dpo: 'dpo@example.com' }, linkExpiresAt: '2030-01-30T10:00:00Z',
  profile: { firstName: 'Camille', fullName: 'Camille Durand', avatarUrl: null, remindersEnabled: true, recapSubscribed: true, recapAvailable: true, photoInRankings: false, photoOffered: true },
  nextBestAction: { kind: 'NONE', title: 'x' },
  skills: [{ key: 'phishing', label: 'x', band: 'REINFORCE' }, { key: 'improvement', label: 'x', band: 'REINFORCE' }, { key: 'attachment', label: 'x', band: 'NOT_MEASURED' }],
  focusSkill: null,
  trainings: { toDo: [overdue, training('next', 'ASSIGNED')], done: [training('old', 'COMPLETED')], overdue: [{ ...overdue, daysOverdue: 30 }] },
  progression: { totalXp: 645, level: { level: 4, name: 'Sentinelle', icon: 'shield', description: 'x' }, nextLevel: { level: 5, name: 'Gardien', remaining: 200 }, levelPercent: 11, streak: null },
  health: null, recentActivity: [{ label: 'Badge « Vigilant »', xp: 20, at: '2026-10-31T10:00:00Z' }],
  league: { optedIn: true, managerNames: true, minParticipants: null, board: null }, leagueEnabled: true, cyberHealthEnabled: true,
};
const failure = (status: number, code = 'X') => ({ status, contentType: 'application/json', body: JSON.stringify({ statusCode: status, code, message: 'technical detail' }) });

async function open(page: Page, answer: (method: string, url: string) => { status: number; contentType: string; body: string } | null = () => null) {
  await page.route('**/api/v1/public/portal/**', (route) => {
    const request = route.request();
    const custom = answer(request.method(), request.url());
    if (custom) return route.fulfill(custom);
    if (request.url().endsWith('/notice')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ title: 'Note', intro: 'Intro', sections: [], disclaimer: 'Texte' }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(request.method() === 'GET' ? dashboard : {}) });
  });
  await page.goto('/mon-espace/mock-token');
}

test('each course shows once, with the same label and its real length', async ({ page }) => {
  await open(page);
  const hero = page.locator('section[aria-labelledby=next-action]');
  await expect(hero.getByRole('button', { name: 'Reprendre' })).toBeVisible();
  await expect(hero).toContainText('Durée : 45 min');
  await expect(page.getByRole('heading', { name: 'Formation late' })).toHaveCount(1);
  await expect(page.getByText('Terminée le 1 oct. 2025')).toBeVisible();
});

test('a failed action says so, in words, and never shows a technical message', async ({ page }) => {
  await open(page, (method) => (method === 'POST' ? failure(500) : null));
  await page.locator('section[aria-labelledby=next-action]').getByRole('button').click();
  await expect(page.locator('main [role=alert]')).toContainText('Réessayez');
  await expect(page.locator('main [role=alert]')).not.toContainText('technical');
});

test('leaving the League fails visibly', async ({ page }) => {
  await open(page, (method) => (method === 'PUT' ? failure(429) : null));
  await page.getByRole('button', { name: 'Ne plus participer' }).click();
  await expect(page.locator('main [role=alert]')).toContainText('une minute');
});

test('a link cut during the visit offers a new one at once', async ({ page }) => {
  await open(page, (method) => (method === 'POST' ? failure(410, 'INVALID') : null));
  await page.locator('section[aria-labelledby=next-action]').getByRole('button').click();
  await expect(page.getByRole('heading', { name: 'Ce lien n’est plus valide' })).toBeVisible();
  await expect(page.getByLabel('Adresse e-mail professionnelle')).toBeVisible();
});

test('an expired link says so and gives the same way back', async ({ page }) => {
  await open(page, (method) => (method === 'GET' ? failure(410, 'EXPIRED') : null));
  await expect(page.getByRole('heading', { name: 'Ce lien a expiré' })).toBeVisible();
  await page.getByLabel('Adresse e-mail professionnelle').fill('camille@example.com');
  await page.getByRole('button', { name: 'Recevoir mon lien' }).click();
  await expect(page.getByRole('heading', { name: 'Vérifiez votre boîte mail' })).toBeVisible();
  await expect(page.getByText('Si cette adresse est connue')).toBeVisible();
});

test('the entry page asks for the address gently, then says what happens next without claiming an e-mail was sent', async ({ page }) => {
  let requests = 0;
  await page.route('**/public/portal/request-link', (route) => { requests += 1; return route.fulfill({ status: 200, contentType: 'application/json', body: '{"requested":true}' }); });
  await page.goto('/mon-espace');
  await expect(page.getByRole('heading', { name: 'Retrouvez vos formations et vos certificats' })).toBeVisible();
  await page.getByRole('button', { name: 'Recevoir mon lien' }).click();
  await expect(page.getByText('Indiquez votre adresse e-mail professionnelle.')).toBeVisible();
  await page.getByLabel('Adresse e-mail professionnelle').fill('camille@entreprise');
  await page.getByRole('button', { name: 'Recevoir mon lien' }).click();
  await expect(page.getByText('Cette adresse semble incomplète')).toBeVisible();
  expect(requests).toBe(0);
  await page.getByLabel('Adresse e-mail professionnelle').fill(' camille@example.com ');
  await page.getByRole('button', { name: 'Recevoir mon lien' }).click();
  await expect(page.getByRole('heading', { name: 'Vérifiez votre boîte mail' })).toBeVisible();
  await expect(page.getByText('camille@example.com')).toBeVisible();
  // A resend is a real second request, possible only after a short wait.
  await expect(page.getByRole('button', { name: /Renvoyer le lien/ })).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('button', { name: /Modifier/ }).click();
  await expect(page.getByLabel('Adresse e-mail professionnelle')).toHaveValue('camille@example.com');
  expect(requests).toBe(1);
});

test('a photo that is too large is refused before anything is sent', async ({ page }) => {
  const sent: string[] = [];
  await open(page, (method) => { if (method === 'POST') sent.push(method); return null; });
  await page.getByRole('button', { name: 'Mon profil' }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(3 * 1024 * 1024) });
  await expect(page.locator('main [role=alert]')).toContainText('2 Mo');
  expect(sent).toHaveLength(0);
});

test('the page says what managers see, according to the setting', async ({ page }) => {
  await open(page);
  await page.locator('#my-data > summary').click();
  await expect(page.locator('#my-data')).toContainText('afficher les noms à ses responsables');
  await expect(page.locator('#my-data')).toContainText('dpo@example.com');
});

test('nothing refreshes on a timer', async ({ page }) => {
  let reads = 0;
  await open(page, (method) => { if (method === 'GET') reads += 1; return null; });
  await expect(page.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible();
  const settled = reads;
  await page.waitForTimeout(16_000);
  expect(reads).toBe(settled);
});
