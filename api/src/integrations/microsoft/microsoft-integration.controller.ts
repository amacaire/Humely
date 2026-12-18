import { Body, Controller, Delete, Get, HttpException, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { AUTO_SYNC_INTERVALS } from './microsoft-sync-rules';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/permissions.guard';
import { RequirePermissions } from '../../auth/require-permissions.decorator';
import { AuthenticatedUser, TenantService } from '../../tenant/tenant.service';
import { MicrosoftIntegrationError } from './microsoft-errors';
import { MAX_IMPORT_SELECTION, MicrosoftIntegrationService } from './microsoft-integration.service';
import { MicrosoftSyncQueueService } from './microsoft-sync.queue';
import { microsoftConfig } from './microsoft.config';
import { WholeOrganizationGuard } from '../../auth/whole-organization.guard';
import { FeatureGuard, RequireFeature } from '../../commercial/feature.guard';

type Req_ = Request & { user?: AuthenticatedUser; activeSession?: { isPlatformAdmin: boolean } };

class ConnectBody {
  @IsString() @MaxLength(64) tenantId!: string;
  @IsOptional() @IsString() @MaxLength(120) returnTo?: string;
}

class PickerQuery {
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsString() @MaxLength(2000) cursor?: string;
}

class ImportBody {
  @IsArray() @ArrayMaxSize(MAX_IMPORT_SELECTION) @IsString({ each: true }) @MaxLength(64, { each: true }) externalIds!: string[];
}

class AutoSyncBody {
  @IsBoolean() enabled!: boolean;
  @IsOptional() @IsIn([...AUTO_SYNC_INTERVALS]) intervalHours?: number;
}

/** Everything Microsoft's redirects may carry (consent, sign-in, refusal): the global pipe refuses unknown fields, and a refusal must still land on the app. */
class CallbackQuery {
  @IsOptional() @IsString() state?: string;
  @IsOptional() @IsString() tenant?: string;
  @IsOptional() @IsString() admin_consent?: string;
  @IsOptional() @IsString() error?: string;
  @IsOptional() @IsString() error_description?: string;
  @IsOptional() @IsString() error_subcode?: string;
  @IsOptional() @IsString() error_uri?: string;
  @IsOptional() @IsString() scope?: string;
  @IsOptional() @IsString() trace_id?: string;
  @IsOptional() @IsString() correlation_id?: string;
  @IsOptional() @IsString() timestamp?: string;
  // Returned by the administrator's sign-in (authorization code flow).
  @IsOptional() @IsString() @MaxLength(4096) code?: string;
  @IsOptional() @IsString() session_state?: string;
}

/** Stable error body: a code and a French message, never a Microsoft payload. */
function toHttp(error: unknown): HttpException {
  if (error instanceof MicrosoftIntegrationError) {
    return new HttpException({ code: error.code, message: error.message, requestId: error.requestId }, error.status);
  }
  return new HttpException({ code: 'SYNC_FAILED', message: 'Une erreur est survenue.' }, 500);
}

/**
 * Microsoft 365 directories. The organisation always comes from the authenticated user's membership, and every connection is
 * looked up inside that organisation. Only the callback is public: it is reached from the browser redirect and is protected by its single-use state.
 */
@Controller('api/v1/integrations/microsoft')
export class MicrosoftIntegrationController {
  constructor(
    private readonly integration: MicrosoftIntegrationService,
    private readonly queue: MicrosoftSyncQueueService,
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
      return await this.integration.beginConnect(this.tenant.requireTenantId(req.user), this.actor(req), body.tenantId.trim(), body.returnTo);
    } catch (error) {
      throw toHttp(error);
    }
  }

  /** Browser redirect from Microsoft. Success or failure always ends on the web app, with a code and no detail. */
  @Get('callback')
  async callback(@Query() query: CallbackQuery, @Res() res: Response) {
    const web = microsoftConfig()?.webUrl ?? process.env.APP_URL ?? 'http://localhost:3000';
    const landing = (returnTo: string | undefined, suffix: string) => `${web}${returnTo ?? '/settings/organization/integrations'}${(returnTo ?? '').includes('?') ? '&' : '?'}${suffix}`;
    try {
      const outcome = await this.integration.completeConnect(query);
      // After the consent: the administrator signs in to that tenant (a Microsoft URL built server-side), to prove they administer it.
      if (outcome.kind === 'SIGN_IN') return res.redirect(outcome.url);
      res.redirect(landing(outcome.returnTo, 'microsoft=connected'));
    } catch (error) {
      const code = error instanceof MicrosoftIntegrationError ? error.code : 'SYNC_FAILED';
      const returnTo = error instanceof MicrosoftIntegrationError ? error.returnTo : undefined;
      res.redirect(landing(returnTo, `microsoft_error=${encodeURIComponent(code)}`));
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

  /** Automatic sync of one directory: on/off and how often. */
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
