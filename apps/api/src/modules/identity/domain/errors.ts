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
