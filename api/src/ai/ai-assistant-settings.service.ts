import { BadRequestException, HttpStatus, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { AppException } from '../common/app-exception';
import { DatabaseService } from '../db/database.service';
import { organizations } from '../db/schema';
import { mergeAiAssistantSettings, sanitizeAiAssistantSettings, type AiAssistantSettings } from './ai-assistant-settings';

@Injectable()
export class AiAssistantSettingsService {
  constructor(private readonly database: DatabaseService) {}

  private get db() { return this.database.client; }

  async get(organizationId: string): Promise<AiAssistantSettings> {
    const [org] = await this.db.select({ settings: organizations.aiAssistantSettings }).from(organizations).where(eq(organizations.id, organizationId));
    return sanitizeAiAssistantSettings(org?.settings).settings;
  }

  /** Same shape as ModulesService.assertEnabled — used by AiAssistantEnabledGuard so every real HTTP
   * route that calls the model (the chat assistant, the one-shot template generator) actually honors
   * the organization's own on/off switch rather than just exposing it as a decorative toggle. */
  async assertEnabled(organizationId: string): Promise<void> {
    const settings = await this.get(organizationId);
    if (!settings.enabled) {
      throw new AppException('AI_ASSISTANT_DISABLED', "L'assistant IA est désactivé pour votre organisation. Un administrateur peut l'activer dans les paramètres.", HttpStatus.FORBIDDEN);
    }
  }

  async update(organizationId: string, raw: unknown): Promise<AiAssistantSettings> {
    const { settings, errors } = mergeAiAssistantSettings(await this.get(organizationId), raw);
    if (errors.length > 0) throw new BadRequestException({ statusCode: 400, message: errors.join(' '), errors });
    await this.db.update(organizations).set({ aiAssistantSettings: settings }).where(eq(organizations.id, organizationId));
    return settings;
  }
}
