import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ErrorResponseDto } from '../../../../core/errors/error-response.dto';
import type { SessionTokens } from '../../application/dto/session';
import { LoginUseCase } from '../../application/use-cases/login.use-case';
import { LogoutUseCase } from '../../application/use-cases/logout.use-case';
import { RefreshSessionUseCase } from '../../application/use-cases/refresh-session.use-case';
import { LoginDto, RefreshSessionDto, SessionResponseDto } from '../dto/auth.dto';

// Limite mais apertado que o global: são as rotas alvo de força bruta (docs/06). Metadata de
// decorator é estática, por isso este é o único ponto que lê process.env direto; os valores
// também passam pela validação de ambiente para ficarem documentados.
const AUTH_RATE_LIMIT = {
  default: {
    limit: Number(process.env.AUTH_RATE_LIMIT_MAX ?? 10),
    ttl: Number(process.env.AUTH_RATE_LIMIT_TTL_MS ?? 60_000),
  },
};

@ApiTags('auth')
@Throttle(AUTH_RATE_LIMIT)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly login: LoginUseCase,
    private readonly refreshSession: RefreshSessionUseCase,
    private readonly logout: LogoutUseCase,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Autentica por email e senha' })
  @ApiOkResponse({ type: SessionResponseDto })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  execute(@Body() body: LoginDto): Promise<SessionTokens> {
    return this.login.execute({ email: body.email, password: body.password });
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotaciona a sessão a partir do refresh token' })
  @ApiOkResponse({ type: SessionResponseDto })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  refresh(@Body() body: RefreshSessionDto): Promise<SessionTokens> {
    return this.refreshSession.execute({ refreshToken: body.refreshToken });
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoga a sessão do refresh token informado' })
  async revoke(@Body() body: RefreshSessionDto): Promise<void> {
    await this.logout.execute({ refreshToken: body.refreshToken });
  }
}
