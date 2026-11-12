import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { E2E_PASSWORD } from '../../../../api/test/e2e/support/fixtures';
import { E2E_API_URL } from '../../../playwright.config';

export async function signIn(page: Page, email: string, password = E2E_PASSWORD): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

// Espera o login terminar e o painel aparecer: navegar antes disso cai de novo no login, sem o
// cookie da sessão, ou é desfeito pelo redirecionamento do login que ainda estava em curso.
export async function signedIn(page: Page, email: string): Promise<void> {
  await signIn(page, email);
  await page.waitForURL(/\/painel$/);
  await page.getByRole('heading', { name: /^Olá,/ }).waitFor();
}

// Preparação direto na API, fora do navegador: o teste olha só a tela que está validando.
export async function apiSession(request: APIRequestContext, email: string): Promise<string> {
  const response = await request.post(`${E2E_API_URL}/auth/login`, {
    data: { email, password: E2E_PASSWORD },
  });
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { accessToken: string }).accessToken;
}

export function apiUrl(path: string): string {
  return `${E2E_API_URL}/${path.replace(/^\//, '')}`;
}

// Ações que tiram ou mudam algo pedem confirmação num modal; o botão de confirmar repete a ação.
export async function confirmDialog(page: Page, label: string): Promise<void> {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: label, exact: true }).click();
  await expect(dialog).toHaveCount(0);
}
