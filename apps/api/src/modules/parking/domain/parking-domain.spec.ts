import { describe, expect, it } from 'vitest';
import { ParkingSpace, Vehicle } from './entities';

const NOW = new Date('2026-09-30T12:00:00Z');

describe('ParkingSpace', () => {
  it('normaliza o identificador e registra a criação', () => {
    const space = ParkingSpace.create({ condominiumId: 'cond-1', identifier: ' g-01 ', now: NOW });

    expect(space.identifier).toBe('G-01');
    expect(space.pullDomainEvents()).toMatchObject([
      { name: 'parking.space.created', after: { identifier: 'G-01', unitId: null } },
    ]);
  });

  it('liga e desliga a unidade registrando o antes e o depois, sem evento repetido', () => {
    const space = ParkingSpace.create({ condominiumId: 'cond-1', identifier: 'G-01', now: NOW });
    space.pullDomainEvents();

    space.assign('unit-1', NOW);
    space.assign('unit-1', NOW);
    space.assign(undefined, NOW);

    expect(space.unitId).toBeUndefined();
    expect(space.pullDomainEvents()).toMatchObject([
      { before: { unitId: null }, after: { unitId: 'unit-1' } },
      { before: { unitId: 'unit-1' }, after: { unitId: null } },
    ]);
  });

  it('recusa identificador vazio ou longo demais', () => {
    expect(() =>
      ParkingSpace.create({ condominiumId: 'cond-1', identifier: '  ', now: NOW }),
    ).toThrow(expect.objectContaining({ field: 'identifier' }));
    expect(() =>
      ParkingSpace.create({ condominiumId: 'cond-1', identifier: 'X'.repeat(21), now: NOW }),
    ).toThrow(expect.objectContaining({ field: 'identifier' }));
  });
});

describe('Vehicle', () => {
  it('normaliza a placa e descarta descrição vazia', () => {
    const vehicle = Vehicle.register({
      unitId: 'unit-1',
      plate: 'abc-1d23',
      model: ' Onix ',
      color: '   ',
      now: NOW,
    });

    expect(vehicle.plate.value).toBe('ABC1D23');
    expect(vehicle.model).toBe('Onix');
    expect(vehicle.color).toBeUndefined();
    expect(vehicle.pullDomainEvents()).toMatchObject([
      { name: 'parking.vehicle.registered', unitId: 'unit-1', plate: 'ABC1D23' },
    ]);
  });

  it('recusa placa em formato inesperado', () => {
    expect(() => Vehicle.register({ unitId: 'unit-1', plate: '12345', now: NOW })).toThrow(
      expect.objectContaining({ field: 'plate' }),
    );
  });

  it('remoção registra a placa que saiu', () => {
    const vehicle = Vehicle.register({ unitId: 'unit-1', plate: 'ABC1234', now: NOW });
    vehicle.pullDomainEvents();

    vehicle.remove(NOW);

    expect(vehicle.pullDomainEvents()).toMatchObject([
      { name: 'parking.vehicle.removed', plate: 'ABC1234' },
    ]);
  });
});
