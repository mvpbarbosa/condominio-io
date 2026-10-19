import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ErrorResponseDto } from '../../../../core/errors/error-response.dto';
import type { MeView, MembershipView } from '../../application/dto/me.view';
import { ChangePasswordUseCase } from '../../application/use-cases/change-password.use-case';
import { GetMeUseCase } from '../../application/use-cases/get-me.use-case';
import { AUTH_RATE_LIMIT } from '../auth-rate-limit';
import type { AuthenticatedUser } from '../authenticated-request';
import { CurrentUser } from '../current-user.decorator';
import { ChangePasswordDto, MembershipResponseDto, MeResponseDto } from '../dto/auth.dto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';

@ApiTags('me')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('me')
export class MeController {
  constructor(
    private readonly getMe: GetMeUseCase,
    private readonly changePassword: ChangePasswordUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Dados do usuário autenticado' })
  @ApiOkResponse({ type: MeResponseDto })
  me(@CurrentUser() user: AuthenticatedUser): Promise<MeView> {
    return this.getMe.execute({ userId: user.userId, tenantId: user.tenantId });
  }

  @Get('memberships')
  @ApiOperation({ summary: 'Condomínios em que o usuário tem vínculo ativo' })
  @ApiOkResponse({ type: [MembershipResponseDto] })
  memberships(@CurrentUser() user: AuthenticatedUser): Promise<MembershipView[]> {
    return this.getMe.listMemberships(user.userId);
  }

  // Confere a senha atual, então tem o mesmo limite do login contra tentativa e erro.
  @Post('password')
  @Throttle(AUTH_RATE_LIMIT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Troca a própria senha e encerra todas as sessões do usuário' })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto })
  async password(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: ChangePasswordDto,
  ): Promise<void> {
    await this.changePassword.execute({
      userId: user.userId,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
    });
  }
}
