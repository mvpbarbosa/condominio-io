export abstract class DomainError extends Error {
  abstract readonly code: string;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

// Mensagens nunca repetem o valor recebido, que pode ser dado pessoal (docs/06).
export class InvalidValueError extends DomainError {
  readonly code = 'VALIDATION_ERROR';

  constructor(
    readonly field: string,
    reason: string,
  ) {
    super(`${field} is invalid: ${reason}`);
  }
}
