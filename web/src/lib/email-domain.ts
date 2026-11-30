import { apiFetchNullable } from './api-nullable';

export type EmailDomain = { domain: string; status: 'NOT_CONFIGURED' | 'PENDING' | 'VERIFIED' | 'FAILED'; verifiedAt: string | null } | null;

export const EMAIL_DOMAIN_KEY = ['email-domain'] as const;

/** The organisation's sending domain; none declared is `null`, not a failure. */
export const fetchEmailDomain = (): Promise<EmailDomain> => apiFetchNullable<NonNullable<EmailDomain>>('/onboarding/email-domain');
