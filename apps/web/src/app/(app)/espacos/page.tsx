import type { Metadata } from 'next';
import { SpacesPage } from './spaces-page';

export const metadata: Metadata = { title: 'Espaços' };

export default function Page() {
  return <SpacesPage />;
}
