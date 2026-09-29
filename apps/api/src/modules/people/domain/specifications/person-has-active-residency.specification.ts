import type { PersonUnit } from '../entities/person-unit';

// docs/01 seção 5: a pessoa ocupa alguma unidade na data de referência.
export function personHasActiveResidency(links: PersonUnit[], on: Date): boolean {
  return links.some((link) => link.isOccupancy && link.isActiveOn(on));
}
