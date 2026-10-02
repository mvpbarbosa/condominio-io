import { Global, Module } from '@nestjs/common';
import { TRANSACTION_RUNNER } from '../../shared/application/transaction-runner';
import { PrismaTransactionRunner } from './prisma-transaction-runner';
import { PrismaService } from './prisma.service';

// Global: repositories de qualquer módulo recebem PrismaService por injeção, sem que os módulos
// de domínio precisem importar este módulo explicitamente.
@Global()
@Module({
  providers: [PrismaService, { provide: TRANSACTION_RUNNER, useClass: PrismaTransactionRunner }],
  exports: [PrismaService, TRANSACTION_RUNNER],
})
export class DatabaseModule {}
