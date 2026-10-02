import type { Metadata } from 'next';
import { StructurePage } from './structure-page';

export const metadata: Metadata = { title: 'Estrutura' };

export default function Page() {
  return <StructurePage />;
}
