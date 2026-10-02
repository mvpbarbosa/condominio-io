import type { BadgeTone } from '@/components/ui/surface';

export type TenantStatus = 'ACTIVE' | 'SUSPENDED' | 'CANCELLED';
export type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED';

export const TENANT_STATUS: Record<TenantStatus, { label: string; tone: BadgeTone }> = {
  ACTIVE: { label: 'Ativo', tone: 'success' },
  SUSPENDED: { label: 'Suspenso', tone: 'warning' },
  CANCELLED: { label: 'Cancelado', tone: 'neutral' },
};

export const SUBSCRIPTION_STATUS: Record<SubscriptionStatus, { label: string; tone: BadgeTone }> = {
  TRIALING: { label: 'Em teste', tone: 'primary' },
  ACTIVE: { label: 'Ativa', tone: 'success' },
  PAST_DUE: { label: 'Em atraso', tone: 'danger' },
  CANCELLED: { label: 'Cancelada', tone: 'neutral' },
};

// As mesmas transições do domínio (ADR-0021), só para oferecer na tela o que a API aceita.
const TENANT_NEXT: Record<TenantStatus, TenantStatus[]> = {
  ACTIVE: ['SUSPENDED', 'CANCELLED'],
  SUSPENDED: ['ACTIVE', 'CANCELLED'],
  CANCELLED: [],
};

const SUBSCRIPTION_NEXT: Record<SubscriptionStatus, SubscriptionStatus[]> = {
  TRIALING: ['ACTIVE', 'PAST_DUE', 'CANCELLED'],
  ACTIVE: ['PAST_DUE', 'CANCELLED'],
  PAST_DUE: ['ACTIVE', 'CANCELLED'],
  CANCELLED: [],
};

export function nextTenantStatuses(status: TenantStatus): TenantStatus[] {
  return TENANT_NEXT[status];
}

export function nextSubscriptionStatuses(status: SubscriptionStatus): SubscriptionStatus[] {
  return SUBSCRIPTION_NEXT[status];
}

export const TENANT_ACTIONS: Record<TenantStatus, { label: string; confirm: string }> = {
  ACTIVE: {
    label: 'Reativar',
    confirm: 'O cliente volta a entrar e usar os condomínios. Reativar?',
  },
  SUSPENDED: {
    label: 'Suspender',
    confirm: 'Ninguém do cliente entra até a reativação. Suspender?',
  },
  CANCELLED: {
    label: 'Cancelar cliente',
    confirm: 'O cancelamento é definitivo: o cliente não volta a ser ativado. Cancelar?',
  },
};

const PRICE = /^\d{1,8}([.,]\d{1,2})?$/;

// Preço vai para a API como texto decimal com ponto, para não passar por ponto flutuante.
export function priceForApi(value: string): string | undefined {
  const trimmed = value.trim();
  return PRICE.test(trimmed) ? trimmed.replace(',', '.') : undefined;
}

export function formatPrice(price: string): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    Number(price),
  );
}

// Fim do período chega como data; meio-dia em UTC cai no mesmo dia em qualquer fuso do Brasil.
export function periodEndIso(date: string): string {
  return `${date}T12:00:00.000Z`;
}

export function periodEndDate(iso: string): string {
  return iso.slice(0, 10);
}

export const TIMEZONES = [
  { value: 'America/Sao_Paulo', label: 'Brasília (São Paulo, Rio, Minas, Sul)' },
  { value: 'America/Bahia', label: 'Bahia' },
  { value: 'America/Fortaleza', label: 'Fortaleza (CE, RN, PB, PI, MA)' },
  { value: 'America/Recife', label: 'Recife (PE, AL, SE)' },
  { value: 'America/Belem', label: 'Belém (PA, AP)' },
  { value: 'America/Araguaina', label: 'Tocantins' },
  { value: 'America/Cuiaba', label: 'Cuiabá (MT)' },
  { value: 'America/Campo_Grande', label: 'Campo Grande (MS)' },
  { value: 'America/Manaus', label: 'Manaus (AM)' },
  { value: 'America/Porto_Velho', label: 'Porto Velho (RO)' },
  { value: 'America/Boa_Vista', label: 'Boa Vista (RR)' },
  { value: 'America/Rio_Branco', label: 'Rio Branco (AC)' },
  { value: 'America/Noronha', label: 'Fernando de Noronha' },
];
