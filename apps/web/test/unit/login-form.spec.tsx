import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoginForm } from '@/app/login/login-form';

const replace = vi.fn();
const refresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh }),
}));

function respond(status: number, body: unknown) {
  const fetchMock = vi.fn(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      }),
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  replace.mockReset();
});

async function fill(email: string, password: string) {
  const user = userEvent.setup();
  if (email) await user.type(screen.getByLabelText('Email'), email);
  if (password) await user.type(screen.getByLabelText('Senha'), password);
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
}

describe('LoginForm', () => {
  it('valida antes de chamar a API', async () => {
    const fetchMock = respond(200, {});
    render(<LoginForm next="/painel" />);

    await fill('nao-e-email', '');

    expect(await screen.findByText('Informe um email válido.')).toBeInTheDocument();
    expect(screen.getByText('Informe a senha.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('entra e segue para o destino pedido', async () => {
    const fetchMock = respond(200, { authenticated: true });
    render(<LoginForm next="/reservas" />);

    await fill('morador@condominio.io', 'senha-certa');

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/reservas'));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/session',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ email: 'morador@condominio.io', password: 'senha-certa' }),
      }),
    );
  });

  it('mostra a mensagem da API em português', async () => {
    respond(401, { code: 'INVALID_CREDENTIALS' });
    render(<LoginForm next="/painel" />);

    await fill('morador@condominio.io', 'senha-errada');

    expect(await screen.findByRole('alert')).toHaveTextContent('Email ou senha incorretos.');
    expect(replace).not.toHaveBeenCalled();
  });
});
