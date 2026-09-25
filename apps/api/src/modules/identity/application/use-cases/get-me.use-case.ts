import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { MembershipView, MeView } from '../dto/me.view';
import { MEMBERSHIP_REPOSITORY, type MembershipRepository } from '../ports/membership.repository';
import { PERSON_REPOSITORY, type PersonRepository } from '../ports/person.repository';
import { USER_REPOSITORY, type UserRepository } from '../ports/user.repository';

export interface GetMeQuery {
  userId: string;
  tenantId: string;
}

@Injectable()
export class GetMeUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(PERSON_REPOSITORY) private readonly people: PersonRepository,
    @Inject(MEMBERSHIP_REPOSITORY) private readonly memberships: MembershipRepository,
  ) {}

  async execute(query: GetMeQuery): Promise<MeView> {
    const user = await this.users.findByIdForTenant(query.userId, query.tenantId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const person = await this.people.findByIdForTenant(user.personId, query.tenantId);
    if (!person) {
      throw new NotFoundException('Person not found');
    }

    return {
      id: user.id,
      email: user.email.value,
      status: user.status,
      person: {
        id: person.id,
        fullName: person.fullName,
        phone: person.phone?.value,
        cpfLast4: person.cpfLast4,
      },
      memberships: await this.listMemberships(query.userId),
    };
  }

  async listMemberships(userId: string): Promise<MembershipView[]> {
    const memberships = await this.memberships.findActiveByUser(userId);
    return memberships.map((membership) => ({
      condominiumId: membership.condominiumId,
      status: membership.status,
      roleIds: membership.roleIds,
    }));
  }
}
