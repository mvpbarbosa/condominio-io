import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { BLOCK_REPOSITORY } from './application/ports/block.repository';
import { CONDOMINIUM_ROLE_PROVISIONER } from './application/ports/condominium-role-provisioner';
import { CONDOMINIUM_REPOSITORY } from './application/ports/condominium.repository';
import { TENANT_REPOSITORY } from './application/ports/tenant.repository';
import { UNIT_USAGE } from './application/ports/unit-usage';
import { UNIT_REPOSITORY } from './application/ports/unit.repository';
import { CreateBlockUseCase } from './application/use-cases/create-block.use-case';
import { CreateCondominiumUseCase } from './application/use-cases/create-condominium.use-case';
import { CreateUnitUseCase } from './application/use-cases/create-unit.use-case';
import { CreateUnitsInBulkUseCase } from './application/use-cases/create-units-in-bulk.use-case';
import { DeleteUnitsUseCase } from './application/use-cases/delete-units.use-case';
import { GetCondominiumUseCase } from './application/use-cases/get-condominium.use-case';
import { ListBlocksUseCase } from './application/use-cases/list-blocks.use-case';
import { ListUnitsUseCase } from './application/use-cases/list-units.use-case';
import { MoveUnitUseCase } from './application/use-cases/move-unit.use-case';
import { IdentityRoleProvisioner } from './infrastructure/identity-role-provisioner';
import { PrismaBlockRepository } from './infrastructure/prisma/prisma-block.repository';
import { PrismaCondominiumRepository } from './infrastructure/prisma/prisma-condominium.repository';
import { PrismaTenantRepository } from './infrastructure/prisma/prisma-tenant.repository';
import { PrismaUnitUsage } from './infrastructure/prisma/prisma-unit-usage';
import { PrismaUnitRepository } from './infrastructure/prisma/prisma-unit.repository';
import { CondominiumsController } from './presentation/controllers/condominiums.controller';

@Module({
  // Guards e o repositório de papéis vêm do identity, que é o dono da autorização.
  imports: [IdentityModule],
  controllers: [CondominiumsController],
  providers: [
    CreateCondominiumUseCase,
    GetCondominiumUseCase,
    CreateBlockUseCase,
    ListBlocksUseCase,
    CreateUnitUseCase,
    CreateUnitsInBulkUseCase,
    MoveUnitUseCase,
    DeleteUnitsUseCase,
    ListUnitsUseCase,
    { provide: CONDOMINIUM_REPOSITORY, useClass: PrismaCondominiumRepository },
    { provide: BLOCK_REPOSITORY, useClass: PrismaBlockRepository },
    { provide: UNIT_REPOSITORY, useClass: PrismaUnitRepository },
    { provide: UNIT_USAGE, useClass: PrismaUnitUsage },
    { provide: TENANT_REPOSITORY, useClass: PrismaTenantRepository },
    { provide: CONDOMINIUM_ROLE_PROVISIONER, useClass: IdentityRoleProvisioner },
  ],
  exports: [CONDOMINIUM_REPOSITORY, UNIT_REPOSITORY],
})
export class CondominiumModule {}
