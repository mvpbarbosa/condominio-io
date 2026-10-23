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

export class CommunicationImageInvalidError extends DomainError {
  readonly code = 'COMMUNICATION_IMAGE_INVALID';
  override readonly field = 'image';

  constructor(reason: string) {
    super(`Image is invalid: ${reason}`);
  }
}

export class CommunicationImageLimitError extends DomainError {
  readonly code = 'COMMUNICATION_IMAGE_LIMIT';

  constructor() {
    super('Communication already has the maximum number of images');
  }
}

export class CommunicationImageNotFoundError extends DomainError {
  readonly code = 'COMMUNICATION_IMAGE_NOT_FOUND';

  constructor() {
    super('Image not found in this communication');
  }
}

export class AudienceTargetNotFoundError extends DomainError {
  readonly code = 'AUDIENCE_TARGET_NOT_FOUND';
  override readonly field = 'audiences';

  constructor() {
    super('Audience target not found in this condominium');
  }
}
