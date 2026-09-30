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
  ApiHeader,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../../core/errors/error-response.dto';
import type { CondominiumAccess } from '../../identity/application/ports/authorization.repository';
import { PERMISSIONS } from '../../identity/domain/permissions';
import type { AuthenticatedUser } from '../../identity/presentation/authenticated-request';
import { CONDOMINIUM_HEADER } from '../../identity/presentation/authenticated-request';
import { CurrentCondominium } from '../../identity/presentation/current-condominium.decorator';
import { CurrentUser } from '../../identity/presentation/current-user.decorator';
import { CondominiumContextGuard } from '../../identity/presentation/guards/condominium-context.guard';
import { JwtAuthGuard } from '../../identity/presentation/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../identity/presentation/guards/permissions.guard';
import { RequirePermissions } from '../../identity/presentation/require-permissions.decorator';
import {
  AssignParkingSpaceUseCase,
  CreateParkingSpaceUseCase,
  ListParkingSpacesUseCase,
  ListUnitVehiclesUseCase,
  RegisterVehicleUseCase,
  RemoveVehicleUseCase,
  type UnitVehiclesCommand,
} from '../application/parking.use-cases';
import type { ParkingSpace, Vehicle } from '../domain/entities';
import {
  AssignParkingSpaceDto,
  CreateParkingSpaceDto,
  ListParkingSpacesQueryDto,
  PaginatedParkingSpacesResponseDto,
  ParkingSpaceResponseDto,
  RegisterVehicleDto,
  VehicleResponseDto,
} from './parking.dto';

function toSpaceResponse(space: ParkingSpace): ParkingSpaceResponseDto {
  return {
    id: space.id,
    identifier: space.identifier,
    unitId: space.unitId,
    createdAt: space.createdAt,
  };
}

function toVehicleResponse(vehicle: Vehicle): VehicleResponseDto {
  return {
    id: vehicle.id,
    unitId: vehicle.unitId,
    plate: vehicle.plate.value,
    model: vehicle.model,
    color: vehicle.color,
    createdAt: vehicle.createdAt,
  };
}

// Vaga é estrutura do condomínio, como bloco e unidade: cria e liga quem tem condominium.manage.
@ApiTags('parking')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ErrorResponseDto })
@UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
@Controller('condominiums/:condominiumId/parking-spaces')
export class ParkingSpacesController {
  constructor(
    private readonly createSpace: CreateParkingSpaceUseCase,
    private readonly assignSpace: AssignParkingSpaceUseCase,
    private readonly listSpaces: ListParkingSpacesUseCase,
  ) {}

  @Post()
  @RequirePermissions(PERMISSIONS.condominiumManage)
  @ApiOperation({ summary: 'Cria uma vaga, opcionalmente já ligada a uma unidade' })
  @ApiCreatedResponse({ type: ParkingSpaceResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async create(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Body() body: CreateParkingSpaceDto,
  ): Promise<ParkingSpaceResponseDto> {
    const space = await this.createSpace.execute({
      condominiumId: condominium.condominiumId,
      identifier: body.identifier,
      unitId: body.unitId,
    });
    return toSpaceResponse(space);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.unitRead)
  @ApiOperation({ summary: 'Vagas do condomínio, com a unidade de cada uma' })
  @ApiOkResponse({ type: PaginatedParkingSpacesResponseDto })
  list(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Query() query: ListParkingSpacesQueryDto,
  ): Promise<PaginatedParkingSpacesResponseDto> {
    return this.listSpaces.execute(
      { condominiumId: condominium.condominiumId, unitId: query.unitId },
      { page: query.page, limit: query.limit },
    );
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.condominiumManage)
  @ApiOperation({ summary: 'Liga a vaga a uma unidade, ou devolve ao condomínio com null' })
  @ApiOkResponse({ type: ParkingSpaceResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async assign(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AssignParkingSpaceDto,
  ): Promise<ParkingSpaceResponseDto> {
    const space = await this.assignSpace.execute({
      condominiumId: condominium.condominiumId,
      parkingSpaceId: id,
      unitId: body.unitId,
    });
    return toSpaceResponse(space);
  }
}

@ApiTags('parking')
@ApiBearerAuth()
@ApiHeader({ name: CONDOMINIUM_HEADER, required: true, description: 'Condomínio do contexto' })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
@Controller('units/:unitId/vehicles')
export class UnitVehiclesController {
  constructor(
    private readonly registerVehicle: RegisterVehicleUseCase,
    private readonly listVehicles: ListUnitVehiclesUseCase,
    private readonly removeVehicle: RemoveVehicleUseCase,
  ) {}

  private command(
    user: AuthenticatedUser,
    condominium: CondominiumAccess,
    unitId: string,
  ): UnitVehiclesCommand {
    return {
      condominiumId: condominium.condominiumId,
      unitId,
      userId: user.userId,
      canManageVehicles: condominium.permissions.includes(PERMISSIONS.residentUpdate),
    };
  }

  @Post()
  @RequirePermissions(PERMISSIONS.vehicleCreate)
  @ApiOperation({ summary: 'Cadastra veículo na unidade (vínculo aberto ou quem gere moradores)' })
  @ApiCreatedResponse({ type: VehicleResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async register(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('unitId', ParseUUIDPipe) unitId: string,
    @Body() body: RegisterVehicleDto,
  ): Promise<VehicleResponseDto> {
    const vehicle = await this.registerVehicle.execute({
      ...this.command(user, condominium, unitId),
      plate: body.plate,
      model: body.model,
      color: body.color,
    });
    return toVehicleResponse(vehicle);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.vehicleRead)
  @ApiOperation({ summary: 'Veículos da unidade' })
  @ApiOkResponse({ type: [VehicleResponseDto] })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('unitId', ParseUUIDPipe) unitId: string,
  ): Promise<VehicleResponseDto[]> {
    const vehicles = await this.listVehicles.execute(this.command(user, condominium, unitId));
    return vehicles.map(toVehicleResponse);
  }

  @Delete(':vehicleId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.vehicleCreate)
  @ApiOperation({ summary: 'Tira o veículo do cadastro da unidade' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('unitId', ParseUUIDPipe) unitId: string,
    @Param('vehicleId', ParseUUIDPipe) vehicleId: string,
  ): Promise<void> {
    await this.removeVehicle.execute({ ...this.command(user, condominium, unitId), vehicleId });
  }
}
