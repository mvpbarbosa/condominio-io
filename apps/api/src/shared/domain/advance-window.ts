const MS_PER_MINUTE = 60_000;

export interface AdvanceRules {
  minimumAdvance: number;
  maximumAdvance: number;
}

// Faixa de antecedência em que um horário pode ser reservado (ReservationAdvancePolicy, docs/01
// seção 4). Fica em shared porque disponibilidade e reserva aplicam a mesma conta.
export function isWithinAdvance(rules: AdvanceRules, startAt: Date, now: Date): boolean {
  const minutesAhead = (startAt.getTime() - now.getTime()) / MS_PER_MINUTE;
  return minutesAhead >= rules.minimumAdvance && minutesAhead <= rules.maximumAdvance;
}
