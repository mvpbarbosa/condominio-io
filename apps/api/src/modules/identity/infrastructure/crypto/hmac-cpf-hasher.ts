import { createHmac } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../../../core/config/env.validation';
import type { Cpf } from '../../../../shared/domain/value-objects/cpf';
import type { CpfHasher } from '../../application/ports/cpf-hasher';

// HMAC em vez de hash simples: o espaço de CPFs é pequeno o bastante para força bruta (ADR-0004).
@Injectable()
export class HmacCpfHasher implements CpfHasher {
  private readonly secret: string;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    this.secret = config.get('CPF_HASH_SECRET', { infer: true });
  }

  hash(cpf: Cpf): string {
    return createHmac('sha256', this.secret).update(cpf.digits).digest('hex');
  }
}
