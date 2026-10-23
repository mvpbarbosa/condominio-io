import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InvitationsPage } from '@/app/(app)/convites/invitations-page';
import { ConfirmProvider } from '@/components/ui/confirm-dialog';
import type { Me } from '@/lib/api/types';
import { CondominiumProvider } from '@/lib/condominium-context';

function me(permissions: string[]): Me {
  return {
    id: 'user-1',
    email: 'sindica@condominio.io',
    status: 'ACTIVE',
    person: { id: 'person-1', fullName: 'Síndica Teste' },
    platformPermissions: [],
    memberships: [
      {
        condominiumId: 'cond-1',
        condominiumName: 'Residencial Aurora',
        timezone: 'America/Sao_Paulo',
        status: 'ACTIVE',
        roleIds: ['role-sindico'],
        roles: [{ id: 'role-sindico', name: 'sindico' }],
        permissions,
      },
    ],
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function stubApi(linkStatus = 201) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url === '/api/proxy/condominiums/cond-1/blocks') {
      return Promise.resolve(json([{ id: 'b1', name: 'Bloco A' }]));
    }
    if (url.startsWith('/api/proxy/condominiums/cond-1/units')) {
      return Promise.resolve(
        json({
          data: [
            { id: 'u1', identifier: '101', blockId: 'b1', type: 'APARTMENT', status: 'ACTIVE' },
          ],
          meta: { page: 1, limit: 100, total: 1 },
        }),
      );
    }
    if (url === '/api/proxy/residents/person-9/link-unit' && init?.method === 'POST') {
      return Promise.resolve(
        linkStatus === 201
          ? json({ id: 'link-1' }, 201)
          : json({ code: 'PERSON_UNIT_CONFLICT' }, linkStatus),
      );
    }
    if (url === '/api/proxy/residents/lookup' && init?.method === 'POST') {
      const { cpf } = JSON.parse(init.body as string) as { cpf: string };
      return Promise.resolve(
        cpf === '39053344705'
          ? json({
              personId: 'person-9',
              fullName: 'Ana Souza Cadastrada',
              units: [{ unitId: 'u1', identifier: '101', blockId: 'b1', relationType: 'OWNER' }],
            })
          : json({ code: 'RESIDENT_NOT_FOUND' }, 404),
      );
    }
    if (url === '/api/proxy/roles') {
      return Promise.resolve(
        json([
          { id: 'role-sindico', name: 'sindico', isSystemDefault: true, permissionKeys: [] },
          { id: 'role-morador', name: 'morador', isSystemDefault: true, permissionKeys: [] },
          { id: 'role-portaria', name: 'portaria', isSystemDefault: false, permissionKeys: [] },
        ]),
      );
    }
    if (url === '/api/proxy/invitations' && init?.method === 'POST') {
      return Promise.resolve(
        json(
          {
            id: 'inv-1',
            personId: 'person-9',
            destination: 'ana@exemplo.com',
            status: 'PENDING',
            expiresAt: '2030-01-08T12:00:00.000Z',
            createdAt: '2030-01-01T12:00:00.000Z',
            token: 'tok-123',
          },
          201,
        ),
      );
    }
    if (url === '/api/proxy/invitations') return Promise.resolve(json([]));
    return Promise.reject(new Error(`inesperado: ${url}`));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPage(permissions: string[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CondominiumProvider me={me(permissions)}>
        <ConfirmProvider>
          <InvitationsPage />
        </ConfirmProvider>
      </CondominiumProvider>
    </QueryClientProvider>,
  );
}

function invitationPosts(fetchMock: ReturnType<typeof stubApi>) {
  return fetchMock.mock.calls.filter(
    ([url, init]) => url === '/api/proxy/invitations' && init?.method === 'POST',
  );
}

function postedBody(fetchMock: ReturnType<typeof stubApi>): unknown {
  return JSON.parse(invitationPosts(fetchMock)[0]?.[1]?.body as string);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('InvitationsPage', () => {
  it('convida já com o papel escolhido, confirmado no modal, e mostra o link', async () => {
    const fetchMock = stubApi();
    const user = userEvent.setup();
    renderPage(['identity.invite', 'role.manage']);

    expect(await screen.findByRole('option', { name: 'Morador' })).toBeInTheDocument();
    expect(screen.getByLabelText('Papel')).toHaveValue('role-morador');
    await user.selectOptions(screen.getByLabelText('Papel'), 'role-portaria');
    await user.type(screen.getByLabelText('CPF'), '52998224725');
    await user.type(screen.getByLabelText('Nome completo'), 'Ana Souza');
    await user.type(screen.getByLabelText('Email'), 'ana@exemplo.com');
    await user.click(screen.getByRole('button', { name: 'Convidar' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAccessibleName(/^Convidar Ana como /);
    await user.click(within(dialog).getByRole('button', { name: 'Convidar' }));

    expect(await screen.findByLabelText('Link do convite')).toHaveValue(
      `${window.location.origin}/convite/tok-123`,
    );
    expect(postedBody(fetchMock)).toEqual({
      fullName: 'Ana Souza',
      email: 'ana@exemplo.com',
      cpf: '52998224725',
      roleId: 'role-portaria',
    });
  });

  it('voltar no modal do papel não envia o convite', async () => {
    const fetchMock = stubApi();
    const user = userEvent.setup();
    renderPage(['identity.invite', 'role.manage']);

    await screen.findByRole('option', { name: 'Morador' });
    await user.selectOptions(screen.getByLabelText('Papel'), 'role-portaria');
    await user.type(screen.getByLabelText('CPF'), '52998224725');
    await user.type(screen.getByLabelText('Nome completo'), 'Ana Souza');
    await user.type(screen.getByLabelText('Email'), 'ana@exemplo.com');
    await user.click(screen.getByRole('button', { name: 'Convidar' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Voltar' }));

    expect(invitationPosts(fetchMock)).toHaveLength(0);
  });

  it('o CPF de quem já está em Moradores completa o nome e mostra o cadastro', async () => {
    const fetchMock = stubApi();
    const user = userEvent.setup();
    renderPage(['identity.invite', 'resident.create']);

    await user.type(screen.getByLabelText('CPF'), '39053344705');

    expect(await screen.findByText(/Cadastro encontrado: Ana Souza Cadastrada/)).toHaveTextContent(
      'Bloco A · 101',
    );
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Ana Souza Cadastrada');
    const lookup = fetchMock.mock.calls.find(([url]) => url === '/api/proxy/residents/lookup');
    expect(JSON.parse(lookup?.[1]?.body as string)).toEqual({ cpf: '39053344705' });

    await user.clear(screen.getByLabelText('CPF'));
    await user.type(screen.getByLabelText('CPF'), '52998224725');
    expect(await screen.findByText(/Ninguém com este CPF em Moradores/)).toBeInTheDocument();
  });

  it('sem role.manage, convida como morador e nem busca os papéis', async () => {
    const fetchMock = stubApi();
    const user = userEvent.setup();
    renderPage(['identity.invite']);

    await user.type(screen.getByLabelText('CPF'), '52998224725');
    await user.type(screen.getByLabelText('Nome completo'), 'Ana Souza');
    await user.type(screen.getByLabelText('Email'), 'ana@exemplo.com');
    await user.click(screen.getByRole('button', { name: 'Convidar' }));

    await screen.findByLabelText('Link do convite');
    expect(screen.queryByLabelText('Papel')).not.toBeInTheDocument();
    expect(postedBody(fetchMock)).toEqual({
      fullName: 'Ana Souza',
      email: 'ana@exemplo.com',
      cpf: '52998224725',
    });
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/proxy/roles')).toBe(false);
  });

  it('com CPF e unidade, convida e vincula a pessoa do convite à unidade', async () => {
    const fetchMock = stubApi();
    const user = userEvent.setup();
    renderPage(['identity.invite', 'resident.update']);

    await user.type(screen.getByLabelText('Nome completo'), 'Ana Souza');
    await user.type(screen.getByLabelText('Email'), 'ana@exemplo.com');
    await user.type(screen.getByLabelText('CPF'), '39053344705');
    await screen.findByRole('option', { name: 'Bloco A · 101' });
    await user.selectOptions(screen.getByLabelText('Unidade'), 'u1');
    await user.selectOptions(screen.getByLabelText('Relação com a unidade'), 'TENANT');
    await user.click(screen.getByRole('button', { name: 'Convidar' }));

    await screen.findByLabelText('Link do convite');
    const posts = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(posts.map(([url]) => url)).toEqual([
      '/api/proxy/invitations',
      '/api/proxy/residents/person-9/link-unit',
    ]);
    expect(JSON.parse(posts[0]?.[1]?.body as string)).toEqual({
      fullName: 'Ana Souza',
      email: 'ana@exemplo.com',
      cpf: '39053344705',
    });
    expect(JSON.parse(posts[1]?.[1]?.body as string)).toEqual({
      unitId: 'u1',
      relationType: 'TENANT',
    });
  });

  it('se o vínculo falha, o link do convite continua na tela com o motivo', async () => {
    stubApi(409);
    const user = userEvent.setup();
    renderPage(['identity.invite', 'resident.update']);

    await user.type(screen.getByLabelText('CPF'), '52998224725');
    await user.type(screen.getByLabelText('Nome completo'), 'Ana Souza');
    await user.type(screen.getByLabelText('Email'), 'ana@exemplo.com');
    await screen.findByRole('option', { name: 'Bloco A · 101' });
    await user.selectOptions(screen.getByLabelText('Unidade'), 'u1');
    await user.click(screen.getByRole('button', { name: 'Convidar' }));

    expect(await screen.findByLabelText('Link do convite')).toHaveValue(
      `${window.location.origin}/convite/tok-123`,
    );
    expect(
      screen.getByText(/A unidade não foi vinculada: Esta pessoa já mora/),
    ).toBeInTheDocument();
  });

  it('confere nome, email e CPF antes de enviar', async () => {
    const fetchMock = stubApi();
    const user = userEvent.setup();
    renderPage(['identity.invite']);

    await user.type(screen.getByLabelText('Email'), 'ana@');
    await user.click(screen.getByRole('button', { name: 'Convidar' }));

    expect(screen.getByText('Informe o nome completo.')).toBeInTheDocument();
    expect(screen.getByText('Informe um email válido.')).toBeInTheDocument();
    expect(screen.getByText('Informe o CPF: todo acesso ao app tem CPF.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });
});
