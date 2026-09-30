import type { Metadata } from 'next';
import { NewReservationForm } from './new-reservation-form';

export const metadata: Metadata = { title: 'Nova reserva' };

export default function Page() {
  return <NewReservationForm />;
}
