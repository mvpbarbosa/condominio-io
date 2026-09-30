import { Module } from '@nestjs/common';
import { CondominiumModule } from '../condominium/condominium.module';
import { IdentityModule } from '../identity/identity.module';
import { PeopleModule } from '../people/people.module';
import {
  AssignParkingSpaceUseCase,
  CreateParkingSpaceUseCase,
  ListParkingSpacesUseCase,
  ListUnitVehiclesUseCase,
  RegisterVehicleUseCase,
  RemoveVehicleUseCase,
} from './application/parking.use-cases';
import { PARKING_SPACE_REPOSITORY, UNIT_ACCESS, VEHICLE_REPOSITORY } from './application/ports';
import {
  PeopleUnitAccessAdapter,
  PrismaParkingSpaceRepository,
  PrismaVehicleRepository,
} from './infrastructure/prisma-parking.repositories';
import {
  ParkingSpacesController,
  UnitVehiclesController,
} from './presentation/parking.controllers';

@Module({
  imports: [IdentityModule, CondominiumModule, PeopleModule],
  controllers: [ParkingSpacesController, UnitVehiclesController],
  providers: [
    CreateParkingSpaceUseCase,
    AssignParkingSpaceUseCase,
    ListParkingSpacesUseCase,
    RegisterVehicleUseCase,
    ListUnitVehiclesUseCase,
    RemoveVehicleUseCase,
    { provide: PARKING_SPACE_REPOSITORY, useClass: PrismaParkingSpaceRepository },
    { provide: VEHICLE_REPOSITORY, useClass: PrismaVehicleRepository },
    { provide: UNIT_ACCESS, useClass: PeopleUnitAccessAdapter },
  ],
})
export class ParkingModule {}
