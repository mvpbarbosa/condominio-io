import type { Metadata } from 'next';
import { NotificationsPage } from './notifications-page';

export const metadata: Metadata = { title: 'Notificações' };

export default function Page() {
  return <NotificationsPage />;
}
