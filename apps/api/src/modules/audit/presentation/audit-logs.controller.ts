import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ErrorResponseDto } from '../../../core/errors/error-response.dto';
import { PageMetaDto, PageQueryDto } from '../../../core/pagination/page.dto';
import type { CondominiumAccess } from '../../identity/application/ports/authorization.repository';
import { PERMISSIONS } from '../../identity/domain/permissions';
import { CONDOMINIUM_HEADER } from '../../identity/presentation/authenticated-request';
import { CurrentCondominium } from '../../identity/presentation/current-condominium.decorator';
import { CondominiumContextGuard } from '../../identity/presentation/guards/condominium-context.guard';
import { JwtAuthGuard } from '../../identity/presentation/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../identity/presentation/guards/permissions.guard';
import { RequirePermissions } from '../../identity/presentation/require-permissions.decorator';
import { ListAuditLogsUseCase } from '../application/audit';

export class ListAuditLogsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ example: 'reservation' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  resource?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  resourceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  actorUserId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class AuditLogResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'reservation.approved' })
  action!: string;

  @ApiProperty({ example: 'reservation' })
  resource!: string;

  @ApiProperty()
  resourceId!: string;

  @ApiPropertyOptional({ description: 'Ausente quando a ação veio de um job' })
  actorUserId?: string;

  @ApiPropertyOptional({ example: 'Maria da Silva', description: 'Nome de quem fez a ação' })
  actorName?: string;

  @ApiPropertyOptional()
  before?: Record<string, unknown>;

  @ApiPropertyOptional()
  after?: Record<string, unknown>;

  @ApiProperty({ description: 'Mesmo x-request-id do log da requisição, ou job:<nome>:<id>' })
  requestId!: string;

  @ApiProperty()
  createdAt!: Date;
}

export class PaginatedAuditLogsResponseDto {
  @ApiProperty({ type: () => [AuditLogResponseDto] })
  data!: AuditLogResponseDto[];

  @ApiProperty({ type: () => PageMetaDto })
  meta!: PageMetaDto;
}

@ApiTags('audit')
@ApiBearerAuth()
@ApiHeader({ name: CONDOMINIUM_HEADER, required: true, description: 'Condomínio do contexto' })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
@RequirePermissions(PERMISSIONS.auditRead)
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly listAuditLogs: ListAuditLogsUseCase) {}

  @Get()
  @ApiOperation({ summary: 'Trilha de auditoria do condomínio, mais recente primeiro' })
  @ApiOkResponse({ type: PaginatedAuditLogsResponseDto })
  async list(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Query() query: ListAuditLogsQueryDto,
  ): Promise<PaginatedAuditLogsResponseDto> {
    const result = await this.listAuditLogs.execute(
      {
        condominiumId: condominium.condominiumId,
        resource: query.resource,
        resourceId: query.resourceId,
        actorUserId: query.actorUserId,
        from: query.from ? new Date(query.from) : undefined,
        to: query.to ? new Date(query.to) : undefined,
      },
      { page: query.page, limit: query.limit },
    );
    return {
      data: result.data.map((record) => ({
        id: record.id,
        action: record.action,
        resource: record.resource,
        resourceId: record.resourceId,
        actorUserId: record.actorUserId,
        actorName: record.actorName,
        before: record.before,
        after: record.after,
        requestId: record.requestId,
        createdAt: record.createdAt,
      })),
      meta: result.meta,
    };
  }
}
