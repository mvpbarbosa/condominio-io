import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../../../core/errors/error-response.dto';
import type { CondominiumAccess } from '../../application/ports/authorization.repository';
import type { MemberView } from '../../application/ports/member-directory';
import { SendMemberPasswordResetUseCase } from '../../application/use-cases/send-member-password-reset.use-case';
import {
  ListMembersUseCase,
  ReactivateMemberUseCase,
  ReplaceMemberRolesUseCase,
  SuspendMemberUseCase,
} from '../../application/use-cases/manage-members.use-cases';
import { PERMISSIONS } from '../../domain/permissions';
import { type AuthenticatedUser, CONDOMINIUM_HEADER } from '../authenticated-request';
import { CurrentCondominium } from '../current-condominium.decorator';
import { CurrentUser } from '../current-user.decorator';
import {
  ListMembersQueryDto,
  MemberPasswordResetResponseDto,
  MemberResponseDto,
  PaginatedMembersResponseDto,
  ReplaceMemberRolesDto,
} from '../dto/member.dto';
import { CondominiumContextGuard } from '../guards/condominium-context.guard';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { PermissionsGuard } from '../guards/permissions.guard';
import { RequirePermissions } from '../require-permissions.decorator';

function toResponse(member: MemberView): MemberResponseDto {
  return { ...member, roles: member.roles.map((role) => ({ id: role.id, name: role.name })) };
}

// Gerir membros é atribuir papel, então fica com role.manage, que por padrão é só do síndico.
@ApiTags('members')
@ApiBearerAuth()
@ApiHeader({ name: CONDOMINIUM_HEADER, required: true, description: 'Condomínio do contexto' })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
@RequirePermissions(PERMISSIONS.roleManage)
@Controller('members')
export class MembersController {
  constructor(
    private readonly listMembers: ListMembersUseCase,
    private readonly replaceMemberRoles: ReplaceMemberRolesUseCase,
    private readonly suspendMember: SuspendMemberUseCase,
    private readonly reactivateMember: ReactivateMemberUseCase,
    private readonly sendMemberPasswordReset: SendMemberPasswordResetUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Membros do condomínio com os papéis de cada um' })
  @ApiOkResponse({ type: PaginatedMembersResponseDto })
  async list(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Query() query: ListMembersQueryDto,
  ): Promise<PaginatedMembersResponseDto> {
    const result = await this.listMembers.execute(
      { condominiumId: condominium.condominiumId, status: query.status, roleId: query.roleId },
      { page: query.page, limit: query.limit },
    );
    return { data: result.data.map(toResponse), meta: result.meta };
  }

  @Put(':id/roles')
  @ApiOperation({ summary: 'Substitui os papéis do membro' })
  @ApiOkResponse({ type: MemberResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async replaceRoles(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReplaceMemberRolesDto,
  ): Promise<MemberResponseDto> {
    const member = await this.replaceMemberRoles.execute({
      condominiumId: condominium.condominiumId,
      membershipId: id,
      roleIds: body.roleIds,
    });
    return toResponse(member);
  }

  @Post(':id/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspende o acesso do membro a este condomínio' })
  @ApiOkResponse({ type: MemberResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async suspend(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MemberResponseDto> {
    const member = await this.suspendMember.execute({
      condominiumId: condominium.condominiumId,
      membershipId: id,
    });
    return toResponse(member);
  }

  @Post(':id/password-reset')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Manda ao membro o link de nova senha, o mesmo de "Esqueci minha senha"',
  })
  @ApiOkResponse({ type: MemberPasswordResetResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async sendPasswordReset(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MemberPasswordResetResponseDto> {
    const delivery = await this.sendMemberPasswordReset.execute({
      tenantId: user.tenantId,
      condominiumId: condominium.condominiumId,
      membershipId: id,
    });
    return { delivery };
  }

  @Post(':id/reactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Devolve o acesso do membro a este condomínio' })
  @ApiOkResponse({ type: MemberResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async reactivate(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MemberResponseDto> {
    const member = await this.reactivateMember.execute({
      condominiumId: condominium.condominiumId,
      membershipId: id,
    });
    return toResponse(member);
  }
}
