import { describe, expect, it } from 'vitest';
import {
  batchError,
  floorPatternError,
  floorRows,
  MAX_UNITS_PER_BATCH,
  sequenceIdentifiers,
  sequencePatternError,
} from '@/lib/structure';

describe('grade por andar', () => {
  it('numera andar e posição com dois dígitos, do último andar para o primeiro', () => {
    expect(floorRows({ firstFloor: 1, lastFloor: 3, perFloor: 2 })).toEqual([
      ['301', '302'],
      ['201', '202'],
      ['101', '102'],
    ]);
    expect(floorRows({ firstFloor: 12, lastFloor: 12, perFloor: 10 })[0]).toContain('1210');
  });

  it('recusa andar invertido, fora do limite ou não inteiro', () => {
    expect(floorPatternError({ firstFloor: 1, lastFloor: 10, perFloor: 4 })).toBeUndefined();
    expect(floorPatternError({ firstFloor: 5, lastFloor: 2, perFloor: 4 })).toMatch(/primeiro/);
    expect(floorPatternError({ firstFloor: 0, lastFloor: 2, perFloor: 4 })).toMatch(/1 a 999/);
    expect(floorPatternError({ firstFloor: 1, lastFloor: 2, perFloor: 100 })).toMatch(/1 a 99/);
    expect(floorPatternError({ firstFloor: 1, lastFloor: Number.NaN, perFloor: 4 })).toMatch(
      /inteiros/,
    );
  });
});

describe('numeração simples', () => {
  it('aplica o prefixo em maiúsculas, como a API grava', () => {
    expect(sequenceIdentifiers({ from: 1, to: 3, prefix: ' casa ' })).toEqual([
      'CASA 1',
      'CASA 2',
      'CASA 3',
    ]);
    expect(sequenceIdentifiers({ from: 9, to: 10, prefix: '' })).toEqual(['9', '10']);
  });

  it('recusa intervalo invertido e identificação acima de 20 caracteres', () => {
    expect(sequencePatternError({ from: 1, to: 10, prefix: 'Loja' })).toBeUndefined();
    expect(sequencePatternError({ from: 5, to: 1, prefix: '' })).toMatch(/fim/);
    expect(sequencePatternError({ from: 1, to: 2, prefix: 'Apartamento cobertura' })).toMatch(
      /20 caracteres/,
    );
  });
});

describe('tamanho do lote', () => {
  it('soma os blocos, como a API conta', () => {
    expect(batchError(10, 2)).toBeUndefined();
    expect(batchError(MAX_UNITS_PER_BATCH / 2, 2)).toBeUndefined();
    expect(batchError(MAX_UNITS_PER_BATCH / 2 + 1, 2)).toMatch(/no máximo/);
    expect(batchError(0, 1)).toMatch(/Nenhuma/);
    expect(batchError(5, 0)).toBeUndefined();
  });
});
