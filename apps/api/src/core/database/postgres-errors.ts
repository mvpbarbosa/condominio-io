// Com o adapter pg, o Prisma 7 entrega o erro do Postgres em meta.driverAdapterError.cause, com o
// SQLSTATE em code e o nome da constraint na mensagem original.
interface DriverCause {
  code?: unknown;
  originalCode?: unknown;
  originalMessage?: unknown;
}

function driverCause(error: unknown): DriverCause | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const meta = (error as { meta?: { driverAdapterError?: { cause?: DriverCause } } }).meta;
  return meta?.driverAdapterError?.cause;
}

const EXCLUSION_VIOLATION = '23P01';

export function isExclusionViolation(error: unknown, constraint: string): boolean {
  const cause = driverCause(error);
  return (
    cause?.code === EXCLUSION_VIOLATION &&
    typeof cause.originalMessage === 'string' &&
    cause.originalMessage.includes(`"${constraint}"`)
  );
}

const UNIQUE_VIOLATION = '23505';

// No 23505 o adapter devolve o SQLSTATE em originalCode, com o nome do índice na mensagem.
export function isUniqueViolation(error: unknown, constraint: string): boolean {
  const cause = driverCause(error);
  return (
    cause?.originalCode === UNIQUE_VIOLATION &&
    typeof cause.originalMessage === 'string' &&
    cause.originalMessage.includes(`"${constraint}"`)
  );
}
