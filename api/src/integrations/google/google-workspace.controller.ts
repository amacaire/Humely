import { Body, Controller, Delete, Get, HttpException, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/permissions.guard';
import { RequirePermissions } from '../../auth/require-permissions.decorator';
import { WholeOrganizationGuard } from '../../auth/whole-organization.guard';
import { FeatureGuard, RequireFeature } from '../../commercial/feature.guard';
import { AuthenticatedUser, TenantService } from '../../tenant/tenant.service';
import { AUTO_SYNC_INTERVALS } from '../microsoft/microsoft-sync-rules';
import { GoogleIntegrationError } from './google-errors';
import { GoogleSyncQueueService } from './google-sync.queue';
import { MAX_IMPORT_SELECTION, GoogleWorkspaceService } from './google-workspace.service';
import { googleWorkspaceConfig } from './google.config';

type Req_ = Request & { user?: AuthenticatedUser; activeSession?: { isPlatformAdmin: boolean } };

class ConnectBody {
  @IsString() @MaxLength(260) domain!: string;
  @IsOptional() @IsString() @MaxLength(120) returnTo?: string;
}

class PickerQuery {
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsString() @MaxLength(2048) cursor?: string;
}

class ImportBody {
  @IsArray() @ArrayMaxSize(MAX_IMPORT_SELECTION) @IsString({ each: true }) @MaxLength(32, { each: true }) externalIds!: string[];
}

class AutoSyncBody {
  @IsBoolean() enabled!: boolean;
  @IsOptional() @IsIn([...AUTO_SYNC_INTERVALS]) intervalHours?: number;
}

/**
 * The callback's query is read by hand, not through a validated DTO: Google adds parameters of its own to the redirect (authuser, hd, prompt, iss,
 * error_subtype…) and may add more, while the global ValidationPipe refuses unknown ones — an administrator would land on a raw 400 instead of
 * the integrations page. Only the four fields used are kept, as bounded strings.
 */
function callbackFields(query: Record<string, unknown>): { state?: string; code?: string; error?: string; scope?: string } {
  const pick = (key: string, max: number) => (typeof query[key] === 'string' && (query[key] as string).length <= max ? (query[key] as string) : undefined);
  return { state: pick('state', 200), code: pick('code', 2048), error: pick('error', 200), scope: pick('scope', 2048) };
}

/** Stable error body: a code and a French message, never a Google payload. */
function toHttp(error: unknown): HttpException {
  if (error instanceof GoogleIntegrationError) return new HttpException({ code: error.code, message: error.message }, error.status);
  return new HttpException({ code: 'SYNC_FAILED', message: 'Une erreur est survenue.' }, 500);
}

/**
 * Google Workspace directories (directory import only — never a way to sign in to Humely). The organisation always comes from the authenticated
 * user's membership, and every connection is looked up inside that organisation. Only the callback is public: Google's browser redirect reaches
 * it, and it is protected by its single-use state (+ PKCE).
 */
@Controller('api/v1/integrations/google-workspace')
export class GoogleWorkspaceController {
  constructor(
    private readonly integration: GoogleWorkspaceService,
    private readonly queue: GoogleSyncQueueService,
    private readonly tenant: TenantService,
  ) {}

  private actor(req: Req_) {
    return { userId: req.user!.sub, email: req.user!.email };
  }

  @Get()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('organization.settings.manage')
  async status(@Req() req: Req_) {
    // `isPlatformAdmin` is the session's, re-read from the database by the guards: only the Humely team gets the setup details.
    return this.integration.status(this.tenant.requireTenantId(req.user), { operator: req.activeSession?.isPlatformAdmin === true });
  }

  @Post('connect')
  @RequireFeature('directory.sync')
  @UseGuards(JwtAuthGuard, PermissionsGuard, FeatureGuard, WholeOrganizationGuard)
  @RequirePermissions('organization.settings.manage')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async connect(@Req() req: Req_, @Body() body: ConnectBody) {
    try {
      return await this.integration.beginConnect(this.tenant.requireTenantId(req.user), this.actor(req), body.domain, body.returnTo);
    } catch (error) {
      throw toHttp(error);
    }
  }

  /** Browser redirect from Google. Success or failure always ends on the web app, with a code and no detail. */
  @Get('callback')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async callback(@Req() req: Request, @Res() res: Response) {
    const query = callbackFields(req.query as Record<string, unknown>);
    const web = googleWorkspaceConfig()?.webUrl ?? process.env.APP_URL ?? 'http://localhost:3000';
    const landing = (returnTo: string | undefined, suffix: string) => `${web}${returnTo ?? '/settings/organization/integrations'}${(returnTo ?? '').includes('?') ? '&' : '?'}${suffix}`;
    try {
      const { returnTo, renewed } = await this.integration.completeConnect(query);
      res.redirect(landing(returnTo, `google=${renewed ? 'renewed' : 'connected'}`));
    } catch (error) {
      const code = error instanceof GoogleIntegrationError ? error.code : 'SYNC_FAILED';
      const returnTo = error instanceof GoogleIntegrationError ? error.returnTo : undefined;
      res.redirect(landing(returnTo, `google_error=${encodeURIComponent(code)}`));
    }
  }

  @Get('connections/:id/users')
  @RequireFeature('directory.sync')
  @UseGuards(JwtAuthGuard, PermissionsGuard, FeatureGuard, WholeOrganizationGuard)
  @RequirePermissions('organization.settings.manage')
  async picker(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string, @Query() query: PickerQuery) {
    try {
      return await this.integration.picker(this.tenant.requireTenantId(req.user), id, { search: query.search?.trim(), cursor: query.cursor });
    } catch (error) {
      throw toHttp(error);
    }
  }

  @Post('connections/:id/import')
  @RequireFeature('directory.sync')
  @UseGuards(JwtAuthGuard, PermissionsGuard, FeatureGuard, WholeOrganizationGuard)
  @RequirePermissions('organization.settings.manage')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async importSelected(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string, @Body() body: ImportBody) {
    try {
      const { jobId } = await this.integration.startImport(this.tenant.requireTenantId(req.user), id, this.actor(req), body.externalIds);
      this.queue.enqueue(jobId);
      return { jobId };
    } catch (error) {
      throw toHttp(error);
    }
  }

  @Post('connections/:id/sync')
  @RequireFeature('directory.sync')
  @UseGuards(JwtAuthGuard, PermissionsGuard, FeatureGuard, WholeOrganizationGuard)
  @RequirePermissions('organization.settings.manage')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async sync(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    try {
      const { jobId } = await this.integration.startSync(this.tenant.requireTenantId(req.user), id, this.actor(req));
      this.queue.enqueue(jobId);
      return { jobId };
    } catch (error) {
      throw toHttp(error);
    }
  }

  @Patch('connections/:id/auto-sync')
  @RequireFeature('directory.sync')
  @UseGuards(JwtAuthGuard, PermissionsGuard, FeatureGuard, WholeOrganizationGuard)
  @RequirePermissions('organization.settings.manage')
  async autoSync(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string, @Body() body: AutoSyncBody) {
    try {
      return await this.integration.setAutoSync(this.tenant.requireTenantId(req.user), id, this.actor(req), body);
    } catch (error) {
      throw toHttp(error);
    }
  }

  @Get('jobs/:jobId')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('organization.settings.manage')
  async job(@Req() req: Req_, @Param('jobId', ParseUUIDPipe) jobId: string) {
    try {
      return await this.integration.syncJob(this.tenant.requireTenantId(req.user), jobId);
    } catch (error) {
      throw toHttp(error);
    }
  }

  /** Always allowed (even without the feature, even after the offer changed): a customer must always be able to cut the access it granted. */
  @Delete('connections/:id')
  @UseGuards(JwtAuthGuard, PermissionsGuard, WholeOrganizationGuard)
  @RequirePermissions('organization.settings.manage')
  async disconnect(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    try {
      return await this.integration.disconnect(this.tenant.requireTenantId(req.user), id, this.actor(req));
    } catch (error) {
      throw toHttp(error);
    }
  }
}
