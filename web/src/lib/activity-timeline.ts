// What the overview's activity feed needs beyond the audit labels: a category per action (to pick a coherent icon) and the grouping of events by day,
// so that a chronology reads as "Today / Yesterday / 27 November" instead of a flat list of timestamps. Pure: the screen only renders it.

import { tr } from './i18n';

export type ActivityCategory = 'settings' | 'security' | 'access' | 'people' | 'data' | 'billing' | 'integrations' | 'simulation' | 'training' | 'modules';

// Ordered: the first rule that matches wins, so the specific ones (an export is about data, wherever it comes from) come first.
const RULES: Array<[RegExp, ActivityCategory]> = [
  [/EXPORT|ERASED|PURGED|RETENTION|PRIVACY|_VIEWED$|EXPOSURE_|RISK_INDIVIDUAL/, 'data'],
  [/^(MFA_|PASSWORD_(CHANGED|RESET)|ADMIN_LOGIN|SENSITIVE_PERMISSION|HIERARCHY_|PLATFORM_ADMIN|AUDIT_LOG)/, 'security'],
  [/^(USER_|MEMBER_|CUSTOM_ROLE|PORTFOLIO_|DISTRIB|MULTI_TENANT|PROFILE_|PARTNER_(KEY|WEBHOOK|OFFER))/, 'access'],
  [/^(BILLING_|ENTITLEMENT_|TRIAL_|PARTNER_(BILLING|STATEMENT))/, 'billing'],
  [/^(SMTP_|MICROSOFT_|GOOGLE_|SENTINEL_|LINKED_TO_DIRECTORY|REPORT_BUTTON|EMAIL_TEST)/, 'integrations'],
  [/^(EMPLOYEE|GROUP|PORTAL_|STATUS_CHANGED)/, 'people'],
  [/^(TRAINING_|COURSE_|LEARNING_|ACTIVITY_TEMPLATE|KNOWLEDGE_)/, 'training'],
  [/^(CAMPAIGN_|TEMPLATE_|EMAIL_TEMPLATE|PAGE_TEMPLATE|SCENARIO_|PROGRAM_|REAL_PHISHING|REPORT_|STUDIO_)/, 'simulation'],
  [/^(GAMIFICATION_|LEAGUE_|PASSWORD_HEALTH|AI_ASSISTANT|RISK_)/, 'modules'],
];

/** The family of an audit action code. Anything not named falls under "settings": the generic change of the organisation. */
export function activityCategory(action: string): ActivityCategory {
  for (const [pattern, category] of RULES) if (pattern.test(action)) return category;
  return 'settings';
}

export type DayGroup<T> = { key: string; label: string; items: T[] };

const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/**
 * Groups events (newest first, as the API returns them) by calendar day in the viewer's time zone. Today and yesterday are named; any other day is
 * written out ("27 novembre", with the year when it is not this year). The order of the events is kept.
 */
export function groupByDay<T extends { createdAt: string }>(events: T[], now: Date, locale?: string): Array<DayGroup<T>> {
  const today = dayKey(now);
  const yesterdayDate = new Date(now); yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = dayKey(yesterdayDate);
  const groups: Array<DayGroup<T>> = [];
  for (const event of events) {
    const date = new Date(event.createdAt);
    const key = dayKey(date);
    let group = groups.find((g) => g.key === key);
    if (!group) {
      const label = key === today ? tr('Aujourd’hui') : key === yesterday ? tr('Hier') : date.toLocaleDateString(locale, { day: 'numeric', month: 'long', ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' as const } : {}) });
      group = { key, label, items: [] };
      groups.push(group);
    }
    group.items.push(event);
  }
  return groups;
}
