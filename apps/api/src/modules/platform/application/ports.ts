import type { Page, PageRequest } from '../../../core/pagination/page';
import type { Plan } from '../domain/entities/plan';
import type { Subscription, SubscriptionStatus } from '../domain/entities/subscription';
import type { Tenant, TenantStatus } from '../domain/entities/tenant';

export const TENANT_REPOSITORY = Symbol('PlatformTenantRepository');
export const PLAN_REPOSITORY = Symbol('PlanRepository');
export const SUBSCRIPTION_REPOSITORY = Symbol('SubscriptionRepository');
export const TENANT_DIRECTORY = Symbol('TenantDirectory');

export interface TenantRepository {
  findById(id: string): Promise<Tenant | null>;
  // Tenant com usuário que tem papel de plataforma é a casa da administração, não um cliente.
  holdsPlatformUsers(id: string): Promise<boolean>;
  save(tenant: Tenant): Promise<void>;
}

export interface PlanRepository {
  findById(id: string): Promise<Plan | null>;
  findAll(): Promise<Plan[]>;
  existsWithName(name: string, excludingId?: string): Promise<boolean>;
  // Corrida no nome único vira PlanNameTakenError.
  save(plan: Plan): Promise<void>;
}

export interface SubscriptionRepository {
  findById(id: string): Promise<Subscription | null>;
  findOpenByTenant(tenantId: string): Promise<Subscription | null>;
  // Corrida no índice de uma assinatura aberta por tenant vira SubscriptionAlreadyOpenError.
  save(subscription: Subscription): Promise<void>;
}

// Leitura para a administração da plataforma: dados do cliente, nunca dados pessoais (RN-072).
export interface TenantOverview {
  id: string;
  name: string;
  status: TenantStatus;
  createdAt: Date;
  condominiumCount: number;
  subscription?: {
    id: string;
    planId: string;
    planName: string;
    status: SubscriptionStatus;
    currentPeriodEnd: Date;
  };
}

export interface TenantDetail extends TenantOverview {
  condominiums: { id: string; name: string; status: string }[];
}

export interface TenantDirectory {
  findPage(filter: { status?: TenantStatus }, page: PageRequest): Promise<Page<TenantOverview>>;
  findOne(id: string): Promise<TenantDetail | null>;
}
