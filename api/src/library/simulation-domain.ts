export const DEFAULT_SIMULATION_DOMAIN = 'humely-simulation.example';

/** Real services a simulation must never be hosted on or imitate by domain. */
export const FORBIDDEN_REAL_DOMAINS = [
  'microsoft.com', 'office.com', 'live.com', 'outlook.com', 'google.com', 'gmail.com', 'docusign.com', 'dropbox.com',
  'salesforce.com', 'paypal.com', 'amazon.com', 'apple.com', 'linkedin.com', 'zoom.us', 'slack.com', 'adobe.com',
  'colissimo.fr', 'laposte.fr', 'dhl.com', 'ups.com', 'fedex.com', 'impots.gouv.fr', 'ameli.fr', 'sap.com', 'workday.com',
];

const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

export function isForbiddenDomain(host: string): boolean {
  const h = host.toLowerCase();
  return FORBIDDEN_REAL_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`));
}

/**
 * The simulation domain of this installation (SIMULATION_DOMAIN). Anything that is not a plain host name, or that is a
 * real service's domain, silently falls back to the reserved default — the library can never point at a real service.
 */
export function simulationDomain(value: string | undefined = process.env.SIMULATION_DOMAIN): string {
  const candidate = (value ?? '').trim().toLowerCase();
  if (!candidate || !HOST.test(candidate) || isForbiddenDomain(candidate)) return DEFAULT_SIMULATION_DOMAIN;
  return candidate;
}

export const simulationAddress = (domain: string, subdomain: string, local: string) => `${local}@${subdomain}.${domain}`;
