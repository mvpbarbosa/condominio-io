import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root';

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

  suspend(): void {
    this.props = { ...this.props, status: MembershipStatus.Suspended };
  }

  reactivate(): void {
    this.props = { ...this.props, status: MembershipStatus.Active };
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
