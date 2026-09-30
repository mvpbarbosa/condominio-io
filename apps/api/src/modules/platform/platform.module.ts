import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import {
  CreatePlanUseCase,
  CreateTenantUseCase,
  GetTenantUseCase,
  ListPlansUseCase,
  ListTenantsUseCase,
  StartSubscriptionUseCase,
  UpdatePlanUseCase,
  UpdateSubscriptionUseCase,
  UpdateTenantUseCase,
} from './application/platform.use-cases';
import {
  PLAN_REPOSITORY,
  SUBSCRIPTION_REPOSITORY,
  TENANT_DIRECTORY,
  TENANT_REPOSITORY,
} from './application/ports';
import {
  PrismaPlanRepository,
  PrismaPlatformTenantRepository,
  PrismaSubscriptionRepository,
} from './infrastructure/prisma-platform.repositories';
import { PrismaTenantDirectory } from './infrastructure/prisma-tenant.directory';
import {
  PlatformPlansController,
  PlatformSubscriptionsController,
  PlatformTenantsController,
} from './presentation/platform.controllers';

@Module({
  imports: [IdentityModule],
  controllers: [
    PlatformTenantsController,
    PlatformPlansController,
    PlatformSubscriptionsController,
  ],
  providers: [
    CreateTenantUseCase,
    ListTenantsUseCase,
    GetTenantUseCase,
    UpdateTenantUseCase,
    CreatePlanUseCase,
    ListPlansUseCase,
    UpdatePlanUseCase,
    StartSubscriptionUseCase,
    UpdateSubscriptionUseCase,
    { provide: TENANT_REPOSITORY, useClass: PrismaPlatformTenantRepository },
    { provide: PLAN_REPOSITORY, useClass: PrismaPlanRepository },
    { provide: SUBSCRIPTION_REPOSITORY, useClass: PrismaSubscriptionRepository },
    { provide: TENANT_DIRECTORY, useClass: PrismaTenantDirectory },
  ],
})
export class PlatformModule {}
