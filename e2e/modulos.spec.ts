import { expect, test, type Page } from "@playwright/test";

/*
 * Módulos e entradas mais novas do portal. Os testes sem login rodam sempre;
 * os logados só com a conta de teste (E2E_EMAIL / E2E_PASSWORD) e não gravam nada.
 */
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email!);
  await page.getByLabel("Senha").fill(password!);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
}

test.describe("módulos novos exigem login", () => {
  for (const path of ["/servicos", "/checklist", "/plano-de-midia", "/desempenho", "/maestro", "/financeiro/relatorio", "/captacao"]) {
    test(`${path} exige login e guarda o destino`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path)}$`));
    });
  }

  for (const path of ["/portal/qualquer-cliente/metricas", "/portal/qualquer-cliente/relatorio"]) {
    test(`${path} (Portal do Cliente) exige login`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/);
    });
  }
});

test.describe("páginas e arquivos públicos", () => {
  test("Política de Privacidade abre sem login, com instruções de exclusão", async ({ page }) => {
    await page.goto("/privacidade");
    await expect(page.getByRole("heading", { level: 1, name: "Política de Privacidade" })).toBeVisible();
    await expect(page.locator("#exclusao-de-dados")).toBeVisible();
  });

  test("manifesto do aplicativo (instalar na tela de início)", async ({ request }) => {
    const r = await request.get("/manifest.webmanifest");
    expect(r.ok()).toBe(true);
    const m = await r.json();
    expect(m.short_name).toBe("Portal VA");
    expect(m.display).toBe("standalone");
  });

  test("service worker das notificações push", async ({ request }) => {
    const r = await request.get("/sw.js");
    expect(r.ok()).toBe(true);
    expect(await r.text()).toContain("showNotification");
  });
});

test.describe("entradas do servidor recusam quem não tem o segredo", () => {
  test("envio de push", async ({ request }) => {
    const r = await request.post("/api/push/enviar", { data: { id: "00000000-0000-4000-8000-000000000001" } });
    expect(r.status()).toBe(401);
  });

  test("robô de publicação", async ({ request }) => {
    const r = await request.post("/api/social/publicar", { data: {} });
    expect(r.status()).toBe(401);
  });
});

test.describe("logado: novidades", () => {
  test.skip(!email || !password, "defina E2E_EMAIL e E2E_PASSWORD para rodar");

  test("ficha do cliente abre as abas Conteúdo, Métricas e Acessos", async ({ page }) => {
    await login(page);
    await page.goto("/clientes");
    const first = page.locator('a[href^="/clientes/"]').first();
    test.skip(!(await first.count()), "sem clientes para abrir");
    await first.click();
    for (const tab of ["Conteúdo", "Métricas", "Acessos"]) {
      await page.getByRole("link", { name: tab, exact: true }).click();
      await expect(page.getByText(/chega na Fase/)).toHaveCount(0);
    }
    await expect(page.getByRole("heading", { name: "Acessos" })).toBeVisible();
  });

  test("sininho mostra opções de som e de notificação no aparelho", async ({ page, isMobile }) => {
    test.skip(isMobile, "no celular o sininho fica no menu");
    await login(page);
    await page.getByRole("button", { name: /Notificações/ }).first().click();
    await expect(page.getByRole("button", { name: /Som (ligado|desligado)/ })).toBeVisible();
  });

  test("captação: lista abre com filtros e o roteiro tem botão de imprimir", async ({ page }) => {
    await login(page);
    await page.goto("/captacao");
    await expect(page.getByRole("heading", { name: "Captação" })).toBeVisible();
    await expect(page.getByText(/chega na Fase/)).toHaveCount(0);
    const first = page.locator('a[href^="/captacao/"]').first();
    test.skip(!(await first.count()), "sem captações para abrir");
    await first.click();
    await expect(page.getByRole("region", { name: "Feed" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Stories" })).toBeVisible();
    await page.getByRole("link", { name: "Gerar documento" }).click();
    await expect(page.getByRole("button", { name: /Imprimir ou salvar PDF/ })).toBeVisible();
  });

  test("demandas: quadros aparecem lado a lado como abas", async ({ page }) => {
    await login(page);
    await page.goto("/demandas");
    const tabs = page.getByRole("navigation", { name: "Quadros" });
    await expect(tabs).toBeVisible();
    await expect(tabs.locator('a[aria-current="page"]')).toHaveCount(1);
  });

  test("demandas: filtros podem ser escondidos e etiquetas gerenciadas", async ({ page }) => {
    await login(page);
    await page.goto("/demandas");
    const busca = page.getByRole("textbox", { name: "Buscar demanda" });
    await expect(busca).toBeVisible();
    await page.getByRole("button", { name: "Esconder filtros" }).click();
    await expect(busca).toBeHidden();
    await page.getByRole("button", { name: /Mostrar filtros/ }).click();
    await expect(busca).toBeVisible();
    const opcoes = page.getByRole("button", { name: /Opções do quadro/ });
    test.skip(!(await opcoes.count()), "sem permissão de edição");
    await opcoes.click();
    await page.getByRole("menuitem", { name: "Gerenciar etiquetas" }).click();
    await expect(page.getByRole("dialog")).toContainText("etiquetas");
  });

  test("demandas: calendário com 'Exibir' e filtro de concluídas", async ({ page }) => {
    await login(page);
    await page.goto("/demandas?visao=calendario");
    await page.getByRole("button", { name: "Exibir" }).click();
    await expect(page.getByRole("menuitemcheckbox", { name: "Etiqueta" })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("checkbox", { name: "Ocultar concluídas" }).check();
    await expect(page).toHaveURL(/concluidas=ocultar/);
  });

  test("demandas: filtro de semana fica no endereço e navega", async ({ page }) => {
    await login(page);
    await page.goto("/demandas?visao=lista&semana=2026-12-16");
    const week = page.getByRole("group", { name: "Filtro por semana" });
    await expect(week).toContainText("14 a 20/12");
    await week.getByRole("button", { name: "Próxima semana" }).click();
    await expect(week).toContainText("21 a 27/12");
    await expect(page).toHaveURL(/semana=2026-12-21/);
  });

  test("demandas: filtros ficam no endereço", async ({ page }) => {
    await login(page);
    await page.goto("/demandas?visao=lista&busca=teste-e2e");
    await expect(page.getByRole("searchbox").or(page.getByPlaceholder(/Buscar/))).toHaveValue("teste-e2e");
    await page.reload();
    await expect(page).toHaveURL(/busca=teste-e2e/);
  });
});
