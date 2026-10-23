'use client';

import { Copy } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/form';
import { Alert } from '@/components/ui/surface';

export interface CreatedInvite {
  name: string;
  email: string;
  link: string;
  emailSent: boolean;
  linkFailure?: string;
}

// O link só aparece uma vez (ADR-0010): mesmo com o email enviado, fica à mão para repassar.
export function InvitationNotice({ created }: { created: CreatedInvite }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(created.link);
      setCopied(true);
    } catch {
      // Sem acesso à área de transferência: o campo segue selecionável para copiar à mão.
      setCopied(false);
    }
  };

  return (
    <Alert tone="success">
      <div className="flex flex-col gap-3">
        <p>
          {created.emailSent
            ? `Convite criado para ${created.name} e enviado para ${created.email}. Se o email não chegar, envie o link abaixo: ele só aparece agora.`
            : `Convite criado para ${created.name}. Envie o link abaixo para a pessoa definir a senha: ele só aparece agora.`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label="Link do convite"
            readOnly
            value={created.link}
            className="min-w-0 flex-1 font-mono text-xs"
            onFocus={(event) => event.target.select()}
          />
          <Button variant="secondary" onClick={() => void copy()}>
            <Copy aria-hidden className="h-4 w-4" />
            {copied ? 'Copiado' : 'Copiar link'}
          </Button>
        </div>
        {created.linkFailure ? (
          <p className="text-destructive">
            A unidade não foi vinculada: {created.linkFailure} Depois do aceite, vincule em Membros.
          </p>
        ) : null}
      </div>
    </Alert>
  );
}
