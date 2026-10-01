import type { Metadata } from 'next';
import { PlansPage } from './plans-page';

export const metadata: Metadata = { title: 'Planos' };

export default function Page() {
  return <PlansPage />;
}
