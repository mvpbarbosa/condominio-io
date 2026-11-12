import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SubscriptionStatus, TenantStatus } from '@/lib/platform-labels';
import type { CreatedInvitation } from './admin';
import { api } from './client';
import type { Page } from './types';

export interface TenantSubscription {
  id: string;
  planId: string;
  planName: string;
  status: SubscriptionStatus;
  currentPeriodEnd: string;
}

export interface Tenant {
  id: string;
  name: string;
  status: TenantStatus;
  createdAt: string;
  condominiumCount: number;
  subscription?: TenantSubscription;
}

export interface TenantDetail extends Tenant {
  condominiums: { id: string; name: string; status: string }[];
}

export interface Plan {
  id: string;
  name: string;
  price: string;
  limits: Record<string, unknown>;
  createdAt: string;
}

export interface NewCondominium {
  tenantId: string;
  name: string;
  legalName: string;
  document: string;
  address: {
    street: string;
    number: string;
    complement?: string;
    district: string;
    city: string;
    state: string;
    zipCode: string;
  };
  phone?: string;
  email?: string;
  timezone: string;
}

// Rotas de plataforma não levam X-Condominium-Id: a permissão vem do papel global (ADR-0021).
export function useTenants(status: TenantStatus | undefined) {
  return useQuery({
    queryKey: ['platform', 'tenants', status ?? 'all'],
    queryFn: () => api<Page<Tenant>>('platform/tenants', { query: { status, limit: 100 } }),
  });
}

export function useTenant(id: string) {
  return useQuery({
    queryKey: ['platform', 'tenant', id],
    queryFn: () => api<TenantDetail>(`platform/tenants/${id}`),
  });
}

export function usePlans(enabled = true) {
  return useQuery({
    queryKey: ['platform', 'plans'],
    enabled,
    queryFn: () => api<Plan[]>('platform/plans'),
  });
}

export function usePlanActions() {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ['platform', 'plans'] });
  return {
    create: useMutation({
      mutationFn: (plan: { name: string; price: string }) =>
        api<Plan>('platform/plans', { method: 'POST', body: plan }),
      onSuccess: refresh,
      meta: { success: 'Plano criado.' },
    }),
    update: useMutation({
      mutationFn: ({ id, ...changes }: { id: string; name?: string; price?: string }) =>
        api<Plan>(`platform/plans/${id}`, { method: 'PATCH', body: changes }),
      onSuccess: refresh,
      meta: { success: 'Plano salvo.' },
    }),
  };
}

const TENANT_STATUS_SAVED: Record<TenantStatus, string> = {
  ACTIVE: 'Cliente reativado.',
  SUSPENDED: 'Cliente suspenso. Ninguém dele entra até a reativação.',
  CANCELLED: 'Cliente cancelado.',
};

export function useTenantActions(tenantId?: string) {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ['platform'] });
  return {
    create: useMutation({
      mutationFn: (name: string) =>
        api<TenantDetail>('platform/tenants', { method: 'POST', body: { name } }),
      onSuccess: refresh,
      meta: { success: 'Cliente criado.' },
    }),
    update: useMutation({
      mutationFn: (changes: { name?: string; status?: TenantStatus }) =>
        api<TenantDetail>(`platform/tenants/${tenantId}`, { method: 'PATCH', body: changes }),
      onSuccess: refresh,
      meta: {
        success: ({ status }: { status?: TenantStatus }) =>
          status ? TENANT_STATUS_SAVED[status] : 'Cliente salvo.',
      },
    }),
    subscribe: useMutation({
      mutationFn: (subscription: {
        planId: string;
        status: 'TRIALING' | 'ACTIVE';
        currentPeriodEnd: string;
      }) =>
        api<{ id: string }>(`platform/tenants/${tenantId}/subscriptions`, {
          method: 'POST',
          body: subscription,
        }),
      onSuccess: refresh,
      meta: { success: 'Assinatura aberta.' },
    }),
    updateSubscription: useMutation({
      mutationFn: ({
        id,
        ...changes
      }: {
        id: string;
        status?: SubscriptionStatus;
        planId?: string;
        currentPeriodEnd?: string;
      }) => api<{ id: string }>(`platform/subscriptions/${id}`, { method: 'PATCH', body: changes }),
      onSuccess: refresh,
      meta: { success: 'Assinatura atualizada.' },
    }),
    createCondominium: useMutation({
      mutationFn: (condominium: NewCondominium) =>
        api<{ id: string }>('condominiums', { method: 'POST', body: condominium }),
      onSuccess: refresh,
      meta: { success: 'Condomínio criado. Agora convide o primeiro administrador.' },
    }),
    inviteManager: useMutation({
      mutationFn: ({
        condominiumId,
        ...person
      }: {
        condominiumId: string;
        fullName: string;
        email: string;
        cpf: string;
      }) =>
        api<CreatedInvitation>(`platform/condominiums/${condominiumId}/invitations`, {
          method: 'POST',
          body: person,
        }),
    }),
  };
}
