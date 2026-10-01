import { expect, type Page, test } from '@playwright/test';
import { E2E_SINDICO_EMAIL } from '../../../api/test/e2e/support/fixtures';
import { signedIn } from './support/flows';

const run = `${Date.now() % 1_000_000}`;
const BLOCK = `Bloco W${run}`;
const UNIT = `P${run}`;
const UNIT_LABEL = `${BLOCK} · ${UNIT}`;
const PARKING = `G${run}`;
const RESIDENT = `Moradora Cadastro ${run}`;
const RESIDENT_EMAIL = `moradora-cadastro-${run}@condominio.io`;
const NEW_PHONE = '(11) 98888-7777';

// CPF com dígitos verificadores válidos, diferente a cada execução.
function cpfFrom(seed: string): string {
  const base = seed.padStart(9, '7').slice(-9).split('').map(Number);
  if (base.every((digit) => digit === base[0])) base[0] = (base[0] + 1) % 10;
  const check = (digits: number[]) => {
    const sum = digits.reduce(
      (total, digit, index) => total + digit * (digits.length + 1 - index),
      0,
    );
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  const first = check(base);
  return [...base, first, check([...base, first])].join('');
}

const CPF = cpfFrom(run);

async function openFromMenu(page: Page, label: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: label })
    .click();
}

// Os passos seguem o cadastro de uma pessoa: estrutura, cadastro, convite, pedido e vínculos.
test.describe.configure({ mode: 'serial' });

test.describe('Estrutura e moradores no navegador', () => {
  test('síndico cria bloco, unidade e vaga ligada à unidade', async ({ page }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await openFromMenu(page, 'Estrutura');

    await page.getByLabel('Nome do bloco').fill(BLOCK);
    await page.getByRole('button', { name: 'Criar bloco' }).click();
    await expect(page.getByRole('list', { name: 'Blocos' }).getByText(BLOCK)).toBeVisible();

    await page.getByLabel('Identificação da unidade').fill(UNIT);
    await page.getByLabel('Bloco', { exact: true }).selectOption({ label: BLOCK });
    await page.getByRole('button', { name: 'Criar unidade' }).click();
    await expect(page.getByRole('list', { name: 'Unidades' }).getByText(UNIT_LABEL)).toBeVisible();

    await page.getByLabel('Identificação da vaga').fill(PARKING);
    await page.getByLabel('Unidade da vaga', { exact: true }).selectOption({ label: UNIT_LABEL });
    await page.getByRole('button', { name: 'Criar vaga' }).click();
    const parking = page.getByRole('list', { name: 'Vagas' }).getByRole('listitem').filter({
      hasText: PARKING,
    });
    await expect(parking).toContainText(`Unidade ${UNIT}`);
  });

  test('síndico cadastra a moradora com CPF na unidade', async ({ page }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await openFromMenu(page, 'Moradores');

    await page.getByLabel('Nome completo').fill(RESIDENT);
    await page.getByLabel('Unidade', { exact: true }).selectOption({ label: UNIT_LABEL });
    await page.getByLabel('CPF').fill(CPF);
    await page.getByRole('button', { name: 'Cadastrar' }).click();

    const row = page.getByRole('listitem').filter({ hasText: RESIDENT });
    await expect(row).toContainText(`Unidade ${UNIT_LABEL}`);
    await expect(row).toContainText(`CPF final ${CPF.slice(-4)}`);
  });

  test('o convite com o mesmo CPF liga o acesso ao cadastro, e a moradora pede alteração', async ({
    page,
    browser,
  }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await openFromMenu(page, 'Convites');
    await page.getByLabel('Nome completo').fill(RESIDENT);
    await page.getByLabel('Email').fill(RESIDENT_EMAIL);
    await page.getByLabel('CPF').fill(CPF);
    await page.getByRole('button', { name: 'Convidar' }).click();
    const link = await page.getByLabel('Link do convite').inputValue();

    const guest = await browser.newContext();
    try {
      const guestPage = await guest.newPage();
      await guestPage.goto(link);
      await guestPage.getByLabel('Crie sua senha').fill('senha-da-moradora-1');
      await guestPage.getByLabel('Repita a senha').fill('senha-da-moradora-1');
      await guestPage.getByRole('button', { name: 'Ativar acesso' }).click();
      await expect(guestPage.getByRole('heading', { name: 'Olá, Moradora' })).toBeVisible();

      // A unidade do cadastro aparece para ela sem nenhum vínculo novo: é a mesma pessoa.
      await openFromMenu(guestPage, 'Veículos');
      await expect(guestPage.getByLabel('Unidade')).toContainText(UNIT);

      await openFromMenu(guestPage, 'Pedidos');
      await guestPage.getByLabel('Novo telefone').fill(NEW_PHONE);
      await guestPage.getByRole('button', { name: 'Enviar pedido' }).click();
      await expect(guestPage.getByText('Pedido enviado para análise.')).toBeVisible();
      await expect(guestPage.getByRole('main').getByText('Aguardando análise')).toBeVisible();
    } finally {
      await guest.close();
    }
  });

  test('síndico aprova o pedido e o telefone novo aparece no cadastro', async ({ page }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await openFromMenu(page, 'Pedidos');

    const request = page.getByRole('listitem').filter({ hasText: RESIDENT });
    await expect(request).toContainText(`Telefone: ${NEW_PHONE}`);
    await request.getByRole('button', { name: 'Aprovar' }).click();
    await request.getByRole('button', { name: 'Sim' }).click();
    await expect(page.getByText('Nenhum pedido aguardando análise.')).toBeVisible();
    await page.getByRole('tab', { name: 'Todos' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: RESIDENT })).toContainText(
      'Aprovado',
    );

    await openFromMenu(page, 'Moradores');
    await expect(page.getByRole('listitem').filter({ hasText: RESIDENT })).toContainText(NEW_PHONE);
  });

  test('síndico encerra o vínculo, que segue no histórico, e vincula de novo por Membros', async ({
    page,
  }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await openFromMenu(page, 'Moradores');

    const row = page.getByRole('listitem').filter({ hasText: RESIDENT });
    await row.getByRole('button', { name: 'Encerrar vínculo' }).click();
    await row.getByRole('button', { name: 'Sim' }).click();
    await expect(row).toHaveCount(0);
    await page.getByLabel('Mostrar vínculos encerrados').check();
    await expect(page.getByRole('listitem').filter({ hasText: RESIDENT })).toContainText(
      'Encerrado em',
    );

    await openFromMenu(page, 'Membros');
    const member = page.getByRole('listitem').filter({ hasText: RESIDENT_EMAIL });
    await member.getByRole('button', { name: 'Vincular a unidade' }).click();
    await member.getByLabel('Unidade', { exact: true }).selectOption({ label: UNIT_LABEL });
    await member.getByRole('button', { name: 'Vincular', exact: true }).click();
    await expect(page.getByText(`${RESIDENT} foi vinculado(a) à unidade.`)).toBeVisible();

    await openFromMenu(page, 'Moradores');
    await expect(page.getByRole('listitem').filter({ hasText: RESIDENT })).toContainText(
      `Unidade ${UNIT_LABEL}`,
    );
  });
});
