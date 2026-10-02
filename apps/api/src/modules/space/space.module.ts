import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { RESERVATION_OCCUPANCY } from './application/ports/reservation-occupancy';
import { SPACE_REPOSITORY } from './application/ports/space.repository';
import { GetAvailabilityUseCase } from './application/use-cases/get-availability.use-case';
import {
  BlockSpaceUseCase,
  CreateSpaceUseCase,
  GetSpaceUseCase,
  ListSpacesUseCase,
  ReplaceScheduleUseCase,
  SetScheduleExceptionUseCase,
  UpdateSpaceUseCase,
} from './application/use-cases/manage-space.use-cases';
import { PrismaReservationOccupancy } from './infrastructure/prisma/prisma-reservation-occupancy';
import { PrismaSpaceRepository } from './infrastructure/prisma/prisma-space.repository';
import { SpacesController } from './presentation/controllers/spaces.controller';

@Module({
  imports: [IdentityModule],
  controllers: [SpacesController],
  providers: [
    CreateSpaceUseCase,
    UpdateSpaceUseCase,
    ReplaceScheduleUseCase,
    SetScheduleExceptionUseCase,
    BlockSpaceUseCase,
    GetSpaceUseCase,
    ListSpacesUseCase,
    GetAvailabilityUseCase,
    { provide: SPACE_REPOSITORY, useClass: PrismaSpaceRepository },
    { provide: RESERVATION_OCCUPANCY, useClass: PrismaReservationOccupancy },
  ],
  // A reserva consulta as regras e a agenda do espaço pelo repositório do aggregate.
  exports: [SPACE_REPOSITORY],
})
export class SpaceModule {}
