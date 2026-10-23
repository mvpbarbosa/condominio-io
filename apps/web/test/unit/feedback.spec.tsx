import { useMutation } from '@tanstack/react-query';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from '@/components/ui/button';
import { Toaster } from '@/components/ui/toaster';
import { ListStatus, RetryAlert } from '@/components/ui/surface';
import { Providers } from '@/lib/providers';
import { showToast } from '@/lib/toast';

function Save({ name, fail = false }: { name: string; fail?: boolean }) {
  const save = useMutation({
    mutationFn: (_input: { name: string }) =>
      fail ? Promise.reject(new Error('falhou')) : Promise.resolve('ok'),
    meta: { success: ({ name }: { name: string }) => `${name} salvo.` },
  });
  return (
    <button type="button" onClick={() => save.mutate({ name })}>
      Salvar
    </button>
  );
}

afterEach(() => {
  vi.useRealTimers();
});

describe('avisos de sucesso', () => {
  it('a mutation com meta.success avisa quando termina, com as variáveis da ação', async () => {
    const user = userEvent.setup();
    render(
      <Providers>
        <Save name="Bloco A" />
      </Providers>,
    );

    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Bloco A salvo.')).toBeInTheDocument();
  });

  it('falha não mostra aviso de sucesso', async () => {
    const user = userEvent.setup();
    render(
      <Providers>
        <Save name="Bloco B" fail />
      </Providers>,
    );

    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('Bloco B salvo.')).not.toBeInTheDocument();
  });

  it('o aviso some sozinho e pode ser fechado antes', async () => {
    vi.useFakeTimers();
    render(<Toaster />);

    act(() => showToast('Vaga criada.'));
    expect(screen.getByText('Vaga criada.')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(screen.queryByText('Vaga criada.')).not.toBeInTheDocument();

    vi.useRealTimers();
    const user = userEvent.setup();
    act(() => showToast('Unidade criada.'));
    const toast = screen.getByText('Unidade criada.').closest('div') as HTMLElement;
    await user.click(within(toast).getByRole('button', { name: 'Fechar aviso' }));
    expect(screen.queryByText('Unidade criada.')).not.toBeInTheDocument();
  });
});

describe('estados da tela', () => {
  it('botão em andamento mostra o indicador e não aceita outro clique', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Salvar
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Salvar' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('lista que falhou não aparece como vazia', () => {
    const { rerender } = render(<ListStatus pending={false} failed empty="Nenhum morador." />);
    expect(screen.getByText('Lista indisponível no momento.')).toBeInTheDocument();
    expect(screen.queryByText('Nenhum morador.')).not.toBeInTheDocument();

    rerender(<ListStatus pending={false} failed={false} empty="Nenhum morador." />);
    expect(screen.getByText('Nenhum morador.')).toBeInTheDocument();
  });

  it('falha ao carregar oferece tentar de novo', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<RetryAlert message="Sem conexão com o servidor." onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Sem conexão com o servidor.');
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
