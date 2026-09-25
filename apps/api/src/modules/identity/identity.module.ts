import { Module } from '@nestjs/common';
import { CPF_HASHER } from './application/ports/cpf-hasher';
import { HmacCpfHasher } from './infrastructure/crypto/hmac-cpf-hasher';

@Module({
  providers: [{ provide: CPF_HASHER, useClass: HmacCpfHasher }],
  exports: [CPF_HASHER],
})
export class IdentityModule {}
