import type { Metadata } from 'next';
import { NewSpaceForm } from './new-space-form';

export const metadata: Metadata = { title: 'Novo espaço' };

export default function Page() {
  return <NewSpaceForm />;
}
