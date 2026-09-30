import type { Metadata } from 'next';
import { RequestsPage } from './requests-page';

export const metadata: Metadata = { title: 'Pedidos' };

export default function Page() {
  return <RequestsPage />;
}
