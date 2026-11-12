import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ErrorResponseDto } from '../../../../core/errors/error-response.dto';
import type { SessionTokens } from '../../application/dto/session';
import { LoginUseCase } from '../../application/use-cases/login.use-case';
import { LogoutUseCase } from '../../application/use-cases/logout.use-case';
import { RefreshSessionUseCase } from '../../application/use-cases/refresh-session.use-case';
import { RequestPasswordResetUseCase } from '../../application/use-cases/request-password-reset.use-case';
import { ResetPasswordUseCase } from '../../application/use-cases/reset-password.use-case';
import { AUTH_RATE_LIMIT } from '../auth-rate-limit';
import {
  LoginDto,
  PasswordResetAvailabilityDto,
  RefreshSessionDto,
  RequestPasswordResetDto,
  ResetPasswordDto,
  SessionResponseDto,
} from '../dto/auth.dto';

// Limite mais apertado que o global: são as rotas alvo de força bruta (docs/06).
@ApiTags('auth')
@Throttle(AUTH_RATE_LIMIT)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly login: LoginUseCase,
    private readonly refreshSession: RefreshSessionUseCase,
    private readonly logout: LogoutUseCase,
    private readonly requestPasswordReset: RequestPasswordResetUseCase,
    private readonly resetPassword: ResetPasswordUseCase,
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

  // 202 sempre, com ou sem conta para o email: a resposta não revela quem tem acesso (ADR-0028).
  @Post('password-reset')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Envia por email o link para criar uma senha nova' })
  @ApiAcceptedResponse({ description: 'Pedido recebido; o email só sai se houver conta ativa' })
  async requestReset(@Body() body: RequestPasswordResetDto): Promise<void> {
    await this.requestPasswordReset.execute({ email: body.email });
  }

  // Diz se o ambiente envia email, para a tela não prometer um link que não vai chegar.
  @Get('password-reset')
  @ApiOperation({ summary: 'Diz se a recuperação de senha por email está disponível' })
  @ApiOkResponse({ type: PasswordResetAvailabilityDto })
  availability(): PasswordResetAvailabilityDto {
    return { available: this.requestPasswordReset.available };
  }

  @Post('password-reset/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Define a senha nova pelo link do email e abre uma sessão' })
  @ApiOkResponse({ type: SessionResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  confirmReset(@Body() body: ResetPasswordDto): Promise<SessionTokens> {
    return this.resetPassword.execute({ token: body.token, password: body.password });
  }
}
