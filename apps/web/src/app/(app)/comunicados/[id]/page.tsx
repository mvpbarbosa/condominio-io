import type { Metadata } from 'next';
import { CommunicationDetailView } from './communication-detail';

export const metadata: Metadata = { title: 'Comunicado' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CommunicationDetailView id={id} />;
}
