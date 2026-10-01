'use client';

import { useRouter } from 'next/navigation';
import { useSpaceActions } from '@/lib/api/admin';
import { useCondominium } from '@/lib/condominium-context';
import { emptySpaceForm } from '@/lib/space-form';
import { SpaceForm } from '../space-form';

export function NewSpaceForm() {
  const router = useRouter();
  const { membership } = useCondominium();
  const { create } = useSpaceActions(membership?.condominiumId);

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">Novo espaço</h1>
      <SpaceForm
        initial={emptySpaceForm()}
        submitLabel="Criar espaço"
        pendingLabel="Criando..."
        onSubmit={async (space) => {
          await create.mutateAsync(space);
          router.push('/espacos');
        }}
        onCancel={() => router.push('/espacos')}
      />
    </div>
  );
}
