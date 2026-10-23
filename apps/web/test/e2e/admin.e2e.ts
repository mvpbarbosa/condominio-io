import { expect, type Page, test } from '@playwright/test';
import { uniqueCpf } from '../../../api/test/e2e/support/cpf';
import { E2E_EMAIL, E2E_SINDICO_EMAIL } from '../../../api/test/e2e/support/fixtures';
import { confirmDialog, signedIn } from './support/flows';

const run = `${Date.now() % 1_000_000}`;
const ROLE = `Portaria ${run}`;
const GUEST_NAME = `Convidada Web ${run}`;
const GUEST_EMAIL = `convidada-web-${run}@condominio.io`;
const SPACE = `Quadra Web ${run}`;
const NIGHT_SPACE = `Salão da Noite ${run}`;

async function openFromMenu(page: Page, label: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: label })
    .click();
}

// Cada passo usa o que o anterior criou: o papel vai no convite, e o membro convidado é suspenso.
test.describe.configure({ mode: 'serial' });

test.describe('Administração no navegador', () => {
  test('morador não vê os itens de administração', async ({ page }) => {
    await signedIn(page, E2E_EMAIL);
    const menu = page.getByRole('navigation', { name: 'Principal' });

    await expect(menu.getByRole('link', { name: 'Reservas' })).toBeVisible();
    for (const label of ['Espaços', 'Convites', 'Membros', 'Papéis', 'Auditoria']) {
      await expect(menu.getByRole('link', { name: label })).toHaveCount(0);
    }
  });

  test('síndico cria um papel com as permissões escolhidas', async ({ page }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await openFromMenu(page, 'Papéis');

    await page.getByLabel('Nome do papel').fill(ROLE);
    const picker = page.getByRole('group', { name: 'Permissões do novo papel' });
    await picker.getByLabel('Ver espaços').check();
    await picker.getByLabel('Ver reservas').check();
    await page.getByRole('button', { name: 'Criar papel' }).click();

    await expect(page.getByRole('heading', { name: ROLE })).toBeVisible();
  });

  test('síndico convida com o papel novo e a pessoa entra pelo link', async ({ page, browser }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await openFromMenu(page, 'Convites');

    await page.getByLabel('CPF').fill(uniqueCpf());
    await page.getByLabel('Nome completo').fill(GUEST_NAME);
    await page.getByLabel('Email').fill(GUEST_EMAIL);
    await page.getByLabel('Papel').selectOption({ label: ROLE });
    await page.getByRole('button', { name: 'Convidar' }).click();
    // Papel além de morador é confirmado antes: é acesso de gestão.
    await expect(page.getByRole('dialog')).toContainText(`como ${ROLE}`);
    await confirmDialog(page, 'Convidar');
    const link = await page.getByLabel('Link do convite').inputValue();
    await expect(page.getByRole('main').getByText(GUEST_EMAIL, { exact: true })).toBeVisible();

    // A pessoa convidada abre o link em outro navegador, sem a sessão de quem convidou.
    const guest = await browser.newContext();
    try {
      const guestPage = await guest.newPage();
      await guestPage.goto(link);
      await guestPage.getByLabel('Crie sua senha').fill('senha-da-convidada-1');
      await guestPage.getByLabel('Repita a senha').fill('senha-da-convidada-1');
      await guestPage.getByRole('button', { name: 'Ativar acesso' }).click();
      await expect(guestPage.getByRole('heading', { name: 'Olá, Convidada' })).toBeVisible();
    } finally {
      await guest.close();
    }
  });

  test('síndico vê o membro com o papel e suspende e reativa o acesso', async ({ page }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await openFromMenu(page, 'Membros');

    const row = page.getByRole('listitem').filter({ hasText: GUEST_EMAIL });
    await expect(row.getByText(ROLE)).toBeVisible();
    await row.getByRole('button', { name: 'Suspender' }).click();
    await confirmDialog(page, 'Suspender');
    await expect(row.getByText('Suspenso', { exact: true })).toBeVisible();
    await row.getByRole('button', { name: 'Reativar' }).click();
    await expect(row.getByText('Ativo', { exact: true })).toBeVisible();
  });

  test('a auditoria mostra quem suspendeu o membro', async ({ page }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await openFromMenu(page, 'Auditoria');
    await page.getByLabel('Recurso').selectOption({ label: 'Membros' });

    const suspended = page.getByRole('listitem').filter({ hasText: 'Membro suspenso' }).first();
    await expect(suspended).toContainText('Síndico E2E');
    await suspended.getByText('Ver detalhes').click();
    await expect(suspended.getByText(/SUSPENDED/)).toBeVisible();
  });

  test('síndico cria um espaço com a grade da semana e depois o desativa', async ({ page }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await openFromMenu(page, 'Espaços');
    await page.getByRole('link', { name: 'Novo espaço' }).click();

    await page.getByLabel('Nome', { exact: true }).fill(SPACE);
    await page.getByLabel('Tipo').selectOption({ label: 'Quadra' });
    await page.getByLabel('Capacidade (pessoas)').fill('12');
    await page.getByLabel('Duração de cada reserva').selectOption({ label: '1 hora' });
    await page.getByRole('checkbox', { name: 'Sábado' }).check();
    await page.getByLabel('Abertura de Sábado').fill('08:00');
    await page.getByLabel('Fechamento de Sábado').fill('12:00');
    await expect(
      page.getByText('Horários: 08:00 às 09:00, 09:00 às 10:00, 10:00 às 11:00, 11:00 às 12:00'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Criar espaço' }).click();

    await expect(page).toHaveURL(/\/espacos$/);
    const row = page.getByRole('listitem').filter({ hasText: SPACE });
    await expect(row).toContainText('Sáb 08:00 às 12:00');
    await row.getByRole('button', { name: 'Desativar' }).click();
    await confirmDialog(page, 'Desativar');
    await expect(row.getByText('Inativo', { exact: true })).toBeVisible();
  });

  test('síndico cria o salão de dia inteiro, de sábado ao meio-dia até as 2h de domingo', async ({
    page,
  }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await openFromMenu(page, 'Espaços');
    await page.getByRole('link', { name: 'Novo espaço' }).click();

    await page.getByLabel('Nome', { exact: true }).fill(NIGHT_SPACE);
    await page.getByLabel('Capacidade (pessoas)').fill('80');
    await page.getByLabel('Duração de cada reserva').selectOption({ label: 'Dia inteiro' });
    await page.getByRole('checkbox', { name: 'Sábado' }).check();
    await expect(page.getByText('O dia todo, de 00:00 a 24:00')).toBeVisible();
    await page.getByRole('checkbox', { name: 'Horário próprio' }).check();
    await page.getByLabel('Abertura de Sábado').fill('12:00');
    await page.getByLabel('Fechamento de Sábado').fill('02:00');
    await expect(page.getByText('termina no dia seguinte', { exact: true })).toBeVisible();
    await expect(page.getByText('Uma reserva: 12:00 às 02:00 do dia seguinte')).toBeVisible();
    await page.getByRole('button', { name: 'Criar espaço' }).click();

    await expect(page).toHaveURL(/\/espacos$/);
    const row = page.getByRole('listitem').filter({ hasText: NIGHT_SPACE });
    await expect(row).toContainText('Sáb 12:00 às 02:00 do dia seguinte');
    await expect(row).toContainText('reserva do dia inteiro');
  });
});
