import { createHash } from 'node:crypto';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { and, desc, eq, inArray, isNotNull, isNull, notInArray, or, sql } from 'drizzle-orm';
import { CacheService } from '../common/cache.service';
import { sanitizeImportedTemplateHtml, sanitizeTemplateHtml } from '../common/html-sanitizer';
import { DatabaseService } from '../db/database.service';
import { emailTemplates, pageTemplates, scenarioTags, scenarioVersions, scenarios, tags } from '../db/schema';
import { buildEmailLibrary } from './email-library';
import { buildMicrosoft365Standalone } from './standalone-assets';
import { materialize, type MaterializedTemplate } from './library-content';
import { IMPORTED_EMAILS, IMPORTED_PAGES } from './imported/manifest';
import { buildLibrary } from './registry';
import { simulationDomain } from './simulation-domain';

const CATALOG_CACHE_KEY = 'scenarios:catalog:published';
export type SeedOutcome = 'CREATED' | 'UPDATED' | 'UNCHANGED' | 'SKIPPED';

/**
 * Seeds the Humely template library into the EXISTING scenario model. Idempotent: run it as often as you like.
 *  - unchanged content → nothing happens;
 *  - changed content (or a changed SIMULATION_DOMAIN) → a NEW immutable version is published and the previous one archived,
 *    so campaigns created earlier keep exactly what they were launched with (their own scenario version + landing page row);
 *  - a template an administrator archived/unpublished is left alone.
 */
@Injectable()
export class LibrarySeedService implements OnModuleInit {
  private readonly logger = new Logger(LibrarySeedService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly cache: CacheService,
  ) {}

  async onModuleInit() {
    if (!this.database.enabled) return;
    try {
      const result = await this.seed();
      const changed = result.filter((r) => r.outcome === 'CREATED' || r.outcome === 'UPDATED').length;
      this.logger.log(`Template library ready (${result.length} templates, ${changed} created/updated).`);
    } catch (error) {
      // A seed problem must never prevent the API from starting.
      this.logger.error(`Template library seed failed: ${(error as Error).message}`);
    }
  }

  async seed(domain = simulationDomain()): Promise<Array<{ slug: string; outcome: SeedOutcome; version?: number }>> {
    const results: Array<{ slug: string; outcome: SeedOutcome; version?: number }> = [];
    for (const def of buildLibrary({ domain })) {
      results.push({ slug: def.slug, ...(await this.upsert(materialize(def, { domain }))) });
    }
    await this.hideSupersededPages();
    await this.seedEmailTemplates(domain);
    await this.seedMicrosoft365Standalone(domain);
    await this.seedImportedTemplates();
    if (results.some((r) => r.outcome === 'CREATED' || r.outcome === 'UPDATED')) await this.cache.del(CATALOG_CACHE_KEY);
    return results;
  }

  /**
   * Earlier versions of a library landing page must survive (campaigns launched with them keep their page) but must not
   * clutter the catalogue: only the page of each template's CURRENT version stays listed. Idempotent, runs on every seed.
   */
  private async hideSupersededPages() {
    const current = await this.database.client
      .select({ id: scenarios.landingPageTemplateId })
      .from(scenarios)
      .where(and(isNull(scenarios.organizationId), isNotNull(scenarios.slug), isNotNull(scenarios.landingPageTemplateId)));
    const keep = current.map((r) => r.id!).filter(Boolean);
    if (keep.length === 0) return;
    await this.database.client
      .update(pageTemplates)
      .set({ isActive: false })
      .where(
        and(
          isNull(pageTemplates.organizationId),
          // Only the VERSIONED pages of the scenario library (`<slug>-v<n>`). Standalone shipped pages (e.g. the
          // Microsoft 365 sign-in) also carry a slug but are not superseded by anything: never hide those.
          sql`${pageTemplates.slug} ~ '-v[0-9]+$'`,
          eq(pageTemplates.isActive, true),
          notInArray(pageTemplates.id, keep),
        ),
      );
  }

  /** sha256 of the fields an admin can edit via the template UI, truncated like `library-content.ts`'s own contentHash. */
  private pageHash(name: string, description: string, category: string, body: string): string {
    return createHash('sha256').update(JSON.stringify({ name, description, category, body })).digest('hex').slice(0, 32);
  }

  private emailHash(name: string, subject: string, category: string, body: string): string {
    return createHash('sha256').update(JSON.stringify({ name, subject, category, body })).digest('hex').slice(0, 32);
  }

  /**
   * Whether a system-seeded row is still exactly what this service itself last wrote (`seedHash` matches its current
   * content: safe to auto-sync with the latest source), has drifted because an admin edited it through the UI since
   * (leave it alone for good — the same "hands off" rule `upsert()` already applies to a scenario taken off PUBLISHED),
   * or predates this column entirely (adopt whatever is there now as the baseline, without overwriting it).
   */
  private driftOf(seedHash: string | null, currentHash: string): 'TRACKED' | 'UNTRACKED' | 'DRIFTED' {
    if (seedHash === null) return 'UNTRACKED';
    return seedHash === currentHash ? 'TRACKED' : 'DRIFTED';
  }

  /**
   * The ten standalone e-mail templates (E-mails library). Idempotent by slug: created when missing, updated IN PLACE only
   * when their content changed AND no admin has touched them since the last seed (see `driftOf`), untouched otherwise.
   * Never duplicates.
   */
  private async seedEmailTemplates(domain: string): Promise<void> {
    for (const def of buildEmailLibrary({ domain })) {
      const body = sanitizeTemplateHtml(def.html);
      const [existing] = await this.database.client.select().from(emailTemplates).where(and(isNull(emailTemplates.organizationId), eq(emailTemplates.slug, def.slug)));
      const freshHash = this.emailHash(def.name, def.subject, def.category, body);
      if (!existing) {
        await this.database.client.insert(emailTemplates).values({ organizationId: null, slug: def.slug, name: def.name, subject: def.subject, category: def.category, contentType: 'HTML', body, language: 'fr', isActive: true, seedHash: freshHash });
        continue;
      }
      const currentHash = this.emailHash(existing.name, existing.subject, existing.category, existing.body);
      const drift = this.driftOf(existing.seedHash, currentHash);
      if (drift === 'DRIFTED') continue;
      if (drift === 'UNTRACKED') {
        await this.database.client.update(emailTemplates).set({ seedHash: currentHash }).where(eq(emailTemplates.id, existing.id));
      } else if (currentHash !== freshHash) {
        await this.database.client.update(emailTemplates).set({ name: def.name, subject: def.subject, category: def.category, body, seedHash: freshHash, updatedAt: new Date() }).where(eq(emailTemplates.id, existing.id));
      }
    }
  }

  /**
   * The imported vendor-realistic pages/e-mails (library/imported/ — see its README). Idempotent by slug exactly
   * like seedEmailTemplates, with the same drift protection: created when missing, updated in place only when
   * content changed AND untouched by an admin since, never duplicated. Sanitized with sanitizeImportedTemplateHtml
   * (wider allowlist than the tenant-facing sanitizer, reviewed content only — see the comment on that function)
   * so each page's own <style>/<head> and layout survive intact.
   */
  private async seedImportedTemplates(): Promise<void> {
    for (const def of IMPORTED_PAGES) {
      const body = sanitizeImportedTemplateHtml(def.html);
      const [existing] = await this.database.client.select().from(pageTemplates).where(and(isNull(pageTemplates.organizationId), eq(pageTemplates.slug, def.slug)));
      const freshHash = this.pageHash(def.name, def.description, def.category, body);
      if (!existing) {
        await this.database.client.insert(pageTemplates).values({ organizationId: null, slug: def.slug, name: def.name, description: def.description, category: def.category, contentType: 'HTML', body, language: 'fr', isActive: true, seedHash: freshHash });
        continue;
      }
      const currentHash = this.pageHash(existing.name, existing.description, existing.category, existing.body);
      const drift = this.driftOf(existing.seedHash, currentHash);
      if (drift === 'DRIFTED') continue;
      if (drift === 'UNTRACKED') {
        await this.database.client.update(pageTemplates).set({ seedHash: currentHash }).where(eq(pageTemplates.id, existing.id));
      } else if (currentHash !== freshHash) {
        await this.database.client.update(pageTemplates).set({ name: def.name, description: def.description, category: def.category, body, seedHash: freshHash, updatedAt: new Date() }).where(eq(pageTemplates.id, existing.id));
      }
    }
    for (const def of IMPORTED_EMAILS) {
      const body = sanitizeImportedTemplateHtml(def.html);
      const [existing] = await this.database.client.select().from(emailTemplates).where(and(isNull(emailTemplates.organizationId), eq(emailTemplates.slug, def.slug)));
      const freshHash = this.emailHash(def.name, def.subject, def.category, body);
      if (!existing) {
        await this.database.client.insert(emailTemplates).values({ organizationId: null, slug: def.slug, name: def.name, subject: def.subject, category: def.category, contentType: 'HTML', body, language: 'fr', isActive: true, seedHash: freshHash });
        continue;
      }
      const currentHash = this.emailHash(existing.name, existing.subject, existing.category, existing.body);
      const drift = this.driftOf(existing.seedHash, currentHash);
      if (drift === 'DRIFTED') continue;
      if (drift === 'UNTRACKED') {
        await this.database.client.update(emailTemplates).set({ seedHash: currentHash }).where(eq(emailTemplates.id, existing.id));
      } else if (currentHash !== freshHash) {
        await this.database.client.update(emailTemplates).set({ name: def.name, subject: def.subject, category: def.category, body, seedHash: freshHash, updatedAt: new Date() }).where(eq(emailTemplates.id, existing.id));
      }
    }
  }

  /**
   * The standalone "Microsoft 365" landing page + e-mail (Pages de destination / E-mails libraries, no scenario).
   * The page already existed before slugs existed (seeded by name only, then hand-edited by an admin at some point,
   * which is how it lost its stylesheet) — it is matched by that legacy name ONCE to adopt the slug, never duplicated
   * afterwards. Idempotent like the rest of the seed, with the same drift protection on CONTENT; slug adoption and
   * reactivation are identity/visibility fixes, not content, so they apply even on a drifted (admin-edited) row.
   */
  private async seedMicrosoft365Standalone(domain: string): Promise<void> {
    const { page, email } = buildMicrosoft365Standalone({ domain });
    const pageBody = sanitizeTemplateHtml(page.body);
    const freshPageHash = this.pageHash(page.name, page.description, page.category, pageBody);

    const [existingPage] = await this.database.client.select().from(pageTemplates).where(and(isNull(pageTemplates.organizationId), or(eq(pageTemplates.slug, page.slug), and(isNull(pageTemplates.slug), eq(pageTemplates.name, page.legacyName)))));
    if (!existingPage) {
      await this.database.client.insert(pageTemplates).values({ organizationId: null, slug: page.slug, name: page.name, description: page.description, category: page.category, contentType: 'HTML', body: pageBody, language: 'fr', isActive: true, seedHash: freshPageHash });
    } else {
      const currentPageHash = this.pageHash(existingPage.name, existingPage.description, existingPage.category, existingPage.body);
      const drift = this.driftOf(existingPage.seedHash, currentPageHash);
      const identityFix = existingPage.slug !== page.slug || !existingPage.isActive;
      if (drift === 'DRIFTED') {
        if (identityFix) await this.database.client.update(pageTemplates).set({ slug: page.slug, isActive: true, updatedAt: new Date() }).where(eq(pageTemplates.id, existingPage.id));
      } else if (drift === 'UNTRACKED') {
        await this.database.client.update(pageTemplates).set({ ...(identityFix ? { slug: page.slug, isActive: true } : {}), seedHash: currentPageHash, updatedAt: new Date() }).where(eq(pageTemplates.id, existingPage.id));
      } else if (identityFix || currentPageHash !== freshPageHash) {
        await this.database.client.update(pageTemplates).set({ slug: page.slug, name: page.name, description: page.description, category: page.category, body: pageBody, isActive: true, seedHash: freshPageHash, updatedAt: new Date() }).where(eq(pageTemplates.id, existingPage.id));
      }
    }

    const emailBody = sanitizeTemplateHtml(email.html);
    const freshEmailHash = this.emailHash(email.name, email.subject, email.category, emailBody);
    const [existingEmail] = await this.database.client.select().from(emailTemplates).where(and(isNull(emailTemplates.organizationId), eq(emailTemplates.slug, email.slug)));
    if (!existingEmail) {
      await this.database.client.insert(emailTemplates).values({ organizationId: null, slug: email.slug, name: email.name, subject: email.subject, category: email.category, contentType: 'HTML', body: emailBody, language: 'fr', isActive: true, seedHash: freshEmailHash });
    } else {
      const currentEmailHash = this.emailHash(existingEmail.name, existingEmail.subject, existingEmail.category, existingEmail.body);
      const drift = this.driftOf(existingEmail.seedHash, currentEmailHash);
      if (drift === 'UNTRACKED') {
        await this.database.client.update(emailTemplates).set({ seedHash: currentEmailHash }).where(eq(emailTemplates.id, existingEmail.id));
      } else if (drift === 'TRACKED' && currentEmailHash !== freshEmailHash) {
        await this.database.client.update(emailTemplates).set({ name: email.name, subject: email.subject, category: email.category, body: emailBody, seedHash: freshEmailHash, updatedAt: new Date() }).where(eq(emailTemplates.id, existingEmail.id));
      }
    }
  }

  private async upsert(m: MaterializedTemplate): Promise<{ outcome: SeedOutcome; version?: number }> {
    const { def } = m;
    const [existing] = await this.database.client.select().from(scenarios).where(and(isNull(scenarios.organizationId), eq(scenarios.slug, def.slug)));

    if (existing) {
      const currentHash = (existing.library as { contentHash?: string } | null)?.contentHash;
      if (currentHash === m.contentHash) return { outcome: 'UNCHANGED' };
      if (existing.status !== 'PUBLISHED') return { outcome: 'SKIPPED' };
    }

    return this.database.client.transaction(async (tx) => {
      const [latest] = existing ? await tx.select({ n: scenarioVersions.versionNumber }).from(scenarioVersions).where(eq(scenarioVersions.scenarioId, existing.id)).orderBy(desc(scenarioVersions.versionNumber)).limit(1) : [];
      const versionNumber = (latest?.n ?? 0) + 1;

      // A new version gets its OWN landing page row: campaigns launched with an earlier version keep the page they used.
      const [page] = await tx
        .insert(pageTemplates)
        .values({ organizationId: null, slug: `${def.slug}-v${versionNumber}`, name: def.landing.name, description: def.landing.description, category: def.category, contentType: 'HTML', body: sanitizeTemplateHtml(def.landing.body), language: 'fr' })
        .returning({ id: pageTemplates.id });

      const content = {
        name: def.name,
        category: def.category,
        difficulty: def.difficulty,
        objective: def.objective,
        subject: def.email.subject,
        senderName: def.sender.name,
        senderEmail: m.senderEmail,
        bodyHtml: sanitizeTemplateHtml(m.emailHtml),
        redFlags: def.curated.redFlags.map((f) => f.label),
        landingPageTemplateId: page.id,
        library: m.library,
      };

      let scenarioId = existing?.id;
      if (existing) {
        await tx.update(scenarioVersions).set({ status: 'ARCHIVED' }).where(and(eq(scenarioVersions.scenarioId, existing.id), eq(scenarioVersions.status, 'PUBLISHED')));
      } else {
        const [created] = await tx
          .insert(scenarios)
          .values({ organizationId: null, source: 'SYSTEM', slug: def.slug, status: 'PUBLISHED', channel: def.channel, language: 'fr', isRecommended: def.recommended ?? false, ...content, publishedAt: new Date() })
          .returning({ id: scenarios.id });
        scenarioId = created.id;
      }

      const [version] = await tx.insert(scenarioVersions).values({ scenarioId: scenarioId!, versionNumber, status: 'PUBLISHED', ...content, publishedAt: new Date() }).returning({ id: scenarioVersions.id });
      await tx
        .update(scenarios)
        .set({ ...content, isRecommended: def.recommended ?? false, channel: def.channel, publishedVersionId: version.id, publishedAt: new Date(), updatedAt: new Date() })
        .where(eq(scenarios.id, scenarioId!));

      const names = [...new Set(def.tags)];
      const known = await tx.select().from(tags).where(inArray(tags.name, names));
      const missing = names.filter((n) => !known.some((k) => k.name === n));
      const created = missing.length ? await tx.insert(tags).values(missing.map((name) => ({ name }))).onConflictDoNothing().returning() : [];
      const ids = [...known, ...created].map((t) => t.id);
      await tx.delete(scenarioTags).where(eq(scenarioTags.scenarioId, scenarioId!));
      if (ids.length) await tx.insert(scenarioTags).values(ids.map((tagId) => ({ scenarioId: scenarioId!, tagId })));

      return { outcome: (existing ? 'UPDATED' : 'CREATED') as SeedOutcome, version: versionNumber };
    });
  }
}
