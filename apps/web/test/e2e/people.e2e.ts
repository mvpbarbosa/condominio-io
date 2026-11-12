import { expect, type Page, test } from '@playwright/test';
import { uniqueCpf } from '../../../api/test/e2e/support/cpf';
import { E2E_SINDICO_EMAIL } from '../../../api/test/e2e/support/fixtures';
import { confirmDialog, signedIn } from './support/flows';

const run = `${Date.now() % 1_000_000}`;
const BLOCK = `Bloco W${run}`;
const UNIT = `P${run}`;
const UNIT_LABEL = `${BLOCK} · ${UNIT}`;
const COPY_BLOCK = `Bloco C${run}`;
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
    await expect(
      page.getByRole('list', { name: `Unidades de ${BLOCK}` }).getByText(UNIT, { exact: true }),
    ).toBeVisible();

    await page.getByLabel('Identificação da vaga').fill(PARKING);
    await page.getByLabel('Unidade da vaga', { exact: true }).selectOption({ label: UNIT_LABEL });
    await page.getByRole('button', { name: 'Criar vaga' }).click();
    const parking = page.getByRole('list', { name: 'Vagas' }).getByRole('listitem').filter({
      hasText: PARKING,
    });
    await expect(parking).toContainText(`Unidade ${UNIT}`);
  });

  test('síndico gera a grade por andar e copia o padrão do bloco para outro', async ({ page }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await openFromMenu(page, 'Estrutura');
    await page.getByLabel('Nome do bloco').fill(COPY_BLOCK);
    await page.getByRole('button', { name: 'Criar bloco' }).click();
    await expect(page.getByRole('list', { name: 'Blocos' }).getByText(COPY_BLOCK)).toBeVisible();

    await page.getByLabel('Último andar').fill('2');
    await page.getByLabel('Unidades por andar').fill('2');
    await expect(page.getByRole('table', { name: 'Prévia das unidades' })).toContainText('202');
    await page.getByRole('checkbox', { name: BLOCK, exact: true }).check();
    await page.getByRole('button', { name: 'Gerar unidades' }).click();
    await expect(page.getByText('4 unidade(s) criada(s).')).toBeVisible();
    const grid = page.getByRole('list', { name: `Unidades de ${BLOCK}` });
    for (const identifier of ['101', '102', '201', '202']) {
      await expect(grid.getByText(identifier, { exact: true })).toBeVisible();
    }

    await page.getByRole('button', { name: 'Copiar de um bloco' }).click();
    await page.getByLabel('Bloco modelo').selectOption({ label: BLOCK });
    await page.getByRole('checkbox', { name: COPY_BLOCK, exact: true }).check();
    await page.getByRole('button', { name: 'Gerar unidades' }).click();
    await expect(page.getByText('5 unidade(s) criada(s).')).toBeVisible();
    await expect(
      page
        .getByRole('list', { name: `Unidades de ${COPY_BLOCK}` })
        .getByText(UNIT, { exact: true }),
    ).toBeVisible();
  });

  test('síndico exclui as unidades geradas a mais, e a que tem vaga fica com o motivo', async ({
    page,
  }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await openFromMenu(page, 'Estrutura');

    await page.getByRole('button', { name: 'Excluir unidades' }).click();
    await page.getByRole('button', { name: `Marcar todas de ${COPY_BLOCK}` }).click();
    await expect(page.getByText('5 unidade(s) marcada(s).')).toBeVisible();
    await page.getByRole('button', { name: 'Excluir marcadas' }).click();
    await confirmDialog(page, 'Excluir');
    await expect(page.getByText('5 unidades excluídas.')).toBeVisible();
    await expect(page.getByRole('list', { name: `Unidades de ${COPY_BLOCK}` })).toHaveCount(0);

    await page.getByRole('button', { name: 'Excluir unidades' }).click();
    await page.getByRole('button', { name: `202 de ${BLOCK}` }).click();
    await page.getByRole('button', { name: `${UNIT} de ${BLOCK}` }).click();
    await page.getByRole('button', { name: 'Excluir marcadas' }).click();
    await confirmDialog(page, 'Excluir');
    await expect(
      page.getByText(
        `1 unidade excluída. Ficaram, porque já têm histórico: ${UNIT_LABEL} (vaga ligada).`,
      ),
    ).toBeVisible();
    const grid = page.getByRole('list', { name: `Unidades de ${BLOCK}` });
    await expect(grid.getByText(UNIT, { exact: true })).toBeVisible();
    await expect(grid.getByText('202', { exact: true })).toHaveCount(0);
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

  test('com email no cadastro, o convite de morador sai junto', async ({ page }) => {
    const name = `Morador Convite ${run}`;
    await signedIn(page, E2E_SINDICO_EMAIL);
    await openFromMenu(page, 'Moradores');

    await page.getByLabel('Nome completo').fill(name);
    await page.getByLabel('Unidade', { exact: true }).selectOption({ label: UNIT_LABEL });
    await page.getByLabel('Email para acesso ao app').fill(`morador-convite-${run}@condominio.io`);
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(page.getByText('Para enviar o convite de acesso, informe o CPF.')).toBeVisible();

    await page.getByLabel('CPF').fill(uniqueCpf());
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(page.getByText(`Convite criado para ${name}`)).toBeVisible();
    await expect(page.getByLabel('Link do convite')).toHaveValue(/\/convite\//);
    await expect(page.getByRole('listitem').filter({ hasText: name })).toContainText(
      `Unidade ${UNIT_LABEL}`,
    );
  });

  test('o convite com o mesmo CPF liga o acesso ao cadastro, e a moradora pede alteração', async ({
    page,
    browser,
  }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await openFromMenu(page, 'Convites');
    // O CPF de quem já está em Moradores completa o nome e mostra o cadastro achado.
    await page.getByLabel('CPF').fill(CPF);
    await expect(page.getByText(/Cadastro encontrado/)).toContainText(UNIT);
    await expect(page.getByLabel('Nome completo')).toHaveValue(RESIDENT);
    await page.getByLabel('Email').fill(RESIDENT_EMAIL);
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
    await confirmDialog(page, 'Aprovar');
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
    await confirmDialog(page, 'Encerrar vínculo');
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
