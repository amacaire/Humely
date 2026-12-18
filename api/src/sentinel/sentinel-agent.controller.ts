import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { type AgentContext, type AgentRequest, SentinelAgentGuard, SentinelAgentService } from './sentinel-agent.service';

class EnrollBody {
  @IsString() @MaxLength(100) @Matches(/^hse_[A-Za-z0-9_-]+$/) enrollmentToken!: string;
  @IsString() @MaxLength(40) agentVersion!: string;
  /** Protocol 2: the agent's Ed25519 public key, base64 SPKI. Required (checked by the service, which says why when it is missing). */
  @IsOptional() @IsString() @MaxLength(200) publicKey?: string;
  /** Agent 1.2.0: the host name, and the SHA-256 of the Windows MachineGuid (never the GUID). Both optional. */
  @IsOptional() @IsString() @MaxLength(255) @Matches(/^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$/) hostname?: string;
  @IsOptional() @IsString() @Matches(/^[0-9a-f]{64}$/) machineId?: string;
}
class RotateKeyBody {
  @IsString() @MaxLength(200) publicKey!: string;
}
class DeregisterBody {
  @IsIn(['UNINSTALLED']) reason!: 'UNINSTALLED';
}
class HeartbeatBody {
  @IsOptional() @IsString() @MaxLength(40) agentVersion?: string;
  @IsOptional() @IsString() @MaxLength(60) lastError?: string | null;
}
class FailBody {
  @IsString() @MaxLength(60) errorCode!: string;
}

const agentOf = (req: AgentRequest) => req.agent as AgentContext;

/**
 * The only door an agent has: outgoing HTTPS from the client's network to here. Every route is a report from the agent and every response an acknowledgement; there is no route, field or
 * response through which Humely could ask an agent to run anything. Chunk bodies are validated by engine/ad-protocol.ts rather than DTOs, on purpose: same strictness, fixed in the pure, tested module.
 */
@Controller('api/v1/sentinel/agent')
export class SentinelAgentController {
  constructor(private readonly agents: SentinelAgentService) {}

  @Post('enroll') @HttpCode(200) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  enroll(@Body() body: EnrollBody) {
    return this.agents.enroll(body.enrollmentToken, body.agentVersion, body.publicKey, { hostname: body.hostname, machineId: body.machineId });
  }

  @Post('rotate-key') @HttpCode(200) @UseGuards(SentinelAgentGuard) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  rotateKey(@Req() req: AgentRequest, @Body() body: RotateKeyBody) {
    return this.agents.rotateKey(agentOf(req), body.publicKey);
  }

  @Post('deregister') @HttpCode(200) @UseGuards(SentinelAgentGuard) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  deregister(@Req() req: AgentRequest, @Body() _body: DeregisterBody) {
    return this.agents.deregister(agentOf(req));
  }

  @Post('heartbeat') @HttpCode(200) @UseGuards(SentinelAgentGuard) @Throttle({ default: { limit: 30, ttl: 60_000 } })
  heartbeat(@Req() req: AgentRequest, @Body() body: HeartbeatBody) {
    return this.agents.heartbeat(agentOf(req), body);
  }

  @Post('runs') @UseGuards(SentinelAgentGuard) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  startRun(@Req() req: AgentRequest) {
    return this.agents.startRun(agentOf(req));
  }

  @Post('runs/:id/chunks') @HttpCode(200) @UseGuards(SentinelAgentGuard) @Throttle({ default: { limit: 600, ttl: 60_000 } })
  chunk(@Req() req: AgentRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.agents.addChunk(agentOf(req), id, (req as unknown as { body: unknown }).body);
  }

  @Post('runs/:id/complete') @HttpCode(200) @UseGuards(SentinelAgentGuard) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  complete(@Req() req: AgentRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.agents.completeRun(agentOf(req), id, (req as unknown as { body: unknown }).body);
  }

  @Post('runs/:id/fail') @HttpCode(200) @UseGuards(SentinelAgentGuard) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  fail(@Req() req: AgentRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: FailBody) {
    return this.agents.failRun(agentOf(req), id, body.errorCode);
  }
}
