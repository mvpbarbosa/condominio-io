'use client';

import { Alert, LoadingState, RetryAlert } from '@/components/ui/surface';
import { errorMessage } from '@/lib/api/client';
import { useCommunication } from '@/lib/api/community';
import { useCondominium } from '@/lib/condominium-context';
import { CommunicationForm } from '../../communication-form';
import { isMissing } from '../communication-detail';

export function EditCommunication({ id }: { id: string }) {
  const { membership } = useCondominium();
  const communication = useCommunication(membership?.condominiumId, id);

  if (communication.isPending) return <LoadingState />;
  if (communication.error && !isMissing(communication.error)) {
    return (
      <RetryAlert
        message={errorMessage(communication.error)}
        onRetry={() => void communication.refetch()}
      />
    );
  }
  if (!communication.data || communication.data.status !== 'DRAFT') {
    return <Alert tone="error">Só rascunho pode ser editado.</Alert>;
  }
  return <CommunicationForm existing={communication.data} />;
}
