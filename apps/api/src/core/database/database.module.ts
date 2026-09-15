import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

// Global: repositories de qualquer módulo recebem PrismaService por injeção, sem que os módulos
// de domínio precisem importar este módulo explicitamente.
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class DatabaseModule {}
