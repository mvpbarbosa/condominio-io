import type { Metadata } from 'next';
import { ResidentsPage } from './residents-page';

export const metadata: Metadata = { title: 'Moradores' };

export default function Page() {
  return <ResidentsPage />;
}
