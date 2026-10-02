import type { Metadata } from 'next';
import { ReservationsPage } from './reservations-page';

export const metadata: Metadata = { title: 'Reservas' };

export default function Page() {
  return <ReservationsPage />;
}
