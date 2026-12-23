import { test as base, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { servir } from "../../ferramentas/servir.mjs";

const site = fileURLToPath(new URL("..", import.meta.url));

const test = base.extend({
  url: [
    async ({}, usar) => {
      const servidor = await servir(site + "dist", 0);
      await usar(`http://127.0.0.1:${servidor.address().port}/reforma-tributaria/`);
      servidor.close();
    },
    { scope: "worker" },
  ],
});

async function abrir(page, url, largura = 1280) {
  await page.setViewportSize({ width: largura, height: 800 });
  await page.goto(url);
  const c = page.locator("#calculadora");
  await expect(c.getByRole("combobox")).toBeVisible();
  return c;
}

const resumo = (c) => c.evaluate((e) => e.ultimoCalculo().resumo);
const definir = (c, estado) => c.evaluate((e, v) => e.definirEstado(v), estado);
const total = (c) => c.locator(".saida .total");
const completo = (c) => c.getByRole("button", { name: "Modo completo (para contador)" }).click();
const simples = (c) => c.getByRole("button", { name: "Voltar ao modo simples" }).click();

async function outraData(c, data) {
  await c.getByRole("radio", { name: "Outra data" }).check();
  await c.getByLabel("Data da venda").fill(data);
}

async function escolher(c, consulta, nome) {
  await c.getByRole("combobox", { name: "O que você vende?" }).fill(consulta);
  await c.getByRole("option", { name: nome }).first().click();
}

async function foto(page, nome) {
  if (!process.env.TELAS) return;
  await mkdir(process.env.TELAS, { recursive: true });
  const antes = page.viewportSize();
  for (const largura of [390, 1280]) {
    await page.setViewportSize({ width: largura, height: 844 });
    const caminho = `${process.env.TELAS}/${nome}-${largura}.png`;
    if (nome === "c8") await page.screenshot({ path: caminho });
    else {
      const topo = await page.locator("#calculadora").evaluate((e) => e.getBoundingClientRect().top + scrollY);
      const fim = await page.locator("#compartilhar").evaluate((e) => (e.hidden ? document.querySelector("#calculadora") : e).getBoundingClientRect().bottom + scrollY);
      await page.screenshot({ path: caminho, fullPage: true, clip: { x: 0, y: topo, width: largura, height: fim - topo + 8 } });
    }
  }
  await page.setViewportSize(antes);
}

test("C4: a alíquota digitada vale só para o ano em que foi digitada", async ({ page, url }) => {
  const c = await abrir(page, url);
  await c.getByRole("button", { name: "Pré-escola" }).click();
  const em2027 = await resumo(c);
  await outraData(c, "2028-05-10");
  await c.getByLabel("CBS", { exact: true }).fill("8,8");
  const em2028 = await resumo(c);
  expect(em2028.simulacao).toBe(true);
  await c.getByRole("radio", { name: /A partir de/ }).check();
  expect(await resumo(c)).toEqual(em2027);
  await expect(c.getByLabel("CBS", { exact: true })).toBeHidden();
  await outraData(c, "2028-05-10");
  await expect(c.getByLabel("CBS", { exact: true })).toHaveValue("8,8");
  expect(await resumo(c)).toEqual(em2028);
  await c.getByRole("radio", { name: /A partir de/ }).check();
  await completo(c);
  await c.getByLabel("CBS", { exact: true }).fill("12");
  await simples(c);
  await expect(c.getByLabel("CBS", { exact: true })).toBeVisible();
  await c.getByRole("button", { name: "Voltar à oficial" }).click();
  expect(await resumo(c)).toEqual(em2027);
});

test("C5: o total nunca leva o nome de um produto sem valor e os itens aparecem nos dois modos", async ({ page, url }) => {
  const c = await abrir(page, url);
  await c.getByRole("button", { name: "Cerveja" }).click();
  await completo(c);
  await c.getByRole("button", { name: "Adicionar item" }).click();
  await simples(c);
  await escolher(c, "arroz", /^Arroz/);
  const saida = c.locator(".saida");
  const linhas = saida.locator(".linha-item");
  await expect(total(c)).toHaveText("R$ 22,72");
  await expect(linhas).toHaveText([/Cerveja.*R\$ 150,00/s]);
  await expect(saida).not.toContainText("Tratamento: Cesta");
  await foto(page, "c5");
  await c.getByLabel("Valor da venda").fill("10");
  await expect(linhas).toHaveText([/Cerveja/, /Arroz.*R\$ 10,00/s]);
  await completo(c);
  await expect(linhas).toHaveCount(2);
  await simples(c);
  await linhas.first().getByRole("button", { name: "Remover" }).click();
  await expect(total(c)).toHaveText("R$ 0,00");
  await saida.getByRole("button", { name: "Desfazer" }).click();
  await expect(total(c)).toHaveText("R$ 22,72");
});

test("C6: ponto digitado vira vírgula e apagar não transforma milhar em centavo", async ({ page, url }) => {
  const c = await abrir(page, url);
  const valor = c.getByLabel("Valor da venda");
  for (const [teclas, mostrado] of [["12.50", "12,50"], ["99.90", "99,90"], ["1234.5", "1.234,5"], ["1.500", "1.500"], ["1.500,75", "1.500,75"]]) {
    await valor.fill("");
    await valor.pressSequentially(teclas);
    await expect(valor).toHaveValue(mostrado);
  }
  await valor.fill("1,234.50");
  await expect(valor).toHaveValue("1.234,50");
  await valor.fill("1.234");
  await expect(valor).toHaveValue("1.234");
  await valor.press("End");
  await valor.press("Backspace");
  await expect(valor).toHaveValue("123");
});

test("C8: sem cálculo a barra não mostra valor", async ({ page, url }) => {
  const c = await abrir(page, url, 390);
  await c.getByRole("button", { name: "Cerveja" }).click();
  await outraData(c, "2027-01-15");
  await expect(total(c)).toHaveCount(0);
  await page.locator("#titulo-coloque").evaluate((e) => (e.scrollIntoView({ block: "start" }), e.getRootNode().activeElement.blur()));
  await page.waitForTimeout(300);
  await expect(page.locator("#barra")).toBeHidden();
  await foto(page, "c8");
});

test("C10: item guardado não usa alíquota do Seletivo vencida", async ({ page, url }) => {
  const c = await abrir(page, url);
  await c.getByRole("button", { name: "Cerveja" }).click();
  await completo(c);
  await c.getByRole("button", { name: "Adicionar item" }).click();
  await outraData(c, "2028-05-10");
  await c.getByLabel("CBS", { exact: true }).fill("10");
  await expect(total(c)).toHaveCount(0);
  await expect(c.locator(".saida")).toContainText("Cerveja paga Imposto Seletivo");
  await foto(page, "c10");
  await c.getByLabel("Alíquota do Imposto Seletivo de Cerveja (%)").pressSequentially("3,5");
  await expect.poll(async () => (await resumo(c)).seletivo).toBe("5.25");
  expect((await resumo(c)).simulacao).toBe(true);
  await c.getByRole("radio", { name: /A partir de/ }).check();
  expect((await resumo(c)).seletivo).toBe("6.30");
});

test("C11: quantidade 1.000 é mil e 1,5 é um e meio", async ({ page, url }) => {
  const c = await abrir(page, url);
  await definir(c, { codigo: "24022000", valor: "10000.00" });
  const macos = c.getByLabel("Maços de 20 cigarros nesta venda");
  await macos.fill("1000");
  const mil = await resumo(c);
  await macos.fill("1");
  await macos.fill("1.000");
  expect(await resumo(c)).toEqual(mil);
  await completo(c);
  await c.getByText("Mostrar opcionais").click();
  await c.getByLabel("Quantidade", { exact: true }).fill("1,5");
  expect(await c.evaluate((e) => e.ultimoCalculo().entrada.itens[0].quantidade)).toBe("1.5");
});

test("C12: o link abre a mesma conta ou dá lugar a uma frase", async ({ page, url, context }) => {
  const c = await abrir(page, url);
  const botao = page.getByRole("button", { name: "Copiar link deste cálculo" });
  const frase = page.getByText("O link leva um produto, sem os ajustes do modo completo. Para o resto, copie o resultado.");
  const reabrir = async () => {
    const outra = await context.newPage();
    const d = await abrir(outra, page.url());
    const esperado = await resumo(c);
    expect(esperado.total).not.toBe("");
    await expect.poll(() => resumo(d)).toEqual(esperado);
    await outra.close();
  };
  await escolher(c, "cerveja", /^Cerveja/);
  await c.getByRole("button", { name: /^Cerveja com álcool/ }).click();
  await c.getByLabel("Valor da venda").fill("1000");
  await expect(page).toHaveURL(/codigo=22030000/);
  await reabrir();
  await escolher(c, "advogado", /^Advogado/);
  await c.getByRole("button", { name: /^Advogado, ou sociedade/ }).click();
  await c.getByLabel("Valor da venda").fill("1000");
  await reabrir();
  await definir(c, { codigo: "24022000", valor: "100.00" });
  await c.getByLabel("Maços de 20 cigarros nesta venda").fill("20");
  await expect(page).toHaveURL(/quantidade=20/);
  await reabrir();
  await expect(botao).toBeVisible();
  await expect(frase).toBeHidden();
  await completo(c);
  await definir(c, { quantidade: "" });
  await c.getByText("Mostrar opcionais").click();
  await c.getByLabel("Quantidade", { exact: true }).fill("30");
  await expect(page).not.toHaveURL(/quantidade=/);
  await reabrir();
  await c.getByRole("button", { name: "Adicionar item" }).click();
  await expect(botao).toBeHidden();
  await expect(frase).toBeVisible();
  await c.getByRole("button", { name: "Arroz" }).click();
  await expect(frase).toBeVisible();
  await foto(page, "c12");
  const antiga = await context.newPage();
  const d = await abrir(antiga, url + "#tratamento=000001&valor=1000.00&data=2027-03-01");
  await expect(total(d)).toBeVisible();
});

test("I6: a base do Seletivo vale com a classificação automática", async ({ page, url }) => {
  const c = await abrir(page, url);
  await c.getByRole("button", { name: "Cerveja" }).click();
  await completo(c);
  await c.getByText("Mostrar opcionais").click();
  await c.getByLabel("Base do Seletivo (R$)").fill("100");
  await expect.poll(async () => (await resumo(c)).seletivo).toBe("4.20");
});

test("I7: a nota do cigarro descreve os valores usados", async ({ page, url }) => {
  const c = await abrir(page, url);
  await definir(c, { codigo: "24022000", valor: "10000.00" });
  await completo(c);
  await c.getByText("Mostrar opcionais").click();
  await c.getByLabel("Quantidade no Seletivo").fill("500");
  await c.getByLabel("Seletivo por unidade (R$)").fill("9");
  await expect(c.locator(".saida")).toContainText("mais R$ 9,00 por maço de 20 (500 nesta conta)");
});

test("I8: o anúncio pendente é cancelado quando o resultado sai da tela", async ({ page, url }) => {
  const c = await abrir(page, url);
  await c.getByRole("button", { name: "Pré-escola" }).click();
  await outraData(c, "2027-01-15");
  await page.waitForTimeout(900);
  await expect(c.locator(".saida .so-leitor[role=status]")).toHaveText("");
});

test("entrada inválida marca o campo e não calcula", async ({ page, url }) => {
  const c = await abrir(page, url);
  await c.getByRole("button", { name: "Cerveja" }).click();
  const taxa = c.getByLabel("Alíquota do Imposto Seletivo (%)");
  await taxa.fill("101");
  await expect(taxa).toHaveAttribute("aria-invalid", "true");
  await expect(c.locator("#taxa-seletivo-erro")).toBeVisible();
  await expect(total(c)).toHaveCount(0);
  await taxa.fill("5");
  await expect(taxa).not.toHaveAttribute("aria-invalid", "true");
  await completo(c);
  await c.getByText("Mostrar opcionais").click();
  const quantidade = c.getByLabel("Quantidade", { exact: true });
  await quantidade.fill("dez");
  await expect(quantidade).toHaveAttribute("aria-invalid", "true");
  await expect(total(c)).toHaveCount(0);
});

test("a pergunta da venda só aparece quando muda o resultado e traz exemplo em cada opção", async ({ page, url }) => {
  const c = await abrir(page, url);
  const pergunta = c.getByRole("group", { name: "Como essa venda acontece?" });
  await definir(c, { data: "2026-06-01" });
  await escolher(c, "cerveja", /^Cerveja/);
  await expect(total(c)).toBeVisible();
  await expect(pergunta).toHaveCount(0);
  await c.getByRole("radio", { name: /A partir de/ }).check();
  await expect(pergunta).toBeVisible();
  for (const opcao of await pergunta.getByRole("button").all()) await expect(opcao).toContainText("Ex.: ");
  await c.getByRole("button", { name: /^Cerveja com álcool/ }).click();
  await c.getByLabel("Valor da venda").fill("100");
  await expect(c.locator(".saida")).toContainText("No Simples Nacional, CBS e IBS vão dentro da guia do DAS");
});

test("menor 2: sem o atributo data, volta a data padrão", async ({ page, url }) => {
  const c = await abrir(page, url);
  const data = () => c.evaluate((e) => e.data);
  const padrao = await data();
  await c.evaluate((e) => e.setAttribute("data", "2028-05-10"));
  expect(await data()).toBe("2028-05-10");
  await c.evaluate((e) => e.removeAttribute("data"));
  expect(await data()).toBe(padrao);
  await c.getByRole("radio", { name: "Outra data" }).check();
  await expect(c.getByLabel("Data da venda")).not.toHaveValue("2028-05-10");
});

test("sem estouro lateral com itens, pergunta, erro e frase do link", async ({ page, url }) => {
  const c = await abrir(page, url);
  await c.getByRole("button", { name: "Cerveja" }).click();
  await completo(c);
  await c.getByRole("button", { name: "Adicionar item" }).click();
  await outraData(c, "2028-05-10");
  await c.getByLabel("CBS", { exact: true }).fill("101");
  await escolher(c, "academia", /^Academia/);
  for (const largura of [360, 390, 768, 900, 1024, 1280, 1366]) {
    await page.setViewportSize({ width: largura, height: 800 });
    const sobra = await page.evaluate(() => {
      const raiz = document.querySelector("#calculadora").shadowRoot.querySelector(".raiz");
      return Math.max(document.documentElement.scrollWidth - innerWidth, raiz.scrollWidth - raiz.clientWidth);
    });
    expect(sobra, String(largura)).toBeLessThanOrEqual(0);
  }
});

test("o link leva a alíquota digitada para um ano sem alíquota oficial", async ({ page, url, context }) => {
  const c = await abrir(page, url);
  await definir(c, { codigo: "85171300", valor: "1000.00", data: "2028-05-10" });
  await c.getByLabel("CBS", { exact: true }).fill("8,8");
  await expect(page).toHaveURL(/cbs=8\.8/);
  const outra = await context.newPage();
  const d = await abrir(outra, page.url());
  await expect(total(d)).toHaveText(await total(c).textContent());
  await expect(d.locator(".saida")).toContainText("Simulação");
  await definir(d, { data: "2027-03-01" });
  await expect(d.locator(".saida")).toContainText("10,4%");
});

test("a frase do Simples muda com o ano e com o Imposto Seletivo", async ({ page, url }) => {
  const c = await abrir(page, url);
  const saida = c.locator(".saida");
  await definir(c, { codigo: "22030000", valor: "100.00", data: "2027-03-01" });
  await expect(saida).toContainText("O Imposto Seletivo é pago à parte.");
  await definir(c, { codigo: "85171300" });
  await expect(saida).toContainText("Em regra, você não paga esta conta por fora.");
  await expect(saida).not.toContainText("é pago à parte");
  await definir(c, { data: "2026-06-10" });
  await expect(saida).toContainText("Em 2026, este teste não vale para quem é do Simples Nacional.");
  await expect(saida).not.toContainText("guia do DAS");
});

test("a lista de itens não perde o foco", async ({ page, url }) => {
  const c = await abrir(page, url);
  await c.getByRole("button", { name: "Cerveja" }).click();
  await completo(c);
  await c.getByRole("button", { name: "Adicionar item" }).click();
  await simples(c);
  await outraData(c, "2028-05-10");
  const campo = c.getByLabel("Alíquota do Imposto Seletivo de Cerveja (%)");
  await campo.evaluate((e) => e.addEventListener("focus", () => (window.focos = (window.focos ?? 0) + 1)));
  await campo.pressSequentially("5,55");
  await expect(campo).toHaveValue("5,55");
  expect(await page.evaluate(() => window.focos)).toBe(1);
  await c.getByRole("button", { name: "Remover" }).last().press("Enter");
  await expect(c.getByRole("button", { name: "Desfazer" })).toBeFocused();
  await c.getByRole("button", { name: "Desfazer" }).press("Enter");
  await expect(c.getByRole("button", { name: "Remover" }).last()).toBeFocused();
});
