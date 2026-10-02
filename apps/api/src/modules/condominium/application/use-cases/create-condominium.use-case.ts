import { Inject, Injectable } from '@nestjs/common';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/transaction-runner';
import { Cnpj } from '../../../../shared/domain/value-objects/cnpj';
import { Email } from '../../../../shared/domain/value-objects/email';
import { Phone } from '../../../../shared/domain/value-objects/phone';
import { TimeZone } from '../../../../shared/domain/value-objects/time-zone';
import { Condominium } from '../../domain/entities/condominium';
import { CondominiumDocumentTakenError, TenantNotActiveError } from '../../domain/errors';
import { Address, type AddressProps } from '../../domain/value-objects/address';
import {
  CONDOMINIUM_ROLE_PROVISIONER,
  type CondominiumRoleProvisioner,
} from '../ports/condominium-role-provisioner';
import {
  CONDOMINIUM_REPOSITORY,
  type CondominiumRepository,
} from '../ports/condominium.repository';
import { TENANT_REPOSITORY, type TenantRepository } from '../ports/tenant.repository';

export interface CreateCondominiumCommand {
  tenantId: string;
  name: string;
  legalName: string;
  document: string;
  address: AddressProps;
  phone?: string;
  email?: string;
  timezone?: string;
}

@Injectable()
export class CreateCondominiumUseCase {
  constructor(
    @Inject(CONDOMINIUM_REPOSITORY) private readonly condominiums: CondominiumRepository,
    @Inject(TENANT_REPOSITORY) private readonly tenants: TenantRepository,
    @Inject(CONDOMINIUM_ROLE_PROVISIONER) private readonly roles: CondominiumRoleProvisioner,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
  ) {}

  async execute(command: CreateCondominiumCommand): Promise<Condominium> {
    const document = Cnpj.create(command.document);
    const address = Address.create(command.address);
    const phone = command.phone ? Phone.create(command.phone) : undefined;
    const email = command.email ? Email.create(command.email) : undefined;
    const timezone = TimeZone.create(command.timezone);

    if (!(await this.tenants.isActive(command.tenantId))) {
      throw new TenantNotActiveError();
    }
    if (await this.condominiums.existsWithDocument(command.tenantId, document.digits)) {
      throw new CondominiumDocumentTakenError();
    }

    const condominium = Condominium.create({
      tenantId: command.tenantId,
      name: command.name,
      legalName: command.legalName,
      document,
      address,
      phone,
      email,
      timezone,
    });

    // Condomínio sem papel padrão deixaria o primeiro convite sem papel para atribuir, por isso
    // as duas escritas são uma só (ADR-0011).
    await this.transaction.run(async () => {
      await this.condominiums.save(condominium);
      await this.roles.provisionDefaultRoles(condominium.id);
    });

    return condominium;
  }
}
