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

// "Dia inteiro" é o modo de período inteiro da API: cada faixa de funcionamento do dia vira uma
// reserva só, do horário que ela tiver (ADR-0033).
export const FULL_PERIOD = 'FULL_PERIOD';

export const DURATIONS = [
  { value: '30', label: '30 minutos' },
  { value: '60', label: '1 hora' },
  { value: '120', label: '2 horas' },
  { value: '180', label: '3 horas' },
  { value: '240', label: '4 horas' },
  { value: '360', label: '6 horas' },
  { value: '480', label: '8 horas' },
  { value: '720', label: '12 horas' },
  { value: FULL_PERIOD, label: 'Dia inteiro' },
];

export type ReservationMode = 'FIXED' | 'FULL_PERIOD';

export function spaceTypeLabel(type: string): string {
  return SPACE_TYPES.find((item) => item.value === type)?.label ?? type;
}

export function durationLabel(minutes: number): string {
  const known = DURATIONS.find((item) => item.value === String(minutes));
  if (known) return known.label;
  return minutes % MINUTES_PER_HOUR === 0
    ? `${minutes / MINUTES_PER_HOUR} horas`
    : `${minutes} minutos`;
}

export function reservationLength(space: {
  reservationMode?: ReservationMode;
  reservationDuration?: number;
}): string {
  return space.reservationMode === 'FULL_PERIOD' || space.reservationDuration === undefined
    ? 'Dia inteiro'
    : durationLabel(space.reservationDuration);
}

export interface ScheduleDay {
  open: boolean;
  // Só no dia inteiro: sem horário próprio, o dia vai de 00:00 a 24:00.
  allDay: boolean;
  startTime: string;
  endTime: string;
}

export interface SpaceFormValues {
  name: string;
  type: string;
  capacity: string;
  guestLimit: string;
  approvalRequired: boolean;
  // Minutos de cada bloco, ou FULL_PERIOD.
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
  reservationMode: ReservationMode;
  reservationDuration?: number;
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

const CLOSED_DAY: ScheduleDay = { open: false, allDay: true, startTime: '10:00', endTime: '22:00' };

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
    schedule: WEEKDAYS.map(() => ({ ...CLOSED_DAY })),
  };
}

function minutesOf(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
}

// A meia-noite é 24:00 quando fecha um horário e 00:00 quando abre o seguinte.
function timeOf(minutes: number, closing = false): string {
  const inDay = minutes % MINUTES_PER_DAY;
  const value = closing && inDay === 0 && minutes > 0 ? MINUTES_PER_DAY : inDay;
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

function integer(value: string, min: number, max: number): number | undefined {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  return parsed >= min && parsed <= max ? parsed : undefined;
}

// Minutos da faixa, como a API conta: fim antes do início termina no dia seguinte (ADR-0033).
export function spanOf(startTime: string, endTime: string): number {
  if (!TIME.test(startTime) || !TIME.test(endTime)) return 0;
  const start = minutesOf(startTime);
  const end = minutesOf(endTime);
  if (start >= MINUTES_PER_DAY) return 0;
  // 00:00 às 00:00 é o dia todo: o campo de hora não chega a 24:00.
  if (end === start) return start === 0 ? MINUTES_PER_DAY : 0;
  return end > start ? end - start : end + MINUTES_PER_DAY - start;
}

// 00:00 no fechamento é a meia-noite do próprio dia; antes do início e depois dela, é o dia seguinte.
export function crossesMidnight(startTime: string, endTime: string): boolean {
  const end = minutesOf(endTime);
  return spanOf(startTime, endTime) > 0 && end > 0 && end < minutesOf(startTime);
}

// Fechamento à meia-noite vai como 24:00, que a API lê como o fim do próprio dia.
function dayTimes(day: ScheduleDay, fullPeriod: boolean): { startTime: string; endTime: string } {
  if (fullPeriod && day.allDay) return { startTime: '00:00', endTime: '24:00' };
  return { startTime: day.startTime, endTime: day.endTime === '00:00' ? '24:00' : day.endTime };
}

// Quantos horários a grade do dia oferece: blocos da duração a partir da abertura (ADR-0014), ou
// a faixa inteira no dia inteiro.
export function slotsInDay(day: ScheduleDay, duration: string): number {
  if (!day.open) return 0;
  const fullPeriod = duration === FULL_PERIOD;
  const { startTime, endTime } = dayTimes(day, fullPeriod);
  const span = spanOf(startTime, endTime);
  if (span === 0) return 0;
  return fullPeriod ? 1 : Math.floor(span / Number(duration));
}

// Horários do dia, para a pessoa ver o que a grade oferece antes de salvar.
export function slotTimes(day: ScheduleDay, duration: string): string[] {
  const count = slotsInDay(day, duration);
  const fullPeriod = duration === FULL_PERIOD;
  const { startTime, endTime } = dayTimes(day, fullPeriod);
  if (count === 0) return [];
  if (fullPeriod) return [`${startTime} às ${endTime}`];
  const start = minutesOf(startTime);
  const step = Number(duration);
  return Array.from(
    { length: count },
    (_, index) => `${timeOf(start + index * step)} às ${timeOf(start + (index + 1) * step, true)}`,
  );
}

// Trocar a duração ajusta o fechamento de cada dia aberto a um número inteiro de horários, sem
// sobra no fim; dia que não comportava nenhum ganha um.
export function fitScheduleToDuration(schedule: ScheduleDay[], duration: string): ScheduleDay[] {
  if (duration === FULL_PERIOD) return schedule;
  const step = Number(duration);
  return schedule.map((day) => {
    if (!day.open) return day;
    const span = spanOf(day.startTime, day.endTime);
    const fitted = Math.max(1, Math.floor(span / step)) * step;
    if (fitted === span || fitted > MINUTES_PER_DAY) return day;
    // O campo de hora não mostra 24:00: a meia-noite vai como 00:00, que a tela lê como fim do dia.
    return { ...day, endTime: timeOf(minutesOf(day.startTime) + fitted) };
  });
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
    errors.guestLimit =
      capacity === undefined
        ? 'Informe de 0 até a capacidade do espaço.'
        : `Informe de 0 a ${capacity}: o limite não passa da capacidade.`;
  }

  const fullPeriod = values.duration === FULL_PERIOD;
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
    const short = openDays.find((day) => slotsInDay(day, values.duration) === 0);
    if (short) {
      errors.schedule = fullPeriod
        ? `${WEEKDAYS[short.weekday]}: o início e o fim precisam ser diferentes.`
        : `${WEEKDAYS[short.weekday]}: o horário precisa comportar ao menos uma reserva de ${durationLabel(duration).toLowerCase()}.`;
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
      reservationMode: fullPeriod ? 'FULL_PERIOD' : 'FIXED',
      ...(fullPeriod ? {} : { reservationDuration: duration }),
      minimumAdvance: (minimumAdvance as number) * MINUTES_PER_HOUR,
      maximumAdvance: (maximumAdvance as number) * MINUTES_PER_DAY,
      cancellationPolicy: {
        allowCancellation: values.allowCancellation,
        minimumCancellationAdvance: (cancellation as number) * MINUTES_PER_HOUR,
      },
      ...(limit === undefined ? {} : { reservationLimit: limit }),
      ...(fee ? { fee } : {}),
      schedule: openDays.map((day) => ({ weekday: day.weekday, ...dayTimes(day, fullPeriod) })),
    },
  };
}

export interface SpaceView {
  name: string;
  type: string;
  capacity: number;
  guestLimit: number;
  approvalRequired: boolean;
  reservationMode?: ReservationMode;
  reservationDuration?: number;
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
  const fullPeriod =
    space.reservationMode === 'FULL_PERIOD' || space.reservationDuration === undefined;
  return {
    scheduleLocked: byDay.some((entries) => entries.length > 1),
    values: {
      name: space.name,
      type: space.type,
      capacity: String(space.capacity),
      guestLimit: String(space.guestLimit),
      approvalRequired: space.approvalRequired,
      duration: fullPeriod ? FULL_PERIOD : String(space.reservationDuration),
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
          ? {
              open: true,
              allDay: first.startTime === '00:00' && first.endTime === '24:00',
              startTime: first.startTime,
              // O campo de hora não mostra 24:00; 00:00 no fechamento é a mesma meia-noite.
              endTime: first.endTime === '24:00' ? '00:00' : first.endTime,
            }
          : { ...CLOSED_DAY },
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
    reservationMode: 'duration',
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
