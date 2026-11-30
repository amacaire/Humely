"use client";

import { IntegrationsHub } from '../../../../../components/integrations/hub/IntegrationsHub';

/**
 * Integrations, by what each one is FOR — never one list of unlike connections: the directories that import and keep your collaborators up to date,
 * the connection that observes the security of identities (read-only, separate from the import), and the mailbox button (which lives with the
 * simulations). The heading belongs to the settings shell; everything here reads the real state of the connections.
 */
export default function OrganizationIntegrationsPage() {
  return <IntegrationsHub />;
}
