import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ForgotPasswordForm } from '@/app/esqueci-senha/forgot-password-form';
import { ResetPasswordForm } from '@/app/redefinir-senha/[token]/reset-password-form';

const replace = vi.fn();
const refresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh }),
}));

function respond(status: number, body?: unknown) {
  const fetchMock = vi.fn(() =>
    Promise.resolve(
      new Response(body === undefined ? null : JSON.stringify(body), {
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

describe('ForgotPasswordForm', () => {
  it('pede o link e mostra a mesma resposta exista a conta ou não', async () => {
    const fetchMock = respond(202);
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);

    await user.type(screen.getByLabelText('Email'), 'morador@condominio.io');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));

    expect(
      await screen.findByText(
        /Se morador@condominio.io tiver acesso ao Condomín.io, enviamos um link/,
      ),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/session/password-reset',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ email: 'morador@condominio.io' }),
      }),
    );
  });

  it('valida o email antes de chamar a API', async () => {
    const fetchMock = respond(202);
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);

    await user.type(screen.getByLabelText('Email'), 'sem-arroba');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));

    expect(await screen.findByText('Informe um email válido.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('ResetPasswordForm', () => {
  async function fill(password: string, confirmation = password) {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Senha nova'), password);
    await user.type(screen.getByLabelText('Repita a senha nova'), confirmation);
    await user.click(screen.getByRole('button', { name: 'Criar senha e entrar' }));
  }

  it('cria a senha com o token do link e entra no painel', async () => {
    const fetchMock = respond(200, { authenticated: true });
    render(<ResetPasswordForm token="token-do-link" />);

    await fill('senha-senha-nova');

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/painel'));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/session/password-reset/confirm',
      expect.objectContaining({
        body: JSON.stringify({ token: 'token-do-link', password: 'senha-senha-nova' }),
      }),
    );
  });

  it('link vencido explica e oferece pedir outro', async () => {
    respond(400, { code: 'PASSWORD_RESET_INVALID' });
    render(<ResetPasswordForm token="token-velho" />);

    await fill('senha-senha-nova');

    expect(await screen.findByRole('alert')).toHaveTextContent('Este link não vale mais');
    expect(screen.getByRole('link', { name: 'Pedir um link novo' })).toHaveAttribute(
      'href',
      '/esqueci-senha',
    );
    expect(replace).not.toHaveBeenCalled();
  });

  it('confere a confirmação e o tamanho antes de enviar', async () => {
    const fetchMock = respond(200, {});
    render(<ResetPasswordForm token="token-do-link" />);

    await fill('curta', 'outra');

    expect(
      await screen.findByText('A senha precisa ter ao menos 10 caracteres.'),
    ).toBeInTheDocument();
    expect(screen.getByText('As senhas não conferem.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
