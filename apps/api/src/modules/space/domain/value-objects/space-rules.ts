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

// Como o dia vira horários reserváveis (ADR-0033): em blocos da duração configurada, ou cada
// faixa de funcionamento inteira como uma reserva só (o "dia inteiro" do salão de festas).
export enum ReservationMode {
  Fixed = 'FIXED',
  FullPeriod = 'FULL_PERIOD',
}

// Regras configuráveis do espaço (RN-033). Elas alimentam as policies de reserva; aqui só se
// garante que a combinação faz sentido.
export interface SpaceRules {
  capacity: number;
  guestLimit: number;
  approvalRequired: boolean;
  reservationMode: ReservationMode;
  // Só no modo de blocos: no período inteiro, a duração é a da faixa de funcionamento.
  reservationDuration?: number;
  minimumAdvance: number;
  maximumAdvance: number;
  cancellationPolicy: CancellationPolicy;
  reservationLimit?: number;
  // Taxa é só referência: cobrança acontece fora do sistema no MVP (RN-047). Texto decimal para
  // não passar por ponto flutuante.
  fee?: string;
}

// Espaço criado antes do modo existir, ou cliente que não informa o modo, reserva em blocos.
export type SpaceRulesInput = Omit<SpaceRules, 'reservationMode'> & {
  reservationMode?: ReservationMode;
};

// Mudança parcial das regras: campo ausente fica como está, e null tira a regra opcional (limite
// de reservas ou taxa), como no espaço criado sem ela.
export type SpaceRulesChanges = Partial<Omit<SpaceRules, 'reservationLimit' | 'fee'>> & {
  reservationLimit?: number | null;
  fee?: string | null;
};

export function applyRulesChanges(current: SpaceRules, changes: SpaceRulesChanges): SpaceRules {
  const { reservationLimit, fee, ...rest } = changes;
  const merged: SpaceRulesInput = {
    ...current,
    ...rest,
    reservationLimit:
      reservationLimit === null ? undefined : (reservationLimit ?? current.reservationLimit),
    fee: fee === null ? undefined : (fee ?? current.fee),
  };
  // Passar para o período inteiro descarta a duração dos blocos, que deixa de valer.
  if (merged.reservationMode === ReservationMode.FullPeriod) merged.reservationDuration = undefined;
  return assertSpaceRules(merged);
}

function integer(field: string, value: number, min: number, max: number): number {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new InvalidValueError(field, `precisa ser inteiro entre ${min} e ${max}`);
  }
  return value;
}

export function assertSpaceRules(rules: SpaceRulesInput): SpaceRules {
  const capacity = integer('capacity', rules.capacity, 1, 10_000);
  const guestLimit = integer('guestLimit', rules.guestLimit, 0, capacity);
  const reservationMode = rules.reservationMode ?? ReservationMode.Fixed;
  if (!Object.values(ReservationMode).includes(reservationMode)) {
    throw new InvalidValueError('reservationMode', 'use FIXED ou FULL_PERIOD');
  }
  const reservationDuration =
    reservationMode === ReservationMode.Fixed
      ? integer(
          'reservationDuration',
          rules.reservationDuration ?? Number.NaN,
          MIN_DURATION,
          MINUTES_PER_DAY,
        )
      : undefined;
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
    reservationMode,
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
