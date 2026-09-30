import { DomainError } from '../../../shared/domain/domain-error';

export class CommunicationNotFoundError extends DomainError {
  readonly code = 'COMMUNICATION_NOT_FOUND';

  constructor() {
    super('Communication not found in this condominium');
  }
}

// Publicado é definitivo: título, corpo e público fazem parte do ato de publicar (docs/01).
export class CommunicationAlreadyPublishedError extends DomainError {
  readonly code = 'COMMUNICATION_ALREADY_PUBLISHED';

  constructor() {
    super('Communication was already published');
  }
}

export class AudienceTargetNotFoundError extends DomainError {
  readonly code = 'AUDIENCE_TARGET_NOT_FOUND';
  override readonly field = 'audiences';

  constructor() {
    super('Audience target not found in this condominium');
  }
}
