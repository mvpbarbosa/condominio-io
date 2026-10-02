import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import { type Page, type PageRequest, pageOffset, toPage } from '../../../../core/pagination/page';
import type { Prisma } from '../../../../generated/prisma/client';
import type {
  MemberDirectory,
  MemberFilter,
  MemberView,
} from '../../application/ports/member-directory';
import type { MembershipStatus } from '../../domain/entities/condominium-membership';

const MEMBER_INCLUDE = {
  user: {
    select: { email: true, status: true, personId: true, person: { select: { fullName: true } } },
  },
  roles: { select: { role: { select: { id: true, name: true } } } },
} satisfies Prisma.CondominiumMembershipInclude;

type MemberRow = Prisma.CondominiumMembershipGetPayload<{ include: typeof MEMBER_INCLUDE }>;

function toMemberView(row: MemberRow): MemberView {
  return {
    membershipId: row.id,
    userId: row.userId,
    personId: row.user.personId,
    fullName: row.user.person.fullName,
    email: row.user.email,
    userStatus: row.user.status,
    status: row.status as MembershipStatus,
    roles: row.roles.map(({ role }) => role).sort((a, b) => a.name.localeCompare(b.name)),
    createdAt: row.createdAt,
  };
}

@Injectable()
export class PrismaMemberDirectory implements MemberDirectory {
  constructor(private readonly prisma: PrismaService) {}

  async findPage(filter: MemberFilter, page: PageRequest): Promise<Page<MemberView>> {
    const where: Prisma.CondominiumMembershipWhereInput = {
      condominiumId: filter.condominiumId,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.roleId ? { roles: { some: { roleId: filter.roleId } } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.client().condominiumMembership.findMany({
        where,
        include: MEMBER_INCLUDE,
        orderBy: [{ user: { person: { fullName: 'asc' } } }, { id: 'asc' }],
        skip: pageOffset(page),
        take: page.limit,
      }),
      this.prisma.client().condominiumMembership.count({ where }),
    ]);
    return toPage(rows.map(toMemberView), total, page);
  }

  async findOne(membershipId: string, condominiumId: string): Promise<MemberView | null> {
    const row = await this.prisma.client().condominiumMembership.findFirst({
      where: { id: membershipId, condominiumId },
      include: MEMBER_INCLUDE,
    });
    return row ? toMemberView(row) : null;
  }
}
