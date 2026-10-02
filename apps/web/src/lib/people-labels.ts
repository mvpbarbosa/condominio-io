import type { BadgeTone } from '@/components/ui/surface';
import type { RelationType, RequestStatus } from './api/people';

export const RELATION_TYPES: { value: RelationType; label: string }[] = [
  { value: 'OWNER', label: 'Proprietário' },
  { value: 'RESIDENT', label: 'Morador' },
  { value: 'TENANT', label: 'Inquilino' },
  { value: 'DEPENDENT', label: 'Dependente' },
];

export function relationLabel(value: string): string {
  return RELATION_TYPES.find((item) => item.value === value)?.label ?? value;
}

export const REQUEST_STATUS: Record<RequestStatus, { label: string; tone: BadgeTone }> = {
  PENDING: { label: 'Aguardando análise', tone: 'warning' },
  APPROVED: { label: 'Aprovado', tone: 'success' },
  REJECTED: { label: 'Recusado', tone: 'danger' },
};

// A API guarda o telefone no formato internacional; na tela ele aparece como no Brasil.
export function formatPhone(phone: string): string {
  const match = /^\+55(\d{2})(\d{4,5})(\d{4})$/.exec(phone);
  return match ? `(${match[1]}) ${match[2]}-${match[3]}` : phone;
}

export function describeChange(payload: { fullName?: string; phone?: string }): string[] {
  return [
    ...(payload.fullName ? [`Nome: ${payload.fullName}`] : []),
    ...(payload.phone ? [`Telefone: ${formatPhone(payload.phone)}`] : []),
  ];
}
