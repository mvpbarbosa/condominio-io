export const TRANSACTION_RUNNER = Symbol('TransactionRunner');

// Use case que escreve em mais de uma tabela roda dentro de uma transação (docs/05).
export interface TransactionRunner {
  run<T>(operation: () => Promise<T>): Promise<T>;
}
