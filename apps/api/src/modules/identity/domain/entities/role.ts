import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { RolePermissionScopeError, SystemRoleImmutableError } from '../errors';
import { RolePermissionsChanged } from '../events/role-permissions-changed.event';
import { ALL_PERMISSION_KEYS, type PermissionKey, PLATFORM_PERMISSION_KEYS } from '../permissions';

const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 60;

export interface RoleProps {
  // Nulo significa papel global de plataforma (RN-071).
  condominiumId?: string;
  name: string;
  isSystemDefault: boolean;
  permissionKeys: PermissionKey[];
}

export interface CreateRoleInput {
  id?: string;
  condominiumId?: string;
  name: string;
  permissionKeys: PermissionKey[];
  isSystemDefault?: boolean;
}

function assertName(name: string): string {
  const normalized = name.trim().replace(/\s+/g, ' ');
  if (normalized.length < MIN_NAME_LENGTH || normalized.length > MAX_NAME_LENGTH) {
    throw new InvalidValueError('name', 'tamanho fora do permitido');
  }
  return normalized;
}

function assertPermissions(keys: PermissionKey[], isGlobal: boolean): PermissionKey[] {
  const unique = [...new Set(keys)];
  const unknown = unique.filter((key) => !ALL_PERMISSION_KEYS.includes(key));
  if (unknown.length > 0) {
    throw new InvalidValueError('permissions', 'chave fora do catálogo');
  }

  const platform = unique.filter((key) => PLATFORM_PERMISSION_KEYS.includes(key));
  if (isGlobal && platform.length !== unique.length) {
    throw new RolePermissionScopeError('Global role accepts only platform permissions');
  }
  if (!isGlobal && platform.length > 0) {
    throw new RolePermissionScopeError('Condominium role cannot hold platform permissions');
  }
  return unique;
}

export class Role extends AggregateRoot {
  private constructor(
    id: string,
    private props: RoleProps,
  ) {
    super(id);
  }

  static create(input: CreateRoleInput): Role {
    const isGlobal = input.condominiumId === undefined;
    return new Role(input.id ?? randomUUID(), {
      condominiumId: input.condominiumId,
      name: assertName(input.name),
      isSystemDefault: input.isSystemDefault ?? false,
      permissionKeys: assertPermissions(input.permissionKeys, isGlobal),
    });
  }

  static restore(id: string, props: RoleProps): Role {
    return new Role(id, props);
  }

  // Papéis padrão são a base da autorização: alterá-los mudaria o acesso de todo mundo que os usa.
  replacePermissions(keys: PermissionKey[], now: Date = new Date()): void {
    if (this.props.isSystemDefault) {
      throw new SystemRoleImmutableError();
    }
    const before = [...this.props.permissionKeys].sort();
    this.props = { ...this.props, permissionKeys: assertPermissions(keys, this.isGlobal) };
    const after = [...this.props.permissionKeys].sort();
    if (before.join() !== after.join()) {
      this.record(
        new RolePermissionsChanged(this.id, this.props.condominiumId, before, after, now),
      );
    }
  }

  get isGlobal(): boolean {
    return this.props.condominiumId === undefined;
  }

  get condominiumId(): string | undefined {
    return this.props.condominiumId;
  }

  get name(): string {
    return this.props.name;
  }

  get isSystemDefault(): boolean {
    return this.props.isSystemDefault;
  }

  get permissionKeys(): readonly PermissionKey[] {
    return this.props.permissionKeys;
  }
}
