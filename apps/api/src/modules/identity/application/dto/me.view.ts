export interface MembershipView {
  condominiumId: string;
  condominiumName: string;
  // Fuso do condomínio: hora de reserva e "hoje" aparecem nele, nunca no fuso do navegador.
  timezone: string;
  status: string;
  roleIds: readonly string[];
  roles: { id: string; name: string }[];
  // O que o usuário pode fazer no condomínio, para o cliente montar a navegação; o servidor
  // continua conferindo a permissão em cada requisição.
  permissions: string[];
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
  platformPermissions: string[];
}
