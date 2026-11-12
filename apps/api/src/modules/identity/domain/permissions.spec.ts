import { describe, expect, it } from 'vitest';
import {
  ALL_PERMISSION_KEYS,
  CONDOMINIUM_PERMISSION_KEYS,
  DEFAULT_CONDOMINIUM_ROLES,
  PERMISSIONS,
  PLATFORM_PERMISSION_KEYS,
  SYSTEM_ROLES,
} from './permissions';

describe('catálogo de permissões', () => {
  it('não tem chave repetida', () => {
    expect(new Set(ALL_PERMISSION_KEYS).size).toBe(ALL_PERMISSION_KEYS.length);
  });

  it('separa permissões de plataforma das de condomínio', () => {
    expect(PLATFORM_PERMISSION_KEYS.every((key) => key.startsWith('platform.'))).toBe(true);
    expect(CONDOMINIUM_PERMISSION_KEYS.some((key) => key.startsWith('platform.'))).toBe(false);
    expect(CONDOMINIUM_PERMISSION_KEYS.length + PLATFORM_PERMISSION_KEYS.length).toBe(
      ALL_PERMISSION_KEYS.length,
    );
  });

  it('usa o formato recurso.acao em todas as chaves', () => {
    for (const key of ALL_PERMISSION_KEYS) {
      expect(key).toMatch(/^[a-z]+(\.[a-z]+){1,2}$/);
    }
  });
});

describe('roles padrão', () => {
  it('dá ao administrador todas as permissões do condomínio (ADR-0030)', () => {
    expect(DEFAULT_CONDOMINIUM_ROLES[SYSTEM_ROLES.administrador]).toEqual(
      CONDOMINIUM_PERMISSION_KEYS,
    );
  });

  it('o administrador tem mais que o síndico: só ele decide papéis', () => {
    const sindico = DEFAULT_CONDOMINIUM_ROLES[SYSTEM_ROLES.sindico];
    const administrador = DEFAULT_CONDOMINIUM_ROLES[SYSTEM_ROLES.administrador];

    expect(sindico.every((key) => administrador.includes(key))).toBe(true);
    expect(sindico).not.toContain(PERMISSIONS.roleManage);
    expect(sindico).toContain(PERMISSIONS.condominiumManage);
    expect(sindico).toContain(PERMISSIONS.auditRead);
    expect(sindico).toContain(PERMISSIONS.identityInvite);
  });

  it('não dá permissão de plataforma a nenhum papel de condomínio', () => {
    for (const permissions of Object.values(DEFAULT_CONDOMINIUM_ROLES)) {
      expect(permissions.some((key) => key.startsWith('platform.'))).toBe(false);
    }
  });

  it('dá ao morador apenas autoatendimento, sem aprovar reserva', () => {
    const morador = DEFAULT_CONDOMINIUM_ROLES[SYSTEM_ROLES.morador];

    expect(morador).toContain(PERMISSIONS.reservationCreate);
    expect(morador).toContain(PERMISSIONS.reservationCancel);
    expect(morador).not.toContain(PERMISSIONS.reservationApprove);
    expect(morador).not.toContain(PERMISSIONS.reservationReject);
    expect(morador).not.toContain(PERMISSIONS.residentCreate);
  });

  it('não repete permissão dentro de um papel', () => {
    for (const permissions of Object.values(DEFAULT_CONDOMINIUM_ROLES)) {
      expect(new Set(permissions).size).toBe(permissions.length);
    }
  });
});
