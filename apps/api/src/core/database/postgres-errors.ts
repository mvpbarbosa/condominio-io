// Com o adapter pg, o Prisma 7 entrega o erro do Postgres em meta.driverAdapterError.cause, com o
// SQLSTATE em code e o nome da constraint na mensagem original.
interface DriverCause {
  code?: unknown;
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
