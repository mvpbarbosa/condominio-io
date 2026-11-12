import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { cpfFrom } from '../../../api/test/e2e/support/cpf';
import { E2E_PLATFORM_EMAIL } from '../../../api/test/e2e/support/fixtures';
import { linkToken, mailsTo, waitForMail } from '../../../api/test/e2e/support/mail';
import { signedIn } from '../e2e/support/flows';
import { MANUAL_CLIENT, MANUAL_PLAN } from './story';
import { pause, recordGif, settled, shot, type } from './support/capture';

// O manual conta a história de um condomínio do zero: a plataforma cria o cliente, a
// administradora monta a estrutura e os espaços, o morador entra, reserva e recupera a senha.
// Cada passo usa o que o anterior criou.
test.describe.configure({ mode: 'serial' });

type Session = Awaited<ReturnType<BrowserContext['storageState']>>;

const CONDOMINIUM = 'Residencial Jardim das Flores';
const ADMIN = {
  name: 'Ana Ribeiro',
  email: 'ana.ribeiro@horizonte.example',
  password: 'senha-da-ana-123',
  cpf: cpfFrom('321456987'),
};
const SINDICO = {
  name: 'Roberto Lima',
  email: 'roberto.lima@horizonte.example',
  password: 'senha-do-roberto-123',
  cpf: cpfFrom('456789123'),
};
const RESIDENT = {
  name: 'Carlos Mendes',
  email: 'carlos.mendes@exemplo.com',
  password: 'senha-do-carlos-123',
  newPassword: 'senha-nova-do-carlos',
  cpf: cpfFrom('789123456'),
};
const OWNER = { name: 'Juliana Costa', cpf: cpfFrom('654987321') };
const SALAO = 'Salão de festas';

const state: {
  platform?: Session;
  admin?: Session;
  resident?: Session;
  adminLink?: string;
  sindicoLink?: string;
  residentLink?: string;
} = {};

// CNPJ com dígitos verificadores válidos.
function cnpj(): string {
  const base = [1, 2, 3, 4, 5, 6, 7, 8, 0, 0, 0, 1];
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

// Próximo sábado a pelo menos três dias, dentro da antecedência dos espaços.
function nextSaturday(): string {
  const date = new Date(Date.now() + 3 * 86_400_000);
  while (date.getUTCDay() !== 6) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

async function menu(page: Page, label: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: label })
    .click();
}

async function signedInAs(page: Page, session: Session | undefined, path: string): Promise<void> {
  await page.context().addCookies(session?.cookies ?? []);
  await page.goto(path);
  await settled(page);
}

async function acceptInvitation(page: Page, link: string, password: string): Promise<void> {
  await page.goto(link);
  await page.getByLabel('Crie sua senha').fill(password);
  await page.getByLabel('Repita a senha').fill(password);
  await page.getByRole('button', { name: 'Ativar acesso' }).click();
  await page.waitForURL(/\/painel$/);
  await page.getByRole('heading', { name: /^Olá,/ }).waitFor();
}

// Imagem do comunicado: um cartaz simples, desenhado numa página e capturado. Na proporção 4:3 da
// miniatura, para nada ficar cortado.
async function poster(page: Page): Promise<Buffer> {
  await page.setContent(`
    <div id="poster" style="width:800px;height:600px;display:flex;flex-direction:column;
      justify-content:center;align-items:center;gap:20px;font-family:Arial,sans-serif;
      background:linear-gradient(135deg,#0f766e,#14b8a6);color:white;text-align:center;">
      <div style="font-size:52px;font-weight:700;line-height:1.15;">Limpeza da<br>caixa d'água</div>
      <div style="font-size:34px;">Sábado, das 9h às 12h</div>
      <div style="font-size:26px;opacity:.9;">Torres A e B ficam sem água no período</div>
    </div>`);
  return page.locator('#poster').screenshot();
}

test.describe('Manual do usuário', () => {
  test('tela de entrada', async ({ page }) => {
    await page.goto('/login');
    await shot(page, '01-login');
  });

  test('plataforma: plano, cliente, assinatura e condomínio', async ({ page }) => {
    await signedIn(page, E2E_PLATFORM_EMAIL);
    state.platform = await page.context().storageState();
    await shot(page, '10-plataforma-painel');

    await menu(page, 'Planos');
    await page.getByLabel('Nome do plano').fill(MANUAL_PLAN);
    await page.getByLabel('Preço mensal (R$)').fill('299,00');
    await page.getByRole('button', { name: 'Criar plano' }).click();
    await expect(
      page.getByRole('list', { name: 'Planos' }).getByRole('listitem').filter({
        hasText: MANUAL_PLAN,
      }),
    ).toContainText('por mês');
    await shot(page, '11-plataforma-planos');

    await menu(page, 'Clientes');
    await page.getByLabel('Nome do cliente').fill(MANUAL_CLIENT);
    await page.getByRole('button', { name: 'Criar cliente' }).click();
    await expect(page.getByRole('heading', { name: MANUAL_CLIENT })).toBeVisible();
    await page.getByLabel('Plano').selectOption({ label: MANUAL_PLAN });
    await page.getByLabel('Começa como').selectOption({ label: 'Em teste' });
    await page.getByLabel('Fim do período').fill(inDays(30));
    await page.getByRole('button', { name: 'Abrir assinatura' }).click();
    await expect(page.getByText('Em teste', { exact: true })).toBeVisible();
    await page.getByLabel('Nova situação').selectOption({ label: 'Ativa' });
    await page.getByRole('button', { name: 'Registrar' }).click();
    await expect(page.getByText('Ativa', { exact: true })).toBeVisible();

    await page.getByLabel('Nome', { exact: true }).fill(CONDOMINIUM);
    await page.getByLabel('Razão social').fill(`Condomínio ${CONDOMINIUM}`);
    await page.getByLabel('CNPJ').fill(cnpj());
    await page.getByLabel('Rua', { exact: true }).fill('Rua das Acácias');
    await page.getByLabel('Número', { exact: true }).fill('250');
    await page.getByLabel('Bairro').fill('Jardim Botânico');
    await page.getByLabel('Cidade').fill('Curitiba');
    await page.getByLabel('UF', { exact: true }).fill('PR');
    await page.getByLabel('CEP').fill('80210170');
    await page.getByRole('button', { name: 'Criar condomínio' }).click();
    await expect(
      page.getByRole('list', { name: 'Condomínios do cliente' }).getByText(CONDOMINIUM),
    ).toBeVisible();
    await shot(page, '12-plataforma-cliente', true);
  });

  test('plataforma convida a administradora do condomínio', async ({ browser }, info) => {
    await recordGif(
      browser,
      info,
      'convidar-administradora',
      state.platform,
      '/plataforma/clientes',
      async (page) => {
        await page.getByRole('link', { name: new RegExp(MANUAL_CLIENT) }).click();
        const condominium = page
          .getByRole('list', { name: 'Condomínios do cliente' })
          .getByRole('listitem')
          .filter({ hasText: CONDOMINIUM });
        await condominium.scrollIntoViewIfNeeded();
        await pause(page);
        await condominium.getByRole('button', { name: 'Convidar administrador' }).click();
        await type(condominium.getByLabel('Nome do administrador'), ADMIN.name);
        await type(condominium.getByLabel('Email do administrador'), ADMIN.email);
        await type(condominium.getByLabel('CPF do administrador'), ADMIN.cpf);
        await pause(page);
        await condominium.getByRole('button', { name: 'Enviar convite' }).click();
        const link = condominium.getByLabel('Link do convite do administrador');
        await expect(link).toBeVisible();
        state.adminLink = await link.inputValue();
        await pause(page, 1200);
      },
    );
  });

  test('a administradora aceita o convite e entra', async ({ page }) => {
    await page.goto(state.adminLink as string);
    await shot(page, '20-convite-aceite');
    await acceptInvitation(page, state.adminLink as string, ADMIN.password);
    state.admin = await page.context().storageState();
    await shot(page, '21-painel-administradora');
  });

  test('estrutura: blocos e unidades geradas por andar', async ({ browser }, info) => {
    await recordGif(browser, info, 'gerar-unidades', state.admin, '/estrutura', async (page) => {
      const blockName = page.getByLabel('Nome do bloco');
      for (const block of ['Torre A', 'Torre B']) {
        await type(blockName, block);
        await page.getByRole('button', { name: 'Criar bloco' }).click();
        await expect(page.getByRole('list', { name: 'Blocos' }).getByText(block)).toBeVisible();
        await expect(blockName).toHaveValue('');
      }
      await page.getByText('Gerar unidades', { exact: true }).first().scrollIntoViewIfNeeded();
      await pause(page);
      await page.getByLabel('Último andar').fill('4');
      await page.getByLabel('Unidades por andar').fill('4');
      await page.getByRole('checkbox', { name: 'Torre A', exact: true }).check();
      await page.getByRole('checkbox', { name: 'Torre B', exact: true }).check();
      await pause(page, 1200);
      await page.getByRole('button', { name: 'Gerar unidades' }).click();
      await expect(page.getByText('32 unidade(s) criada(s).')).toBeVisible();
      await pause(page);
      await page.getByRole('heading', { name: 'Unidades', exact: true }).scrollIntoViewIfNeeded();
      await pause(page, 1500);
    });
  });

  test('estrutura: excluir as unidades criadas a mais', async ({ browser, page }, info) => {
    const markFourthFloorOfTowerB = async (target: Page) => {
      await target.getByRole('button', { name: 'Excluir unidades' }).click();
      for (const identifier of ['401', '402', '403', '404']) {
        await target.getByRole('button', { name: `${identifier} de Torre B` }).click();
        await pause(target, 300);
      }
      await target.getByRole('button', { name: 'Excluir marcadas' }).click();
      await expect(target.getByRole('dialog')).toBeVisible();
    };

    await signedInAs(page, state.admin, '/estrutura');
    await markFourthFloorOfTowerB(page);
    await shot(page, '31-estrutura-excluir-confirmacao');
    await page.getByRole('dialog').getByRole('button', { name: 'Voltar' }).click();
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();

    await recordGif(browser, info, 'excluir-unidades', state.admin, '/estrutura', async (gif) => {
      await gif.getByRole('heading', { name: 'Unidades', exact: true }).scrollIntoViewIfNeeded();
      await pause(gif);
      await markFourthFloorOfTowerB(gif);
      await pause(gif, 1200);
      await gif.getByRole('dialog').getByRole('button', { name: 'Excluir', exact: true }).click();
      await expect(gif.getByText('4 unidades excluídas.')).toBeVisible();
      await pause(gif, 1500);
    });

    await page.reload();
    await settled(page);
    await page.getByLabel('Identificação da vaga').fill('G-01');
    await page
      .getByLabel('Unidade da vaga', { exact: true })
      .selectOption({ label: 'Torre A · 101' });
    await page.getByRole('button', { name: 'Criar vaga' }).click();
    await expect(page.getByRole('list', { name: 'Vagas' })).toContainText('G-01');
    await shot(page, '30-estrutura', true);
  });

  test('espaços: salão de dia inteiro até a madrugada e churrasqueira em blocos', async ({
    browser,
    page,
  }, info) => {
    await recordGif(
      browser,
      info,
      'criar-espaco-dia-inteiro',
      state.admin,
      '/espacos/novo',
      async (gif) => {
        await type(gif.getByLabel('Nome', { exact: true }), SALAO);
        await gif.getByLabel('Capacidade (pessoas)').fill('80');
        await gif.getByLabel('Limite de convidados por reserva').fill('60');
        await pause(gif, 500);
        await gif.getByLabel('Duração de cada reserva').selectOption({ label: 'Dia inteiro' });
        await gif.getByLabel('Reserva precisa de aprovação da administração').check();
        await pause(gif, 500);
        await gif.getByRole('heading', { name: 'Funcionamento' }).scrollIntoViewIfNeeded();
        await gif.getByRole('checkbox', { name: 'Sábado' }).check();
        await pause(gif, 500);
        await gif.getByRole('checkbox', { name: 'Horário próprio' }).check();
        await gif.getByLabel('Abertura de Sábado').fill('12:00');
        await gif.getByLabel('Fechamento de Sábado').fill('02:00');
        await pause(gif, 1800);
        await gif.getByRole('button', { name: 'Criar espaço' }).click();
        await gif.waitForURL(/\/espacos$/);
        await settled(gif);
        await pause(gif, 1200);
      },
    );

    await signedInAs(page, state.admin, '/espacos/novo');
    await page.getByLabel('Nome', { exact: true }).fill('Churrasqueira');
    await page.getByLabel('Tipo').selectOption({ label: 'Churrasqueira' });
    await page.getByLabel('Capacidade (pessoas)').fill('20');
    await page.getByLabel('Limite de convidados por reserva').fill('15');
    await page.getByLabel('Duração de cada reserva').selectOption({ label: '4 horas' });
    for (const day of ['Sábado', 'Domingo']) {
      await page.getByRole('checkbox', { name: day }).check();
      await page.getByLabel(`Abertura de ${day}`).fill('10:00');
      await page.getByLabel(`Fechamento de ${day}`).fill('22:00');
    }
    await shot(page, '41-espaco-blocos', true);
    await page.getByRole('button', { name: 'Criar espaço' }).click();
    await page.waitForURL(/\/espacos$/);
    await shot(page, '40-espacos');
  });

  test('moradores: cadastro com convite automático', async ({ page }) => {
    await signedInAs(page, state.admin, '/moradores');
    await page.getByLabel('Nome completo').fill(RESIDENT.name);
    await page.getByLabel('Unidade', { exact: true }).selectOption({ label: 'Torre A · 101' });
    await page.getByLabel('CPF').fill(RESIDENT.cpf);
    await page.getByLabel('Telefone').fill('41987654321');
    await page.getByLabel('Email para acesso ao app').fill(RESIDENT.email);
    await shot(page, '50-moradores-cadastro', true);
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    const link = page.getByLabel('Link do convite');
    await expect(link).toBeVisible();
    state.residentLink = await link.inputValue();

    await page.getByLabel('Nome completo').fill(OWNER.name);
    await page.getByLabel('Unidade', { exact: true }).selectOption({ label: 'Torre A · 102' });
    await page.getByLabel('Relação com a unidade').selectOption({ label: 'Proprietário' });
    await page.getByLabel('CPF').fill(OWNER.cpf);
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: OWNER.name })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, '51-moradores');
  });

  test('convites: CPF encontrado e convite com papel confirmado', async ({ page }) => {
    await signedInAs(page, state.admin, '/convites');
    await page.getByLabel('CPF').fill(OWNER.cpf);
    await expect(page.getByText(/Cadastro encontrado/)).toBeVisible();
    await shot(page, '60-convites-cpf-encontrado');

    await page.getByLabel('CPF').fill(SINDICO.cpf);
    await page.getByLabel('Nome completo').fill(SINDICO.name);
    await page.getByLabel('Email').fill(SINDICO.email);
    await page.getByLabel('Papel').selectOption({ label: 'Síndico' });
    await page.getByRole('button', { name: 'Convidar' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await shot(page, '61-convites-confirmacao');
    await page.getByRole('dialog').getByRole('button', { name: 'Convidar' }).click();
    const link = page.getByLabel('Link do convite');
    await expect(link).toBeVisible();
    state.sindicoLink = await link.inputValue();
    await shot(page, '62-convites-link');
  });

  test('o morador entra pelo convite', async ({ page }) => {
    await acceptInvitation(page, state.residentLink as string, RESIDENT.password);
    state.resident = await page.context().storageState();
  });

  test('comunicados: rascunho com imagem e publicação', async ({ browser, page }, info) => {
    const image = await poster(page);
    await recordGif(
      browser,
      info,
      'publicar-comunicado',
      state.admin,
      '/comunicados/novo',
      async (gif) => {
        await type(gif.getByLabel('Título'), "Limpeza da caixa d'água no sábado");
        await type(
          gif.getByLabel('Texto'),
          'Das 9h às 12h as torres A e B ficam sem água. Obrigado pela compreensão.',
        );
        await pause(gif);
        await gif.getByRole('button', { name: 'Salvar rascunho' }).click();
        await expect(gif.getByText('Rascunho')).toBeVisible();
        await pause(gif);
        await gif.getByLabel('Escolher imagens').setInputFiles({
          name: 'caixa-dagua.png',
          mimeType: 'image/png',
          buffer: image,
        });
        await expect(gif.getByRole('img', { name: 'Imagem 1 do comunicado' })).toBeVisible();
        await pause(gif, 1200);
        await gif.getByRole('button', { name: 'Publicar', exact: true }).click();
        await pause(gif, 1200);
        await gif.getByRole('dialog').getByRole('button', { name: 'Publicar agora' }).click();
        await expect(gif.getByText(/Publicado em/)).toBeVisible();
        await pause(gif, 1500);
      },
    );
  });

  test('o morador vê o painel e o comunicado', async ({ page }) => {
    await signedInAs(page, state.resident, '/painel');
    await shot(page, '70-painel-morador');
    await menu(page, 'Comunicados');
    await page.getByRole('link', { name: /Limpeza da caixa/ }).click();
    await expect(page.getByRole('img', { name: 'Imagem 1 do comunicado' })).toBeVisible();
    await shot(page, '71-comunicado-morador');
  });

  test('o morador reserva o salão para a noite de sábado', async ({ browser }, info) => {
    await recordGif(browser, info, 'reservar-salao', state.resident, '/reservas', async (page) => {
      await page.getByRole('link', { name: 'Nova reserva' }).click();
      await settled(page);
      await page.getByLabel('Espaço').selectOption({ label: SALAO });
      await pause(page, 500);
      await page.getByLabel('Data').fill(nextSaturday());
      await pause(page, 800);
      await page.getByRole('radio', { name: /12:00 às 02:00/ }).click();
      await page.getByLabel('Unidade').selectOption({ label: 'Torre A · 101' });
      await page.getByRole('button', { name: 'Adicionar convidado' }).click();
      await type(page.getByLabel('Nome do convidado 1'), 'Marina Alves');
      await pause(page, 1200);
      await page.getByRole('button', { name: 'Reservar' }).click();
      await expect(page).toHaveURL(/\/reservas$/);
      await expect(page.getByRole('listitem').filter({ hasText: SALAO })).toContainText(
        'Aguardando aprovação',
      );
      await pause(page, 1500);
    });
  });

  test('a administradora aprova a reserva', async ({ page }) => {
    await signedInAs(page, state.admin, '/reservas');
    await page.getByRole('tab', { name: 'Aguardando aprovação' }).click();
    const pending = page.getByRole('listitem').filter({ hasText: SALAO });
    await expect(pending).toBeVisible();
    await shot(page, '80-reservas-aprovacao');
    await pending.getByRole('button', { name: 'Aprovar' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await shot(page, '81-reservas-confirmar');
    await page.getByRole('dialog').getByRole('button', { name: 'Aprovar' }).click();
    await expect(pending).toHaveCount(0);
  });

  test('o morador: notificações, veículos, pedidos e conta', async ({ page }) => {
    await signedInAs(page, state.resident, '/notificacoes');
    await page.getByRole('tab', { name: 'Todas' }).click();
    await shot(page, '72-notificacoes');

    await page.goto('/veiculos');
    await page.getByLabel('Unidade').selectOption({ label: 'Torre A · 101' });
    await page.getByLabel('Placa').fill('BRA2E19');
    await page.getByLabel('Modelo').fill('HB20 prata');
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(page.getByText('BRA2E19')).toBeVisible();
    await shot(page, '73-veiculos');

    await page.goto('/pedidos');
    await page.getByLabel('Novo telefone').fill('41991112222');
    await page.getByRole('button', { name: 'Enviar pedido' }).click();
    await expect(page.getByText('Pedido enviado para análise.')).toBeVisible();
    await shot(page, '74-pedidos');

    await page.goto('/conta');
    await shot(page, '75-minha-conta');
  });

  test('o síndico entra pelo convite', async ({ page }) => {
    await acceptInvitation(page, state.sindicoLink as string, SINDICO.password);
    await shot(page, '95-painel-sindico');
  });

  test('administração: membros, papéis, auditoria e link de nova senha', async ({ page }) => {
    await signedInAs(page, state.admin, '/membros');
    const row = page.getByRole('listitem').filter({ hasText: RESIDENT.name });
    await row.getByRole('button', { name: 'Enviar link de nova senha' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await shot(page, '91-membros-enviar-senha');
    await page.getByRole('dialog').getByRole('button', { name: 'Voltar' }).click();
    await shot(page, '90-membros');

    await page.goto('/papeis');
    await shot(page, '92-papeis');
    await page.goto('/pedidos');
    await shot(page, '93-pedidos-analise');
    await page.goto('/auditoria');
    await shot(page, '94-auditoria');
  });

  test('o morador recupera a senha pelo email', async ({ browser }, info) => {
    const before = (await mailsTo(RESIDENT.email)).length;
    await recordGif(browser, info, 'recuperar-senha', undefined, '/login', async (page) => {
      await page.getByRole('link', { name: 'Esqueci minha senha' }).click();
      await settled(page);
      await type(page.getByLabel('Email'), RESIDENT.email);
      await page.getByRole('button', { name: 'Enviar link' }).click();
      await expect(page.getByText(`Se ${RESIDENT.email} tiver acesso`)).toBeVisible();
      await pause(page, 1800);
      const token = linkToken(await waitForMail(RESIDENT.email, before + 1), 'redefinir-senha');
      await page.goto(`/redefinir-senha/${token}`);
      await settled(page);
      await type(page.getByLabel('Senha nova', { exact: true }), RESIDENT.newPassword);
      await type(page.getByLabel('Repita a senha nova'), RESIDENT.newPassword);
      await pause(page);
      await page.getByRole('button', { name: 'Criar senha e entrar' }).click();
      await page.waitForURL(/\/painel$/);
      await settled(page);
      await pause(page, 1500);
    });
  });

  test('no celular', async ({ browser }, info) => {
    const context = await browser.newContext({
      baseURL: info.project.use.baseURL,
      locale: info.project.use.locale,
      timezoneId: info.project.use.timezoneId,
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    try {
      const page = await context.newPage();
      // A senha nova derrubou as sessões do morador: ele entra de novo, agora pelo celular.
      await page.goto('/login');
      await page.getByLabel('Email').fill(RESIDENT.email);
      await page.getByLabel('Senha').fill(RESIDENT.newPassword);
      await page.getByRole('button', { name: 'Entrar' }).click();
      await page.waitForURL(/\/painel$/);
      await page.getByRole('heading', { name: /^Olá,/ }).waitFor();
      await shot(page, '96-celular-painel');
      await page.goto('/reservas/nova');
      await page.getByLabel('Espaço').selectOption({ label: 'Churrasqueira' });
      await page.getByLabel('Data').fill(nextSaturday());
      await expect(page.getByRole('radio', { name: '10:00 às 14:00' })).toBeVisible();
      await shot(page, '97-celular-reserva');
    } finally {
      await context.close();
    }
  });
});
