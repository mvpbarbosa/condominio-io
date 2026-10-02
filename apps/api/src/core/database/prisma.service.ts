import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';
import type { EnvironmentVariables } from '../config/env.validation';

export type TransactionClient = Omit<
  PrismaClient,
  '$connect' | '$disconnect' | '$transaction' | '$extends' | '$on' | '$use'
>;

// Conexão aberta sob demanda: a API sobe sem banco e o readiness reporta a indisponibilidade.
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  private readonly transaction = new AsyncLocalStorage<TransactionClient>();

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    super({
      adapter: new PrismaPg({
        connectionString: config.get('DATABASE_URL', { infer: true }),
        connectionTimeoutMillis: 5000,
      }),
    });
  }

  // Repositórios usam este cliente: dentro de runInTransaction ele é o cliente da transação,
  // fora dela é o próprio PrismaClient (ADR-0010).
  client(): TransactionClient {
    return this.transaction.getStore() ?? this;
  }

  runInTransaction<T>(operation: () => Promise<T>): Promise<T> {
    if (this.transaction.getStore()) {
      return operation();
    }
    return this.$transaction((tx) => this.transaction.run(tx, operation));
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
