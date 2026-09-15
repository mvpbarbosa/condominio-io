import { BadRequestException } from '@nestjs/common';
import { ErrorCode } from './error-code';

export interface FieldViolation {
  field: string;
  messages: string[];
}

export class RequestValidationException extends BadRequestException {
  constructor(details: FieldViolation[]) {
    super({ code: ErrorCode.VALIDATION_ERROR, message: 'Request validation failed', details });
  }
}
