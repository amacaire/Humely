import { describe, expect, it } from 'vitest';
import { FOOTER_ITEMS, activeHref, visibleItems } from '../nav/nav-config';
import { ACCOUNT_NAV, CONFIGURATION_GROUPS, activeSettingsItem, canAccessConfiguration, configurationItemFor, firstConfigurationHref, scopeOf, visibleConfigurationGroups } from './settings-nav';

const can = (...granted: string[]) => (p: string) => granted.includes(p);

describe('settings scopes', () => {
  it('keeps personal and organization pages in separate areas', () => {
    expect(scopeOf('/settings/account/security')).toBe('account');
    expect(scopeOf('/settings/account')).toBe('account');
    for (const p of ['/settings/organization/general', '/settings/learning', '/settings/report-button', '/settings/smtp']) expect(scopeOf(p)).toBe('configuration');
  });
  it('never lists an account page in the configuration menu, nor the reverse', () => {
    const configHrefs = CONFIGURATION_GROUPS.flatMap((g) => g.items.map((i) => i.href));
    expect(configHrefs.some((h) => h.startsWith('/settings/account'))).toBe(false);
    expect(ACCOUNT_NAV.every((i) => i.href.startsWith('/settings/account/') && !i.permission)).toBe(true);
  });
});

describe('who sees Configuration', () => {
  it('is hidden for a member with no organization permission (e.g. an analyst)', () => {
    expect(canAccessConfiguration(can('campaigns.view', 'risk.view'))).toBe(false);
    expect(visibleConfigurationGroups(can('campaigns.view'))).toEqual([]);
    expect(visibleItems(FOOTER_ITEMS, can('campaigns.view'), false).map((i) => i.label)).not.toContain('Configuration');
  });
  it('appears as soon as one organization permission is held, listing only what that permission opens', () => {
    expect(visibleItems(FOOTER_ITEMS, can('smtp.view'), false).map((i) => i.label)).toContain('Configuration');
    expect(visibleConfigurationGroups(can('smtp.view')).flatMap((g) => g.items.map((i) => i.label))).toEqual(['E-mail (SMTP)']);
  });
  it('shows everything to a member who manages the organization', () => {
    const all = CONFIGURATION_GROUPS.flatMap((g) => g.items).filter((i) => i.permission === 'organization.settings.manage').length;
    expect(visibleConfigurationGroups(can('organization.settings.manage')).flatMap((g) => g.items)).toHaveLength(all);
  });
  it('maps a deep link to its section so the layout can refuse it', () => {
    expect(configurationItemFor('/settings/organization/security')?.permission).toBe('organization.settings.manage');
    expect(configurationItemFor('/settings/organization/users/xyz')?.label).toBe('Membres & rôles');
    expect(configurationItemFor('/settings/unknown')).toBeUndefined();
  });
});

describe('sidebar highlighting', () => {
  const hrefs = ['/dashboard', '/users', '/settings/organization'];
  it('lights "Configuration" on every organization settings page, including the ones outside /settings/organization', () => {
    for (const p of ['/settings/organization/general', '/settings/learning', '/settings/gamification', '/settings/exposure', '/settings/smtp']) expect(activeHref(p, hrefs)).toBe('/settings/organization');
  });
  it('lights nothing for personal settings (they belong to the user menu)', () => {
    expect(activeHref('/settings/account/profile', hrefs)).toBeNull();
  });
});

describe('where Configuration opens', () => {
  it('opens on the first section the member may open, not on a page they would be refused', () => {
    expect(firstConfigurationHref(can('organization.settings.manage'))).toBe('/settings/organization/general');
    expect(firstConfigurationHref(can('users.view'))).toBe('/settings/organization/users');
    expect(firstConfigurationHref(can('smtp.view'))).toBe('/settings/organization/email');
    expect(firstConfigurationHref(can('campaigns.view'))).toBeNull();
  });
});

describe('active menu entry', () => {
  it('lights exactly one entry — the most specific one', () => {
    expect(activeSettingsItem('/settings/training/emails')?.label).toBe('E-mails de formation');
    expect(activeSettingsItem('/settings/training')?.label).toBe('Paramètres de formation');
    expect(activeSettingsItem('/settings/organization/custom-roles')?.label).toBe('Membres & rôles');
    expect(activeSettingsItem('/settings/account/security')?.label).toBe('Sécurité');
  });
  it('keeps "E-mail (SMTP)" lit on the SMTP page its entry redirects to', () => {
    expect(activeSettingsItem('/settings/smtp')?.label).toBe('E-mail (SMTP)');
  });
  it('lists no placeholder entry that leads to an empty page', () => {
    expect(CONFIGURATION_GROUPS.flatMap((g) => g.items.map((i) => i.href))).not.toContain('/settings/organization/campaigns');
  });
});
