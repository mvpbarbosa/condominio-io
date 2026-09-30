import { api } from './client';
import type { Page } from './types';

export interface UnitRow {
  id: string;
  identifier: string;
  blockId?: string;
  type: string;
  status: string;
}

const PAGE_LIMIT = 100;
const MAX_PAGES = 50;

// A API pagina em até 100 unidades; quem escolhe unidade numa tela precisa de todas.
export async function fetchAllUnits(condominiumId: string): Promise<UnitRow[]> {
  const rows: UnitRow[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await api<Page<UnitRow>>(`condominiums/${condominiumId}/units`, {
      query: { page, limit: PAGE_LIMIT, sort: 'identifier:asc' },
    });
    rows.push(...result.data);
    if (result.data.length < PAGE_LIMIT || rows.length >= result.meta.total) break;
  }
  return rows;
}

export function unitLabel(
  unit: { identifier: string; blockId?: string },
  blockNames: Map<string, string>,
): string {
  const block = unit.blockId ? blockNames.get(unit.blockId) : undefined;
  return block ? `${block} · ${unit.identifier}` : unit.identifier;
}
