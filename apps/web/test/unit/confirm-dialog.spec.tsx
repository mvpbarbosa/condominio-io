import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { type ConfirmOptions, ConfirmProvider, useConfirm } from '@/components/ui/confirm-dialog';

function Remove(options: Partial<ConfirmOptions>) {
  const confirm = useConfirm();
  const [answer, setAnswer] = useState<string>();
  return (
    <>
      <button
        type="button"
        onClick={() =>
          void confirm({ title: 'Remover o veículo?', confirmLabel: 'Remover', ...options }).then(
            (confirmed) => setAnswer(confirmed ? 'removido' : 'mantido'),
          )
        }
      >
        Abrir
      </button>
      {answer ? <p>{answer}</p> : null}
    </>
  );
}

function renderRemove(options: Partial<ConfirmOptions> = {}) {
  render(
    <ConfirmProvider>
      <Remove {...options} />
    </ConfirmProvider>,
  );
}

describe('confirmação em modal', () => {
  it('mostra o título e a descrição e resolve true ao confirmar', async () => {
    const user = userEvent.setup();
    renderRemove({ description: 'Ele sai da lista da unidade.' });

    await user.click(screen.getByRole('button', { name: 'Abrir' }));
    const dialog = screen.getByRole('dialog', { name: 'Remover o veículo?' });
    expect(dialog).toHaveAccessibleDescription('Ele sai da lista da unidade.');
    await user.click(screen.getByRole('button', { name: 'Remover' }));

    expect(await screen.findByText('removido')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('resolve false ao voltar, com o rótulo de cancelar que a tela escolher', async () => {
    const user = userEvent.setup();
    renderRemove({ cancelLabel: 'Manter' });

    await user.click(screen.getByRole('button', { name: 'Abrir' }));
    await user.click(screen.getByRole('button', { name: 'Manter' }));

    expect(await screen.findByText('mantido')).toBeInTheDocument();
  });

  it('Esc fecha sem confirmar', async () => {
    const user = userEvent.setup();
    renderRemove();

    await user.click(screen.getByRole('button', { name: 'Abrir' }));
    const dialog = screen.getByRole('dialog');
    const cancel = new Event('cancel', { cancelable: true });
    fireEvent(dialog, cancel);

    expect(cancel.defaultPrevented).toBe(true);
    expect(await screen.findByText('mantido')).toBeInTheDocument();
  });

  it('o botão de confirmar recebe o foco e segue o tom da ação', async () => {
    const user = userEvent.setup();
    renderRemove({ confirmLabel: 'Aprovar', tone: 'primary' });

    await user.click(screen.getByRole('button', { name: 'Abrir' }));

    const approve = screen.getByRole('button', { name: 'Aprovar' });
    expect(approve).toHaveFocus();
    expect(approve.className).not.toContain('destructive');
  });

  it('fora do provider o hook avisa em vez de falhar calado', () => {
    expect(() => render(<Remove />)).toThrow('ConfirmProvider');
  });
});
