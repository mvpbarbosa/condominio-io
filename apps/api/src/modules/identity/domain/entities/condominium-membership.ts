import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { MembershipReactivated } from '../events/membership-reactivated.event';
import { MembershipRolesChanged } from '../events/membership-roles-changed.event';
import { MembershipSuspended } from '../events/membership-suspended.event';

export enum MembershipStatus {
  Active = 'ACTIVE',
  Suspended = 'SUSPENDED',
}

export interface MembershipProps {
  userId: string;
  condominiumId: string;
  status: MembershipStatus;
  roleIds: string[];
}

export interface CreateMembershipInput {
  id?: string;
  userId: string;
  condominiumId: string;
  roleIds?: string[];
}

// Vínculo do usuário com um condomínio, o que permite papéis diferentes por condomínio (RN-061).
export class CondominiumMembership extends AggregateRoot {
  private constructor(
    id: string,
    private props: MembershipProps,
  ) {
    super(id);
  }

  static create(input: CreateMembershipInput): CondominiumMembership {
    return new CondominiumMembership(input.id ?? randomUUID(), {
      userId: input.userId,
      condominiumId: input.condominiumId,
      status: MembershipStatus.Active,
      roleIds: [...new Set(input.roleIds ?? [])],
    });
  }

  static restore(id: string, props: MembershipProps): CondominiumMembership {
    return new CondominiumMembership(id, { ...props, roleIds: [...new Set(props.roleIds)] });
  }

  assignRole(roleId: string): void {
    if (this.props.roleIds.includes(roleId)) return;
    this.props = { ...this.props, roleIds: [...this.props.roleIds, roleId] };
  }

  removeRole(roleId: string): void {
    this.props = { ...this.props, roleIds: this.props.roleIds.filter((id) => id !== roleId) };
  }

  // Membro sem papel ficaria no condomínio sem poder nada; tirar o acesso é suspender.
  replaceRoles(roleIds: string[], now: Date = new Date()): void {
    const after = [...new Set(roleIds)].sort();
    if (after.length === 0) {
      throw new InvalidValueError('roleIds', 'informe ao menos um papel');
    }
    const before = [...this.props.roleIds].sort();
    if (before.length === after.length && before.every((id, index) => id === after[index])) return;

    this.props = { ...this.props, roleIds: after };
    this.record(
      new MembershipRolesChanged(
        this.id,
        this.props.condominiumId,
        this.props.userId,
        before,
        after,
        now,
      ),
    );
  }

  suspend(now: Date = new Date()): void {
    if (this.props.status === MembershipStatus.Suspended) return;
    this.props = { ...this.props, status: MembershipStatus.Suspended };
    this.record(new MembershipSuspended(this.id, this.props.condominiumId, this.props.userId, now));
  }

  reactivate(now: Date = new Date()): void {
    if (this.props.status === MembershipStatus.Active) return;
    this.props = { ...this.props, status: MembershipStatus.Active };
    this.record(
      new MembershipReactivated(this.id, this.props.condominiumId, this.props.userId, now),
    );
  }

  hasRole(roleId: string): boolean {
    return this.props.roleIds.includes(roleId);
  }

  get isActive(): boolean {
    return this.props.status === MembershipStatus.Active;
  }

  get userId(): string {
    return this.props.userId;
  }

  get condominiumId(): string {
    return this.props.condominiumId;
  }

  get status(): MembershipStatus {
    return this.props.status;
  }

  get roleIds(): readonly string[] {
    return this.props.roleIds;
  }
}
