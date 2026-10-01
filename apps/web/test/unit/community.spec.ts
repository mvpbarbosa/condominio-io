import { describe, expect, it } from 'vitest';
import { audiencesFrom, choiceFrom, notificationHref } from '@/lib/api/community';
import type { Notification } from '@/lib/api/types';

function notification(type: string): Notification {
  return {
    id: 'n1',
    type,
    payload: { resourceId: 'c1', condominiumId: 'cond-1' },
    read: false,
    createdAt: '2030-01-01T12:00:00.000Z',
  };
}

describe('público do comunicado', () => {
  it('condomínio inteiro vira um destino só', () => {
    expect(audiencesFrom({ kind: 'condominium' })).toEqual([{ scope: 'CONDOMINIUM' }]);
  });

  it('blocos e unidades viram um destino por alvo, e voltam para a mesma escolha', () => {
    const blocks = audiencesFrom({ kind: 'blocks', ids: ['b1', 'b2'] });
    const units = audiencesFrom({ kind: 'units', ids: ['u1'] });

    expect(blocks).toEqual([
      { scope: 'BLOCK', targetId: 'b1' },
      { scope: 'BLOCK', targetId: 'b2' },
    ]);
    expect(choiceFrom(blocks)).toEqual({ kind: 'blocks', ids: ['b1', 'b2'] });
    expect(choiceFrom(units)).toEqual({ kind: 'units', ids: ['u1'] });
  });

  it('seleção vazia de blocos não gera destino, e a tela pede ao menos um', () => {
    expect(audiencesFrom({ kind: 'blocks', ids: [] })).toEqual([]);
  });
});

describe('notificationHref', () => {
  it('leva o comunicado para a página dele, e reserva e pedido para as listas deles', () => {
    expect(notificationHref(notification('communication.published'))).toBe('/comunicados/c1');
    expect(notificationHref(notification('reservation.approved'))).toBe('/reservas');
    expect(notificationHref(notification('people.request.created'))).toBe('/pedidos');
    expect(notificationHref(notification('people.request.reviewed'))).toBe('/pedidos');
  });

  it('tipo sem tela própria fica só na lista', () => {
    expect(notificationHref(notification('tipo.novo'))).toBeUndefined();
  });
});
