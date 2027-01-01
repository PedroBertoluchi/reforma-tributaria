import { test as base, expect } from "@playwright/test";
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
  const calculadora = page.locator("#calculadora");
  await expect(calculadora.getByRole("combobox")).toBeVisible();
  return calculadora;
}

const resumo = (calculadora) => calculadora.evaluate((e) => e.ultimoCalculo().resumo);
const definir = (calculadora, estado) => calculadora.evaluate((e, v) => e.definirEstado(v), estado);
const total = (calculadora) => calculadora.locator(".saida .total");
const completo = (calculadora) => calculadora.getByRole("button", { name: "Modo completo (para contador)" }).click();
const simples = (calculadora) => calculadora.getByRole("button", { name: "Voltar ao modo simples" }).click();

async function outraData(calculadora, data) {
  await calculadora.getByRole("radio", { name: "Outra data" }).check();
  await calculadora.getByLabel("Data da venda").fill(data);
}

async function escolher(calculadora, consulta, nome) {
  await calculadora.getByRole("combobox", { name: "O que você vende" }).fill(consulta);
  await calculadora.getByRole("option", { name: nome }).first().click();
}

test("a alíquota digitada vale só para o ano em que foi digitada", async ({ page, url }) => {
  const calculadora = await abrir(page, url);
  await calculadora.getByRole("button", { name: "Pré-escola" }).click();
  const em2027 = await resumo(calculadora);
  await outraData(calculadora, "2028-05-10");
  await calculadora.getByLabel("CBS", { exact: true }).fill("8,8");
  const em2028 = await resumo(calculadora);
  expect(em2028.simulacao).toBe(true);
  await calculadora.getByRole("radio", { name: /A partir de/ }).check();
  expect(await resumo(calculadora)).toEqual(em2027);
  await expect(calculadora.getByLabel("CBS", { exact: true })).toBeHidden();
  await outraData(calculadora, "2028-05-10");
  await expect(calculadora.getByLabel("CBS", { exact: true })).toHaveValue("8,8");
  expect(await resumo(calculadora)).toEqual(em2028);
  await calculadora.getByRole("radio", { name: /A partir de/ }).check();
  await outraData(calculadora, "2028-05-10");
  await completo(calculadora);
  await calculadora.getByLabel("CBS", { exact: true }).fill("12");
  await calculadora.getByLabel("IBS do estado").fill("2");
  await simples(calculadora);
  await expect(calculadora.getByLabel("CBS", { exact: true })).toBeVisible();
  await calculadora.getByRole("button", { name: "Voltar à oficial" }).click();
  expect((await resumo(calculadora)).simulacao).toBe(false);
});

test("o total nunca leva o nome de um produto sem valor e os itens aparecem nos dois modos", async ({ page, url }) => {
  const calculadora = await abrir(page, url);
  await calculadora.getByRole("button", { name: "Cerveja" }).click();
  await completo(calculadora);
  await calculadora.getByRole("button", { name: "Adicionar item" }).click();
  await simples(calculadora);
  await escolher(calculadora, "arroz", /^Arroz/);
  const saida = calculadora.locator(".saida");
  const titulo = saida.getByRole("heading");
  const linhas = calculadora.locator(".itens-da-venda summary");
  await expect(total(calculadora)).toHaveText("R$ 22,72");
  await expect(titulo).not.toContainText("itens");
  await expect(saida).not.toContainText("Arroz");
  await expect(linhas).toHaveText([/Cerveja.*R\$ 150,00/s]);
  await calculadora.getByLabel("Valor da venda").fill("10");
  await expect(titulo).toContainText("(2 itens)");
  await expect(linhas).toHaveText([/Cerveja/]);
  await completo(calculadora);
  await expect(linhas).toHaveCount(1);
  await simples(calculadora);
  await linhas.click();
  await calculadora.getByRole("button", { name: "Excluir item" }).click();
  await expect(total(calculadora)).toHaveText("R$ 0,00");
  await calculadora.getByRole("button", { name: "Desfazer" }).click();
  await expect(total(calculadora)).toHaveText("R$ 22,72");
});

test("ponto digitado vira vírgula e apagar não transforma milhar em centavo", async ({ page, url }) => {
  const calculadora = await abrir(page, url);
  const valor = calculadora.getByLabel("Valor da venda");
  for (const [teclas, mostrado] of [
    ["12.50", "12,50"],
    ["99.90", "99,90"],
    ["1234.5", "1.234,5"],
    ["1.500", "1.500"],
    ["1.500,75", "1.500,75"],
  ]) {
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

test("sem cálculo a barra não mostra valor", async ({ page, url }) => {
  const calculadora = await abrir(page, url, 390);
  const barra = calculadora.locator(".barra");
  await calculadora.getByRole("button", { name: "Cerveja" }).click();
  await expect(barra).toBeVisible();
  await expect(barra).toHaveText(/^Imposto: R\$/);
  await outraData(calculadora, "2027-01-15");
  await expect(total(calculadora)).toHaveCount(0);
  await expect(barra).toBeHidden();
});

test("item guardado não usa alíquota do Seletivo vencida", async ({ page, url }) => {
  const calculadora = await abrir(page, url);
  await calculadora.getByRole("button", { name: "Cerveja" }).click();
  await completo(calculadora);
  await calculadora.getByRole("button", { name: "Adicionar item" }).click();
  await outraData(calculadora, "2028-05-10");
  await calculadora.getByLabel("CBS", { exact: true }).fill("10");
  await expect(total(calculadora)).toHaveCount(0);
  await expect(calculadora.locator(".saida")).toContainText("Cerveja paga Imposto Seletivo");
  await calculadora.getByLabel("Alíquota do Imposto Seletivo de Cerveja (%)").pressSequentially("3,5");
  await expect.poll(async () => (await resumo(calculadora)).seletivo).toBe("5.25");
  expect((await resumo(calculadora)).simulacao).toBe(true);
  await calculadora.getByRole("radio", { name: /A partir de/ }).check();
  expect((await resumo(calculadora)).seletivo).toBe("6.30");
});

test("quantidade 1.000 é mil e 1,5 é um e meio", async ({ page, url }) => {
  const calculadora = await abrir(page, url);
  await definir(calculadora, { codigo: "24022000", valor: "10000.00" });
  const macos = calculadora.getByLabel("Maços de 20 cigarros nesta venda");
  await macos.fill("1000");
  const mil = await resumo(calculadora);
  await macos.fill("1");
  await macos.fill("1.000");
  expect(await resumo(calculadora)).toEqual(mil);
  await completo(calculadora);
  await calculadora.getByText("Mostrar opcionais").click();
  await calculadora.getByLabel("Quantidade", { exact: true }).fill("1,5");
  expect(await calculadora.evaluate((e) => e.ultimoCalculo().entrada.itens[0].quantidade)).toBe("1.5");
});

test("o link abre a mesma conta ou dá lugar a uma frase", async ({ page, url, context }) => {
  const calculadora = await abrir(page, url);
  const botao = page.getByRole("button", { name: "Copiar link" });
  const frase = page.getByText(
    "O link não leva vários itens nem os ajustes do modo completo. Nesse caso, copie o resultado.",
  );
  const reabrir = async () => {
    const outra = await context.newPage();
    const outraCalculadora = await abrir(outra, page.url());
    const esperado = await resumo(calculadora);
    expect(esperado.total).not.toBe("");
    await expect.poll(() => resumo(outraCalculadora)).toEqual(esperado);
    await outra.close();
  };
  const linkDaPagina = page.locator("#copiar-link");
  await definir(calculadora, { valor: "1000.00" });
  await expect(linkDaPagina).toHaveAttribute("hidden", "");
  await escolher(calculadora, "cerveja", /^Cerveja/);
  await expect(linkDaPagina).toHaveAttribute("hidden", "");
  await calculadora.getByRole("button", { name: /^Cerveja com álcool/ }).click();
  await calculadora.getByLabel("Valor da venda").fill("1000");
  await expect(linkDaPagina).not.toHaveAttribute("hidden");
  await expect(page).toHaveURL(/codigo=22030000/);
  await reabrir();
  await escolher(calculadora, "advogado", /^Advogado/);
  await calculadora.getByRole("button", { name: /^Advogado, ou sociedade/ }).click();
  await calculadora.getByLabel("Valor da venda").fill("1000");
  await reabrir();
  await definir(calculadora, { codigo: "24022000", valor: "100.00" });
  await calculadora.getByLabel("Maços de 20 cigarros nesta venda").fill("20");
  await expect(page).toHaveURL(/quantidade=20/);
  await reabrir();
  await expect(botao).toBeVisible();
  await expect(frase).toBeHidden();
  await completo(calculadora);
  await definir(calculadora, { quantidade: "" });
  await calculadora.getByText("Mostrar opcionais").click();
  await calculadora.getByLabel("Quantidade", { exact: true }).fill("30");
  await expect(page).not.toHaveURL(/quantidade=/);
  await reabrir();
  await calculadora.getByRole("button", { name: "Adicionar item" }).click();
  await expect(botao).toBeHidden();
  await expect(frase).toBeVisible();
  await calculadora.getByRole("button", { name: "Arroz" }).click();
  await expect(frase).toBeVisible();
  const antiga = await context.newPage();
  const outraCalculadora = await abrir(antiga, url + "#tratamento=000001&valor=1000.00&data=2027-03-01");
  await expect(total(outraCalculadora)).toBeVisible();
});

test("um link de venda comum colado sobre um cálculo troca o produto", async ({ page, url }) => {
  const calculadora = await abrir(page, url);
  await calculadora.getByRole("button", { name: "Pré-escola" }).click();
  await page.evaluate(() => (location.hash = "#tratamento=000001&valor=1000.00&data=2027-03-01"));
  await expect.poll(async () => (await resumo(calculadora)).total).toBe("105.00");
  expect(await calculadora.evaluate((e) => e.estado().codigo)).toBe("");
});

test("um link sem valor não herda o valor da venda anterior", async ({ page, url }) => {
  const calculadora = await abrir(page, url + "#codigo=10063021&valor=1000.00&data=2027-03-01");
  const valor = calculadora.getByLabel("Valor da venda");
  await expect(valor).toHaveValue("1.000,00");
  await page.evaluate(() => (location.hash = "#codigo=122011200&data=2027-03-01"));
  await expect(valor).toHaveValue("");
  await expect.poll(() => page.evaluate(() => location.hash)).toContain("codigo=122011200");
  expect(await page.evaluate(() => location.hash)).not.toContain("valor=");
});

test("a base do Seletivo vale com a classificação automática", async ({ page, url }) => {
  const calculadora = await abrir(page, url);
  await calculadora.getByRole("button", { name: "Cerveja" }).click();
  await completo(calculadora);
  await calculadora.getByText("Mostrar opcionais").click();
  await calculadora.getByLabel("Base do Seletivo (R$)").fill("100");
  await expect.poll(async () => (await resumo(calculadora)).seletivo).toBe("4.20");
});

test("a nota do cigarro descreve os valores usados", async ({ page, url }) => {
  const calculadora = await abrir(page, url);
  await definir(calculadora, { codigo: "24022000", valor: "10000.00" });
  await completo(calculadora);
  await calculadora.getByText("Mostrar opcionais").click();
  await calculadora.getByLabel("Quantidade no Seletivo").fill("500");
  await calculadora.getByLabel("Seletivo por unidade (R$)").fill("9");
  await expect(calculadora.locator(".saida")).toContainText("mais R$ 9,00 por maço de 20 (500 nesta conta)");
});

test("o anúncio pendente é cancelado quando o resultado sai da tela", async ({ page, url }) => {
  const calculadora = await abrir(page, url);
  await calculadora.getByRole("button", { name: "Pré-escola" }).click();
  await outraData(calculadora, "2027-01-15");
  await page.waitForTimeout(900);
  await expect(calculadora.locator(".saida .so-leitor[role=status]")).toHaveText("");
});

test("entrada inválida marca o campo e não calcula", async ({ page, url }) => {
  const calculadora = await abrir(page, url);
  await calculadora.getByRole("button", { name: "Cerveja" }).click();
  const taxa = calculadora.getByLabel("Alíquota do Imposto Seletivo (%)");
  await expect(taxa).toBeHidden();
  await completo(calculadora);
  await taxa.fill("101");
  await expect(taxa).toHaveAttribute("aria-invalid", "true");
  await expect(calculadora.locator("#taxa-seletivo-erro")).toBeVisible();
  await expect(total(calculadora)).toHaveCount(0);
  await taxa.fill("5");
  await expect(taxa).not.toHaveAttribute("aria-invalid", "true");
  await calculadora.getByText("Mostrar opcionais").click();
  const quantidade = calculadora.getByLabel("Quantidade", { exact: true });
  await quantidade.fill("dez");
  await expect(quantidade).toHaveAttribute("aria-invalid", "true");
  await expect(total(calculadora)).toHaveCount(0);
});

test("a pergunta da venda só aparece quando muda o resultado e traz exemplo em cada opção", async ({ page, url }) => {
  const calculadora = await abrir(page, url);
  const pergunta = calculadora.getByRole("group", { name: "Qual deles você vende?" });
  await definir(calculadora, { data: "2026-06-01" });
  await escolher(calculadora, "cerveja", /^Cerveja/);
  await expect(total(calculadora)).toBeVisible();
  await expect(pergunta).toHaveCount(0);
  await calculadora.getByRole("radio", { name: /A partir de/ }).check();
  await expect(pergunta).toBeVisible();
  for (const opcao of await pergunta.getByRole("button").all()) await expect(opcao).toContainText("Ex.: ");
  await calculadora.getByRole("button", { name: /^Cerveja com álcool/ }).click();
  await calculadora.getByLabel("Valor da venda").fill("100");
  await expect(calculadora.locator(".complementares")).toContainText(
    "No Simples Nacional, CBS e IBS vão dentro da guia do DAS",
  );
});

test("sem o atributo data, volta a data padrão", async ({ page, url }) => {
  const calculadora = await abrir(page, url);
  const data = () => calculadora.evaluate((e) => e.data);
  const padrao = await data();
  await calculadora.evaluate((e) => e.setAttribute("data", "2028-05-10"));
  expect(await data()).toBe("2028-05-10");
  await calculadora.evaluate((e) => e.removeAttribute("data"));
  expect(await data()).toBe(padrao);
  await calculadora.getByRole("radio", { name: "Outra data" }).check();
  await expect(calculadora.getByLabel("Data da venda")).not.toHaveValue("2028-05-10");
});

test("sem estouro lateral com itens, pergunta, erro e frase do link", async ({ page, url }) => {
  const calculadora = await abrir(page, url);
  await calculadora.getByRole("button", { name: "Cerveja" }).click();
  await completo(calculadora);
  await calculadora.getByRole("button", { name: "Adicionar item" }).click();
  await outraData(calculadora, "2028-05-10");
  await calculadora.getByLabel("CBS", { exact: true }).fill("101");
  await escolher(calculadora, "academia", /^Academia/);
  for (const largura of [360, 390, 768, 900, 1024, 1280, 1366]) {
    await page.setViewportSize({ width: largura, height: 800 });
    const sobra = await page.evaluate(() => {
      const raiz = document.querySelector("#calculadora").shadowRoot.querySelector(".documento");
      return Math.max(document.documentElement.scrollWidth - innerWidth, raiz.scrollWidth - raiz.clientWidth);
    });
    expect(sobra, String(largura)).toBeLessThanOrEqual(0);
  }
});

test("o link leva a alíquota digitada para um ano sem alíquota oficial", async ({ page, url, context }) => {
  const calculadora = await abrir(page, url);
  await definir(calculadora, { codigo: "85171300", valor: "1000.00", data: "2028-05-10" });
  await calculadora.getByRole("button", { name: /^Nenhum dos dois acima/ }).click();
  await calculadora.getByLabel("CBS", { exact: true }).fill("8,8");
  await expect(page).toHaveURL(/cbs=8\.8/);
  const outra = await context.newPage();
  const outraCalculadora = await abrir(outra, page.url());
  await expect(total(outraCalculadora)).toHaveText(await total(calculadora).textContent());
  await expect(outraCalculadora.locator(".saida")).toContainText("Simulação");
  await definir(outraCalculadora, { data: "2027-03-01" });
  await expect(outraCalculadora.locator(".saida")).toContainText("10,4%");
});

test("a frase do Simples muda com o ano e com o Imposto Seletivo", async ({ page, url }) => {
  const calculadora = await abrir(page, url);
  const notas = calculadora.locator(".complementares");
  const sobOTotal = calculadora.locator(".saida .simples");
  const porFora = "No Simples Nacional ou MEI, em regra você não paga esta conta por fora";
  await definir(calculadora, { codigo: "22030000", valor: "100.00", data: "2027-03-01" });
  await expect(notas).toContainText("O Imposto Seletivo é pago à parte.");
  await expect(sobOTotal).toHaveText(porFora + ", menos o Imposto Seletivo.");
  await definir(calculadora, { codigo: "85171300" });
  await calculadora.getByRole("button", { name: /^Nenhum dos dois acima/ }).click();
  await expect(sobOTotal).toHaveText(porFora + ".");
  await expect(notas).not.toContainText("é pago à parte");
  await definir(calculadora, { data: "2026-06-10" });
  await expect(notas).toContainText("Em 2026, este teste não vale para quem é do Simples Nacional.");
  await expect(notas).not.toContainText("guia do DAS");
  await expect(sobOTotal).toHaveCount(0);
});

test("a lista de itens não perde o foco", async ({ page, url }) => {
  const calculadora = await abrir(page, url);
  await calculadora.getByRole("button", { name: "Cerveja" }).click();
  await completo(calculadora);
  await calculadora.getByRole("button", { name: "Adicionar item" }).click();
  await simples(calculadora);
  await outraData(calculadora, "2028-05-10");
  const campo = calculadora.getByLabel("Alíquota do Imposto Seletivo de Cerveja (%)");
  await campo.evaluate((e) => e.addEventListener("focus", () => (window.focos = (window.focos ?? 0) + 1)));
  await campo.pressSequentially("5,55");
  await expect(campo).toHaveValue("5,55");
  expect(await page.evaluate(() => window.focos)).toBe(1);
  const item = calculadora.locator(".itens-da-venda summary");
  await item.press("Enter");
  await calculadora.getByRole("button", { name: "Excluir item" }).press("Enter");
  await expect(calculadora.getByRole("button", { name: "Desfazer" })).toBeFocused();
  await calculadora.getByRole("button", { name: "Desfazer" }).press("Enter");
  await expect(item).toBeFocused();
});
