import { collectEntra } from './entra-collector';
import type { EntraGraphClient } from './entra-graph.client';

/** A stand-in for the Graph client: each dataset is one page of synthetic data. */
const GA = '62e90394-69f5-4237-9190-012177145e10';
const APP_ADMIN = '9b895d92-2cd3-44c7-9d02-a6ac2d5ea5c3';
const pages = <T>(value: T[]) => (async function* () { yield value; })();
function fakeClient(assignments: unknown[]): EntraGraphClient {
  return {
    grantedPermissions: async () => ['User.Read.All'],
    usersPages: () => pages([{ id: 'u1', displayName: 'Ada', userType: 'Member', accountEnabled: true }, { id: 'u2', displayName: 'Bo', userType: 'Member', accountEnabled: true }]),
    registrationDetailsPages: () => pages([]),
    roleDefinitionsPages: () => pages([]),
    roleAssignmentsPages: () => pages(assignments),
    roleAssignmentSchedulePages: () => pages([]),
    roleEligibilitySchedulePages: () => pages([]),
    conditionalAccessPages: () => pages([]),
    securityDefaultsEnabled: async () => true,
    groupMembersPages: () => pages([]),
  } as unknown as EntraGraphClient;
}
const user = (id: string) => ({ '@odata.type': '#microsoft.graph.user', id });

describe('collectEntra — role tiers (FUN-08)', () => {
  it('Application Administrator is tier 0: it is one step from the tenant', async () => {
    const snapshot = await collectEntra(fakeClient([{ principalId: 'u1', roleDefinitionId: APP_ADMIN, directoryScopeId: '/', principal: user('u1') }]), 't', new Date());
    expect(snapshot.privileges).toMatchObject([{ principalObjectId: 'u1', name: 'Application Administrator', tier: 0, scope: '/' }]);
  });
  it('a role limited to an administrative unit stays visible, but bounded to tier 1 and said so', async () => {
    const snapshot = await collectEntra(fakeClient([{ principalId: 'u2', roleDefinitionId: GA, directoryScopeId: '/administrativeUnits/au-1', principal: user('u2') }]), 't', new Date());
    expect(snapshot.privileges).toMatchObject([{ principalObjectId: 'u2', name: 'Global Administrator (portée limitée)', tier: 1, scope: '/administrativeUnits/au-1' }]);
  });
});
