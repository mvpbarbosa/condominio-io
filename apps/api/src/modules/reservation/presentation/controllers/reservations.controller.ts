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
import { CreateReservationUseCase } from '../../application/use-cases/create-reservation.use-case';
import {
  ApproveReservationUseCase,
  CancelReservationUseCase,
  GetReservationUseCase,
  ListReservationsUseCase,
  RejectReservationUseCase,
} from '../../application/use-cases/manage-reservation.use-cases';
import type { Reservation } from '../../domain/entities/reservation';
import {
  CreateReservationDto,
  ListReservationsQueryDto,
  PaginatedReservationsResponseDto,
  ReservationResponseDto,
} from '../dto/reservation.dto';

const RESERVATION_SORT_FIELDS = ['startAt', 'createdAt'] as const;

// Quem aprova reserva é quem administra reservas: vê todas, reserva para qualquer unidade e cancela
// fora da política de cancelamento.
function managesReservations(condominium: CondominiumAccess): boolean {
  return condominium.permissions.includes(PERMISSIONS.reservationApprove);
}

function toResponse(reservation: Reservation): ReservationResponseDto {
  return {
    id: reservation.id,
    spaceId: reservation.spaceId,
    unitId: reservation.unitId,
    requestedByUserId: reservation.requestedByUserId,
    status: reservation.status,
    startAt: reservation.period.startAt,
    endAt: reservation.period.endAt,
    expiresAt: reservation.expiresAt,
    guestCount: reservation.guestCount,
    guests: reservation.guests.map((guest) => ({ name: guest.name, phone: guest.phone })),
    visitorVehicles: reservation.visitorVehicles.map((vehicle) => ({
      plate: vehicle.plate.value,
      model: vehicle.model,
    })),
    createdAt: reservation.createdAt,
  };
}

@ApiTags('reservations')
@ApiBearerAuth()
@ApiHeader({ name: CONDOMINIUM_HEADER, required: true, description: 'Condomínio do contexto' })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
@Controller('reservations')
export class ReservationsController {
  constructor(
    private readonly createReservation: CreateReservationUseCase,
    private readonly listReservations: ListReservationsUseCase,
    private readonly getReservation: GetReservationUseCase,
    private readonly approveReservation: ApproveReservationUseCase,
    private readonly rejectReservation: RejectReservationUseCase,
    private readonly cancelReservation: CancelReservationUseCase,
  ) {}

  @Post()
  @RequirePermissions(PERMISSIONS.reservationCreate)
  @ApiOperation({ summary: 'Reserva um espaço para uma unidade' })
  @ApiCreatedResponse({ type: ReservationResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Body() body: CreateReservationDto,
  ): Promise<ReservationResponseDto> {
    return toResponse(
      await this.createReservation.execute({
        condominiumId: condominium.condominiumId,
        timeZone: condominium.timezone,
        userId: user.userId,
        canManageReservations: managesReservations(condominium),
        spaceId: body.spaceId,
        unitId: body.unitId,
        startAt: new Date(body.startAt),
        endAt: new Date(body.endAt),
        guests: body.guests,
        visitorVehicles: body.visitorVehicles,
      }),
    );
  }

  @Get()
  @RequirePermissions(PERMISSIONS.reservationRead)
  @ApiOperation({ summary: 'Reservas (morador vê as das próprias unidades)' })
  @ApiOkResponse({ type: PaginatedReservationsResponseDto })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Query() query: ListReservationsQueryDto,
  ): Promise<PaginatedReservationsResponseDto> {
    const result = await this.listReservations.execute(
      {
        condominiumId: condominium.condominiumId,
        userId: user.userId,
        canSeeAll: managesReservations(condominium),
        spaceId: query.spaceId,
        unitId: query.unitId,
        status: query.status,
        from: query.from ? new Date(query.from) : undefined,
        to: query.to ? new Date(query.to) : undefined,
      },
      {
        page: query.page,
        limit: query.limit,
        sort: parseSort(query.sort, RESERVATION_SORT_FIELDS),
      },
    );
    return { data: result.data.map(toResponse), meta: result.meta };
  }

  @Get(':reservationId')
  @RequirePermissions(PERMISSIONS.reservationRead)
  @ApiOperation({ summary: 'Reserva com convidados e veículos' })
  @ApiOkResponse({ type: ReservationResponseDto })
  async detail(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('reservationId', ParseUUIDPipe) reservationId: string,
  ): Promise<ReservationResponseDto> {
    return toResponse(
      await this.getReservation.execute({
        condominiumId: condominium.condominiumId,
        reservationId,
        userId: user.userId,
        canSeeAll: managesReservations(condominium),
      }),
    );
  }

  @Post(':reservationId/approve')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.reservationApprove)
  @ApiOperation({ summary: 'Aprova reserva pendente' })
  @ApiOkResponse({ type: ReservationResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async approve(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('reservationId', ParseUUIDPipe) reservationId: string,
  ): Promise<ReservationResponseDto> {
    return toResponse(
      await this.approveReservation.execute({
        condominiumId: condominium.condominiumId,
        reservationId,
      }),
    );
  }

  @Post(':reservationId/reject')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.reservationReject)
  @ApiOperation({ summary: 'Rejeita reserva pendente' })
  @ApiOkResponse({ type: ReservationResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async reject(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('reservationId', ParseUUIDPipe) reservationId: string,
  ): Promise<ReservationResponseDto> {
    return toResponse(
      await this.rejectReservation.execute({
        condominiumId: condominium.condominiumId,
        reservationId,
      }),
    );
  }

  @Post(':reservationId/cancel')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.reservationCancel)
  @ApiOperation({ summary: 'Cancela reserva (solicitante ou administrador)' })
  @ApiOkResponse({ type: ReservationResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async cancel(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('reservationId', ParseUUIDPipe) reservationId: string,
  ): Promise<ReservationResponseDto> {
    return toResponse(
      await this.cancelReservation.execute({
        condominiumId: condominium.condominiumId,
        reservationId,
        userId: user.userId,
        administrative: managesReservations(condominium),
      }),
    );
  }
}
