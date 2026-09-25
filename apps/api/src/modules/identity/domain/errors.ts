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
