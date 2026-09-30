import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ErrorResponseDto } from '../../../../core/errors/error-response.dto';
import type { CondominiumAccess } from '../../application/ports/authorization.repository';
import type { SessionTokens } from '../../application/dto/session';
import { AcceptInvitationUseCase } from '../../application/use-cases/accept-invitation.use-case';
import { CreateInvitationUseCase } from '../../application/use-cases/create-invitation.use-case';
import { ListInvitationsUseCase } from '../../application/use-cases/list-invitations.use-case';
import type { Invitation } from '../../domain/entities/invitation';
import { PERMISSIONS } from '../../domain/permissions';
import { CONDOMINIUM_HEADER } from '../authenticated-request';
import { CurrentCondominium } from '../current-condominium.decorator';
import type { AuthenticatedUser } from '../authenticated-request';
import { CurrentUser } from '../current-user.decorator';
import { RequirePermissions } from '../require-permissions.decorator';
import {
  AcceptInvitationDto,
  CreateInvitationDto,
  CreatedInvitationResponseDto,
  InvitationResponseDto,
} from '../dto/invitation.dto';
import { CondominiumContextGuard } from '../guards/condominium-context.guard';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { PermissionsGuard } from '../guards/permissions.guard';
import { SessionResponseDto } from '../dto/auth.dto';

// Mesmo limite do login: aceitar convite é rota pública com token adivinhável por tentativa.
const INVITE_RATE_LIMIT = {
  default: {
    limit: Number(process.env.AUTH_RATE_LIMIT_MAX ?? 10),
    ttl: Number(process.env.AUTH_RATE_LIMIT_TTL_MS ?? 60_000),
  },
};

function toResponse(invitation: Invitation): InvitationResponseDto {
  return {
    id: invitation.id,
    personId: invitation.personId,
    channel: invitation.channel,
    destination: invitation.destination,
    status: invitation.status,
    context: invitation.context,
    roleId: invitation.roleId,
    expiresAt: invitation.expiresAt,
    createdAt: invitation.createdAt,
  };
}

@ApiTags('invitations')
@Controller('invitations')
export class InvitationsController {
  constructor(
    private readonly createInvitation: CreateInvitationUseCase,
    private readonly listInvitations: ListInvitationsUseCase,
    private readonly acceptInvitation: AcceptInvitationUseCase,
  ) {}

  @Get()
  @ApiBearerAuth()
  @ApiHeader({ name: CONDOMINIUM_HEADER, required: true, description: 'Condomínio do contexto' })
  @UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.identityInvite)
  @ApiOperation({ summary: 'Convites pendentes do condomínio' })
  @ApiOkResponse({ type: [InvitationResponseDto] })
  async list(
    @CurrentCondominium() condominium: CondominiumAccess,
  ): Promise<InvitationResponseDto[]> {
    const invitations = await this.listInvitations.execute(condominium.condominiumId);
    return invitations.map(toResponse);
  }

  @Post()
  @ApiBearerAuth()
  @ApiHeader({ name: CONDOMINIUM_HEADER, required: true, description: 'Condomínio do contexto' })
  @UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.identityInvite)
  @ApiOperation({ summary: 'Convida alguém para o condomínio' })
  @ApiCreatedResponse({ type: CreatedInvitationResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Body() body: CreateInvitationDto,
  ): Promise<CreatedInvitationResponseDto> {
    const result = await this.createInvitation.execute({
      tenantId: user.tenantId,
      condominiumId: condominium.condominiumId,
      fullName: body.fullName,
      email: body.email,
      phone: body.phone,
      cpf: body.cpf,
      channel: body.channel,
      context: body.context,
      roleId: body.roleId,
      canAssignRoles: condominium.permissions.includes(PERMISSIONS.roleManage),
    });
    return { ...toResponse(result.invitation), token: result.token };
  }

  @Post(':token/accept')
  @Throttle(INVITE_RATE_LIMIT)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Define a senha pelo convite e abre a sessão' })
  @ApiOkResponse({ type: SessionResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  accept(@Param('token') token: string, @Body() body: AcceptInvitationDto): Promise<SessionTokens> {
    return this.acceptInvitation.execute({ token, password: body.password });
  }
}
