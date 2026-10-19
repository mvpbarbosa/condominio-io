'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { Badge, Card, ListStatus, RetryAlert } from '@/components/ui/surface';
import { errorMessage } from '@/lib/api/client';
import { useCommunications } from '@/lib/api/community';
import { useCondominium } from '@/lib/condominium-context';
import { formatDateTime } from '@/lib/format';

export function CommunicationsPage() {
  const { membership, can } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const timeZone = membership?.timezone ?? 'America/Sao_Paulo';
  const communications = useCommunications(condominiumId);
  const writes = can('communication.create');

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Comunicados</h1>
        {writes ? (
          <Link
            href="/comunicados/novo"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus aria-hidden className="h-4 w-4" />
            Novo comunicado
          </Link>
        ) : null}
      </div>

      {communications.error ? (
        <RetryAlert
          message={errorMessage(communications.error)}
          onRetry={() => void communications.refetch()}
        />
      ) : null}

      <Card>
        {communications.data && communications.data.length > 0 ? (
          <ul className="divide-y divide-border">
            {communications.data.map((communication) => (
              <li key={communication.id} className="py-3">
                <Link
                  href={`/comunicados/${communication.id}`}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-lg hover:bg-muted/60"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{communication.title}</p>
                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      {communication.body}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground">
                    {communication.status === 'DRAFT' ? (
                      <Badge tone="warning">Rascunho</Badge>
                    ) : null}
                    {formatDateTime(communication.publishedAt ?? communication.createdAt, timeZone)}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <ListStatus
            pending={communications.isPending}
            failed={Boolean(communications.error)}
            empty="Nenhum comunicado por aqui."
          />
        )}
      </Card>
    </div>
  );
}
