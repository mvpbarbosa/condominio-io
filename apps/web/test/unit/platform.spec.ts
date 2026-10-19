import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, visibleNavItems } from '@/components/app-shell';
import {
  formatPrice,
  nextSubscriptionStatuses,
  nextTenantStatuses,
  periodEndDate,
  periodEndIso,
  priceForApi,
} from '@/lib/platform-labels';

function labelsFor(options: {
  permissions?: string[];
  platformPermissions?: string[];
  hasCondominium: boolean;
}): string[] {
  return visibleNavItems(NAV_ITEMS, {
    can: (permission) => options.permissions?.includes(permission) ?? false,
    canOnPlatform: (permission) => options.platformPermissions?.includes(permission) ?? false,
    hasCondominium: options.hasCondominium,
  }).map((item) => item.label);
}

describe('menu', () => {
  it('admin da plataforma sem condomínio vê só o que não depende de condomínio', () => {
    expect(
      labelsFor({
        platformPermissions: ['platform.tenant.manage', 'platform.plan.manage'],
        hasCondominium: false,
      }),
    ).toEqual(['Painel', 'Notificações', 'Minha conta', 'Clientes', 'Planos']);
  });

  it('morador vê o dia a dia do condomínio, sem administração nem plataforma', () => {
    expect(
      labelsFor({
        permissions: ['reservation.read', 'vehicle.read', 'space.read'],
        hasCondominium: true,
      }),
    ).toEqual([
      'Painel',
      'Reservas',
      'Comunicados',
      'Notificações',
      'Veículos',
      'Pedidos',
      'Minha conta',
    ]);
  });
});

describe('rótulos da plataforma', () => {
  it('oferece só as transições que o domínio aceita, e cancelado não sai do lugar', () => {
    expect(nextTenantStatuses('ACTIVE')).toEqual(['SUSPENDED', 'CANCELLED']);
    expect(nextTenantStatuses('CANCELLED')).toEqual([]);
    expect(nextSubscriptionStatuses('PAST_DUE')).toEqual(['ACTIVE', 'CANCELLED']);
    expect(nextSubscriptionStatuses('CANCELLED')).toEqual([]);
  });

  it('manda o preço como texto decimal com ponto e recusa formato inesperado', () => {
    expect(priceForApi('149,90')).toBe('149.90');
    expect(priceForApi(' 99 ')).toBe('99');
    expect(priceForApi('1.234,56')).toBeUndefined();
    expect(priceForApi('abc')).toBeUndefined();
  });

  it('mostra o preço em reais', () => {
    expect(formatPrice('149.90')).toMatch(/^R\$\s149,90$/);
  });

  it('o fim do período vai e volta como a mesma data', () => {
    expect(periodEndIso('2026-10-30')).toBe('2026-10-30T12:00:00.000Z');
    expect(periodEndDate('2026-10-30T12:00:00.000Z')).toBe('2026-10-30');
  });
});
