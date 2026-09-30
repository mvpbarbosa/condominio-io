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
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../../core/errors/error-response.dto';
import { PERMISSIONS } from '../../identity/domain/permissions';
import { JwtAuthGuard } from '../../identity/presentation/guards/jwt-auth.guard';
import { PlatformPermissionsGuard } from '../../identity/presentation/guards/platform-permissions.guard';
import { RequirePermissions } from '../../identity/presentation/require-permissions.decorator';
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
} from '../application/platform.use-cases';
import type { Plan } from '../domain/entities/plan';
import type { Subscription } from '../domain/entities/subscription';
import {
  CreatePlanDto,
  CreateTenantDto,
  ListTenantsQueryDto,
  PaginatedTenantsResponseDto,
  PlanResponseDto,
  StartSubscriptionDto,
  SubscriptionResponseDto,
  TenantDetailResponseDto,
  UpdatePlanDto,
  UpdateSubscriptionDto,
  UpdateTenantDto,
} from './platform.dto';

function toPlanResponse(plan: Plan): PlanResponseDto {
  return {
    id: plan.id,
    name: plan.name,
    price: plan.price.value,
    limits: plan.limits,
    createdAt: plan.createdAt,
  };
}

function toSubscriptionResponse(subscription: Subscription): SubscriptionResponseDto {
  return {
    id: subscription.id,
    tenantId: subscription.tenantId,
    planId: subscription.planId,
    status: subscription.status,
    currentPeriodEnd: subscription.currentPeriodEnd,
    createdAt: subscription.createdAt,
  };
}

// Rotas de plataforma: permissão de papel global, sem condomínio no contexto (ADR-0009).
@ApiTags('platform')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ErrorResponseDto })
@UseGuards(JwtAuthGuard, PlatformPermissionsGuard)
@RequirePermissions(PERMISSIONS.platformTenantManage)
@Controller('platform/tenants')
export class PlatformTenantsController {
  constructor(
    private readonly createTenant: CreateTenantUseCase,
    private readonly listTenants: ListTenantsUseCase,
    private readonly getTenant: GetTenantUseCase,
    private readonly updateTenant: UpdateTenantUseCase,
    private readonly startSubscription: StartSubscriptionUseCase,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Cria um tenant, cliente da plataforma' })
  @ApiCreatedResponse({ type: TenantDetailResponseDto })
  create(@Body() body: CreateTenantDto): Promise<TenantDetailResponseDto> {
    return this.createTenant.execute({ name: body.name });
  }

  @Get()
  @ApiOperation({ summary: 'Tenants clientes com a assinatura aberta de cada um' })
  @ApiOkResponse({ type: PaginatedTenantsResponseDto })
  list(@Query() query: ListTenantsQueryDto): Promise<PaginatedTenantsResponseDto> {
    return this.listTenants.execute(
      { status: query.status },
      { page: query.page, limit: query.limit },
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Tenant com os condomínios e a assinatura aberta' })
  @ApiOkResponse({ type: TenantDetailResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<TenantDetailResponseDto> {
    return this.getTenant.execute(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Renomeia, suspende, reativa ou cancela o tenant' })
  @ApiOkResponse({ type: TenantDetailResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTenantDto,
  ): Promise<TenantDetailResponseDto> {
    return this.updateTenant.execute({ tenantId: id, name: body.name, status: body.status });
  }

  @Post(':id/subscriptions')
  @ApiOperation({ summary: 'Abre a assinatura do tenant num plano' })
  @ApiCreatedResponse({ type: SubscriptionResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async subscribe(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: StartSubscriptionDto,
  ): Promise<SubscriptionResponseDto> {
    const subscription = await this.startSubscription.execute({
      tenantId: id,
      planId: body.planId,
      status: body.status,
      currentPeriodEnd: new Date(body.currentPeriodEnd),
    });
    return toSubscriptionResponse(subscription);
  }
}

@ApiTags('platform')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ErrorResponseDto })
@UseGuards(JwtAuthGuard, PlatformPermissionsGuard)
@RequirePermissions(PERMISSIONS.platformPlanManage)
@Controller('platform/plans')
export class PlatformPlansController {
  constructor(
    private readonly createPlan: CreatePlanUseCase,
    private readonly listPlans: ListPlansUseCase,
    private readonly updatePlan: UpdatePlanUseCase,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Cria um plano no catálogo' })
  @ApiCreatedResponse({ type: PlanResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async create(@Body() body: CreatePlanDto): Promise<PlanResponseDto> {
    return toPlanResponse(await this.createPlan.execute(body));
  }

  @Get()
  @ApiOperation({ summary: 'Catálogo de planos' })
  @ApiOkResponse({ type: [PlanResponseDto] })
  async list(): Promise<PlanResponseDto[]> {
    return (await this.listPlans.execute()).map(toPlanResponse);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edita nome, preço ou limites do plano' })
  @ApiOkResponse({ type: PlanResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdatePlanDto,
  ): Promise<PlanResponseDto> {
    return toPlanResponse(await this.updatePlan.execute({ planId: id, ...body }));
  }
}

@ApiTags('platform')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ErrorResponseDto })
@UseGuards(JwtAuthGuard, PlatformPermissionsGuard)
@RequirePermissions(PERMISSIONS.platformTenantManage)
@Controller('platform/subscriptions')
export class PlatformSubscriptionsController {
  constructor(private readonly updateSubscription: UpdateSubscriptionUseCase) {}

  @Patch(':id')
  @ApiOperation({ summary: 'Registra o que a cobrança externa informou sobre a assinatura' })
  @ApiOkResponse({ type: SubscriptionResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateSubscriptionDto,
  ): Promise<SubscriptionResponseDto> {
    const subscription = await this.updateSubscription.execute({
      subscriptionId: id,
      status: body.status,
      planId: body.planId,
      currentPeriodEnd: body.currentPeriodEnd ? new Date(body.currentPeriodEnd) : undefined,
    });
    return toSubscriptionResponse(subscription);
  }
}
