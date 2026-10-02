import { Cnpj } from '../../../../shared/domain/value-objects/cnpj';
import { Email } from '../../../../shared/domain/value-objects/email';
import { Phone } from '../../../../shared/domain/value-objects/phone';
import { TimeZone } from '../../../../shared/domain/value-objects/time-zone';
import { Block } from '../../domain/entities/block';
import { Condominium, CondominiumStatus } from '../../domain/entities/condominium';
import { Unit, UnitStatus, UnitType } from '../../domain/entities/unit';
import { Address, type AddressProps } from '../../domain/value-objects/address';

export interface CondominiumRow {
  id: string;
  tenantId: string;
  name: string;
  legalName: string;
  document: string;
  phone: string | null;
  email: string | null;
  address: unknown;
  settings: unknown;
  timezone: string;
  status: string;
}

export interface BlockRow {
  id: string;
  condominiumId: string;
  name: string;
}

export interface UnitRow {
  id: string;
  condominiumId: string;
  blockId: string | null;
  identifier: string;
  type: string;
  status: string;
}

export function toCondominium(row: CondominiumRow): Condominium {
  return Condominium.restore(row.id, {
    tenantId: row.tenantId,
    name: row.name,
    legalName: row.legalName,
    document: Cnpj.create(row.document),
    address: Address.create(row.address as AddressProps),
    status: row.status as CondominiumStatus,
    timezone: TimeZone.create(row.timezone),
    phone: row.phone ? Phone.create(row.phone) : undefined,
    email: row.email ? Email.create(row.email) : undefined,
    settings: (row.settings ?? {}) as Record<string, unknown>,
  });
}

export function toBlock(row: BlockRow): Block {
  return Block.restore(row.id, { condominiumId: row.condominiumId, name: row.name });
}

export function toUnit(row: UnitRow): Unit {
  return Unit.restore(row.id, {
    condominiumId: row.condominiumId,
    blockId: row.blockId ?? undefined,
    identifier: row.identifier,
    type: row.type as UnitType,
    status: row.status as UnitStatus,
  });
}
