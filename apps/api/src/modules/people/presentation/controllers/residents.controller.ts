import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../../../core/errors/error-response.dto';
import { parseSort } from '../../../../core/pagination/page';
import type { CondominiumAccess } from '../../../identity/application/ports/authorization.repository';
import { PERMISSIONS } from '../../../identity/domain/permissions';
import {
  CONDOMINIUM_HEADER,
  type AuthenticatedUser,
} from '../../../identity/presentation/authenticated-request';
import { CurrentCondominium } from '../../../identity/presentation/current-condominium.decorator';
import { CurrentUser } from '../../../identity/presentation/current-user.decorator';
import { CondominiumContextGuard } from '../../../identity/presentation/guards/condominium-context.guard';
import { JwtAuthGuard } from '../../../identity/presentation/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../identity/presentation/guards/permissions.guard';
import { RequirePermissions } from '../../../identity/presentation/require-permissions.decorator';
import type { ResidentRow } from '../../application/ports/resident-query';
import { CreateResidentUseCase } from '../../application/use-cases/create-resident.use-case';
import { FindResidentByCpfUseCase } from '../../application/use-cases/find-resident-by-cpf.use-case';
import { LinkPersonToUnitUseCase } from '../../application/use-cases/link-person-to-unit.use-case';
import { ListResidentsUseCase } from '../../application/use-cases/list-residents.use-case';
import { UnlinkPersonFromUnitUseCase } from '../../application/use-cases/unlink-person-from-unit.use-case';
import type { PersonUnit } from '../../domain/entities/person-unit';
import { fromDateOnly, toDateOnly } from '../date-only';
import {
  CreateResidentDto,
  LinkUnitDto,
  ListResidentsQueryDto,
  LookupResidentDto,
  PaginatedResidentsResponseDto,
  ResidentMatchResponseDto,
  PersonUnitResponseDto,
  ResidentResponseDto,
  UnlinkUnitDto,
} from '../dto/people.dto';

const RESIDENT_SORT_FIELDS = ['fullName', 'startDate'] as const;

function toLinkResponse(link: PersonUnit): PersonUnitResponseDto {
  return {
    id: link.id,
    personId: link.personId,
    unitId: link.unitId,
    relationType: link.relationType,
    startDate: toDateOnly(link.startDate),
    endDate: link.endDate ? toDateOnly(link.endDate) : undefined,
  };
}

function toResidentResponse(row: ResidentRow): ResidentResponseDto {
  return {
    ...row,
    startDate: toDateOnly(row.startDate),
    endDate: row.endDate ? toDateOnly(row.endDate) : undefined,
  };
}

@ApiTags('residents')
@ApiBearerAuth()
@ApiHeader({ name: CONDOMINIUM_HEADER, required: true, description: 'Condomínio do contexto' })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
@Controller('residents')
export class ResidentsController {
  constructor(
    private readonly createResident: CreateResidentUseCase,
    private readonly listResidents: ListResidentsUseCase,
    private readonly linkPersonToUnit: LinkPersonToUnitUseCase,
    private readonly unlinkPersonFromUnit: UnlinkPersonFromUnitUseCase,
    private readonly findResidentByCpf: FindResidentByCpfUseCase,
  ) {}

  @Post()
  @RequirePermissions(PERMISSIONS.residentCreate)
  @ApiOperation({ summary: 'Cadastra morador e o vincula a uma unidade' })
  @ApiCreatedResponse({ type: PersonUnitResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Body() body: CreateResidentDto,
  ): Promise<PersonUnitResponseDto> {
    const result = await this.createResident.execute({
      tenantId: user.tenantId,
      condominiumId: condominium.condominiumId,
      timeZone: condominium.timezone,
      fullName: body.fullName,
      unitId: body.unitId,
      relationType: body.relationType,
      phone: body.phone,
      cpf: body.cpf,
      startDate: fromDateOnly(body.startDate),
    });
    return toLinkResponse(result.link);
  }

  // POST para o CPF ir no corpo, e não na URL, que fica em log de proxy e de navegador.
  @Post('lookup')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.residentCreate)
  @ApiOperation({ summary: 'Procura pelo CPF quem tem vínculo aberto neste condomínio' })
  @ApiOkResponse({ type: ResidentMatchResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  lookup(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Body() body: LookupResidentDto,
  ): Promise<ResidentMatchResponseDto> {
    return this.findResidentByCpf.execute({
      tenantId: user.tenantId,
      condominiumId: condominium.condominiumId,
      cpf: body.cpf,
    });
  }

  @Get()
  @RequirePermissions(PERMISSIONS.residentRead)
  @ApiOperation({ summary: 'Moradores do condomínio (morador comum vê só as próprias unidades)' })
  @ApiOkResponse({ type: PaginatedResidentsResponseDto })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Query() query: ListResidentsQueryDto,
  ): Promise<PaginatedResidentsResponseDto> {
    const result = await this.listResidents.execute(
      {
        condominiumId: condominium.condominiumId,
        userId: user.userId,
        canSeeAllUnits: condominium.permissions.includes(PERMISSIONS.residentCreate),
        unitId: query.unitId,
        includeEnded: query.includeEnded,
      },
      {
        page: query.page,
        limit: query.limit,
        sort: parseSort(query.sort, RESIDENT_SORT_FIELDS),
      },
    );
    return { data: result.data.map(toResidentResponse), meta: result.meta };
  }

  @Post(':personId/link-unit')
  @RequirePermissions(PERMISSIONS.residentUpdate)
  @ApiOperation({ summary: 'Vincula a pessoa a mais uma unidade' })
  @ApiCreatedResponse({ type: PersonUnitResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async link(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('personId', ParseUUIDPipe) personId: string,
    @Body() body: LinkUnitDto,
  ): Promise<PersonUnitResponseDto> {
    const link = await this.linkPersonToUnit.execute({
      tenantId: user.tenantId,
      condominiumId: condominium.condominiumId,
      timeZone: condominium.timezone,
      personId,
      unitId: body.unitId,
      relationType: body.relationType,
      startDate: fromDateOnly(body.startDate),
    });
    return toLinkResponse(link);
  }

  @Post(':personId/unlink-unit')
  @RequirePermissions(PERMISSIONS.residentUpdate)
  @ApiOperation({ summary: 'Encerra o vínculo da pessoa com a unidade, preservando o histórico' })
  @ApiCreatedResponse({ type: PersonUnitResponseDto })
  async unlink(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('personId', ParseUUIDPipe) personId: string,
    @Body() body: UnlinkUnitDto,
  ): Promise<PersonUnitResponseDto> {
    const link = await this.unlinkPersonFromUnit.execute({
      condominiumId: condominium.condominiumId,
      timeZone: condominium.timezone,
      personId,
      unitId: body.unitId,
      endDate: fromDateOnly(body.endDate),
    });
    return toLinkResponse(link);
  }
}
