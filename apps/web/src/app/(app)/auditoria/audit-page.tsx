'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/form';
import { Alert, Card, EmptyState } from '@/components/ui/surface';
import { AUDIT_RESOURCES, auditActionLabel } from '@/lib/admin-labels';
import { type AuditEntry, useAuditLogs } from '@/lib/api/admin';
import { errorMessage } from '@/lib/api/client';
import { useCondominium } from '@/lib/condominium-context';
import { formatDateTime } from '@/lib/format';

const PAGE_SIZE = 50;

function Snapshot({ title, value }: { title: string; value?: Record<string, unknown> }) {
  if (!value) return null;
  return (
    <div className="min-w-0 flex-1">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <pre className="overflow-x-auto rounded-lg bg-muted p-2 text-xs">
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

function EntryRow({ entry, timeZone }: { entry: AuditEntry; timeZone: string }) {
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-medium">{auditActionLabel(entry.action)}</p>
        <p className="text-sm text-muted-foreground">{formatDateTime(entry.createdAt, timeZone)}</p>
      </div>
      <p className="text-sm text-muted-foreground">
        {entry.actorUserId ? (entry.actorName ?? 'Usuário') : 'Tarefa automática'}
      </p>
      {entry.before || entry.after ? (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm text-primary">Ver detalhes</summary>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <Snapshot title="Antes" value={entry.before} />
            <Snapshot title="Depois" value={entry.after} />
          </div>
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            Requisição {entry.requestId}
          </p>
        </details>
      ) : null}
    </li>
  );
}

export function AuditPage() {
  const { membership } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const timeZone = membership?.timezone ?? 'America/Sao_Paulo';
  const [resource, setResource] = useState('');
  const [page, setPage] = useState(1);
  const logs = useAuditLogs(condominiumId, resource || undefined, page);
  const total = logs.data?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold">Auditoria</h1>
        <p className="text-sm text-muted-foreground">
          O que foi feito no condomínio, por quem e quando, da ação mais recente para a mais antiga.
        </p>
      </div>

      <Field label="Recurso" htmlFor="audit-resource">
        <Select
          id="audit-resource"
          className="max-w-xs"
          value={resource}
          onChange={(event) => {
            setResource(event.target.value);
            setPage(1);
          }}
        >
          <option value="">Todos</option>
          {AUDIT_RESOURCES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </Select>
      </Field>

      {logs.error ? <Alert tone="error">{errorMessage(logs.error)}</Alert> : null}

      <Card>
        {logs.data && logs.data.data.length > 0 ? (
          <ul className="divide-y divide-border">
            {logs.data.data.map((entry) => (
              <EntryRow key={entry.id} entry={entry} timeZone={timeZone} />
            ))}
          </ul>
        ) : (
          <EmptyState>
            {logs.isPending
              ? 'Carregando...'
              : logs.error
                ? 'Trilha indisponível.'
                : 'Nenhuma ação registrada.'}
          </EmptyState>
        )}
      </Card>

      {pages > 1 ? (
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((value) => value - 1)}
          >
            Mais recentes
          </Button>
          <span className="text-sm text-muted-foreground">
            Página {page} de {pages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= pages}
            onClick={() => setPage((value) => value + 1)}
          >
            Mais antigas
          </Button>
        </div>
      ) : null}
    </div>
  );
}
