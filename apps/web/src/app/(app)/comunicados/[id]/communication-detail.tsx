'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { ApiError } from '@/lib/api/client';
import { useCommunication, usePublishCommunication } from '@/lib/api/community';
import { useCondominium } from '@/lib/condominium-context';
import { formatDateTime } from '@/lib/format';

export function CommunicationDetailView({ id }: { id: string }) {
  const { membership, can } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const timeZone = membership?.timezone ?? 'America/Sao_Paulo';
  const communication = useCommunication(condominiumId, id);
  const publish = usePublishCommunication(condominiumId);
  const [confirming, setConfirming] = useState(false);

  if (communication.isPending) {
    return <p className="text-sm text-muted-foreground">Carregando...</p>;
  }
  if (!communication.data) {
    return <Alert tone="error">Este comunicado não existe ou não é para você.</Alert>;
  }

  const item = communication.data;
  const draft = item.status === 'DRAFT';
  const failure = publish.error instanceof ApiError ? publish.error.message : undefined;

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
            confirming ? (
              <>
                <span className="text-sm">Depois de publicado, o comunicado não muda mais.</span>
                <Button disabled={publish.isPending} onClick={() => publish.mutate(item.id)}>
                  Publicar agora
                </Button>
                <Button variant="secondary" onClick={() => setConfirming(false)}>
                  Não
                </Button>
              </>
            ) : (
              <Button onClick={() => setConfirming(true)}>Publicar</Button>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
