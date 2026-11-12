import { expect, type Page, test } from '@playwright/test';
import {
  E2E_EMAIL,
  E2E_ONBOARDING_PREFIX,
  E2E_PLAN_PREFIX,
  E2E_PLATFORM_EMAIL,
} from '../../../api/test/e2e/support/fixtures';
import { uniqueCpf } from '../../../api/test/e2e/support/cpf';
import { confirmDialog, signedIn, signIn } from './support/flows';

const run = `${Date.now() % 1_000_000}`;
// Os prefixos são os que o seed apaga no começo de cada execução.
const PLAN = `${E2E_PLAN_PREFIX} Web ${run}`;
const CLIENT = `${E2E_ONBOARDING_PREFIX} Web ${run}`;
const CONDOMINIUM = `Residencial Web ${run}`;
const MANAGER = `Administradora Web ${run}`;
const MANAGER_EMAIL = `sindica-web-${run}@condominio.io`;
const MANAGER_PASSWORD = 'senha-da-sindica-1';

// CNPJ com dígitos verificadores válidos, diferente a cada execução.
function cnpjFrom(seed: string): string {
  const base = [...seed.padStart(8, '4').slice(-8).split('').map(Number), 0, 0, 0, 1];
  const check = (digits: number[]) => {
    const weights =
      digits.length === 12
        ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
        : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = digits.reduce((total, digit, index) => total + digit * (weights[index] ?? 0), 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  const first = check(base);
  return [...base, first, check([...base, first])].join('');
}

function inDays(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

async function openFromMenu(page: Page, label: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: label })
    .click();
}

async function openClient(page: Page): Promise<void> {
  await signedIn(page, E2E_PLATFORM_EMAIL);
  await openFromMenu(page, 'Clientes');
  await page.getByRole('link', { name: new RegExp(CLIENT) }).click();
  await expect(page.getByRole('heading', { name: CLIENT })).toBeVisible();
}

// O cadastro pela plataforma é uma sequência: plano, cliente, assinatura, condomínio e síndico.
test.describe.configure({ mode: 'serial' });

test.describe('Plataforma no navegador', () => {
  test('morador não vê os itens da plataforma', async ({ page }) => {
    await signedIn(page, E2E_EMAIL);
    const menu = page.getByRole('navigation', { name: 'Principal' });

    await expect(menu.getByRole('link', { name: 'Painel' })).toBeVisible();
    await expect(menu.getByRole('link', { name: 'Clientes' })).toHaveCount(0);
    await expect(menu.getByRole('link', { name: 'Planos' })).toHaveCount(0);
  });

  test('admin da plataforma, sem condomínio, vê só o que é dele e cria um plano', async ({
    page,
  }) => {
    await signedIn(page, E2E_PLATFORM_EMAIL);
    const menu = page.getByRole('navigation', { name: 'Principal' });
    await expect(menu.getByRole('link', { name: 'Comunicados' })).toHaveCount(0);
    await expect(page.getByText('Você administra a plataforma.')).toBeVisible();

    await openFromMenu(page, 'Planos');
    await page.getByLabel('Nome do plano').fill(PLAN);
    await page.getByLabel('Preço mensal (R$)').fill('199,90');
    await page.getByRole('button', { name: 'Criar plano' }).click();

    const plan = page.getByRole('list', { name: 'Planos' }).getByRole('listitem').filter({
      hasText: PLAN,
    });
    await expect(plan).toContainText(/R\$\s199,90 por mês/);
  });

  test('admin cria o cliente, abre a assinatura e cadastra o condomínio', async ({ page }) => {
    await signedIn(page, E2E_PLATFORM_EMAIL);
    await openFromMenu(page, 'Clientes');
    await page.getByLabel('Nome do cliente').fill(CLIENT);
    await page.getByRole('button', { name: 'Criar cliente' }).click();
    await expect(page.getByRole('heading', { name: CLIENT })).toBeVisible();

    await page.getByLabel('Plano').selectOption({ label: PLAN });
    await page.getByLabel('Começa como').selectOption({ label: 'Em teste' });
    await page.getByLabel('Fim do período').fill(inDays(30));
    await page.getByRole('button', { name: 'Abrir assinatura' }).click();
    await expect(page.getByText('Em teste', { exact: true })).toBeVisible();
    await page.getByLabel('Nova situação').selectOption({ label: 'Ativa' });
    await page.getByRole('button', { name: 'Registrar' }).click();
    await expect(page.getByText('Ativa', { exact: true })).toBeVisible();

    await page.getByLabel('Nome', { exact: true }).fill(CONDOMINIUM);
    await page.getByLabel('Razão social').fill(`${CONDOMINIUM} LTDA`);
    await page.getByLabel('CNPJ').fill(cnpjFrom(run));
    await page.getByLabel('Rua', { exact: true }).fill('Rua das Palmeiras');
    await page.getByLabel('Número', { exact: true }).fill('1000');
    await page.getByLabel('Bairro').fill('Centro');
    await page.getByLabel('Cidade').fill('São Paulo');
    await page.getByLabel('UF', { exact: true }).fill('SP');
    await page.getByLabel('CEP').fill('01311000');
    await page.getByRole('button', { name: 'Criar condomínio' }).click();

    await expect(
      page.getByRole('list', { name: 'Condomínios do cliente' }).getByText(CONDOMINIUM),
    ).toBeVisible();
  });

  test('E2E-01: o administrador convidado pela plataforma entra no condomínio novo', async ({
    page,
    browser,
  }) => {
    await openClient(page);
    const condominium = page
      .getByRole('list', { name: 'Condomínios do cliente' })
      .getByRole('listitem')
      .filter({ hasText: CONDOMINIUM });
    await condominium.getByRole('button', { name: 'Convidar administrador' }).click();
    await condominium.getByLabel('Nome do administrador').fill(MANAGER);
    await condominium.getByLabel('Email do administrador').fill(MANAGER_EMAIL);
    await condominium.getByLabel('CPF do administrador').fill(uniqueCpf());
    await condominium.getByRole('button', { name: 'Enviar convite' }).click();
    const link = await condominium.getByLabel('Link do convite do administrador').inputValue();

    const manager = await browser.newContext();
    try {
      const managerPage = await manager.newPage();
      await managerPage.goto(link);
      await managerPage.getByLabel('Crie sua senha').fill(MANAGER_PASSWORD);
      await managerPage.getByLabel('Repita a senha').fill(MANAGER_PASSWORD);
      await managerPage.getByRole('button', { name: 'Ativar acesso' }).click();

      await expect(managerPage.getByRole('heading', { name: 'Olá, Administradora' })).toBeVisible();
      await expect(managerPage.getByRole('main').getByText(CONDOMINIUM)).toBeVisible();
      await expect(
        managerPage
          .getByRole('navigation', { name: 'Principal' })
          .getByRole('link', { name: 'Estrutura' }),
      ).toBeVisible();
    } finally {
      await manager.close();
    }
  });

  test('suspender o cliente tira o acesso de quem é dele', async ({ page, browser }) => {
    await openClient(page);
    await page.getByRole('button', { name: 'Suspender' }).click();
    await confirmDialog(page, 'Suspender');
    await expect(page.getByText('Suspenso', { exact: true })).toBeVisible();

    const manager = await browser.newContext();
    try {
      const managerPage = await manager.newPage();
      await signIn(managerPage, MANAGER_EMAIL, MANAGER_PASSWORD);
      await expect(managerPage.getByRole('main').getByRole('alert')).toHaveText(
        'O acesso da sua administradora está suspenso. Fale com o suporte.',
      );
    } finally {
      await manager.close();
    }
  });
});
