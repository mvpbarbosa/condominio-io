import type { SpaceRules } from './space-rules';

const MS_PER_MINUTE = 60_000;

// Faixa de antecedência em que um horário pode ser reservado (ReservationAdvancePolicy, docs/01
// seção 4). Fica no domínio do espaço porque depende só das regras dele.
export function isWithinAdvance(rules: SpaceRules, startAt: Date, now: Date): boolean {
  const minutesAhead = (startAt.getTime() - now.getTime()) / MS_PER_MINUTE;
  return minutesAhead >= rules.minimumAdvance && minutesAhead <= rules.maximumAdvance;
}
