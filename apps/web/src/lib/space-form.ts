import { moneyFromApi, moneyToApi } from './masks';

// A tela fala em horas e dias; a API recebe minutos. Os limites repetem os do domínio (RN-033)
// só para avisar antes de enviar: quem decide continua sendo a API.
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const MINUTES_PER_YEAR = 365 * MINUTES_PER_DAY;
const TIME = /^([01]\d|2[0-4]):[0-5]\d$/;

export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export const SPACE_TYPES = [
  { value: 'party_hall', label: 'Salão de festas' },
  { value: 'barbecue', label: 'Churrasqueira' },
  { value: 'court', label: 'Quadra' },
  { value: 'pool', label: 'Piscina' },
  { value: 'gym', label: 'Academia' },
  { value: 'game_room', label: 'Salão de jogos' },
  { value: 'other', label: 'Outro' },
];

export const DURATIONS = [
  { minutes: 30, label: '30 minutos' },
  { minutes: 60, label: '1 hora' },
  { minutes: 120, label: '2 horas' },
  { minutes: 180, label: '3 horas' },
  { minutes: 240, label: '4 horas' },
  { minutes: 360, label: '6 horas' },
  { minutes: 480, label: '8 horas' },
  { minutes: 720, label: '12 horas' },
  { minutes: MINUTES_PER_DAY, label: 'Dia inteiro' },
];

export function spaceTypeLabel(type: string): string {
  return SPACE_TYPES.find((item) => item.value === type)?.label ?? type;
}

export function durationLabel(minutes: number): string {
  const known = DURATIONS.find((item) => item.minutes === minutes);
  if (known) return known.label;
  return minutes % MINUTES_PER_HOUR === 0
    ? `${minutes / MINUTES_PER_HOUR} horas`
    : `${minutes} minutos`;
}

export interface ScheduleDay {
  open: boolean;
  startTime: string;
  endTime: string;
}

export interface SpaceFormValues {
  name: string;
  type: string;
  capacity: string;
  guestLimit: string;
  approvalRequired: boolean;
  duration: string;
  minimumAdvanceHours: string;
  maximumAdvanceDays: string;
  allowCancellation: boolean;
  cancellationHours: string;
  reservationLimit: string;
  fee: string;
  schedule: ScheduleDay[];
}

export interface NewSpace {
  name: string;
  type: string;
  capacity: number;
  guestLimit: number;
  approvalRequired: boolean;
  reservationDuration: number;
  minimumAdvance: number;
  maximumAdvance: number;
  cancellationPolicy: { allowCancellation: boolean; minimumCancellationAdvance: number };
  reservationLimit?: number;
  fee?: string;
  schedule: { weekday: number; startTime: string; endTime: string }[];
}

// Na edição, limite e taxa em branco tiram a regra: a API recebe null, porque campo ausente no
// PATCH mantém o valor atual.
export type SpaceChanges = Omit<NewSpace, 'schedule' | 'reservationLimit' | 'fee'> & {
  reservationLimit: number | null;
  fee: string | null;
};

export function changesFromRules(rules: Omit<NewSpace, 'schedule'>): SpaceChanges {
  return { ...rules, reservationLimit: rules.reservationLimit ?? null, fee: rules.fee ?? null };
}

export type SpaceFormField = Exclude<
  keyof SpaceFormValues,
  'approvalRequired' | 'allowCancellation'
>;
export type SpaceFormErrors = Partial<Record<SpaceFormField, string>>;

export function emptySpaceForm(): SpaceFormValues {
  return {
    name: '',
    type: SPACE_TYPES[0]?.value ?? 'other',
    capacity: '',
    guestLimit: '0',
    approvalRequired: false,
    duration: '240',
    minimumAdvanceHours: '24',
    maximumAdvanceDays: '60',
    allowCancellation: true,
    cancellationHours: '24',
    reservationLimit: '',
    fee: '',
    schedule: WEEKDAYS.map(() => ({ open: false, startTime: '10:00', endTime: '22:00' })),
  };
}

function minutesOf(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
}

function integer(value: string, min: number, max: number): number | undefined {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  return parsed >= min && parsed <= max ? parsed : undefined;
}

// Quantos horários a grade do dia oferece: blocos da duração a partir da abertura (ADR-0014).
export function slotsInDay(day: ScheduleDay, durationMinutes: number): number {
  if (!day.open || !TIME.test(day.startTime) || !TIME.test(day.endTime)) return 0;
  const span = minutesOf(day.endTime) - minutesOf(day.startTime);
  return span > 0 ? Math.floor(span / durationMinutes) : 0;
}

export function toNewSpace(values: SpaceFormValues): {
  space?: NewSpace;
  errors: SpaceFormErrors;
} {
  const errors: SpaceFormErrors = {};
  const name = values.name.trim();
  if (name.length < 2 || name.length > 80) errors.name = 'Use de 2 a 80 caracteres.';

  const capacity = integer(values.capacity, 1, 10_000);
  if (capacity === undefined) errors.capacity = 'Informe um número de 1 a 10.000.';
  const guestLimit = integer(values.guestLimit, 0, capacity ?? 10_000);
  if (guestLimit === undefined) {
    errors.guestLimit = 'Informe de 0 até a capacidade do espaço.';
  }

  const duration = Number(values.duration);
  const minimumAdvance = integer(values.minimumAdvanceHours, 0, MINUTES_PER_YEAR / 60);
  if (minimumAdvance === undefined) errors.minimumAdvanceHours = 'Informe as horas, até um ano.';
  const maximumAdvance = integer(values.maximumAdvanceDays, 1, 365);
  if (maximumAdvance === undefined) {
    errors.maximumAdvanceDays = 'Informe de 1 a 365 dias.';
  } else if (
    minimumAdvance !== undefined &&
    maximumAdvance * MINUTES_PER_DAY < minimumAdvance * MINUTES_PER_HOUR
  ) {
    errors.maximumAdvanceDays = 'Não pode ser menor que a antecedência mínima.';
  }

  const cancellation = values.allowCancellation
    ? integer(values.cancellationHours, 0, MINUTES_PER_YEAR / 60)
    : 0;
  if (cancellation === undefined) errors.cancellationHours = 'Informe as horas, até um ano.';

  const limit = values.reservationLimit.trim()
    ? integer(values.reservationLimit, 1, 1_000)
    : undefined;
  if (values.reservationLimit.trim() && limit === undefined) {
    errors.reservationLimit = 'Informe de 1 a 1.000, ou deixe em branco.';
  }

  const fee = values.fee.trim() ? moneyToApi(values.fee) : undefined;
  if (values.fee.trim() && !fee) errors.fee = 'Informe o valor em reais, como 150,00.';

  const openDays = values.schedule
    .map((day, weekday) => ({ ...day, weekday }))
    .filter((day) => day.open);
  if (openDays.length === 0) {
    errors.schedule = 'Abra o espaço em ao menos um dia da semana.';
  } else {
    const short = openDays.find((day) => slotsInDay(day, duration) === 0);
    if (short) {
      errors.schedule = `${WEEKDAYS[short.weekday]}: o horário precisa comportar ao menos uma reserva de ${durationLabel(duration).toLowerCase()}.`;
    }
  }

  if (Object.keys(errors).length > 0) return { errors };

  return {
    errors,
    space: {
      name,
      type: values.type,
      capacity: capacity as number,
      guestLimit: guestLimit as number,
      approvalRequired: values.approvalRequired,
      reservationDuration: duration,
      minimumAdvance: (minimumAdvance as number) * MINUTES_PER_HOUR,
      maximumAdvance: (maximumAdvance as number) * MINUTES_PER_DAY,
      cancellationPolicy: {
        allowCancellation: values.allowCancellation,
        minimumCancellationAdvance: (cancellation as number) * MINUTES_PER_HOUR,
      },
      ...(limit === undefined ? {} : { reservationLimit: limit }),
      ...(fee ? { fee } : {}),
      schedule: openDays.map((day) => ({
        weekday: day.weekday,
        startTime: day.startTime,
        endTime: day.endTime,
      })),
    },
  };
}

export interface SpaceView {
  name: string;
  type: string;
  capacity: number;
  guestLimit: number;
  approvalRequired: boolean;
  reservationDuration: number;
  minimumAdvance: number;
  maximumAdvance: number;
  cancellationPolicy: { allowCancellation: boolean; minimumCancellationAdvance: number };
  reservationLimit?: number;
  fee?: string;
  schedule: { weekday: number; startTime: string; endTime: string }[];
}

// Valor que não fecha em horas ou dias inteiros aparece com a fração, e a validação pede um número
// inteiro antes de salvar, em vez de arredondar a regra sem ninguém ver.
function inUnits(minutes: number, unit: number): string {
  const value = minutes / unit;
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

export function valuesFromSpace(space: SpaceView): {
  values: SpaceFormValues;
  scheduleLocked: boolean;
} {
  const byDay = WEEKDAYS.map((_, weekday) =>
    space.schedule
      .filter((entry) => entry.weekday === weekday)
      .sort((left, right) => left.startTime.localeCompare(right.startTime)),
  );
  return {
    scheduleLocked: byDay.some((entries) => entries.length > 1),
    values: {
      name: space.name,
      type: space.type,
      capacity: String(space.capacity),
      guestLimit: String(space.guestLimit),
      approvalRequired: space.approvalRequired,
      duration: String(space.reservationDuration),
      minimumAdvanceHours: inUnits(space.minimumAdvance, MINUTES_PER_HOUR),
      maximumAdvanceDays: inUnits(space.maximumAdvance, MINUTES_PER_DAY),
      allowCancellation: space.cancellationPolicy.allowCancellation,
      cancellationHours: inUnits(
        space.cancellationPolicy.minimumCancellationAdvance,
        MINUTES_PER_HOUR,
      ),
      reservationLimit: space.reservationLimit === undefined ? '' : String(space.reservationLimit),
      fee: moneyFromApi(space.fee),
      schedule: byDay.map(([first]) =>
        first
          ? { open: true, startTime: first.startTime, endTime: first.endTime }
          : { open: false, startTime: '10:00', endTime: '22:00' },
      ),
    },
  };
}

// Campo que a API recusou (details da resposta) para o campo do formulário que o mostra.
export function formFieldOf(apiField: string): SpaceFormField | undefined {
  const map: Record<string, SpaceFormField> = {
    name: 'name',
    type: 'type',
    capacity: 'capacity',
    guestLimit: 'guestLimit',
    reservationDuration: 'duration',
    minimumAdvance: 'minimumAdvanceHours',
    maximumAdvance: 'maximumAdvanceDays',
    'cancellationPolicy.minimumCancellationAdvance': 'cancellationHours',
    reservationLimit: 'reservationLimit',
    fee: 'fee',
    schedule: 'schedule',
    weekday: 'schedule',
    startTime: 'schedule',
    endTime: 'schedule',
  };
  return map[apiField];
}
