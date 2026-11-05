import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { eq } from 'drizzle-orm';
import { ContactService } from '../contact/contact.service';
import { DatabaseService } from '../db/database.service';
import { organizations, users } from '../db/schema';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../tenant/tenant.service';
import { HelpFeedbackDto, HelpSupportRequestDto } from './dto';
import { KnowledgeBaseService } from './knowledge-base.service';

// Read-only product documentation ("how to use Humely"), always Humely-authored and global — no
// dedicated permission, any authenticated org member can read it, same posture as /notifications.
@Controller('api/v1/help-center')
@UseGuards(JwtAuthGuard)
export class HelpCenterController {
  constructor(
    private readonly service: KnowledgeBaseService,
    private readonly contact: ContactService,
    private readonly database: DatabaseService,
  ) {}

  /** Every published article, in reading order — the page searches and filters it itself. */
  @Get()
  list() {
    return this.service.helpCenterList();
  }

  /** "Contacter l'équipe Humely" from the help centre: lands in Humely's inbox (/admin/contacts) like a contact message, but the
   * name, address and organisation come from the session — never typed, never spoofable — with the article being read. */
  @Post('support')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async support(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: HelpSupportRequestDto) {
    const [person] = await this.database.client.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, req.user!.sub));
    const [org] = req.user!.tenantId ? await this.database.client.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, req.user!.tenantId)) : [];
    const context = body.article ? `[Centre d’aide — article : /help/${body.article}]\n\n` : '[Centre d’aide]\n\n';
    await this.contact.submit({ name: person?.name || person?.email || 'Membre', email: person?.email ?? req.user!.email, organizationName: org?.name, topic: 'support', message: `${context}${body.message.trim()}` });
    return { ok: true };
  }

  /** By slug (/help/<slug>) or id; the caller's own "utile ?" answer comes with it. */
  @Get(':idOrSlug')
  get(@Req() req: Request & { user?: AuthenticatedUser }, @Param('idOrSlug') idOrSlug: string) {
    return this.service.helpCenterGet(idOrSlug, req.user!.sub);
  }

  @Post(':idOrSlug/feedback')
  @HttpCode(200)
  feedback(@Req() req: Request & { user?: AuthenticatedUser }, @Param('idOrSlug') idOrSlug: string, @Body() body: HelpFeedbackDto) {
    return this.service.helpCenterFeedback(idOrSlug, req.user!.sub, body.helpful);
  }
}
