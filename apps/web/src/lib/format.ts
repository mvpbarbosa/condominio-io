import type { BadgeTone } from '@/components/ui/surface';
import type { ReservationStatus } from './api/types';

// Hora de reserva e "hoje" sempre no fuso do condomínio, nunca no do navegador (ADR-0013).
export function formatDateTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone,
  }).format(new Date(iso));
}

export function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short', timeZone }).format(new Date(iso));
}

export function formatDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeZone }).format(new Date(iso));
}

// Data sem hora (vínculo com unidade) não passa por fuso: é o mesmo dia em qualquer lugar.
export function formatDateOnly(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

function localDay(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));
}

// Horário de reserva no fuso do condomínio. A faixa que passa da meia-noite diz que termina no dia
// seguinte, e a que fecha às 00:00 termina no próprio dia (ADR-0033).
export function formatSlot(startAt: string, endAt: string, timeZone: string): string {
  const start = formatTime(startAt, timeZone);
  const end = formatTime(endAt, timeZone);
  const lastMinute = new Date(new Date(endAt).getTime() - 60_000).toISOString();
  const sameDay = localDay(startAt, timeZone) === localDay(lastMinute, timeZone);
  if (sameDay && start === '00:00' && end === '00:00') return 'Dia inteiro';
  return sameDay ? `${start} às ${end}` : `${start} às ${end} do dia seguinte`;
}

export function formatPeriod(startAt: string, endAt: string, timeZone: string): string {
  return `${formatDate(startAt, timeZone)}, ${formatSlot(startAt, endAt, timeZone)}`;
}

export const RESERVATION_STATUS: Record<ReservationStatus, { label: string; tone: BadgeTone }> = {
  PENDING: { label: 'Aguardando aprovação', tone: 'warning' },
  CONFIRMED: { label: 'Confirmada', tone: 'success' },
  REJECTED: { label: 'Recusada', tone: 'danger' },
  CANCELLED: { label: 'Cancelada', tone: 'neutral' },
  EXPIRED: { label: 'Expirada', tone: 'neutral' },
  COMPLETED: { label: 'Concluída', tone: 'primary' },
};

const NOTIFICATION_LABELS: Record<string, string> = {
  'communication.published': 'Novo comunicado',
  'reservation.pending': 'Reserva aguardando aprovação',
  'reservation.approved': 'Reserva aprovada',
  'reservation.rejected': 'Reserva recusada',
  'reservation.cancelled': 'Reserva cancelada',
  'reservation.expired': 'Reserva expirada',
  'people.request.created': 'Novo pedido de alteração de dados',
  'people.request.reviewed': 'Pedido de alteração analisado',
};

export function notificationLabel(type: string): string {
  return NOTIFICATION_LABELS[type] ?? 'Atualização';
}

export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}
