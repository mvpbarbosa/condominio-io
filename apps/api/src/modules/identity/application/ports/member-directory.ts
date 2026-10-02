import type { Page, PageRequest } from '../../../../core/pagination/page';
import type { MembershipStatus } from '../../domain/entities/condominium-membership';

export const MEMBER_DIRECTORY = Symbol('MemberDirectory');

// Leitura para quem administra papéis: nome e email identificam o membro, sem CPF nem telefone.
export interface MemberView {
  membershipId: string;
  userId: string;
  // Pessoa por trás do acesso: é com ela que o vínculo com a unidade é feito.
  personId: string;
  fullName: string;
  email: string;
  userStatus: string;
  status: MembershipStatus;
  roles: { id: string; name: string }[];
  createdAt: Date;
}

export interface MemberFilter {
  condominiumId: string;
  status?: MembershipStatus;
  roleId?: string;
}

export interface MemberDirectory {
  findPage(filter: MemberFilter, page: PageRequest): Promise<Page<MemberView>>;
  findOne(membershipId: string, condominiumId: string): Promise<MemberView | null>;
}
