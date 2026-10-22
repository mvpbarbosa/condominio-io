import { InvalidValueError } from '../../../../shared/domain/domain-error';

const MINUTES_PER_DAY = 1440;
const MINUTES_PER_YEAR = 525_600;
const MIN_DURATION = 15;
const FEE = /^\d{1,8}(\.\d{1,2})?$/;

export interface CancellationPolicy {
  allowCancellation: boolean;
  // Antecedência mínima, em minutos, para o solicitante cancelar sem precisar de administrador.
  minimumCancellationAdvance: number;
}

// Regras configuráveis do espaço (RN-033). Elas alimentam as policies de reserva; aqui só se
// garante que a combinação faz sentido.
export interface SpaceRules {
  capacity: number;
  guestLimit: number;
  approvalRequired: boolean;
  reservationDuration: number;
  minimumAdvance: number;
  maximumAdvance: number;
  cancellationPolicy: CancellationPolicy;
  reservationLimit?: number;
  // Taxa é só referência: cobrança acontece fora do sistema no MVP (RN-047). Texto decimal para
  // não passar por ponto flutuante.
  fee?: string;
}

// Mudança parcial das regras: campo ausente fica como está, e null tira a regra opcional (limite
// de reservas ou taxa), como no espaço criado sem ela.
export type SpaceRulesChanges = Partial<Omit<SpaceRules, 'reservationLimit' | 'fee'>> & {
  reservationLimit?: number | null;
  fee?: string | null;
};

export function applyRulesChanges(current: SpaceRules, changes: SpaceRulesChanges): SpaceRules {
  const { reservationLimit, fee, ...rest } = changes;
  return assertSpaceRules({
    ...current,
    ...rest,
    reservationLimit:
      reservationLimit === null ? undefined : (reservationLimit ?? current.reservationLimit),
    fee: fee === null ? undefined : (fee ?? current.fee),
  });
}

function integer(field: string, value: number, min: number, max: number): number {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new InvalidValueError(field, `precisa ser inteiro entre ${min} e ${max}`);
  }
  return value;
}

export function assertSpaceRules(rules: SpaceRules): SpaceRules {
  const capacity = integer('capacity', rules.capacity, 1, 10_000);
  const guestLimit = integer('guestLimit', rules.guestLimit, 0, capacity);
  const reservationDuration = integer(
    'reservationDuration',
    rules.reservationDuration,
    MIN_DURATION,
    MINUTES_PER_DAY,
  );
  const minimumAdvance = integer('minimumAdvance', rules.minimumAdvance, 0, MINUTES_PER_YEAR);
  const maximumAdvance = integer(
    'maximumAdvance',
    rules.maximumAdvance,
    Math.max(minimumAdvance, 1),
    MINUTES_PER_YEAR,
  );
  const minimumCancellationAdvance = integer(
    'cancellationPolicy.minimumCancellationAdvance',
    rules.cancellationPolicy.minimumCancellationAdvance,
    0,
    MINUTES_PER_YEAR,
  );
  const reservationLimit =
    rules.reservationLimit === undefined
      ? undefined
      : integer('reservationLimit', rules.reservationLimit, 1, 1_000);
  if (rules.fee !== undefined && !FEE.test(rules.fee)) {
    throw new InvalidValueError('fee', 'valor decimal com até 2 casas');
  }

  return {
    capacity,
    guestLimit,
    approvalRequired: rules.approvalRequired,
    reservationDuration,
    minimumAdvance,
    maximumAdvance,
    cancellationPolicy: {
      allowCancellation: rules.cancellationPolicy.allowCancellation,
      minimumCancellationAdvance,
    },
    reservationLimit,
    fee: rules.fee,
  };
}
