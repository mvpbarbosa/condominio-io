import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { communicationReaches } from '../audience-reach.specification';
import { CommunicationAlreadyPublishedError } from '../errors';
import { type Audience, AudienceScope, Communication } from './communication';

const NOW = new Date('2026-09-29T12:00:00Z');

function draft(audiences: Audience[] = [{ scope: AudienceScope.Unit, targetId: 'unit-1' }]) {
  return Communication.draft({
    condominiumId: 'cond-1',
    title: '  Manutenção da piscina ',
    body: 'Fechada no sábado.',
    audiences,
    createdBy: 'user-1',
    now: NOW,
  });
}

describe('Communication', () => {
  it('nasce rascunho, com título aparado e sem evento', () => {
    const communication = draft();

    expect(communication.isPublished).toBe(false);
    expect(communication.title).toBe('Manutenção da piscina');
    expect(communication.pullDomainEvents()).toEqual([]);
  });

  it('recusa público vazio e destino sem alvo', () => {
    expect(() => draft([])).toThrow(InvalidValueError);
    expect(() => draft([{ scope: AudienceScope.Block }])).toThrow(InvalidValueError);
  });

  it('condomínio inteiro absorve os outros destinos e repetição é removida', () => {
    expect(
      draft([
        { scope: AudienceScope.Unit, targetId: 'unit-1' },
        { scope: AudienceScope.Condominium },
      ]).audiences,
    ).toEqual([{ scope: AudienceScope.Condominium }]);
    expect(
      draft([
        { scope: AudienceScope.Unit, targetId: 'unit-1' },
        { scope: AudienceScope.Unit, targetId: 'unit-1' },
      ]).audiences,
    ).toHaveLength(1);
  });

  it('publica uma vez e registra o evento', () => {
    const communication = draft();

    communication.publish(NOW);

    expect(communication.publishedAt).toEqual(NOW);
    expect(communication.pullDomainEvents().map((event) => event.name)).toEqual([
      'communication.published',
    ]);
    expect(() => communication.publish(NOW)).toThrow(CommunicationAlreadyPublishedError);
  });

  it('edita só enquanto rascunho, porque o público faz parte do ato de publicar', () => {
    const communication = draft();
    communication.edit({ title: 'Piscina fechada' });
    expect(communication.title).toBe('Piscina fechada');

    communication.publish(NOW);
    expect(() => communication.edit({ body: 'Outro texto' })).toThrow(
      CommunicationAlreadyPublishedError,
    );
  });
});

describe('communicationReaches (RN-055)', () => {
  const reach = { userId: 'user-9', unitIds: ['unit-1'], blockIds: ['block-1'] };

  it('alcança pelo condomínio, pelo bloco, pela unidade ou pelo próprio usuário', () => {
    expect(communicationReaches(draft([{ scope: AudienceScope.Condominium }]), reach)).toBe(true);
    expect(
      communicationReaches(draft([{ scope: AudienceScope.Block, targetId: 'block-1' }]), reach),
    ).toBe(true);
    expect(communicationReaches(draft(), reach)).toBe(true);
    expect(
      communicationReaches(draft([{ scope: AudienceScope.Users, targetId: 'user-9' }]), reach),
    ).toBe(true);
  });

  it('não alcança bloco, unidade ou usuário alheio', () => {
    expect(
      communicationReaches(
        draft([
          { scope: AudienceScope.Block, targetId: 'block-2' },
          { scope: AudienceScope.Unit, targetId: 'unit-2' },
          { scope: AudienceScope.Users, targetId: 'user-1' },
        ]),
        reach,
      ),
    ).toBe(false);
  });
});
