import type { Metadata } from 'next';
import { MembersPage } from './members-page';

export const metadata: Metadata = { title: 'Membros' };

export default function Page() {
  return <MembersPage />;
}
