import type { Page, PageRequest } from '../../../../core/pagination/page';
import { toPage } from '../../../../core/pagination/page';
import { Cnpj } from '../../../../shared/domain/value-objects/cnpj';
import { Condominium } from '../../domain/entities/condominium';
import type { Block } from '../../domain/entities/block';
import type { Unit } from '../../domain/entities/unit';
import { Address, type AddressProps } from '../../domain/value-objects/address';
import type { BlockRepository } from '../ports/block.repository';
import type { CondominiumRoleProvisioner } from '../ports/condominium-role-provisioner';
import type { CondominiumRepository } from '../ports/condominium.repository';
import type { TenantRepository } from '../ports/tenant.repository';
import type { UnitFilter, UnitRepository } from '../ports/unit.repository';

export const VALID_DOCUMENT = '11.222.333/0001-81';

export const ADDRESS_INPUT: AddressProps = {
  street: 'Rua das Palmeiras',
  number: '1000',
  district: 'Centro',
  city: 'São Paulo',
  state: 'SP',
  zipCode: '01311000',
};

export function sampleCondominium(overrides: { id?: string; tenantId?: string } = {}): Condominium {
  return Condominium.create({
    id: overrides.id ?? 'cond-1',
    tenantId: overrides.tenantId ?? 'tenant-1',
    name: 'Residencial Boa Vista',
    legalName: 'Condomínio Residencial Boa Vista LTDA',
    document: Cnpj.create(VALID_DOCUMENT),
    address: Address.create(ADDRESS_INPUT),
  });
}

export class InMemoryCondominiumRepository implements CondominiumRepository {
  readonly saved: Condominium[] = [];

  constructor(private readonly condominiums: Condominium[] = []) {}

  findByIdForTenant(id: string, tenantId: string): Promise<Condominium | null> {
    const found = this.condominiums.find(
      (condominium) => condominium.id === id && condominium.tenantId === tenantId,
    );
    return Promise.resolve(found ?? null);
  }

  existsWithDocument(tenantId: string, document: string): Promise<boolean> {
    return Promise.resolve(
      this.condominiums.some(
        (condominium) =>
          condominium.tenantId === tenantId && condominium.document.digits === document,
      ),
    );
  }

  save(condominium: Condominium): Promise<void> {
    this.condominiums.push(condominium);
    this.saved.push(condominium);
    return Promise.resolve();
  }
}

export class InMemoryBlockRepository implements BlockRepository {
  readonly saved: Block[] = [];

  constructor(private readonly blocks: Block[] = []) {}

  findByIdForCondominium(id: string, condominiumId: string): Promise<Block | null> {
    const found = this.blocks.find(
      (block) => block.id === id && block.condominiumId === condominiumId,
    );
    return Promise.resolve(found ?? null);
  }

  findByCondominium(condominiumId: string): Promise<Block[]> {
    return Promise.resolve(this.blocks.filter((block) => block.condominiumId === condominiumId));
  }

  countByCondominium(condominiumId: string): Promise<number> {
    return Promise.resolve(
      this.blocks.filter((block) => block.condominiumId === condominiumId).length,
    );
  }

  existsWithName(condominiumId: string, name: string): Promise<boolean> {
    return Promise.resolve(
      this.blocks.some((block) => block.condominiumId === condominiumId && block.name === name),
    );
  }

  save(block: Block): Promise<void> {
    this.blocks.push(block);
    this.saved.push(block);
    return Promise.resolve();
  }
}

export class InMemoryUnitRepository implements UnitRepository {
  readonly saved: Unit[] = [];
  readonly locks: string[] = [];

  constructor(readonly units: Unit[] = []) {}

  findByIdForCondominium(id: string, condominiumId: string): Promise<Unit | null> {
    const found = this.units.find((unit) => unit.id === id && unit.condominiumId === condominiumId);
    return Promise.resolve(found ?? null);
  }

  findManyForCondominium(ids: string[], condominiumId: string): Promise<Unit[]> {
    return Promise.resolve(
      this.units.filter((unit) => ids.includes(unit.id) && unit.condominiumId === condominiumId),
    );
  }

  deleteMany(ids: string[], condominiumId: string): Promise<void> {
    const remaining = this.units.filter(
      (unit) => !(ids.includes(unit.id) && unit.condominiumId === condominiumId),
    );
    this.units.splice(0, this.units.length, ...remaining);
    return Promise.resolve();
  }

  existsWithIdentifier(
    condominiumId: string,
    blockId: string | undefined,
    identifier: string,
  ): Promise<boolean> {
    return Promise.resolve(
      this.units.some(
        (unit) =>
          unit.condominiumId === condominiumId &&
          unit.blockId === blockId &&
          unit.identifier === identifier,
      ),
    );
  }

  findIdentifiers(
    condominiumId: string,
    blockId: string | undefined,
    identifiers: string[],
  ): Promise<string[]> {
    return Promise.resolve(
      this.units
        .filter(
          (unit) =>
            unit.condominiumId === condominiumId &&
            unit.blockId === blockId &&
            identifiers.includes(unit.identifier),
        )
        .map((unit) => unit.identifier),
    );
  }

  lockStructure(condominiumId: string): Promise<void> {
    this.locks.push(condominiumId);
    return Promise.resolve();
  }

  assignUnitsWithoutBlock(condominiumId: string, blockId: string): Promise<number> {
    const orphans = this.units.filter(
      (unit) => unit.condominiumId === condominiumId && unit.blockId === undefined,
    );
    orphans.forEach((unit) => unit.moveTo(blockId));
    return Promise.resolve(orphans.length);
  }

  findPage(filter: UnitFilter, page: PageRequest): Promise<Page<Unit>> {
    const matching = this.units.filter(
      (unit) =>
        unit.condominiumId === filter.condominiumId &&
        (filter.blockId === undefined || unit.blockId === filter.blockId),
    );
    const start = (page.page - 1) * page.limit;
    return Promise.resolve(
      toPage(matching.slice(start, start + page.limit), matching.length, page),
    );
  }

  save(unit: Unit): Promise<void> {
    const index = this.units.findIndex((item) => item.id === unit.id);
    if (index >= 0) this.units[index] = unit;
    else this.units.push(unit);
    this.saved.push(unit);
    return Promise.resolve();
  }

  async saveMany(units: Unit[]): Promise<void> {
    for (const unit of units) await this.save(unit);
  }
}

export class FakeTenantRepository implements TenantRepository {
  constructor(private readonly active = true) {}

  isActive(): Promise<boolean> {
    return Promise.resolve(this.active);
  }
}

export class RecordingRoleProvisioner implements CondominiumRoleProvisioner {
  readonly provisioned: string[] = [];

  constructor(private readonly failure?: Error) {}

  provisionDefaultRoles(condominiumId: string): Promise<void> {
    if (this.failure) return Promise.reject(this.failure);
    this.provisioned.push(condominiumId);
    return Promise.resolve();
  }
}
