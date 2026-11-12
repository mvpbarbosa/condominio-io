import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../../../core/errors/error-response.dto';
import { parseSort, type PageRequest } from '../../../../core/pagination/page';
import type { CondominiumAccess } from '../../../identity/application/ports/authorization.repository';
import { PERMISSIONS } from '../../../identity/domain/permissions';
import type { AuthenticatedUser } from '../../../identity/presentation/authenticated-request';
import { CurrentCondominium } from '../../../identity/presentation/current-condominium.decorator';
import { CurrentUser } from '../../../identity/presentation/current-user.decorator';
import { CondominiumContextGuard } from '../../../identity/presentation/guards/condominium-context.guard';
import { JwtAuthGuard } from '../../../identity/presentation/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../identity/presentation/guards/permissions.guard';
import { PlatformPermissionsGuard } from '../../../identity/presentation/guards/platform-permissions.guard';
import { RequirePermissions } from '../../../identity/presentation/require-permissions.decorator';
import { CreateBlockUseCase } from '../../application/use-cases/create-block.use-case';
import { CreateCondominiumUseCase } from '../../application/use-cases/create-condominium.use-case';
import { CreateUnitUseCase } from '../../application/use-cases/create-unit.use-case';
import { CreateUnitsInBulkUseCase } from '../../application/use-cases/create-units-in-bulk.use-case';
import { DeleteUnitsUseCase } from '../../application/use-cases/delete-units.use-case';
import { GetCondominiumUseCase } from '../../application/use-cases/get-condominium.use-case';
import { ListBlocksUseCase } from '../../application/use-cases/list-blocks.use-case';
import { ListUnitsUseCase } from '../../application/use-cases/list-units.use-case';
import { MoveUnitUseCase } from '../../application/use-cases/move-unit.use-case';
import type { Block } from '../../domain/entities/block';
import type { Condominium } from '../../domain/entities/condominium';
import type { Unit } from '../../domain/entities/unit';
import { UnitInUseError } from '../../domain/errors';
import {
  BlockResponseDto,
  BulkUnitsResponseDto,
  CondominiumResponseDto,
  CreateBlockDto,
  CreateCondominiumDto,
  CreatedBlockResponseDto,
  CreateUnitDto,
  CreateUnitsInBulkDto,
  DeleteUnitsDto,
  DeleteUnitsResponseDto,
  ListUnitsQueryDto,
  MoveUnitDto,
  PaginatedUnitsResponseDto,
  UnitResponseDto,
} from '../dto/condominium.dto';

const UNIT_SORT_FIELDS = ['identifier', 'createdAt'] as const;

function toCondominiumResponse(condominium: Condominium): CondominiumResponseDto {
  return {
    id: condominium.id,
    tenantId: condominium.tenantId,
    name: condominium.name,
    legalName: condominium.legalName,
    document: condominium.document.formatted,
    address: condominium.address.toJSON(),
    status: condominium.status,
    timezone: condominium.timezone.name,
    phone: condominium.phone?.value,
    email: condominium.email?.value,
  };
}

function toUnitResponse(unit: Unit): UnitResponseDto {
  return {
    id: unit.id,
    identifier: unit.identifier,
    blockId: unit.blockId,
    type: unit.type,
    status: unit.status,
  };
}

function toBlockResponse(block: Block): BlockResponseDto {
  return { id: block.id, name: block.name };
}

@ApiTags('condominiums')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ErrorResponseDto })
@Controller('condominiums')
export class CondominiumsController {
  constructor(
    private readonly createCondominium: CreateCondominiumUseCase,
    private readonly getCondominium: GetCondominiumUseCase,
    private readonly createBlock: CreateBlockUseCase,
    private readonly listBlocks: ListBlocksUseCase,
    private readonly createUnit: CreateUnitUseCase,
    private readonly createUnitsInBulk: CreateUnitsInBulkUseCase,
    private readonly moveUnit: MoveUnitUseCase,
    private readonly deleteUnitsUseCase: DeleteUnitsUseCase,
    private readonly listUnits: ListUnitsUseCase,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, PlatformPermissionsGuard)
  @RequirePermissions(PERMISSIONS.platformTenantManage)
  @ApiOperation({ summary: 'Cria um condomínio com os papéis padrão' })
  @ApiCreatedResponse({ type: CondominiumResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async create(@Body() body: CreateCondominiumDto): Promise<CondominiumResponseDto> {
    const condominium = await this.createCondominium.execute({
      tenantId: body.tenantId,
      name: body.name,
      legalName: body.legalName,
      document: body.document,
      address: body.address,
      phone: body.phone,
      email: body.email,
      timezone: body.timezone,
    });
    return toCondominiumResponse(condominium);
  }

  @Get(':condominiumId')
  @UseGuards(JwtAuthGuard, CondominiumContextGuard)
  @ApiOperation({ summary: 'Dados do condomínio do contexto' })
  @ApiOkResponse({ type: CondominiumResponseDto })
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('condominiumId', ParseUUIDPipe) condominiumId: string,
  ): Promise<CondominiumResponseDto> {
    const condominium = await this.getCondominium.execute(condominiumId, user.tenantId);
    return toCondominiumResponse(condominium);
  }

  @Post(':condominiumId/blocks')
  @UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.condominiumManage)
  @ApiOperation({
    summary: 'Cria bloco no condomínio; o primeiro recebe as unidades que estavam sem bloco',
  })
  @ApiCreatedResponse({ type: CreatedBlockResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async addBlock(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Body() body: CreateBlockDto,
  ): Promise<CreatedBlockResponseDto> {
    const { block, adoptedUnits } = await this.createBlock.execute({
      condominiumId: condominium.condominiumId,
      name: body.name,
    });
    return { ...toBlockResponse(block), adoptedUnits };
  }

  @Get(':condominiumId/blocks')
  @UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.unitRead)
  @ApiOperation({ summary: 'Blocos do condomínio' })
  @ApiOkResponse({ type: [BlockResponseDto] })
  async blocks(@CurrentCondominium() condominium: CondominiumAccess): Promise<BlockResponseDto[]> {
    const blocks = await this.listBlocks.execute(condominium.condominiumId);
    return blocks.map(toBlockResponse);
  }

  @Post(':condominiumId/units')
  @UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.condominiumManage)
  @ApiOperation({ summary: 'Cria unidade no condomínio' })
  @ApiCreatedResponse({ type: UnitResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async addUnit(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Body() body: CreateUnitDto,
  ): Promise<UnitResponseDto> {
    const unit = await this.createUnit.execute({
      condominiumId: condominium.condominiumId,
      identifier: body.identifier,
      blockId: body.blockId,
      type: body.type,
    });
    return toUnitResponse(unit);
  }

  @Post(':condominiumId/units/bulk')
  @UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.condominiumManage)
  @ApiOperation({ summary: 'Cria várias unidades de uma vez, em um ou mais blocos' })
  @ApiCreatedResponse({ type: BulkUnitsResponseDto })
  async addUnits(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Body() body: CreateUnitsInBulkDto,
  ): Promise<BulkUnitsResponseDto> {
    const result = await this.createUnitsInBulk.execute({
      condominiumId: condominium.condominiumId,
      blockIds: body.blockIds ?? [],
      identifiers: body.identifiers,
      type: body.type,
    });
    return { created: result.created.map(toUnitResponse), skipped: result.skipped };
  }

  @Post(':condominiumId/units/delete')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.condominiumManage)
  @ApiOperation({
    summary: 'Apaga unidades sem histórico; as que têm uso ficam, com o motivo',
  })
  @ApiOkResponse({ type: DeleteUnitsResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async deleteUnits(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Body() body: DeleteUnitsDto,
  ): Promise<DeleteUnitsResponseDto> {
    const result = await this.deleteUnitsUseCase.execute({
      condominiumId: condominium.condominiumId,
      unitIds: body.unitIds,
    });
    return { deleted: result.deleted.map((unit) => unit.id), kept: result.kept };
  }

  @Delete(':condominiumId/units/:unitId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.condominiumManage)
  @ApiOperation({ summary: 'Apaga a unidade criada por engano' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async deleteUnit(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('unitId', ParseUUIDPipe) unitId: string,
  ): Promise<void> {
    const result = await this.deleteUnitsUseCase.execute({
      condominiumId: condominium.condominiumId,
      unitIds: [unitId],
    });
    if (result.kept.length > 0) throw new UnitInUseError();
  }

  @Patch(':condominiumId/units/:unitId')
  @UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.condominiumManage)
  @ApiOperation({ summary: 'Muda a unidade de bloco' })
  @ApiOkResponse({ type: UnitResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async changeUnitBlock(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('unitId', ParseUUIDPipe) unitId: string,
    @Body() body: MoveUnitDto,
  ): Promise<UnitResponseDto> {
    const unit = await this.moveUnit.execute({
      condominiumId: condominium.condominiumId,
      unitId,
      blockId: body.blockId,
    });
    return toUnitResponse(unit);
  }

  @Get(':condominiumId/units')
  @UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.unitRead)
  @ApiOperation({ summary: 'Unidades do condomínio, paginadas' })
  @ApiOkResponse({ type: PaginatedUnitsResponseDto })
  async units(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Query() query: ListUnitsQueryDto,
  ): Promise<PaginatedUnitsResponseDto> {
    const page: PageRequest = {
      page: query.page,
      limit: query.limit,
      sort: parseSort(query.sort, UNIT_SORT_FIELDS),
    };
    const result = await this.listUnits.execute(
      { condominiumId: condominium.condominiumId, blockId: query.blockId },
      page,
    );
    return { data: result.data.map(toUnitResponse), meta: result.meta };
  }
}
