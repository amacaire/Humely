import { Body, Controller, Get, Post, Req, UnauthorizedException, UseGuards, HttpCode } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { MfaSetupGuard } from './mfa-setup.guard';
import { AuthenticatedUser } from '../tenant/tenant.service';
import {
  ChangePasswordDto,
  LoginDto,
  MfaDisableDto,
  MfaEnableDto,
  MfaRegenerateBackupCodesDto,
  MfaVerifyLoginDto,
  SignupDto,
  SwitchOrganizationDto,
  ForgotPasswordDto,
  ResetPasswordDto,
} from './dto';
import { PasswordResetService } from './password-reset.service';
import { isAdminSession } from './admin-session';

@Controller('api/v1/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly passwordReset: PasswordResetService,
  ) {}

  /** Always the same 200 answer (PasswordResetService.requestReset): never tells whether the address has an account. */
  @Post('forgot-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  forgotPassword(@Body() body: ForgotPasswordDto) {
    return this.passwordReset.requestReset(body.email);
  }

  /** Sets a new password from a one-time link; every open session of the account ends. */
  @Post('reset-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  resetPassword(@Body() body: ResetPasswordDto) {
    return this.passwordReset.resetPassword(body.token, body.password);
  }

  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(@Body() body: LoginDto) {
    return this.authService.login(body.email, body.password);
  }

  /** Sign-in of the platform-administration console: the only session accepted by /api/v1/admin/* (admin-session.ts). */
  @Post('admin/login')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  adminLogin(@Body() body: LoginDto) {
    return this.authService.adminLogin(body.email, body.password);
  }

  @Post('signup')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async signup(@Body() body: SignupDto) {
    return this.authService.signup(body);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  getMe(@Req() req: Request & { user?: any }) {
    const authHeader = req.headers.authorization ?? '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

    if (!token) {
      throw new UnauthorizedException('Token absent');
    }

    return this.authService.getProfileFromToken(token);
  }

  @UseGuards(JwtAuthGuard)
  @Post('change-password')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  changePassword(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: ChangePasswordDto) {
    return this.authService.changePassword(req.user!.sub, body.currentPassword, body.newPassword);
  }

  /** Re-issues a session scoped to another organization the caller belongs to (multi-org/reseller
   * accounts only — single-org accounts only ever have one organization to switch into). The
   * requested organizationId is never trusted directly: AuthService.switchOrganization() verifies
   * a real, ACTIVE membership row before honoring it. */
  @UseGuards(JwtAuthGuard)
  @Post('switch-organization')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  switchOrganization(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: SwitchOrganizationDto) {
    return this.authService.switchOrganization(req.user!.sub, body.organizationId, isAdminSession(req.user));
  }

  /** Second step of a login that returned { mfaRequired, mfaToken }. Deliberately NOT behind
   * JwtAuthGuard — there is no session yet at this point, only the short-lived challenge token
   * carried in the body, verified inside AuthService itself. */
  @Post('mfa/verify')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  verifyMfaLogin(@Body() body: MfaVerifyLoginDto) {
    return this.authService.verifyMfaLogin(body.mfaToken, body.code);
  }

  /** Accepts a full session OR an mfaSetupRequired challenge token — see MfaSetupGuard. */
  @UseGuards(MfaSetupGuard)
  @Post('mfa/setup')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  mfaSetup(@Req() req: Request & { user?: { sub: string } }) {
    return this.authService.mfaSetup(req.user!.sub);
  }

  @UseGuards(MfaSetupGuard)
  @Post('mfa/enable')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  mfaEnable(@Req() req: Request & { user?: { sub: string } }, @Body() body: MfaEnableDto) {
    return this.authService.mfaEnable(req.user!.sub, body.code);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/disable')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  mfaDisable(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: MfaDisableDto) {
    return this.authService.mfaDisable(req.user!.sub, body.password, body.code);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/backup-codes/regenerate')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  mfaRegenerateBackupCodes(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: MfaRegenerateBackupCodesDto) {
    return this.authService.mfaRegenerateBackupCodes(req.user!.sub, body.password);
  }
}
