import { beforeEach, describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { ImmediateTransactionRunner } from '../../../identity/application/use-cases/invitation.fixtures';
import { CondominiumStatus } from '../../domain/entities/condominium';
import { CondominiumDocumentTakenError, TenantNotActiveError } from '../../domain/errors';
import {
  ADDRESS_INPUT,
  FakeTenantRepository,
  InMemoryCondominiumRepository,
  RecordingRoleProvisioner,
  VALID_DOCUMENT,
  sampleCondominium,
} from './condominium.fixtures';
import { CreateCondominiumUseCase } from './create-condominium.use-case';

const command = {
  tenantId: 'tenant-1',
  name: 'Residencial Boa Vista',
  legalName: 'Condomínio Residencial Boa Vista LTDA',
  document: VALID_DOCUMENT,
  address: ADDRESS_INPUT,
};

function setup(
  options: { existing?: ReturnType<typeof sampleCondominium>[]; tenantActive?: boolean } = {},
) {
  const condominiums = new InMemoryCondominiumRepository(options.existing ?? []);
  const roles = new RecordingRoleProvisioner();
  const transaction = new ImmediateTransactionRunner();
  const useCase = new CreateCondominiumUseCase(
    condominiums,
    new FakeTenantRepository(options.tenantActive ?? true),
    roles,
    transaction,
  );
  return { useCase, condominiums, roles, transaction };
}

describe('CreateCondominiumUseCase', () => {
  let context: ReturnType<typeof setup>;

  beforeEach(() => {
    context = setup();
  });

  it('cria o condomínio ativo com documento e endereço normalizados', async () => {
    const condominium = await context.useCase.execute(command);

    expect(condominium.status).toBe(CondominiumStatus.Active);
    expect(condominium.document.digits).toBe('11222333000181');
    expect(condominium.address.zipCode).toBe('01311000');
    expect(context.condominiums.saved).toHaveLength(1);
  });

  it('provisiona os papéis padrão na mesma transação do condomínio', async () => {
    const condominium = await context.useCase.execute(command);

    expect(context.roles.provisioned).toEqual([condominium.id]);
    expect(context.transaction.calls).toBe(1);
  });

  it('recusa documento repetido no tenant', async () => {
    const taken = setup({ existing: [sampleCondominium()] });

    await expect(taken.useCase.execute(command)).rejects.toBeInstanceOf(
      CondominiumDocumentTakenError,
    );
  });

  it('aceita o mesmo documento em outro tenant', async () => {
    const other = setup({ existing: [sampleCondominium({ tenantId: 'tenant-2' })] });

    await expect(other.useCase.execute(command)).resolves.toBeDefined();
  });

  it('recusa tenant inativo', async () => {
    const suspended = setup({ tenantActive: false });

    await expect(suspended.useCase.execute(command)).rejects.toBeInstanceOf(TenantNotActiveError);
  });

  it('valida CNPJ e endereço antes de tocar no repositório', async () => {
    await expect(
      context.useCase.execute({ ...command, document: '11222333000182' }),
    ).rejects.toBeInstanceOf(InvalidValueError);
    await expect(
      context.useCase.execute({ ...command, address: { ...ADDRESS_INPUT, state: 'XX' } }),
    ).rejects.toBeInstanceOf(InvalidValueError);
    expect(context.condominiums.saved).toHaveLength(0);
  });
});
