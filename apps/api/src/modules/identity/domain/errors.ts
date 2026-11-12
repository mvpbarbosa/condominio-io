import { DomainError } from '../../../shared/domain/domain-error';

export class UserBlockedError extends DomainError {
  readonly code = 'USER_BLOCKED';

  constructor() {
    super('User is blocked');
  }
}

export class UserNotActiveError extends DomainError {
  readonly code = 'USER_NOT_ACTIVE';

  constructor() {
    super('User is not active');
  }
}

// Mensagem única para email inexistente, senha errada e conta inapta: não revela se o email
// existe nem por que o acesso falhou.
export class InvalidCredentialsError extends DomainError {
  readonly code = 'INVALID_CREDENTIALS';

  constructor() {
    super('Invalid credentials');
  }
}

// Fora do 401 de propósito: quem chama já está autenticado, e 401 faria o cliente tratar a senha
// errada como sessão vencida.
export class CurrentPasswordInvalidError extends DomainError {
  readonly code = 'CURRENT_PASSWORD_INVALID';

  constructor() {
    super('Current password does not match');
  }
}

export class SessionInvalidError extends DomainError {
  readonly code = 'SESSION_INVALID';

  constructor() {
    super('Session is invalid or expired');
  }
}

// Token já rotacionado reapresentado: indica vazamento, então a família toda é revogada.
export class SessionReuseDetectedError extends DomainError {
  readonly code = 'SESSION_REUSE_DETECTED';

  constructor() {
    super('Session reuse detected');
  }
}

export class RoleNameTakenError extends DomainError {
  readonly code = 'ROLE_NAME_TAKEN';

  constructor() {
    super('Role name already used in this condominium');
  }
}

// Papel de condomínio não recebe permissão de plataforma, e vice-versa (RN-071/072).
export class RolePermissionScopeError extends DomainError {
  readonly code = 'ROLE_PERMISSION_SCOPE';

  constructor(message: string) {
    super(message);
  }
}

export class SystemRoleImmutableError extends DomainError {
  readonly code = 'SYSTEM_ROLE_IMMUTABLE';

  constructor() {
    super('System default role cannot be changed');
  }
}

export class InvitationInvalidError extends DomainError {
  readonly code = 'INVITATION_INVALID';

  constructor() {
    super('Invitation is invalid');
  }
}

export class InvitationExpiredError extends DomainError {
  readonly code = 'INVITATION_EXPIRED';

  constructor() {
    super('Invitation has expired');
  }
}

export class EmailAlreadyRegisteredError extends DomainError {
  readonly code = 'EMAIL_ALREADY_REGISTERED';

  constructor() {
    super('Email already registered');
  }
}

export class InvitationCpfMismatchError extends DomainError {
  readonly code = 'INVITATION_CPF_MISMATCH';

  constructor() {
    super('The pending invitation for this email belongs to another CPF');
  }
}

// Cada pessoa tem no máximo um acesso (users.person_id é único).
export class PersonAlreadyHasAccessError extends DomainError {
  readonly code = 'PERSON_ALREADY_HAS_ACCESS';

  constructor() {
    super('The person with this CPF already has access with another email');
  }
}

// RN-065.
export class AdministrativeCapacityError extends DomainError {
  readonly code = 'ADMINISTRATIVE_CAPACITY_REQUIRED';

  constructor() {
    super('Condominium must keep an active member who manages roles');
  }
}

// Convidado ainda sem senha ou membro suspenso: a administração não manda link de nova senha.
export class PasswordResetNotAllowedError extends DomainError {
  readonly code = 'PASSWORD_RESET_NOT_ALLOWED';

  constructor() {
    super('Member has no active access with a password to reset');
  }
}

export class MemberNotFoundError extends DomainError {
  readonly code = 'MEMBER_NOT_FOUND';

  constructor() {
    super('Member not found');
  }
}

// Papel citado no corpo da requisição que não é do condomínio do contexto.
export class RoleNotFoundError extends DomainError {
  readonly code = 'ROLE_NOT_FOUND';

  constructor(override readonly field: string) {
    super('Role not found in this condominium');
  }
}

// Convidar já com papel é atribuir papel, então exige role.manage além de identity.invite.
export class RoleAssignmentForbiddenError extends DomainError {
  readonly code = 'ROLE_ASSIGNMENT_FORBIDDEN';

  constructor() {
    super('Assigning a role requires role.manage');
  }
}

// Tenant suspenso ou cancelado pela plataforma: o usuário não abre sessão nem usa o condomínio.
export class TenantAccessBlockedError extends DomainError {
  readonly code = 'TENANT_ACCESS_BLOCKED';

  constructor() {
    super('Tenant access is blocked');
  }
}

// Link de recuperação desconhecido, vencido ou já usado: a resposta não diz qual, porque o token é
// a única credencial da rota.
export class PasswordResetInvalidError extends DomainError {
  readonly code = 'PASSWORD_RESET_INVALID';

  constructor() {
    super('Password reset link is invalid or expired');
  }
}
