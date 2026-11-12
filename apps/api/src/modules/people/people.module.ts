import { Module } from '@nestjs/common';
import { CondominiumModule } from '../condominium/condominium.module';
import { IdentityModule } from '../identity/identity.module';
import { PERSON_DIRECTORY } from './application/ports/person-directory';
import { PERSON_UNIT_REPOSITORY } from './application/ports/person-unit.repository';
import { REQUEST_REPOSITORY } from './application/ports/request.repository';
import { RESIDENT_QUERY } from './application/ports/resident-query';
import { UNIT_DIRECTORY } from './application/ports/unit-directory';
import { CreateRequestUseCase } from './application/use-cases/create-request.use-case';
import { CreateResidentUseCase } from './application/use-cases/create-resident.use-case';
import { FindResidentByCpfUseCase } from './application/use-cases/find-resident-by-cpf.use-case';
import { LinkPersonToUnitUseCase } from './application/use-cases/link-person-to-unit.use-case';
import { ListRequestsUseCase } from './application/use-cases/list-requests.use-case';
import { ListResidentsUseCase } from './application/use-cases/list-residents.use-case';
import { ReviewRequestUseCase } from './application/use-cases/review-request.use-case';
import { UnlinkPersonFromUnitUseCase } from './application/use-cases/unlink-person-from-unit.use-case';
import { CondominiumUnitDirectory } from './infrastructure/condominium-unit-directory';
import { IdentityPersonDirectory } from './infrastructure/identity-person-directory';
import { PrismaPersonUnitRepository } from './infrastructure/prisma/prisma-person-unit.repository';
import { PrismaRequestRepository } from './infrastructure/prisma/prisma-request.repository';
import { PrismaResidentQuery } from './infrastructure/prisma/prisma-resident.query';
import { RequestsController } from './presentation/controllers/requests.controller';
import { ResidentsController } from './presentation/controllers/residents.controller';

@Module({
  imports: [IdentityModule, CondominiumModule],
  controllers: [ResidentsController, RequestsController],
  providers: [
    CreateResidentUseCase,
    FindResidentByCpfUseCase,
    ListResidentsUseCase,
    LinkPersonToUnitUseCase,
    UnlinkPersonFromUnitUseCase,
    CreateRequestUseCase,
    ListRequestsUseCase,
    ReviewRequestUseCase,
    { provide: PERSON_UNIT_REPOSITORY, useClass: PrismaPersonUnitRepository },
    { provide: REQUEST_REPOSITORY, useClass: PrismaRequestRepository },
    { provide: RESIDENT_QUERY, useClass: PrismaResidentQuery },
    { provide: PERSON_DIRECTORY, useClass: IdentityPersonDirectory },
    { provide: UNIT_DIRECTORY, useClass: CondominiumUnitDirectory },
  ],
  exports: [PERSON_UNIT_REPOSITORY],
})
export class PeopleModule {}
