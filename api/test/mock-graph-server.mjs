// TEST FIXTURE — a stand-in for Microsoft identity and Microsoft Graph (never used in production, and the API only accepts it on loopback outside production).
// All data is synthetic. The scenario is chosen by the last characters of the tenant id:
//   ...0001 complete tenant          ...0002 no premium licence (403 with the licence code)
//   ...0003 permissions not granted (not even RoleManagement: no administrator can be proven)
//   ...0004 token carrying a write permission
//   ...0005 RoleManagement granted, AuditLog and Policy not (the administrator is proven, some datasets are denied)
// POST /__set/<tenant> changes a tenant's behaviour: { consentRevoked, usersFailFromPage2, fixedMfa, removedUser }.
// GET /__stats returns the HTTP verbs received by Graph routes (to assert that nothing but GET ever arrives).
// The token endpoint answers the application (client credentials) and the administrator's sign-in (authorization code with PKCE, see below).
import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import http from 'node:http';

const port = Number(process.env.PORT ?? 4611);
const states = new Map();
const stateOf = (tenant) => states.get(tenant) ?? states.set(tenant, { first429: true }).get(tenant);
const verbs = {};
const clientAuth = { verifiedAssertions: 0, refused: 0, secrets: 0 };

const GA = '62e90394-69f5-4237-9190-012177145e10';
const USER_ADMIN = 'fe930be7-5e62-47db-91af-98c3a49a38b1';
export const IDS = { gaOk: '00000000-0000-4000-a000-000000000001', gaNoMfa: '00000000-0000-4000-a000-000000000002', guestAdmin: '00000000-0000-4000-a000-000000000003', plainNoMfa: '00000000-0000-4000-a000-000000000004', plainOk: '00000000-0000-4000-a000-000000000005', unknown: '00000000-0000-4000-a000-000000000006', disabledAdmin: '00000000-0000-4000-a000-000000000007', inactive: '00000000-0000-4000-a000-000000000008', synced: '00000000-0000-4000-a000-000000000009', excluded: '00000000-0000-4000-a000-00000000000a', viaGroup: '00000000-0000-4000-a000-00000000000b', exclusionGroup: '00000000-0000-4000-b000-000000000001', roleGroup: '00000000-0000-4000-b000-000000000002', app: '00000000-0000-4000-c000-000000000001' };
const days = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
// base64 of the binary form of 11111111-1111-4111-8111-111111111111, the objectGUID of the local account in the agent fixture.
const ANCHOR = Buffer.from('11111111111111418111111111111111', 'hex').toString('base64');

const user = (id, displayName, over = {}) => ({ id, displayName, userPrincipalName: `${displayName.toLowerCase().replace(/\W+/g, '.')}@contoso.example`, userType: 'Member', accountEnabled: true, createdDateTime: days(500), onPremisesSyncEnabled: null, onPremisesImmutableId: null, onPremisesSecurityIdentifier: null, onPremisesDomainName: null, onPremisesSamAccountName: null, signInActivity: { lastSuccessfulSignInDateTime: days(2) }, ...over });
const USERS = () => [
  user(IDS.gaOk, 'Ada Admin'),
  user(IDS.gaNoMfa, 'Bruno Bypass'),
  user(IDS.guestAdmin, 'Gina Guest', { userType: 'Guest' }),
  user(IDS.plainNoMfa, 'Nora NoMfa'),
  user(IDS.plainOk, 'Omar Ok'),
  user(IDS.unknown, 'Uma Unknown'),
  user(IDS.disabledAdmin, 'Dan Disabled', { accountEnabled: false }),
  user(IDS.inactive, 'Ivy Inactive', { signInActivity: { lastSuccessfulSignInDateTime: days(200) } }),
  user(IDS.synced, 'Sam Synced', { onPremisesSyncEnabled: true, onPremisesImmutableId: ANCHOR, onPremisesSecurityIdentifier: 'S-1-5-21-1000-2000-3000-1101', onPremisesDomainName: 'corp.example', onPremisesSamAccountName: 'alice.admin' }),
  user(IDS.excluded, 'Eve Excluded'),
  user(IDS.viaGroup, 'Gus Group'),
];
const PAGE = 4;
const reg = (id, registered, methods = ['microsoftAuthenticatorPush']) => ({ id, isMfaRegistered: registered, isMfaCapable: registered, methodsRegistered: registered ? methods : [], lastUpdatedDateTime: days(1) });
const principal = (type, id, displayName) => ({ '@odata.type': `#microsoft.graph.${type}`, id, displayName });

const json = (res, status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', 'request-id': 'mock', ...headers }); res.end(JSON.stringify(body)); };
const denied = (res) => json(res, 403, { error: { code: 'Authorization_RequestDenied', message: 'Insufficient privileges' } });
const licence = (res) => json(res, 403, { error: { code: 'Authentication_RequestFromNonPremiumTenantOrB2CTenant', message: 'Neither tenant is B2C or tenant does not have premium license' } });
const FULL_ROLES = ['User.Read.All', 'AuditLog.Read.All', 'RoleManagement.Read.Directory', 'Policy.Read.All', 'GroupMember.ReadBasic.All', 'Organization.Read.All'];
const rolesOf = (scenario) => (scenario === '0003' ? ['User.Read.All', 'Organization.Read.All']
  : scenario === '0004' ? [...FULL_ROLES, 'User.ReadWrite.All']
    : scenario === '0005' ? ['User.Read.All', 'Organization.Read.All', 'RoleManagement.Read.Directory', 'GroupMember.ReadBasic.All']
      : FULL_ROLES);
function clientCredentials(res, tenant) {
  if (stateOf(tenant).consentRevoked) return json(res, 400, { error: 'invalid_client', error_codes: [65001] });
  const body = Buffer.from(JSON.stringify({ tid: tenant, roles: rolesOf(tenant.slice(-4)) })).toString('base64url');
  return json(res, 200, { access_token: `h.${body}.s`, expires_in: 3600 });
}

http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
  const path = url.pathname;
  if (path === '/__stats') return json(res, 200, { verbs, clientAuth });
  if (req.method === 'POST' && path.startsWith('/__set/')) {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => { Object.assign(stateOf(path.slice(7)), JSON.parse(raw || '{}')); json(res, 200, {}); });
    return undefined;
  }
  const token = /^\/([^/]+)\/oauth2\/v2\.0\/token$/.exec(path);
  if (token && req.method === 'POST') {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const form = new URLSearchParams(raw);
      // SEC-05: with MOCK_CLIENT_CERT (a PEM certificate), the application must authenticate with an assertion signed by that certificate's key,
      // bound to this token endpoint: checked like Entra would, and counted in /__stats.
      if (process.env.MOCK_CLIENT_CERT) {
        const assertion = form.get('client_assertion') ?? '';
        const [h, c, sig] = assertion.split('.');
        let valid = false;
        try {
          const claims = JSON.parse(Buffer.from(c, 'base64url').toString());
          const now = Date.now() / 1000;
          valid = form.get('client_assertion_type') === 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer' && !form.has('client_secret')
            && claims.aud === `http://127.0.0.1:${port}${path}` && claims.iss === form.get('client_id') && claims.exp > now && claims.nbf <= now + 60
            && verify('RSA-SHA256', Buffer.from(`${h}.${c}`), createPublicKey(readFileSync(process.env.MOCK_CLIENT_CERT, 'utf8')), Buffer.from(sig, 'base64url'));
        } catch { valid = false; }
        clientAuth[valid ? 'verifiedAssertions' : 'refused'] += 1;
        if (!valid) return json(res, 401, { error: 'invalid_client', error_codes: [700027] });
      } else if (form.has('client_secret')) clientAuth.secrets += 1;
      if (form.get('grant_type') !== 'authorization_code') return clientCredentials(res, token[1]);
      // The administrator's sign-in. The test stands in for the browser and Microsoft's sign-in page: its "code" is base64url JSON
      // { oid, nonce, challenge, tid? } saying who signed in, for which sign-in (nonce) and with which PKCE challenge. Anything else is a forged code.
      let code;
      try { code = JSON.parse(Buffer.from(form.get('code') ?? '', 'base64url').toString()); } catch { code = null; }
      if (!code?.oid || !code?.challenge) return json(res, 400, { error: 'invalid_grant', error_codes: [9002313] });
      if (createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url') !== code.challenge) return json(res, 400, { error: 'invalid_grant', error_codes: [501481] });
      const tid = code.tid ?? token[1];
      const now = Math.floor(Date.now() / 1000);
      const claims = { iss: `https://login.microsoftonline.com/${tid}/v2.0`, aud: form.get('client_id'), tid, oid: code.oid, nonce: code.nonce, iat: now, nbf: now, exp: now + 3600 };
      return json(res, 200, { id_token: `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`, token_type: 'Bearer' });
    });
    return undefined;
  }
  if (token) return json(res, 405, { error: 'invalid_request' });
  verbs[req.method] = (verbs[req.method] ?? 0) + 1;
  const bearer = (req.headers.authorization ?? '').replace('Bearer ', '');
  let tenant = '';
  try { tenant = JSON.parse(Buffer.from(bearer.split('.')[1], 'base64url').toString()).tid; } catch { return json(res, 401, { error: { code: 'InvalidAuthenticationToken' } }); }
  const state = stateOf(tenant);
  const scenario = tenant.slice(-4);
  const graph = path.replace('/v1.0', '');

  if (graph === '/organization') return json(res, 200, { value: [{ displayName: `Contoso ${tenant.slice(0, 8)}` }] });
  if (graph === '/users') {
    if ((url.searchParams.get('$select') ?? '').includes('signInActivity') && scenario === '0002') return licence(res);
    if (state.first429) { state.first429 = false; return json(res, 429, { error: { code: 'TooManyRequests' } }, { 'retry-after': '0' }); }
    const page = Number(url.searchParams.get('page') ?? 1);
    if (state.usersFailFromPage2 && page >= 2) return json(res, 400, { error: { code: 'BadRequest' } });
    const all = USERS().filter((u) => u.id !== state.removedUser).map((u) => (scenario === '0002' ? (({ signInActivity, ...rest }) => rest)(u) : u));
    const value = all.slice((page - 1) * PAGE, page * PAGE);
    const select = url.searchParams.get('$select');
    const next = page * PAGE < all.length ? `http://127.0.0.1:${port}/v1.0/users?page=${page + 1}&$select=${select}` : undefined;
    return json(res, 200, { value, ...(next ? { '@odata.nextLink': next } : {}) });
  }
  if (graph === '/reports/authenticationMethods/userRegistrationDetails') {
    if (scenario === '0002') return licence(res);
    if ((scenario === '0003' || scenario === '0005')) return denied(res);
    return json(res, 200, { value: [reg(IDS.gaOk, true, ['fido2SecurityKey']), reg(IDS.gaNoMfa, Boolean(state.fixedMfa)), reg(IDS.guestAdmin, true), reg(IDS.plainNoMfa, false), reg(IDS.plainOk, true), reg(IDS.inactive, true), reg(IDS.synced, true), reg(IDS.excluded, true), reg(IDS.viaGroup, true)] });
  }
  if (graph === '/roleManagement/directory/roleDefinitions') return scenario === '0003' ? denied(res) : json(res, 200, { value: [{ id: GA, displayName: 'Global Administrator', templateId: GA, isBuiltIn: true }, { id: USER_ADMIN, displayName: 'User Administrator', templateId: USER_ADMIN, isBuiltIn: true }] });
  if (graph === '/roleManagement/directory/roleAssignments') {
    if (scenario === '0003') return denied(res);
    const assign = (principalId, role, p) => ({ principalId, roleDefinitionId: role, directoryScopeId: '/', principal: p });
    return json(res, 200, { value: [
      assign(IDS.gaOk, GA, principal('user', IDS.gaOk, 'Ada Admin')), assign(IDS.gaNoMfa, GA, principal('user', IDS.gaNoMfa, 'Bruno Bypass')), assign(IDS.guestAdmin, USER_ADMIN, principal('user', IDS.guestAdmin, 'Gina Guest')),
      assign(IDS.disabledAdmin, USER_ADMIN, principal('user', IDS.disabledAdmin, 'Dan Disabled')), assign(IDS.synced, GA, principal('user', IDS.synced, 'Sam Synced')), assign(IDS.excluded, GA, principal('user', IDS.excluded, 'Eve Excluded')),
      assign(IDS.roleGroup, USER_ADMIN, principal('group', IDS.roleGroup, 'Support Admins')), assign(IDS.app, GA, principal('servicePrincipal', IDS.app, 'Automation App')),
    ] });
  }
  if (graph === '/roleManagement/directory/roleAssignmentScheduleInstances') {
    if (scenario === '0002') return licence(res);
    if (scenario === '0003') return denied(res);
    return json(res, 200, { value: [IDS.gaOk, IDS.gaNoMfa, IDS.synced, IDS.excluded].map((principalId) => ({ principalId, roleDefinitionId: GA, assignmentType: 'Assigned', endDateTime: null, memberType: 'Direct', directoryScopeId: '/' })) });
  }
  if (graph === '/roleManagement/directory/roleEligibilityScheduleInstances') {
    if (scenario === '0002') return licence(res);
    if (scenario === '0003') return denied(res);
    return json(res, 200, { value: [{ principalId: IDS.plainOk, roleDefinitionId: USER_ADMIN, memberType: 'Direct', directoryScopeId: '/', endDateTime: null }] });
  }
  if (graph === '/identity/conditionalAccess/policies') {
    if (scenario === '0002') return licence(res);
    if ((scenario === '0003' || scenario === '0005')) return denied(res);
    return json(res, 200, { value: [{ id: 'p1', displayName: 'MFA pour tous', state: 'enabled', conditions: { users: { includeUsers: ['All'], excludeUsers: [], includeGroups: [], excludeGroups: [IDS.exclusionGroup], includeRoles: [], excludeRoles: [] }, applications: { includeApplications: ['All'], excludeApplications: [] }, clientAppTypes: ['all'] }, grantControls: { operator: 'OR', builtInControls: ['mfa'] } }] });
  }
  if (graph === '/policies/identitySecurityDefaultsEnforcementPolicy') return (scenario === '0003' || scenario === '0005') ? denied(res) : json(res, 200, { id: 'x', isEnabled: false });
  const members = /^\/groups\/([^/]+)\/transitiveMembers$/.exec(graph);
  if (members) {
    if (members[1] === IDS.exclusionGroup) return json(res, 200, { value: [{ '@odata.type': '#microsoft.graph.user', id: IDS.excluded }] });
    if (members[1] === IDS.roleGroup) return json(res, 200, { value: [{ '@odata.type': '#microsoft.graph.user', id: IDS.viaGroup }] });
    return json(res, 404, { error: { code: 'Request_ResourceNotFound' } });
  }
  return json(res, 404, { error: { code: 'NotFound', message: path } });
}).listen(port, '127.0.0.1', () => console.log(`mock Graph on ${port}`));
