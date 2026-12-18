import { MicrosoftGraphClient } from '../../integrations/microsoft/microsoft-graph.client';
import { MicrosoftIntegrationError } from '../../integrations/microsoft/microsoft-errors';
import { sentinelGraphBase, sentinelLoginBase } from '../sentinel.config';
import type { RawCaPolicy } from '../engine/ca-analysis';
import { GRAPH_USER_FIELDS, rolesFromToken, type RawGraphUser, type RawRegistrationDetails } from '../engine/entra-normalize';

/** Graph answers a licence problem with a 403 carrying one of these codes: it is a lasting limit of the tenant, not a refused permission. */
const LICENSE_CODES = new Set(['Authentication_RequestFromNonPremiumTenantOrB2CTenant', 'AadPremiumLicenseRequired', 'RequestFromNonPremiumTenant']);
const OBJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Follow-up pages only on the endpoints this client reads, on the expected host. */
const ALLOWED_PATHS = ['/users', '/reports/authenticationMethods/userRegistrationDetails', '/roleManagement/directory/', '/identity/conditionalAccess/policies', '/groups/'];

export class GraphLicenseError extends MicrosoftIntegrationError {
  constructor(requestId?: string) {
    super('PERMISSION_DENIED', 403, requestId);
  }
}

export type RawRoleAssignment = { principalId?: string; roleDefinitionId?: string; directoryScopeId?: string; principal?: { '@odata.type'?: string; id?: string; displayName?: string | null; userPrincipalName?: string | null; accountEnabled?: boolean | null; appId?: string } | null };
export type RawRoleScheduleInstance = { principalId?: string; roleDefinitionId?: string; assignmentType?: string; endDateTime?: string | null; memberType?: string; directoryScopeId?: string };
export type RawRoleDefinition = { id?: string; displayName?: string; templateId?: string; isBuiltIn?: boolean };
export type RawDirectoryMember = { '@odata.type'?: string; id?: string };

/**
 * Read-only by construction: the only verb the parent client can send to Graph is GET. Adds Sentinel's endpoints and the distinction the collection needs between a refused permission,
 * a missing licence and a failure, so each dataset can say why it is unavailable.
 */
export class EntraGraphClient extends MicrosoftGraphClient {
  private readonly graphBase = sentinelGraphBase();

  protected override get loginBase() {
    return sentinelLoginBase();
  }

  protected override isAllowedNextLink(url: string): boolean {
    try {
      const parsed = new URL(url);
      const base = new URL(this.graphBase);
      if (parsed.origin !== base.origin) return false;
      const path = parsed.pathname.replace(base.pathname, '');
      return ALLOWED_PATHS.some((allowed) => path.startsWith(allowed));
    } catch {
      return false;
    }
  }

  protected override async graphError(response: Response): Promise<MicrosoftIntegrationError> {
    const body = (await response.clone().json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
    const code = body?.error?.code ?? '';
    if (response.status === 403 && (LICENSE_CODES.has(code) || /premium|license|licence/i.test(`${code} ${body?.error?.message ?? ''}`))) return new GraphLicenseError(response.headers.get('request-id') ?? undefined);
    return super.graphError(response);
  }

  /** Permissions really carried by the token at this moment. The roles claim is the reference, not what the application declares. */
  async grantedPermissions(tenantId: string): Promise<string[]> {
    return rolesFromToken(await this.accessToken(tenantId, true));
  }

  /** Every page of an endpoint, without limit other than its own end, or a typed failure. */
  private async *pages<T>(tenantId: string, firstUrl: string): AsyncGenerator<T[]> {
    let url: string | null = firstUrl;
    while (url) {
      const page: { value: T[]; nextLink: string | null } = await this.getPage<T>(tenantId, url);
      yield page.value;
      url = page.nextLink;
    }
  }

  usersPages(tenantId: string, withSignIn: boolean) {
    const fields = withSignIn ? [...GRAPH_USER_FIELDS, 'signInActivity'] : GRAPH_USER_FIELDS;
    // signInActivity limits the page size to 500.
    return this.pages<RawGraphUser>(tenantId, `${this.graphBase}/users?$select=${fields.join(',')}&$top=${withSignIn ? 500 : 999}`);
  }

  registrationDetailsPages(tenantId: string) {
    return this.pages<RawRegistrationDetails>(tenantId, `${this.graphBase}/reports/authenticationMethods/userRegistrationDetails`);
  }

  roleDefinitionsPages(tenantId: string) {
    return this.pages<RawRoleDefinition>(tenantId, `${this.graphBase}/roleManagement/directory/roleDefinitions?$select=id,displayName,templateId,isBuiltIn`);
  }

  roleAssignmentsPages(tenantId: string) {
    return this.pages<RawRoleAssignment>(tenantId, `${this.graphBase}/roleManagement/directory/roleAssignments?$expand=principal`);
  }

  roleAssignmentSchedulePages(tenantId: string) {
    return this.pages<RawRoleScheduleInstance>(tenantId, `${this.graphBase}/roleManagement/directory/roleAssignmentScheduleInstances`);
  }

  roleEligibilitySchedulePages(tenantId: string) {
    return this.pages<RawRoleScheduleInstance>(tenantId, `${this.graphBase}/roleManagement/directory/roleEligibilityScheduleInstances`);
  }

  conditionalAccessPages(tenantId: string) {
    return this.pages<RawCaPolicy>(tenantId, `${this.graphBase}/identity/conditionalAccess/policies`);
  }

  async securityDefaultsEnabled(tenantId: string): Promise<boolean | null> {
    const body = await this.request<{ isEnabled?: boolean }>(tenantId, `${this.graphBase}/policies/identitySecurityDefaultsEnforcementPolicy`, { method: 'GET' });
    return typeof body.isEnabled === 'boolean' ? body.isEnabled : null;
  }

  /** Without query parameters: on this endpoint they would require advanced-query headers, and the default response already has the id and type. */
  async *groupMembersPages(tenantId: string, groupId: string): AsyncGenerator<RawDirectoryMember[]> {
    if (!OBJECT_ID.test(groupId)) throw new MicrosoftIntegrationError('GRAPH_UNAVAILABLE', 502);
    yield* this.pages<RawDirectoryMember>(tenantId, `${this.graphBase}/groups/${groupId}/transitiveMembers`);
  }

  /** The administrator proof (`tenantConsentAdmin`, in the parent) reads the same Graph as the collection, stand-in included. */
  protected override get graphRoot() {
    return this.graphBase;
  }

  async organizationDisplayName(tenantId: string): Promise<string> {
    const body = await this.request<{ value?: Array<{ displayName?: string | null }> }>(tenantId, `${this.graphBase}/organization?$select=displayName`, { method: 'GET' });
    return body.value?.[0]?.displayName?.trim() || 'Annuaire Microsoft 365';
  }
}
