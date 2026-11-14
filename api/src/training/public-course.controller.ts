import { Body, Controller, Get, Header, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { EmployeePortalService } from '../employees/employee-portal.service';
import { CertificatePdfService } from './certificate-pdf.service';
import { sendCourseFile } from './course-file-response';
import { CourseFileService } from './course-file.service';
import { CourseAcknowledgeDto, CourseAnswerDto, CourseProgressDto } from './course-learning.dto';
import { CourseLearningService } from './course-learning.service';

/**
 * Public, unauthenticated API of the course player. The secret link token is the only identifier — nothing here accepts or returns
 * an e-mail, a name or an internal id, and the course is delivered WITHOUT any correct answer (revealed one question at a time,
 * after the answer is recorded).
 */
@Controller('api/v1/public/course')
export class PublicCourseController {
  constructor(
    private readonly learning: CourseLearningService,
    private readonly portal: EmployeePortalService,
    private readonly certificatePdf: CertificatePdfService,
    private readonly courseFiles: CourseFileService,
  ) {}

  @Get(':token')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  get(@Param('token') token: string) {
    return this.learning.getCourse(token);
  }

  @Post(':token/start')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  start(@Param('token') token: string) {
    return this.learning.start(token);
  }

  @Post(':token/answer')
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  answer(@Param('token') token: string, @Body() body: CourseAnswerDto) {
    return this.learning.answer(token, body.questionId, body.optionIds);
  }

  @Post(':token/progress')
  @HttpCode(200)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async progress(@Param('token') token: string, @Body() body: CourseProgressDto) {
    await this.learning.noteProgress(token, body.itemId);
    return { ok: true };
  }

  @Post(':token/acknowledge')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  acknowledge(@Param('token') token: string, @Body() body: CourseAcknowledgeDto) {
    return this.learning.acknowledge(token, body.itemId);
  }

  /** A document or video of this person's course, through their own link (Range supported, so a video can be sought). */
  @Get(':token/files/:assetId')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async file(@Param('token') token: string, @Param('assetId') assetId: string, @Query('download') download: string | undefined, @Res() res: Response) {
    sendCourseFile(res, await this.learning.fileFor(token, assetId), download === '1');
  }

  @Post(':token/complete')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  complete(@Param('token') token: string) {
    return this.learning.complete(token);
  }

  /** Only once the course is actually finished (certificateData itself enforces that, 409 otherwise) — the same
   * token that plays the course is the only thing needed to fetch its certificate, no separate secret to keep. */
  @Get(':token/certificate.pdf')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async certificate(@Param('token') token: string, @Res() res: Response) {
    const data = await this.learning.certificateData(token);
    const pdf = await this.certificatePdf.generate(data);
    res.set('Content-Type', 'application/pdf');
    res.set('Content-Disposition', `attachment; filename="certificat-${data.trainingTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60)}.pdf"`);
    res.send(pdf);
  }

  /** "Mon espace" button on the course page: a short-lived link for the SAME employee this course token belongs to, just a hop to the
   * aggregating home. */
  @Post(':token/portal-link')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async portalLink(@Param('token') token: string) {
    const { organizationId, employeeId } = await this.learning.resolveEmployee(token);
    return this.portal.linkFrom(organizationId, employeeId, 'COURSE');
  }
}

/** The short-lived file addresses given to course editors (see CourseFileService.grant): no session needed, the signed address is the proof. */
@Controller('api/v1/public/course-files')
export class CourseFilesGrantController {
  constructor(private readonly courseFiles: CourseFileService) {}

  @Get(':grant')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async open(@Param('grant') grant: string, @Query('download') download: string | undefined, @Res() res: Response) {
    sendCourseFile(res, await this.courseFiles.openByGrant(grant), download === '1');
  }
}
