import type { Metadata } from 'next';
import { SpaceDetail } from './space-detail';

export const metadata: Metadata = { title: 'Espaço' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SpaceDetail id={id} />;
}
