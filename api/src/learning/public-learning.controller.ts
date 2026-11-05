import { Body, Controller, Get, HttpCode, Param, Post, Query, Res, Header } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { LearningEventDto, QuizAnswerDto } from './dto';
import { LearningService } from './learning.service';

/**
 * Public, unauthenticated API of the post-phishing learning experience. The secret tracking token is the only
 * identifier: nothing here accepts or returns an e-mail, a name or an internal id, and no free text is accepted.
 */
@Controller('api/v1/public/learning')
export class PublicLearningController {
  constructor(private readonly learning: LearningService) {}

  @Get(':token')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  get(@Param('token') token: string, @Query('lang') lang?: string) {
    return this.learning.getMoment(token, lang);
  }

  @Post(':token/events')
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  event(@Param('token') token: string, @Body() body: LearningEventDto) {
    return this.learning.recordClientEvent(token, body);
  }

  @Post(':token/quiz/answer')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  answer(@Param('token') token: string, @Body() body: QuizAnswerDto) {
    return this.learning.answerQuiz(token, body.questionId, body.answers);
  }

  @Post(':token/complete')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  complete(@Param('token') token: string) {
    return this.learning.complete(token);
  }

  /** The "go to your course" button on /s/:token — see LearningService.trainingRedirectUrl for why this is a
   * redirect minted fresh on every click rather than a link embedded in GET :token's own JSON. */
  @Get(':token/training')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async training(@Param('token') token: string, @Res() res: Response) {
    const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
    const destination = await this.learning.trainingRedirectUrl(token, appUrl).catch(() => `${appUrl.replace(/\/$/, '')}/s/${encodeURIComponent(token)}`);
    res.redirect(302, destination);
  }

  /** "Aller à Mon espace" on /s/:token — same shape as League/Course's own portal-link. */
  @Post(':token/portal-link')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  portalLink(@Param('token') token: string) {
    return this.learning.portalLinkFor(token);
  }
}
