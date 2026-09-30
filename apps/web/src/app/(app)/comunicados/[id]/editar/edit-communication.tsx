'use client';

import { Alert } from '@/components/ui/surface';
import { useCommunication } from '@/lib/api/community';
import { useCondominium } from '@/lib/condominium-context';
import { CommunicationForm } from '../../communication-form';

export function EditCommunication({ id }: { id: string }) {
  const { membership } = useCondominium();
  const communication = useCommunication(membership?.condominiumId, id);

  if (communication.isPending) {
    return <p className="text-sm text-muted-foreground">Carregando...</p>;
  }
  if (!communication.data || communication.data.status !== 'DRAFT') {
    return <Alert tone="error">Só rascunho pode ser editado.</Alert>;
  }
  return <CommunicationForm existing={communication.data} />;
}
