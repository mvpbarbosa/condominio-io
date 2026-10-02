import { describe, expect, it } from 'vitest';
import { CondominiumNotFoundError } from '../../domain/errors';
import { InMemoryCondominiumRepository, sampleCondominium } from './condominium.fixtures';
import { GetCondominiumUseCase } from './get-condominium.use-case';

describe('GetCondominiumUseCase', () => {
  it('devolve o condomínio do tenant', async () => {
    const useCase = new GetCondominiumUseCase(
      new InMemoryCondominiumRepository([sampleCondominium()]),
    );

    const condominium = await useCase.execute('cond-1', 'tenant-1');

    expect(condominium.id).toBe('cond-1');
  });

  it('não devolve condomínio de outro tenant, mesmo com id válido', async () => {
    const useCase = new GetCondominiumUseCase(
      new InMemoryCondominiumRepository([sampleCondominium()]),
    );

    await expect(useCase.execute('cond-1', 'tenant-2')).rejects.toBeInstanceOf(
      CondominiumNotFoundError,
    );
  });

  it('erra quando o condomínio não existe', async () => {
    const useCase = new GetCondominiumUseCase(new InMemoryCondominiumRepository());

    await expect(useCase.execute('cond-9', 'tenant-1')).rejects.toBeInstanceOf(
      CondominiumNotFoundError,
    );
  });
});
