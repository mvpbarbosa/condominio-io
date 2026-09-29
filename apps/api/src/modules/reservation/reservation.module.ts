import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../core/config/env.validation';
import { CondominiumModule } from '../condominium/condominium.module';
import { IdentityModule } from '../identity/identity.module';
import { PeopleModule } from '../people/people.module';
import { SpaceModule } from '../space/space.module';
import { DEBT_RESERVATION_POLICY } from './application/ports/debt-reservation-policy';
import { RESERVABLE_SPACE_CATALOG } from './application/ports/reservable-space-catalog';
import {
  RESERVATION_OPTIONS,
  type ReservationOptions,
} from './application/ports/reservation-options';
import { RESERVATION_REPOSITORY } from './application/ports/reservation.repository';
import { UNIT_ACCESS } from './application/ports/unit-access';
import { CreateReservationUseCase } from './application/use-cases/create-reservation.use-case';
import {
  ApproveReservationUseCase,
  CancelReservationUseCase,
  ExpireReservationsUseCase,
  GetReservationUseCase,
  ListReservationsUseCase,
  RejectReservationUseCase,
} from './application/use-cases/manage-reservation.use-cases';
import { AlwaysAllowDebtPolicy } from './infrastructure/always-allow-debt.policy';
import { PeopleUnitAccessAdapter } from './infrastructure/people-unit-access.adapter';
import { PrismaReservationRepository } from './infrastructure/prisma/prisma-reservation.repository';
import { SpaceCatalogAdapter } from './infrastructure/space-catalog.adapter';
import { ReservationsController } from './presentation/controllers/reservations.controller';

@Module({
  imports: [IdentityModule, CondominiumModule, PeopleModule, SpaceModule],
  controllers: [ReservationsController],
  providers: [
    CreateReservationUseCase,
    ApproveReservationUseCase,
    RejectReservationUseCase,
    CancelReservationUseCase,
    ListReservationsUseCase,
    GetReservationUseCase,
    ExpireReservationsUseCase,
    { provide: RESERVATION_REPOSITORY, useClass: PrismaReservationRepository },
    { provide: RESERVABLE_SPACE_CATALOG, useClass: SpaceCatalogAdapter },
    { provide: UNIT_ACCESS, useClass: PeopleUnitAccessAdapter },
    { provide: DEBT_RESERVATION_POLICY, useClass: AlwaysAllowDebtPolicy },
    {
      provide: RESERVATION_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>): ReservationOptions => ({
        pendingTtlMinutes: config.get('RESERVATION_PENDING_TTL_MINUTES', { infer: true }),
      }),
    },
  ],
  // O job de expiração (BullMQ) chama o use case exportado.
  exports: [ExpireReservationsUseCase],
})
export class ReservationModule {}
