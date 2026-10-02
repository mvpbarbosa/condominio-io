import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountPage } from '@/app/(app)/conta/account-page';
import type { Me } from '@/lib/api/types';
import { CondominiumProvider } from '@/lib/condominium-context';

const ME: Me = {
  id: 'user-1',
  email: 'moradora@condominio.io',
  status: 'ACTIVE',
  person: { id: 'person-1', fullName: 'Moradora Teste', phone: '+5511912345678', cpfLast4: '4725' },
  platformPermissions: [],
  memberships: [
    {
      condominiumId: 'cond-1',
      condominiumName: 'Residencial Aurora',
      timezone: 'America/Sao_Paulo',
      status: 'ACTIVE',
      roleIds: ['role-morador'],
      roles: [{ id: 'role-morador', name: 'morador' }],
      permissions: ['reservation.read'],
    },
  ],
};

function urlOf(input: RequestInfo | URL): string {
  return typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
}

function stubApi(passwordStatus = 204) {
  const fetchMock = vi.fn((input: RequestInfo | URL, _init?: RequestInit) => {
    const url = urlOf(input);
    if (url === '/api/proxy/me/password') {
      return Promise.resolve(
        passwordStatus === 204
          ? new Response(null, { status: 204 })
          : new Response(JSON.stringify({ code: 'CURRENT_PASSWORD_INVALID' }), {
              status: passwordStatus,
              headers: { 'content-type': 'application/json' },
            }),
      );
    }
    if (url === '/api/session') return Promise.resolve(new Response(null, { status: 204 }));
    return Promise.reject(new Error(`inesperado: ${url}`));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CondominiumProvider me={ME}>
        <AccountPage />
      </CondominiumProvider>
    </QueryClientProvider>,
  );
}

async function fill(user: ReturnType<typeof userEvent.setup>, next: string, confirmation = next) {
  await user.type(screen.getByLabelText('Senha atual'), 'senha-senha-antes');
  await user.type(screen.getByLabelText('Senha nova'), next);
  await user.type(screen.getByLabelText('Repita a senha nova'), confirmation);
  await user.click(screen.getByRole('button', { name: 'Trocar senha' }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AccountPage', () => {
  it('mostra os dados, o telefone formatado e os acessos com o papel', () => {
    stubApi();
    renderPage();

    expect(screen.getByText('Moradora Teste')).toBeInTheDocument();
    expect(screen.getByText('(11) 91234-5678')).toBeInTheDocument();
    expect(screen.getByText('Final 4725')).toBeInTheDocument();
    expect(screen.getByText('Residencial Aurora')).toBeInTheDocument();
    expect(screen.getByText('Morador')).toBeInTheDocument();
  });

  it('troca a senha e entra de novo com a senha nova', async () => {
    const fetchMock = stubApi();
    const user = userEvent.setup();
    renderPage();

    await fill(user, 'senha-senha-depois');

    expect(
      await screen.findByText('Senha trocada. As outras sessões foram encerradas.'),
    ).toBeInTheDocument();
    const calls = fetchMock.mock.calls.map(([input, init]) => ({
      url: urlOf(input),
      body: JSON.parse((init?.body as string | undefined) ?? 'null') as unknown,
    }));
    expect(calls).toEqual([
      {
        url: '/api/proxy/me/password',
        body: { currentPassword: 'senha-senha-antes', newPassword: 'senha-senha-depois' },
      },
      {
        url: '/api/session',
        body: { email: 'moradora@condominio.io', password: 'senha-senha-depois' },
      },
    ]);
  });

  it('senha atual errada mostra o motivo e não entra de novo', async () => {
    const fetchMock = stubApi(403);
    const user = userEvent.setup();
    renderPage();

    await fill(user, 'senha-senha-depois');

    expect(await screen.findByText('A senha atual não confere.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([input]) => urlOf(input) === '/api/session')).toBe(false);
  });

  it('confere a confirmação e o tamanho antes de enviar', async () => {
    const fetchMock = stubApi();
    const user = userEvent.setup();
    renderPage();

    await fill(user, 'senha-senha-depois', 'outra-coisa-qualquer');
    expect(screen.getByText('As senhas não conferem.')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Senha nova'));
    await user.type(screen.getByLabelText('Senha nova'), 'curta');
    await user.click(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(
      await screen.findByText('A senha nova precisa ter ao menos 10 caracteres.'),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
