import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { EntitlementsService } from '../commercial/entitlements.service';
import { QuotaService } from '../commercial/quota.service';
import { TenantService, type AuthenticatedUser } from '../tenant/tenant.service';
import { AiAssistantSettingsService } from './ai-assistant-settings.service';

/** The metered feature behind a route, for the usage breakdown (never a client-supplied value). */
function featureOf(url: string): string {
  if (url.includes('/ai/templates/optimize-brief')) return 'templates.optimize';
  if (url.includes('/ai/templates/generate')) return 'templates.generate';
  if (url.includes('/ai/templates/suggest')) return 'templates.suggest';
  if (url.includes('/ai/courses/generate')) return 'courses.generate';
  if (url.includes('/ai/courses/quiz')) return 'courses.quiz';
  return 'assistant';
}

/**
 * Unconditional (unlike ModuleGuard, there's no per-route module to look up — every AI entry point needs the same checks), so just
 * `@UseGuards(JwtAuthGuard, AiAssistantEnabledGuard)` on any controller that calls the model: AiAssistantController (the chat widget) and
 * TemplateGenerationController ("Générer avec l'IA" + "Optimiser le prompt"). Runs after JwtAuthGuard, so `request.user` is always set here.
 * Three checks, in order: the organisation's own on/off switch; whether its offer includes the assistant (commercial catalogue); and one unit of
 * the `ai.requests` quota, reserved atomically BEFORE the model is called (a refusal costs nothing and answers 429 QUOTA_EXCEEDED with when it renews).
 */
@Injectable()
export class AiAssistantEnabledGuard implements CanActivate {
  constructor(
    private readonly tenant: TenantService,
    private readonly settings: AiAssistantSettingsService,
    private readonly entitlements: EntitlementsService,
    private readonly quota: QuotaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser; originalUrl?: string; url?: string }>();
    const organizationId = this.tenant.requireTenantId(request.user);
    await this.settings.assertEnabled(organizationId);
    await this.entitlements.assertFeature(organizationId, 'ai.assistant');
    await this.quota.reserve(organizationId, 'ai.requests', featureOf(request.originalUrl ?? request.url ?? ''));
    return true;
  }
}
