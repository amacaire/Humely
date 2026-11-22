import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The authorization map of the API, enforced at test time. A hidden menu is not a protection and neither is a route nobody thought about:
 * this reads the source of every controller and fails when an authenticated route has no declared authority. It does not run the server (Jest
 * cannot load Nest, see employees.service.spec.ts) — it is a static, structural check, and the live behaviour is covered by api/test/rbac-smoke.mjs.
 *
 * Every authenticated route must be one of:
 *   - under PermissionsGuard, with @RequirePermissions(key) (a key that exists in the catalog), or an explicit @AnyMember / @AuthorizedInHandler;
 *   - under another authority (platform staff, a partner API key, an MFA enrolment token) — those are not organisation RBAC;
 *   - in a controller listed below as ACTOR_SCOPED, with the reason its data is bounded by the caller rather than by a permission.
 * Every route with no authentication must belong to a controller listed as PUBLIC, with its reason.
 */

const SRC = join(__dirname, '..');

/** Routes anyone may call, by design: the secret in the URL (a token) or the nature of the endpoint is the control, throttled by the global limiter. */
const PUBLIC: Record<string, string> = {
  AppController: 'health check',
  AuthController: 'sign-in, sign-up, password reset and MFA steps; the routes of a signed-in person carry JwtAuthGuard themselves',
  StripeWebhookController: 'Stripe calls it; the payload signature is verified',
  PublicCampaignReportController: 'a shared report, identified by its secret token',
  TrackingController: 'simulation links: the person\'s secret token',
  PublicContactController: 'the marketing contact form',
  PublicPortalController: '"Mon espace": the employee\'s secret link',
  PublicLeagueRecapController: 'the monthly recap link of one employee',
  PublicLeagueController: 'the Cyber League link of one employee',
  MicrosoftIntegrationController: 'the OAuth callback of Microsoft (state-checked); every other route is guarded',
  GoogleWorkspaceController: 'the OAuth callback of Google (single-use state + PKCE); every other route is guarded',
  SentinelMicrosoftCallbackController: 'the OAuth callback of Microsoft (state-checked)',
  KnowledgeBasePublicController: 'published help articles',
  PublicLearningController: 'a course link: the learner\'s secret token',
  PublicMarketingEventsController: 'anonymous audience measurement of the public site',
  PublicBrandingController: 'an organisation\'s logo, requested by e-mail clients',
  PublicClientShareController: 'a read-only client space shared by a secret token',
  PublicSimulationController: 'the page of a simulation: the person\'s secret token',
  AddinAssetsController: 'static files of the Outlook add-in',
  ReportButtonPublicController: 'the report button: the reporter\'s secret token',
  PublicStudioAssetsController: 'images embedded in e-mails, requested by mail clients',
  PublicInvitationsController: 'accepting an invitation: its secret token',
  PublicCourseController: 'a course link: the learner\'s secret token',
  CourseFilesGrantController: 'a short-lived file grant',
};

/** Signed-in routes with no permission to declare: what they return or change is bounded by WHO is calling, not by a business permission. */
const ACTOR_SCOPED: Record<string, string> = {
  MeController: 'the caller\'s own profile, preferences and tour',
  NotificationsController: 'a notification can only be read or changed by the person it was written for',
  OrganizationModulesController: 'which products are locked: the menus of every member depend on it',
  HelpCenterController: 'published help articles, and a support request from the caller',
  AiAssistantController: 'each tool re-checks the permission of its own data (ai/ai-permission.ts#requirePermission)',
  PartnerIntegrationsController: 'the cabinet portfolio: scoped to the caller\'s portfolio memberships in the service, not to an organisation role',
  PartnerBillingController: 'the cabinet portfolio: scoped to the caller\'s portfolio memberships in the service',
  PortfolioController: 'the cabinet portfolio: scoped to the caller\'s portfolio memberships in the service',
  AuthController: 'password, MFA and organisation switch of the caller\'s own account',
};

const OTHER_AUTHORITY_GUARDS = ['PlatformAdminGuard', 'PartnerApiGuard', 'MfaSetupGuard'];

type Route = { file: string; controller: string; handler: string; verb: string; guards: string; declared: boolean; keys: string[] };

function controllerFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === 'node_modules' ? [] : controllerFiles(full);
    return name.endsWith('.controller.ts') ? [full] : [];
  });
}

const stripComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

function parseRoutes(file: string): Route[] {
  const source = stripComments(readFileSync(file, 'utf8'));
  const constants = Object.fromEntries([...source.matchAll(/const (\w+) = '([^']+)'/g)].map((m) => [m[1], m[2]]));
  const classes = [...source.matchAll(/export class (\w+)/g)];
  const routes: Route[] = [];
  classes.forEach((c, i) => {
    const start = c.index!;
    const end = i + 1 < classes.length ? classes[i + 1].index! : source.length;
    const headStart = Math.max(0, source.lastIndexOf('\n}', start));
    const head = source.slice(headStart, start);
    const body = source.slice(start, end);
    for (const m of body.matchAll(/((?:\s*@\w+(?:\([^)]*\))?\s*\n)+)\s*(?:async\s+)?(\w+)\(/g)) {
      const decorators = m[1];
      const verb = /@(Get|Post|Put|Patch|Delete)\(/.exec(decorators)?.[1];
      if (!verb) continue;
      const guards = [...head.matchAll(/UseGuards\(([^)]*)\)/g), ...decorators.matchAll(/UseGuards\(([^)]*)\)/g)].map((g) => g[1]).join(',');
      const keys = [...head.matchAll(/RequirePermissions\(([^)]*)\)/g), ...decorators.matchAll(/RequirePermissions\(([^)]*)\)/g)]
        .flatMap((r) => r[1].split(',').map((k) => k.trim()).filter(Boolean))
        .map((k) => (k.startsWith("'") ? k.slice(1, -1) : constants[k] ?? `?${k}`));
      const exempt = /@(AnyMember|AuthorizedInHandler)\(/.test(head) || /@(AnyMember|AuthorizedInHandler)\(/.test(decorators);
      routes.push({ file: file.slice(SRC.length + 1), controller: c[1], handler: m[2], verb, guards, declared: keys.length > 0 || exempt, keys });
    }
  });
  return routes;
}

const ROUTES = controllerFiles(SRC).flatMap(parseRoutes);
const CATALOG = new Set([...readFileSync(join(SRC, 'auth/permissions.ts'), 'utf8').matchAll(/key: '([a-z_.]+)'/g)].map((m) => m[1]));
const where = (r: Route) => `${r.file} → ${r.controller}.${r.handler} (${r.verb})`;

describe('route authorization map', () => {
  it('finds the controllers it is meant to check (the scan itself is not silently empty)', () => {
    expect(ROUTES.length).toBeGreaterThan(400);
    expect(CATALOG.size).toBeGreaterThan(60);
    expect(ROUTES.some((r) => r.controller === 'CampaignsController' && r.keys.includes('campaigns.view'))).toBe(true);
  });

  it('every route reachable without signing in belongs to a controller declared PUBLIC, with its reason', () => {
    const offenders = ROUTES.filter((r) => !r.guards.includes('JwtAuthGuard') && !OTHER_AUTHORITY_GUARDS.some((g) => r.guards.includes(g)) && !(r.controller in PUBLIC));
    expect(offenders.map(where)).toEqual([]);
  });

  it('every signed-in route under PermissionsGuard declares a permission, or an explicit AnyMember / AuthorizedInHandler', () => {
    const offenders = ROUTES.filter((r) => r.guards.includes('PermissionsGuard') && !r.declared);
    expect(offenders.map(where)).toEqual([]);
  });

  it('a signed-in route NOT under PermissionsGuard is either under another authority or in a controller declared ACTOR_SCOPED', () => {
    const offenders = ROUTES.filter((r) => r.guards.includes('JwtAuthGuard') && !r.guards.includes('PermissionsGuard') && !OTHER_AUTHORITY_GUARDS.some((g) => r.guards.includes(g)) && !(r.controller in ACTOR_SCOPED));
    expect(offenders.map(where)).toEqual([]);
  });

  it('a declared permission is only ever enforced: no @RequirePermissions on a route the PermissionsGuard does not run for', () => {
    const offenders = ROUTES.filter((r) => r.keys.length > 0 && !r.guards.includes('PermissionsGuard'));
    expect(offenders.map(where)).toEqual([]);
  });

  it('every permission key a route requires exists in the catalog (an unknown key would lock the route for everyone)', () => {
    const unknown = ROUTES.flatMap((r) => r.keys.filter((k) => k.startsWith('?') || !CATALOG.has(k)).map((k) => `${where(r)} → ${k}`));
    expect(unknown).toEqual([]);
  });

  it('the allowlists do not rot: every listed controller still exists', () => {
    const existing = new Set(ROUTES.map((r) => r.controller));
    expect([...Object.keys(PUBLIC), ...Object.keys(ACTOR_SCOPED)].filter((name) => !existing.has(name))).toEqual([]);
  });

  it('the commercial and configuration reads that used to be open to every member now need organization.settings.manage', () => {
    const need = (controller: string, handler: string) => ROUTES.find((r) => r.controller === controller && r.handler === handler)?.keys ?? [];
    expect(need('BillingController', 'getStatus')).toEqual(['organization.settings.manage']);
    expect(need('BillingController', 'quote')).toEqual(['organization.settings.manage']);
    expect(need('BillingController', 'seats')).toEqual(['organization.settings.manage']);
    expect(need('OnboardingController', 'getEmailDomain')).toEqual(['organization.settings.manage']);
  });
});
