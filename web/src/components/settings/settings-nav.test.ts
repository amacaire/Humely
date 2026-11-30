import { describe, expect, it } from 'vitest';
import { FOOTER_ITEMS, activeHref, visibleItems } from '../nav/nav-config';
import { ACCOUNT_NAV, CONFIGURATION_ACCESS, CONFIGURATION_GROUPS, CONFIGURATION_PAGES, CONFIGURATION_SECTIONS, OVERVIEW_HREF, activeSettingsItem, canAccessConfiguration, configurationItemFor, firstConfigurationHref, scopeOf, sectionFor, visibleConfigurationGroups, visibleSections } from './settings-nav';

const can = (...granted: string[]) => (p: string) => granted.includes(p);

describe('settings scopes', () => {
  it('keeps personal and organization pages in separate areas', () => {
    expect(scopeOf('/settings/account/security')).toBe('account');
    expect(scopeOf('/settings/account')).toBe('account');
    for (const p of ['/settings/organization/general', '/settings/learning', '/settings/report-button', '/settings/smtp']) expect(scopeOf(p)).toBe('configuration');
  });
  it('never lists an account page in the configuration menu, nor the reverse', () => {
    expect(CONFIGURATION_PAGES.some((i) => i.href.startsWith('/settings/account'))).toBe(false);
    expect(ACCOUNT_NAV.every((i) => i.href.startsWith('/settings/account/') && !i.permission)).toBe(true);
  });
});

describe('the architecture of Configuration', () => {
  it('is nine sections, not nineteen pages — a setting is found by its subject', () => {
    expect(CONFIGURATION_SECTIONS.map((s) => s.id)).toEqual(['organization', 'access', 'billing', 'simulations', 'training', 'integrations', 'privacy', 'modules']);
    expect(CONFIGURATION_SECTIONS.length + 1).toBe(9); // + the overview
  });
  it('lists every page once, at the address it always had', () => {
    const hrefs = CONFIGURATION_PAGES.map((p) => p.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const href of ['/settings/organization/general', '/settings/organization/data', '/settings/organization/users', '/settings/organization/custom-roles', '/settings/organization/subscription', '/settings/organization/security', '/settings/organization/domains', '/settings/organization/integrations', '/settings/organization/audit-log', '/settings/smtp', '/settings/report-button', '/settings/learning', '/settings/training', '/settings/training/emails', '/settings/organization/human-risk', '/settings/exposure', '/settings/password-health', '/settings/gamification', '/settings/ai-assistant']) expect(hrefs, href).toContain(href);
  });
  it('keeps what depends on each other in one section', () => {
    expect(sectionFor('/settings/organization/human-risk')?.id).toBe('privacy');
    expect(sectionFor('/settings/organization/data')?.id).toBe('privacy');
    expect(sectionFor('/settings/exposure')?.id).toBe('privacy');
    expect(sectionFor('/settings/smtp')?.id).toBe('simulations');
    expect(sectionFor('/settings/organization/domains')?.id).toBe('simulations');
    expect(sectionFor('/settings/report-button')?.id).toBe('simulations');
    expect(sectionFor('/settings/learning')?.id).toBe('simulations');
    expect(sectionFor('/settings/training/emails')?.id).toBe('training');
    expect(sectionFor('/settings/organization/security')?.id).toBe('access');
    expect(sectionFor('/settings/organization/audit-log')?.id).toBe('access');
    expect(sectionFor('/settings/organization/users/some-id')?.id).toBe('access');
    expect(sectionFor(OVERVIEW_HREF)).toBeUndefined();
  });
  it('gives every page a sentence saying what it is for, and every section too', () => {
    for (const page of CONFIGURATION_PAGES) expect(page.description, page.href).toBeTruthy();
    for (const section of CONFIGURATION_SECTIONS) expect(section.description, section.id).toBeTruthy();
  });
  it('lists no placeholder entry that leads to an empty page', () => {
    expect(CONFIGURATION_PAGES.map((i) => i.href)).not.toContain('/settings/organization/campaigns');
  });
});

describe('who sees Configuration', () => {
  it('is hidden for a member with no organization permission (e.g. an analyst)', () => {
    expect(canAccessConfiguration(can('campaigns.view', 'risk.view'))).toBe(false);
    expect(visibleConfigurationGroups(can('campaigns.view')).flatMap((g) => g.items).filter((i) => i.permission)).toEqual([]);
    expect(visibleSections(can('campaigns.view'))).toEqual([]);
    expect(visibleItems(FOOTER_ITEMS, can('campaigns.view'), false).map((i) => i.label)).not.toContain('Configuration');
  });
  it('appears as soon as one organization permission is held, listing only what that permission opens', () => {
    expect(visibleItems(FOOTER_ITEMS, can('smtp.view'), false).map((i) => i.label)).toContain('Configuration');
    const sections = visibleSections(can('smtp.view'));
    expect(sections.map((s) => s.id)).toEqual(['simulations']);
    expect(sections[0].pages.map((p) => p.label)).toEqual(['Serveur d’envoi']);
  });
  it('shows a member who may only see members the access section, with only its members and roles tabs', () => {
    const sections = visibleSections(can('users.view'));
    expect(sections.map((s) => s.id)).toEqual(['access']);
    expect(sections[0].pages.map((p) => p.href)).toEqual(['/settings/organization/users', '/settings/organization/custom-roles']);
  });
  it('shows everything to a member who manages the organization (but the audit log needs its own permission)', () => {
    const pages = visibleSections(can('organization.settings.manage')).flatMap((s) => s.pages);
    const needsManage = CONFIGURATION_SECTIONS.flatMap((s) => s.pages).filter((p) => p.permission === 'organization.settings.manage');
    expect(pages.filter((p) => p.permission === 'organization.settings.manage')).toHaveLength(needsManage.length);
    expect(pages.map((p) => p.href)).not.toContain('/settings/organization/audit-log');
    expect(visibleSections(can('organization.settings.manage', 'administration.audit.view')).flatMap((s) => s.pages.map((p) => p.href))).toContain('/settings/organization/audit-log');
  });
  it('maps a deep link to its page so the layout can refuse it', () => {
    expect(configurationItemFor('/settings/organization/security')?.permission).toBe('organization.settings.manage');
    expect(configurationItemFor('/settings/organization/users/xyz')?.label).toBe('Membres');
    expect(configurationItemFor('/settings/unknown')).toBeUndefined();
  });
  it('keeps the set of permissions that open Configuration', () => {
    expect(new Set(CONFIGURATION_ACCESS)).toEqual(new Set(['organization.settings.manage', 'users.view', 'smtp.view', 'administration.audit.view']));
    expect(CONFIGURATION_GROUPS.flatMap((g) => g.items).length).toBe(CONFIGURATION_PAGES.length);
  });
});

describe('sidebar highlighting', () => {
  const hrefs = ['/dashboard', '/users', '/settings/organization'];
  it('lights "Configuration" on every organization settings page, including the ones outside /settings/organization', () => {
    for (const p of ['/settings/organization/general', '/settings/learning', '/settings/gamification', '/settings/exposure', '/settings/smtp', OVERVIEW_HREF]) expect(activeHref(p, hrefs)).toBe('/settings/organization');
  });
  it('lights nothing for personal settings (they belong to the user menu)', () => {
    expect(activeHref('/settings/account/profile', hrefs)).toBeNull();
  });
});

describe('where Configuration opens', () => {
  it('opens on the overview for anyone who may open a page, and nowhere for anyone else', () => {
    expect(firstConfigurationHref(can('organization.settings.manage'))).toBe(OVERVIEW_HREF);
    expect(firstConfigurationHref(can('users.view'))).toBe(OVERVIEW_HREF);
    expect(firstConfigurationHref(can('smtp.view'))).toBe(OVERVIEW_HREF);
    expect(firstConfigurationHref(can('campaigns.view'))).toBeNull();
  });
});

describe('active menu entry', () => {
  it('lights exactly one page — the most specific one', () => {
    expect(activeSettingsItem('/settings/training/emails')?.label).toBe('E-mails de formation');
    expect(activeSettingsItem('/settings/training')?.label).toBe('Règles de formation');
    expect(activeSettingsItem('/settings/organization/custom-roles')?.label).toBe('Rôles');
    expect(activeSettingsItem('/settings/organization/users/xyz')?.label).toBe('Membres');
    expect(activeSettingsItem('/settings/account/security')?.label).toBe('Sécurité');
    expect(activeSettingsItem(OVERVIEW_HREF)?.label).toBe('Vue d’ensemble');
  });
  it('keeps "Serveur d’envoi" lit on the address it used to redirect from', () => {
    expect(activeSettingsItem('/settings/smtp')?.label).toBe('Serveur d’envoi');
    expect(activeSettingsItem('/settings/organization/email')?.label).toBe('Serveur d’envoi');
    expect(activeSettingsItem('/settings/organization/billing')?.label).toBe('Abonnement & facturation');
  });
});
