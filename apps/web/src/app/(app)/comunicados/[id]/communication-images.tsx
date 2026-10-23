'use client';

import { ImagePlus, Trash2 } from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { Alert, RetryAlert } from '@/components/ui/surface';
import { errorMessage } from '@/lib/api/client';
import { useCommunicationImageActions, useCommunicationImages } from '@/lib/api/community';
import { imageProblem, MAX_IMAGES, prepareImage } from '@/lib/images';

export function CommunicationImages({
  condominiumId,
  communicationId,
  editable,
}: {
  condominiumId?: string;
  communicationId: string;
  // Rascunho de quem cria comunicados: depois de publicado, as imagens não mudam mais.
  editable: boolean;
}) {
  const images = useCommunicationImages(condominiumId, communicationId);
  const { add, remove } = useCommunicationImageActions(condominiumId, communicationId);
  const confirm = useConfirm();
  const input = useRef<HTMLInputElement>(null);
  const [failure, setFailure] = useState<string>();
  const [adding, setAdding] = useState(false);
  const items = images.data ?? [];
  const room = MAX_IMAGES - items.length;

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    setFailure(undefined);
    if (files.length > room) {
      setFailure(`Cabem mais ${room} imagem(ns) neste comunicado; as demais ficaram de fora.`);
    }
    setAdding(true);
    for (const file of files.slice(0, room)) {
      let prepared: Blob;
      try {
        prepared = await prepareImage(file);
      } catch (error) {
        setFailure(`${file.name}: ${imageProblem(error)}`);
        continue;
      }
      try {
        await add.mutateAsync(prepared);
      } catch (error) {
        setFailure(errorMessage(error, 'Não foi possível anexar a imagem.'));
        break;
      }
    }
    setAdding(false);
  };

  if (!editable && items.length === 0) return null;

  return (
    <section aria-label="Imagens do comunicado" className="flex flex-col gap-3">
      {failure ? <Alert tone="error">{failure}</Alert> : null}
      {images.error ? (
        <RetryAlert message={errorMessage(images.error)} onRetry={() => void images.refetch()} />
      ) : null}
      {items.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {items.map((image, index) => (
            <li
              key={image.id}
              className="relative overflow-hidden rounded-lg border border-border bg-muted"
            >
              {/* Data URL vinda da API: o otimizador de imagem do Next não se aplica (ADR-0032). */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.dataUrl}
                alt={`Imagem ${index + 1} do comunicado`}
                className="aspect-[4/3] w-full object-cover"
              />
              {editable ? (
                <Button
                  size="sm"
                  variant="secondary"
                  className="absolute right-2 top-2"
                  aria-label={`Tirar a imagem ${index + 1}`}
                  loading={remove.isPending && remove.variables === image.id}
                  onClick={() =>
                    void confirm({
                      title: `Tirar a imagem ${index + 1}?`,
                      description: 'Ela sai do rascunho. Para voltar, é preciso anexar de novo.',
                      confirmLabel: 'Tirar imagem',
                    }).then((confirmed) => {
                      if (confirmed) remove.mutate(image.id);
                    })
                  }
                >
                  {remove.isPending && remove.variables === image.id ? null : (
                    <Trash2 aria-hidden className="h-4 w-4" />
                  )}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : editable && !images.isPending ? (
        <p className="text-sm text-muted-foreground">
          Nenhuma imagem. Cabem até {MAX_IMAGES}; fotos grandes são reduzidas antes do envio.
        </p>
      ) : null}
      {editable && room > 0 ? (
        <div>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            hidden
            aria-label="Escolher imagens"
            onChange={(event) => void choose(event)}
          />
          <Button variant="secondary" loading={adding} onClick={() => input.current?.click()}>
            {adding ? null : <ImagePlus aria-hidden className="h-4 w-4" />}
            {adding ? 'Anexando...' : 'Adicionar imagens'}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
