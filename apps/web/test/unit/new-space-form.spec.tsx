import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NewSpaceForm } from '@/app/(app)/espacos/novo/new-space-form';
import type { Me } from '@/lib/api/types';
import { CondominiumProvider } from '@/lib/condominium-context';

const push = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }),
}));

const ME: Me = {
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
      permissions: ['space.create', 'space.update', 'space.read'],
    },
  ],
};

function stubApi(response: Response) {
  const fetchMock = vi.fn(() => Promise.resolve(response));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CondominiumProvider me={ME}>
        <NewSpaceForm />
      </CondominiumProvider>
    </QueryClientProvider>,
  );
}

async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Nome'), 'Churrasqueira');
  await user.selectOptions(screen.getByLabelText('Tipo'), 'barbecue');
  await user.type(screen.getByLabelText('Capacidade (pessoas)'), '20');
  await user.click(screen.getByRole('checkbox', { name: 'Sábado' }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  push.mockReset();
});

describe('NewSpaceForm', () => {
  it('cria o espaço com a grade da semana e volta para a lista', async () => {
    const fetchMock = stubApi(
      new Response(JSON.stringify({ id: 's1' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const user = userEvent.setup();
    renderForm();

    await fillRequired(user);
    expect(
      screen.getByText('Horários: 10:00 às 14:00, 14:00 às 18:00, 18:00 às 22:00'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /precisa de aprovação/ }));
    await user.click(screen.getByRole('button', { name: 'Criar espaço' }));

    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/espacos'));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/proxy/spaces');
    expect(JSON.parse(init.body as string)).toMatchObject({
      name: 'Churrasqueira',
      type: 'barbecue',
      capacity: 20,
      guestLimit: 0,
      approvalRequired: true,
      reservationDuration: 240,
      schedule: [{ weekday: 6, startTime: '10:00', endTime: '22:00' }],
    });
  });

  it('mostra o nome repetido que a API recusou', async () => {
    stubApi(
      new Response(JSON.stringify({ code: 'SPACE_NAME_TAKEN' }), {
        status: 409,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const user = userEvent.setup();
    renderForm();

    await fillRequired(user);
    await user.click(screen.getByRole('button', { name: 'Criar espaço' }));

    expect(await screen.findByText('Já existe um espaço com este nome.')).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it('não envia sem nenhum dia aberto', async () => {
    const fetchMock = stubApi(new Response(null, { status: 500 }));
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText('Nome'), 'Quadra');
    await user.type(screen.getByLabelText('Capacidade (pessoas)'), '10');
    await user.click(screen.getByRole('button', { name: 'Criar espaço' }));

    expect(screen.getByText('Abra o espaço em ao menos um dia da semana.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
