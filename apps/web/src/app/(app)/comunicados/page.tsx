import type { Metadata } from 'next';
import { CommunicationsPage } from './communications-page';

export const metadata: Metadata = { title: 'Comunicados' };

export default function Page() {
  return <CommunicationsPage />;
}
