import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { DatabaseService } from '../../db/database.service';
import { knowledgeBaseArticles } from '../../db/schema';
import { sanitizeArticleHtml } from '../article-html';
import { HELP_ARTICLES } from './content';
import { planHelpSync } from './sync-plan';

/**
 * Publishes the repository's help articles (content.ts) on every boot — the help centre is never empty on a fresh database
 * and never drifts from the version of the product deployed. Idempotent: unchanged articles are not rewritten (their
 * "mis à jour le" date stays true). See sync-plan.ts for what is created, updated, adopted or retired.
 */
@Injectable()
export class HelpCenterSyncService implements OnModuleInit {
  private readonly logger = new Logger(HelpCenterSyncService.name);

  constructor(private readonly database: DatabaseService) {}

  async onModuleInit() {
    if (!this.database.enabled) return;
    try {
      const done = await this.sync();
      this.logger.log(`Help centre ready (${HELP_ARTICLES.length} articles, ${done} created/updated/retired).`);
    } catch (error) {
      this.logger.error(`Help centre sync failed: ${(error as Error).message}`);
    }
  }

  async sync(): Promise<number> {
    const rows = await this.database.client
      .select({ id: knowledgeBaseArticles.id, slug: knowledgeBaseArticles.slug, title: knowledgeBaseArticles.title, summary: knowledgeBaseArticles.summary, body: knowledgeBaseArticles.body, category: knowledgeBaseArticles.category, sortOrder: knowledgeBaseArticles.sortOrder, isActive: knowledgeBaseArticles.isActive })
      .from(knowledgeBaseArticles)
      .where(and(eq(knowledgeBaseArticles.audience, 'ADMIN'), isNull(knowledgeBaseArticles.organizationId)));
    const actions = planHelpSync(HELP_ARTICLES, rows, sanitizeArticleHtml);
    const now = new Date();
    for (const action of actions) {
      if (action.kind === 'retire') {
        await this.database.client.update(knowledgeBaseArticles).set({ isActive: false, updatedAt: now }).where(eq(knowledgeBaseArticles.id, action.id));
        continue;
      }
      const values = { slug: action.source.slug, title: action.source.title, summary: action.source.summary, body: action.body, category: action.source.category, sortOrder: action.source.order, isActive: true, language: 'fr', updatedAt: now };
      if (action.kind === 'create') {
        await this.database.client.insert(knowledgeBaseArticles).values({ ...values, audience: 'ADMIN', organizationId: null });
      } else {
        await this.database.client.update(knowledgeBaseArticles).set(values).where(eq(knowledgeBaseArticles.id, action.id));
      }
    }
    return actions.length;
  }
}
