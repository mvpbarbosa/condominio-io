import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../../../core/errors/error-response.dto';
import type { CondominiumAccess } from '../../application/ports/authorization.repository';
import { CreateRoleUseCase } from '../../application/use-cases/create-role.use-case';
import { ListRolesUseCase } from '../../application/use-cases/list-roles.use-case';
import { UpdateRolePermissionsUseCase } from '../../application/use-cases/update-role-permissions.use-case';
import { CONDOMINIUM_HEADER } from '../authenticated-request';
import { CurrentCondominium } from '../current-condominium.decorator';
import { CreateRoleDto, RolePermissionsDto, RoleResponseDto } from '../dto/role.dto';
import { CondominiumContextGuard } from '../guards/condominium-context.guard';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { PermissionsGuard } from '../guards/permissions.guard';
import { PERMISSIONS } from '../../domain/permissions';
import { RequirePermissions } from '../require-permissions.decorator';
import type { Role } from '../../domain/entities/role';

function toResponse(role: Role): RoleResponseDto {
  return {
    id: role.id,
    name: role.name,
    isSystemDefault: role.isSystemDefault,
    permissionKeys: role.permissionKeys,
  };
}

@ApiTags('roles')
@ApiBearerAuth()
@ApiHeader({ name: CONDOMINIUM_HEADER, required: true, description: 'Condomínio do contexto' })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
@RequirePermissions(PERMISSIONS.roleManage)
@Controller('roles')
export class RolesController {
  constructor(
    private readonly createRole: CreateRoleUseCase,
    private readonly updateRolePermissions: UpdateRolePermissionsUseCase,
    private readonly listRoles: ListRolesUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Papéis do condomínio' })
  @ApiOkResponse({ type: [RoleResponseDto] })
  async list(@CurrentCondominium() condominium: CondominiumAccess): Promise<RoleResponseDto[]> {
    const roles = await this.listRoles.execute(condominium.condominiumId);
    return roles.map(toResponse);
  }

  @Post()
  @ApiOperation({ summary: 'Cria papel no condomínio' })
  @ApiCreatedResponse({ type: RoleResponseDto })
  async create(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Body() body: CreateRoleDto,
  ): Promise<RoleResponseDto> {
    const role = await this.createRole.execute({
      condominiumId: condominium.condominiumId,
      name: body.name,
      permissionKeys: body.permissionKeys,
    });
    return toResponse(role);
  }

  @Patch(':id/permissions')
  @ApiOperation({ summary: 'Substitui as permissões do papel' })
  @ApiOkResponse({ type: RoleResponseDto })
  async replacePermissions(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RolePermissionsDto,
  ): Promise<RoleResponseDto> {
    const role = await this.updateRolePermissions.execute({
      roleId: id,
      condominiumId: condominium.condominiumId,
      permissionKeys: body.permissionKeys,
    });
    return toResponse(role);
  }
}
