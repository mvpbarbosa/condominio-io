import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NewReservationForm } from '@/app/(app)/reservas/nova/new-reservation-form';
import type { Me } from '@/lib/api/types';
import { CondominiumProvider } from '@/lib/condominium-context';

const push = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }),
}));

const ME: Me = {
  id: 'user-1',
  email: 'moradora@condominio.io',
  status: 'ACTIVE',
  person: { id: 'person-1', fullName: 'Moradora Teste' },
  platformPermissions: [],
  memberships: [
    {
      condominiumId: 'cond-1',
      condominiumName: 'Residencial Aurora',
      timezone: 'America/Sao_Paulo',
      status: 'ACTIVE',
      roleIds: ['role-morador'],
      roles: [{ id: 'role-morador', name: 'morador' }],
      permissions: ['reservation.create', 'reservation.read', 'space.read', 'resident.read'],
    },
  ],
};

const SLOT = { startAt: '2030-01-05T13:00:00.000Z', endAt: '2030-01-05T15:00:00.000Z' };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

// A API devolve, para a moradora, os vínculos das unidades dela; o de outra pessoa da mesma
// unidade não vira opção.
function stubApi() {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.startsWith('/api/proxy/spaces/s1/availability')) {
      return Promise.resolve(json({ date: '2030-01-05', slots: [SLOT] }));
    }
    if (url.startsWith('/api/proxy/spaces')) {
      return Promise.resolve(
        json({
          data: [
            {
              id: 's1',
              name: 'Salão de festas',
              status: 'ACTIVE',
              guestLimit: 2,
              approvalRequired: true,
            },
          ],
        }),
      );
    }
    if (url.startsWith('/api/proxy/residents')) {
      return Promise.resolve(
        json({
          data: [
            { personId: 'person-1', unitId: 'u1', unitIdentifier: '101' },
            { personId: 'outra', unitId: 'u1', unitIdentifier: '101' },
          ],
        }),
      );
    }
    if (url === '/api/proxy/reservations' && init?.method === 'POST') {
      return Promise.resolve(json({ id: 'r1' }, 201));
    }
    return Promise.reject(new Error(`inesperado: ${url}`));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CondominiumProvider me={ME}>
        <NewReservationForm />
      </CondominiumProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  push.mockReset();
});

describe('NewReservationForm', () => {
  it('escolhe espaço, horário e unidade e envia a reserva com o convidado', async () => {
    const fetchMock = stubApi();
    const user = userEvent.setup();
    renderForm();

    await screen.findByRole('option', { name: 'Salão de festas' });
    await user.selectOptions(screen.getByLabelText('Espaço'), 's1');
    expect(await screen.findByText(/aguardando aprovação do síndico/)).toBeInTheDocument();
    await user.click(await screen.findByRole('radio', { name: '10:00 às 12:00' }));
    expect(screen.getByLabelText('Unidade')).toHaveValue('u1');
    await user.click(screen.getByRole('button', { name: 'Adicionar convidado' }));
    await user.type(screen.getByLabelText('Nome do convidado 1'), 'Ana Souza');
    await user.click(screen.getByRole('button', { name: 'Reservar' }));

    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/reservas'));
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(post?.[1]?.body as string)).toEqual({
      spaceId: 's1',
      unitId: 'u1',
      startAt: SLOT.startAt,
      endAt: SLOT.endAt,
      guests: [{ name: 'Ana Souza' }],
      visitorVehicles: [],
    });
  });

  it('não deixa passar do limite de convidados do espaço', async () => {
    stubApi();
    const user = userEvent.setup();
    renderForm();

    await screen.findByRole('option', { name: 'Salão de festas' });
    await user.selectOptions(screen.getByLabelText('Espaço'), 's1');
    const add = screen.getByRole('button', { name: 'Adicionar convidado' });
    await user.click(add);
    await user.click(add);

    expect(add).toBeDisabled();
  });
});
