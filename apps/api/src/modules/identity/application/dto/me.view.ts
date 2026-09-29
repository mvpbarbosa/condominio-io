export interface MembershipView {
  condominiumId: string;
  status: string;
  roleIds: readonly string[];
}

export interface MeView {
  id: string;
  email: string;
  status: string;
  person: {
    id: string;
    fullName: string;
    phone?: string;
    // Só os últimos dígitos: o CPF completo nunca sai da API (RN-023).
    cpfLast4?: string;
  };
  memberships: MembershipView[];
}
