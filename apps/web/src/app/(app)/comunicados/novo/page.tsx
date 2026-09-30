import type { Metadata } from 'next';
import { CommunicationForm } from '../communication-form';

export const metadata: Metadata = { title: 'Novo comunicado' };

export default function Page() {
  return <CommunicationForm />;
}
