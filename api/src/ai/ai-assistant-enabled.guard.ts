import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { TenantService, type AuthenticatedUser } from '../tenant/tenant.service';
import { AiAssistantSettingsService } from './ai-assistant-settings.service';

/**
 * Unconditional (unlike ModuleGuard, there's no per-route module to look up — every AI entry point
 * needs the same single org-level switch), so just `@UseGuards(JwtAuthGuard, AiAssistantEnabledGuard)`
 * on any controller that calls the model: AiAssistantController (the chat widget) and
 * TemplateGenerationController ("Générer avec l'IA" + "Optimiser le prompt"). Runs after JwtAuthGuard,
 * so `request.user` is always set here.
 */
@Injectable()
export class AiAssistantEnabledGuard implements CanActivate {
  constructor(
    private readonly tenant: TenantService,
    private readonly settings: AiAssistantSettingsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    await this.settings.assertEnabled(this.tenant.requireTenantId(request.user));
    return true;
  }
}
