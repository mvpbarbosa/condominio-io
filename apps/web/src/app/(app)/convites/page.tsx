import type { Metadata } from 'next';
import { InvitationsPage } from './invitations-page';

export const metadata: Metadata = { title: 'Convites' };

export default function Page() {
  return <InvitationsPage />;
}
