import {
  Body,
  Controller,
  Get,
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
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../../../core/errors/error-response.dto';
import { parseSort } from '../../../../core/pagination/page';
import type { DateRange } from '../../../../shared/domain/value-objects/date-range';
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
import { GetAvailabilityUseCase } from '../../application/use-cases/get-availability.use-case';
import {
  BlockSpaceUseCase,
  CreateSpaceUseCase,
  GetSpaceUseCase,
  ListSpacesUseCase,
  ReplaceScheduleUseCase,
  SetScheduleExceptionUseCase,
  UpdateSpaceUseCase,
} from '../../application/use-cases/manage-space.use-cases';
import type { ScheduleException, Space, SpaceBlockEntry } from '../../domain/entities/space';
import {
  AvailabilityQueryDto,
  AvailabilityResponseDto,
  BlockSpaceDto,
  CreateSpaceDto,
  ListSpacesQueryDto,
  PaginatedSpacesResponseDto,
  type PeriodDto,
  ReplaceScheduleDto,
  ScheduleExceptionDto,
  type ScheduleExceptionResponseDto,
  type SpaceBlockResponseDto,
  SpaceResponseDto,
  UpdateSpaceDto,
} from '../dto/space.dto';

const SPACE_SORT_FIELDS = ['name'] as const;

function toPeriod(range: DateRange): PeriodDto {
  return { startAt: range.startAt, endAt: range.endAt };
}

function toExceptionResponse(exception: ScheduleException): ScheduleExceptionResponseDto {
  return {
    date: exception.date,
    isClosed: exception.isClosed,
    startTime: exception.range?.startTime,
    endTime: exception.range?.endTime,
  };
}

function toBlockResponse(block: SpaceBlockEntry): SpaceBlockResponseDto {
  return {
    id: block.id,
    startAt: block.range.startAt,
    endAt: block.range.endAt,
    reason: block.reason,
  };
}

function toResponse(space: Space): SpaceResponseDto {
  return {
    id: space.id,
    name: space.name,
    type: space.type,
    status: space.status,
    ...space.rules,
    schedule: space.schedule.map((entry) => ({
      weekday: entry.weekday,
      startTime: entry.range.startTime,
      endTime: entry.range.endTime,
    })),
    exceptions: space.exceptions.map(toExceptionResponse),
    blocks: space.blocks.map(toBlockResponse),
  };
}

@ApiTags('spaces')
@ApiBearerAuth()
@ApiHeader({ name: CONDOMINIUM_HEADER, required: true, description: 'Condomínio do contexto' })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
@Controller('spaces')
export class SpacesController {
  constructor(
    private readonly createSpace: CreateSpaceUseCase,
    private readonly updateSpace: UpdateSpaceUseCase,
    private readonly replaceSchedule: ReplaceScheduleUseCase,
    private readonly setScheduleException: SetScheduleExceptionUseCase,
    private readonly blockSpace: BlockSpaceUseCase,
    private readonly getSpace: GetSpaceUseCase,
    private readonly listSpaces: ListSpacesUseCase,
    private readonly getAvailability: GetAvailabilityUseCase,
  ) {}

  @Post()
  @RequirePermissions(PERMISSIONS.spaceCreate)
  @ApiOperation({ summary: 'Cria espaço reservável' })
  @ApiCreatedResponse({ type: SpaceResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async create(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Body() body: CreateSpaceDto,
  ): Promise<SpaceResponseDto> {
    const { name, type, schedule, ...rules } = body;
    return toResponse(
      await this.createSpace.execute({
        condominiumId: condominium.condominiumId,
        name,
        type,
        rules,
        schedule,
      }),
    );
  }

  @Get()
  @RequirePermissions(PERMISSIONS.spaceRead)
  @ApiOperation({ summary: 'Espaços do condomínio' })
  @ApiOkResponse({ type: PaginatedSpacesResponseDto })
  async list(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Query() query: ListSpacesQueryDto,
  ): Promise<PaginatedSpacesResponseDto> {
    const result = await this.listSpaces.execute(
      { condominiumId: condominium.condominiumId, status: query.status },
      { page: query.page, limit: query.limit, sort: parseSort(query.sort, SPACE_SORT_FIELDS) },
    );
    return { data: result.data.map(toResponse), meta: result.meta };
  }

  @Get(':spaceId')
  @RequirePermissions(PERMISSIONS.spaceRead)
  @ApiOperation({ summary: 'Espaço com grade, exceções e bloqueios vigentes' })
  @ApiOkResponse({ type: SpaceResponseDto })
  async detail(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
  ): Promise<SpaceResponseDto> {
    return toResponse(await this.getSpace.execute(spaceId, condominium.condominiumId));
  }

  @Patch(':spaceId')
  @RequirePermissions(PERMISSIONS.spaceUpdate)
  @ApiOperation({ summary: 'Atualiza nome, tipo, status ou regras do espaço' })
  @ApiOkResponse({ type: SpaceResponseDto })
  async update(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Body() body: UpdateSpaceDto,
  ): Promise<SpaceResponseDto> {
    const { name, type, status, ...rules } = body;
    return toResponse(
      await this.updateSpace.execute({
        condominiumId: condominium.condominiumId,
        spaceId,
        name,
        type,
        status,
        rules: Object.keys(rules).length > 0 ? rules : undefined,
      }),
    );
  }

  @Post(':spaceId/schedule')
  @RequirePermissions(PERMISSIONS.spaceUpdate)
  @ApiOperation({ summary: 'Substitui a grade semanal de funcionamento' })
  @ApiCreatedResponse({ type: SpaceResponseDto })
  async schedule(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Body() body: ReplaceScheduleDto,
  ): Promise<SpaceResponseDto> {
    return toResponse(
      await this.replaceSchedule.execute({
        condominiumId: condominium.condominiumId,
        spaceId,
        entries: body.entries,
      }),
    );
  }

  @Post(':spaceId/schedule-exceptions')
  @RequirePermissions(PERMISSIONS.spaceUpdate)
  @ApiOperation({ summary: 'Fecha ou muda o horário de um dia específico' })
  @ApiCreatedResponse({ type: ScheduleExceptionDto })
  async exception(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Body() body: ScheduleExceptionDto,
  ): Promise<ScheduleExceptionResponseDto> {
    return toExceptionResponse(
      await this.setScheduleException.execute({
        condominiumId: condominium.condominiumId,
        spaceId,
        exception: body,
      }),
    );
  }

  @Post(':spaceId/block')
  @RequirePermissions(PERMISSIONS.spaceBlock)
  @ApiOperation({ summary: 'Bloqueia o espaço num período' })
  @ApiCreatedResponse({ type: SpaceResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async block(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Body() body: BlockSpaceDto,
  ): Promise<SpaceBlockResponseDto> {
    return toBlockResponse(
      await this.blockSpace.execute({
        condominiumId: condominium.condominiumId,
        spaceId,
        userId: user.userId,
        startAt: new Date(body.startAt),
        endAt: new Date(body.endAt),
        reason: body.reason,
      }),
    );
  }

  @Get(':spaceId/availability')
  @RequirePermissions(PERMISSIONS.spaceRead)
  @ApiOperation({ summary: 'Janelas e horários livres do espaço no dia' })
  @ApiOkResponse({ type: AvailabilityResponseDto })
  async availability(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Query() query: AvailabilityQueryDto,
  ): Promise<AvailabilityResponseDto> {
    const availability = await this.getAvailability.execute({
      condominiumId: condominium.condominiumId,
      spaceId,
      date: query.date,
      timeZone: condominium.timezone,
    });
    return {
      date: availability.date,
      timeZone: availability.timeZone,
      reservationMode: availability.reservationMode,
      reservationDurationMinutes: availability.reservationDurationMinutes,
      openWindows: availability.openWindows.map(toPeriod),
      freeWindows: availability.freeWindows.map(toPeriod),
      slots: availability.slots.map(toPeriod),
    };
  }
}
