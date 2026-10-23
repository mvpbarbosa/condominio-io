'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { CommunicationImages } from './communication-images';
import { Button } from '@/components/ui/button';
import { Alert, Badge, Card, LoadingState, RetryAlert } from '@/components/ui/surface';
import { ApiError, errorMessage } from '@/lib/api/client';
import {
  useCommunication,
  useMarkResourceRead,
  usePublishCommunication,
} from '@/lib/api/community';
import { useCondominium } from '@/lib/condominium-context';
import { formatDateTime } from '@/lib/format';

// 404 e 403 dizem que o comunicado não é para esta pessoa; o resto é falha de carregamento.
export function isMissing(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 403);
}

export function CommunicationDetailView({ id }: { id: string }) {
  const { membership, can } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const timeZone = membership?.timezone ?? 'America/Sao_Paulo';
  const communication = useCommunication(condominiumId, id);
  const publish = usePublishCommunication(condominiumId);
  const confirm = useConfirm();
  const { mutate: markRead } = useMarkResourceRead();
  const published = communication.data?.status === 'PUBLISHED';

  useEffect(() => {
    if (published) markRead(id);
  }, [published, id, markRead]);

  if (communication.isPending) return <LoadingState />;
  if (!communication.data) {
    return isMissing(communication.error) ? (
      <Alert tone="error">Este comunicado não existe ou não é para você.</Alert>
    ) : (
      <RetryAlert
        message={errorMessage(communication.error)}
        onRetry={() => void communication.refetch()}
      />
    );
  }

  const item = communication.data;
  const draft = item.status === 'DRAFT';
  const failure = publish.error
    ? errorMessage(publish.error, 'Não foi possível publicar.')
    : undefined;

  return (
    <div className="flex flex-col gap-5">
      <Link href="/comunicados" className="text-sm font-medium text-primary hover:underline">
        Voltar para comunicados
      </Link>
      {failure ? <Alert tone="error">{failure}</Alert> : null}
      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold">{item.title}</h1>
          {draft ? <Badge tone="warning">Rascunho</Badge> : null}
        </div>
        <p className="text-sm text-muted-foreground">
          {draft
            ? `Criado em ${formatDateTime(item.createdAt, timeZone)}`
            : `Publicado em ${formatDateTime(item.publishedAt ?? item.createdAt, timeZone)}`}
        </p>
        <p className="whitespace-pre-line leading-relaxed">{item.body}</p>
        <CommunicationImages
          condominiumId={condominiumId}
          communicationId={item.id}
          editable={draft && can('communication.create')}
        />
      </Card>

      {draft && can('communication.create') ? (
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/comunicados/${item.id}/editar`}
            className="inline-flex h-10 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium hover:bg-muted"
          >
            Editar
          </Link>
          {can('communication.publish') ? (
            <Button
              loading={publish.isPending}
              onClick={() =>
                void confirm({
                  title: 'Publicar o comunicado?',
                  description:
                    'Quem está no público recebe a notificação, e depois de publicado o comunicado não muda mais.',
                  confirmLabel: 'Publicar agora',
                  tone: 'primary',
                }).then((confirmed) => {
                  if (confirmed) publish.mutate(item.id);
                })
              }
            >
              Publicar
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
