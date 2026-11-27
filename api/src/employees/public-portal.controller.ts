import { BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Put, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { IsBoolean, IsEmail, IsOptional, Matches, MaxLength } from 'class-validator';
import type { Response } from 'express';
import { LeagueComplianceService } from '../gamification/league-compliance.service';
import { CertificatePdfService } from '../training/certificate-pdf.service';
import { EmployeePortalService } from './employee-portal.service';
import { MAX_AVATAR_BYTES } from './avatar';

type UploadedAvatar = { buffer: Buffer };

class SetRemindersDto {
  @IsBoolean()
  enabled!: boolean;
}

class SetRecapDto {
  @IsBoolean()
  subscribed!: boolean;
}

class RequestLinkDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  /** The organisation the person comes from (the `o` hint of the entry page): public, optional, and only ever narrows the request. */
  @IsOptional()
  @Matches(/^[a-z0-9][a-z0-9-]{0,119}$/, { message: 'Organisation invalide.' })
  organization?: string;
}

class SetLeagueParticipationDto {
  @IsBoolean()
  optIn!: boolean;
}

/**
 * Public, unauthenticated API of "Mon espace" — the employee's own aggregating home. The secret token is the
 * only identifier; nothing here accepts an e-mail, a name, an employee id or an organisation id from the client.
 */
@Controller('api/v1/public/portal')
export class PublicPortalController {
  constructor(
    private readonly portal: EmployeePortalService,
    private readonly certificatePdf: CertificatePdfService,
    private readonly compliance: LeagueComplianceService,
  ) {}

  /** "Recevoir mon lien": the one route that takes an address. Same answer whether it is known or not; the link only goes to it. */
  @Post('request-link')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  requestLink(@Body() body: RequestLinkDto) {
    return this.portal.requestLinkByEmail(body.email, body.organization);
  }

  @Get(':token')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  view(@Param('token') token: string) {
    return this.portal.getDashboard(token);
  }

  /** The employees' information notice, same text as on the League page, generated from the settings in force. */
  @Get(':token/notice')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async notice(@Param('token') token: string) {
    const { organizationId } = await this.portal.resolveToken(token);
    return this.compliance.employeeNotice(organizationId);
  }

  /** "Couper mes autres liens": every link of this person stops, except the one in use. */
  @Post(':token/revoke-other-links')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  revokeOtherLinks(@Param('token') token: string) {
    return this.portal.revokeOtherLinks(token);
  }

  /** Photo of the employee, chosen from their own space. Seen by staff, and in rankings only when the organisation shows names. */
  @Post(':token/profile/avatar')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  // Memory storage with a hard size cap: the file's own bytes are checked by the service before anything is written.
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_AVATAR_BYTES } }))
  uploadAvatar(@Param('token') token: string, @UploadedFile() file?: UploadedAvatar) {
    if (!file?.buffer) throw new BadRequestException('Aucun fichier reçu.');
    return this.portal.saveAvatar(token, file.buffer);
  }

  @Delete(':token/profile/avatar')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  removeAvatar(@Param('token') token: string) {
    return this.portal.removeAvatar(token);
  }

  @Put(':token/profile/reminders')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  setReminders(@Param('token') token: string, @Body() body: SetRemindersDto) {
    return this.portal.setRemindersEnabled(token, body.enabled);
  }

  @Put(':token/profile/recap')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  setRecap(@Param('token') token: string, @Body() body: SetRecapDto) {
    return this.portal.setRecapSubscribed(token, body.subscribed);
  }

  @Put(':token/league-participation')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  setLeagueParticipation(@Param('token') token: string, @Body() body: SetLeagueParticipationDto) {
    return this.portal.setLeagueParticipation(token, body.optIn);
  }

  /** "Commencer" on an assigned training: hands back a link into that one course. The assignment must belong to the SAME employee the
   * link resolves to — never any other employee's, even within the same organisation. */
  @Post(':token/trainings/:assignmentId/start')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async startTraining(@Param('token') token: string, @Param('assignmentId', ParseUUIDPipe) assignmentId: string) {
    return this.portal.startAssignment(token, assignmentId);
  }

  @Get(':token/trainings/:assignmentId/certificate.pdf')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async certificate(@Param('token') token: string, @Param('assignmentId', ParseUUIDPipe) assignmentId: string, @Res() res: Response) {
    const data = await this.portal.certificateData(token, assignmentId);
    const pdf = await this.certificatePdf.generate(data);
    res.set('Content-Type', 'application/pdf');
    res.set('Content-Disposition', `attachment; filename="certificat-${data.trainingTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60)}.pdf"`);
    res.send(pdf);
  }
}
