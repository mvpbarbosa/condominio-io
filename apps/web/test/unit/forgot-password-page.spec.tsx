import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ForgotPasswordPage from '@/app/esqueci-senha/page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

function apiAnswers(response: Response | Error) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response))),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Esqueci minha senha', () => {
  it('sem email no ambiente, avisa em vez de prometer um link', async () => {
    apiAnswers(new Response(JSON.stringify({ available: false }), { status: 200 }));

    render(await ForgotPasswordPage());

    expect(screen.getByText(/ainda não foi ligada neste ambiente/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
  });

  it('com email, mostra o formulário', async () => {
    apiAnswers(new Response(JSON.stringify({ available: true }), { status: 200 }));

    render(await ForgotPasswordPage());

    expect(screen.getByLabelText('Email')).toBeInTheDocument();
  });

  it('se a API não responder, mostra o formulário, e o erro fica para o envio', async () => {
    apiAnswers(new Error('fora do ar'));

    render(await ForgotPasswordPage());

    expect(screen.getByLabelText('Email')).toBeInTheDocument();
  });
});
