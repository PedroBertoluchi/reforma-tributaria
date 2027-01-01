import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { servir } from "./servidor.mjs";

const destino = process.env.TELAS ?? join(tmpdir(), "rtc-componente-telas");
await mkdir(destino, { recursive: true });
const { url, fechar } = await servir();
const noWindows = { channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] };
const navegador = await chromium.launch(process.platform === "win32" ? noWindows : {});
const falhas = [];
const problemas = [];

async function abrir(largura = 390, consulta = "", esquema = "light", { toque = false, agora } = {}) {
  const contexto = await navegador.newContext({
    viewport: { width: largura, height: largura < 700 ? 800 : 900 },
    colorScheme: esquema,
    reducedMotion: "reduce",
    hasTouch: toque,
    isMobile: toque,
  });
  if (agora) await contexto.clock.setFixedTime(agora);
  const page = await contexto.newPage();
  page.on("console", (m) => m.type() === "error" && problemas.push(m.text()));
  page.on("pageerror", (e) => problemas.push(e.message));
  page.on(
    "request",
    (pedido) =>
      !pedido.url().startsWith("http://127.0.0.1") &&
      !/^(data|blob):/.test(pedido.url()) &&
      problemas.push("pedido externo " + pedido.url()),
  );
  await page.goto(url + consulta);
  const calculadora = page.locator("calculadora-reforma-tributaria");
  return {
    page,
    contexto,
    calculadora,
    busca: calculadora.getByRole("combobox", { name: "O que você vende" }),
    valor: calculadora.getByLabel("Valor da venda"),
    recibo: calculadora.locator(".saida"),
  };
}

async function caso(nome, funcao) {
  try {
    await funcao();
    console.log("ok   " + nome);
  } catch (falha) {
    falhas.push(nome);
    console.log("FALHA " + nome + ": " + String(falha.message).split("\n").slice(0, 6).join(" | ").slice(0, 600));
  }
}

async function escolher(tela, consulta, nome) {
  await tela.busca.fill(consulta);
  await tela.calculadora.getByRole("option", { name: nome }).first().click();
}

const definir = (tela, estado) =>
  tela.page.evaluate((venda) => document.querySelector("calculadora-reforma-tributaria").definirEstado(venda), estado);
const temFoco = (alvo) => alvo.evaluate((e) => e.getRootNode().activeElement === e);
const ignorarFalhasDeRede = () =>
  problemas.splice(0, problemas.length, ...problemas.filter((problema) => !/ERR_FAILED/.test(problema)));
const ultimo = (page) => page.evaluate(() => window.eventos.at(-1));
const texto = (tela) => tela.recibo.innerText();
const complementos = (tela) => tela.calculadora.locator(".complementares").innerText();
const semProduto = (tela) => definir(tela, { codigo: "" });

await caso("sem o catálogo antes do foco, exemplo em 1 ação", async () => {
  const tela = await abrir(390);
  const pedidos = [];
  tela.page.on("request", (r) => pedidos.push(r.url()));
  await tela.calculadora.getByRole("button", { name: "Pré-escola" }).click();
  assert.match(await texto(tela), /R\$ 50,40/);
  assert.match(await texto(tela), /4,2% do valor/);
  assert.match(await texto(tela), /Sem essa redução seriam R\$ 126,00/);
  assert.equal(pedidos.filter((u) => u.includes("busca-catalogo")).length, 0);
  const detalhe = await ultimo(tela.page);
  assert.deepEqual(detalhe.resumo, {
    total: "50.40",
    percentual: "4.20",
    cbs: "49.92",
    ibsEstado: "0.24",
    ibsMunicipio: "0.24",
    seletivo: "0.00",
    simulacao: false,
  });
  assert.ok(detalhe.entrada && detalhe.saida);
  await semProduto(tela);
  await tela.calculadora.getByRole("button", { name: "Arroz" }).click();
  assert.match(await texto(tela), /R\$ 0,00/);
  await semProduto(tela);
  await tela.calculadora.getByRole("button", { name: "Cerveja" }).click();
  assert.doesNotMatch(await texto(tela), /Simulação/i);
  assert.match(await complementos(tela), /Lei nº 15\.588/);
  assert.match(await texto(tela), /R\$ 22,72/);
  assert.equal((await ultimo(tela.page)).resumo.seletivo, "6.30");
  assert.equal(await tela.calculadora.getByLabel("Alíquota do Imposto Seletivo (%)").isVisible(), false);
  assert.match(await texto(tela), /Imposto Seletivo\s+Lei nº 15\.588, de 2026\s+4,2%\s+R\$ 6,30/);
  await tela.contexto.close();
});

await caso("do nome ao imposto em reais em três ações", async () => {
  const tela = await abrir(390);
  await tela.busca.fill("arroz");
  await tela.calculadora
    .getByRole("option", { name: /^Arroz/ })
    .first()
    .click();
  assert.match(await texto(tela), /0%\s*do valor/);
  await tela.valor.fill("100");
  assert.match(await texto(tela), /R\$ 0,00/);
  assert.match(await texto(tela), /não paga CBS nem IBS/);
  await tela.contexto.close();
});

await caso("produto ambíguo pergunta como é a venda e aceita trocar", async () => {
  const tela = await abrir(390);
  const tratamento = tela.calculadora.locator(".venda .celula").nth(1);
  await tela.busca.fill("remédio");
  await tela.calculadora
    .getByRole("option", { name: /^Remédio/ })
    .first()
    .click();
  await tela.calculadora.getByRole("group", { name: "Qual é o seu caso?" }).waitFor();
  assert.match(await texto(tela), /Responda a pergunta acima para ver o imposto\./);
  assert.doesNotMatch(await texto(tela), /%/);
  await tela.calculadora.getByRole("button", { name: /^Remédio comum de farmácia/ }).click();
  await tela.valor.fill("100");
  assert.match(await tratamento.innerText(), /Redução de 60%/);
  await tela.calculadora.getByRole("button", { name: "Meu caso é outro" }).click();
  await tela.calculadora.getByRole("button", { name: /^Venda comum/ }).click();
  assert.match(await texto(tela), /R\$ 10,50/);
  assert.match(await tratamento.innerText(), /Paga a alíquota cheia/);
  await tela.contexto.close();
});

await caso("catálogo: nome que só existe na tabela, código e nada achado", async () => {
  const tela = await abrir(1280);
  await tela.busca.fill("parafuso");
  await tela.calculadora.getByRole("button", { name: "Procurar na tabela oficial" }).click();
  await tela.calculadora.getByRole("option").first().waitFor();
  assert.ok((await tela.calculadora.getByRole("option").count()) <= 7);
  await tela.busca.fill("2203.00.00");
  await tela.calculadora.getByRole("option").first().click();
  await tela.valor.fill("100");
  assert.match(await texto(tela), /Imposto Seletivo/);
  await tela.busca.fill("qwzxqwzx");
  await tela.calculadora.getByRole("button", { name: "Calcular como venda comum" }).click();
  await tela.valor.fill("1000");
  assert.match(await texto(tela), /R\$ 105,00/);
  await tela.contexto.close();
});

await caso("Imposto Seletivo pede a alíquota e 2028/2029 pedem as que faltam", async () => {
  const tela = await abrir(390, "", "light", { agora: new Date("2026-06-01T12:00:00-03:00") });
  await escolher(tela, "cerveja", /^Cerveja/);
  await tela.calculadora.getByRole("button", { name: /Cerveja com álcool/ }).click();
  await tela.valor.fill("150");
  const taxa = tela.calculadora.getByLabel("Alíquota do Imposto Seletivo (%)");
  assert.equal(await taxa.isVisible(), false);
  await tela.calculadora.getByRole("button", { name: "Modo completo (para contador)" }).click();
  assert.equal(await taxa.inputValue(), "4,2");
  assert.doesNotMatch(await texto(tela), /Simulação/i);
  await taxa.fill("4,20");
  assert.doesNotMatch(await texto(tela), /Simulação/i);
  await taxa.fill("0");
  assert.match(await texto(tela), /Simulação/i);
  assert.match(await texto(tela), /R\$ 15,76/);
  await tela.calculadora.getByRole("radio", { name: "Outra data" }).check();
  await tela.calculadora.getByLabel("Data da venda").fill("2028-03-01");
  await tela.calculadora.getByText("CBS de 2028 ainda não foi definida").waitFor();
  assert.equal((await ultimo(tela.page))?.saida ?? null, null);
  await tela.calculadora.getByLabel("CBS", { exact: true }).fill("9");
  assert.match(await texto(tela), /Falta o percentual do Imposto Seletivo\./);
  await taxa.fill("0");
  assert.match(await texto(tela), /Simulação/i);
  await tela.calculadora.getByLabel("Data da venda").fill("2029-03-01");
  await tela.calculadora.getByLabel("IBS do estado").fill("2");
  await tela.calculadora.getByLabel("IBS do município").fill("1");
  await tela.calculadora.getByLabel("CBS", { exact: true }).fill("9");
  await taxa.fill("0");
  assert.match(await texto(tela), /R\$ 18,00/);
  await tela.calculadora.getByLabel("Estado", { exact: true }).selectOption("SP");
  await tela.calculadora.getByLabel("Município", { exact: true }).selectOption({ label: "Campinas" });
  assert.match(await texto(tela), /R\$ 18,00/);
  await tela.calculadora.getByRole("radio", { name: /Hoje/ }).check();
  assert.match(await complementos(tela), /2026 é ano de teste/);
  await tela.contexto.close();
});

await caso("modo completo: itens, desfazer, exportar e compra do governo", async () => {
  const tela = await abrir(1280, "?modo=completo");
  await tela.calculadora.getByRole("button", { name: "Pré-escola" }).click();
  await tela.calculadora.getByRole("button", { name: "Adicionar item" }).click();
  await tela.calculadora.getByRole("button", { name: "Arroz" }).click();
  assert.match(await texto(tela), /2 itens/);
  assert.match(await texto(tela), /R\$ 50,40/);
  await semProduto(tela);
  await tela.calculadora.getByRole("button", { name: "Cerveja" }).click();
  await tela.calculadora.getByLabel("Alíquota do Imposto Seletivo (%)").fill("10");
  await tela.calculadora.getByRole("button", { name: "Adicionar item" }).click();
  await tela.calculadora.getByRole("button", { name: "Arroz" }).click();
  assert.match(await texto(tela), /3 itens/);
  assert.match(await texto(tela), /Simulação/i);
  await tela.calculadora.locator(".item summary").nth(1).click();
  await tela.calculadora.locator(".item").nth(1).getByRole("button", { name: "Excluir item" }).click();
  assert.doesNotMatch(await texto(tela), /Simulação/i);
  await tela.calculadora.locator(".item summary").first().click();
  await tela.calculadora.getByRole("button", { name: "Excluir item" }).click();
  await tela.calculadora.getByRole("button", { name: "Desfazer" }).click();
  assert.match(await texto(tela), /2 itens/);
  await tela.calculadora.getByText("Arquivos para o seu sistema (JSON)").click();
  const [baixado] = await Promise.all([
    tela.page.waitForEvent("download"),
    tela.calculadora.getByRole("button", { name: "Exportar entrada (JSON)" }).click(),
  ]);
  assert.equal(baixado.suggestedFilename(), "entrada.json");
  await tela.calculadora.getByLabel("Compra governamental").selectOption("1");
  assert.match(await texto(tela), /Imposto nesta venda/);
  assert.equal(await tela.calculadora.getByLabel("CBS", { exact: true }).isVisible(), false);
  await tela.contexto.close();
  const em2028 = await abrir(1280, "?modo=completo&codigo=10063021&valor=100.00&data=2028-03-01");
  await em2028.calculadora.getByLabel("CBS", { exact: true }).fill("12");
  await em2028.calculadora.getByLabel("Compra governamental").selectOption("1");
  assert.match(await texto(em2028), /ainda não publicou o redutor da compra do governo/);
  await em2028.calculadora.getByLabel("Compra governamental").selectOption("");
  await em2028.calculadora.getByLabel("IBS do estado").fill("2");
  assert.match(await texto(em2028), /Simulação/i);
  await em2028.calculadora.getByRole("button", { name: "Voltar à oficial" }).click();
  assert.doesNotMatch(await texto(em2028), /Simulação/i);
  await em2028.contexto.close();
});

await caso("atributos, propriedades, estado, definirEstado e texto hostil", async () => {
  const tela = await abrir(390, "?codigo=122011200&valor=1200.00&data=2027-03-01&cor-destaque=%23ffee00&tema=escuro");
  assert.match(await texto(tela), /R\$ 50,40/);
  const estado = await tela.page.evaluate(() => document.querySelector("calculadora-reforma-tributaria").estado());
  assert.deepEqual(estado, {
    produto: "Pré-escola",
    codigo: "122011200",
    tratamento: "200028",
    valor: "1200.00",
    data: "2027-03-01",
    uf: "",
    municipio: "",
    seletivo: "",
    quantidade: "",
    cbs: "",
    ibsEstadual: "",
    ibsMunicipal: "",
  });
  await tela.page.evaluate(
    (estado) =>
      document
        .querySelector("calculadora-reforma-tributaria")
        .definirEstado({ ...estado, tratamento: "000001", valor: "100.00" }),
    estado,
  );
  assert.match(await texto(tela), /R\$ 10,50/);
  await tela.page.evaluate(() =>
    document.querySelector("calculadora-reforma-tributaria").definirEstado({ codigo: "<img src=x onerror=alert(1)>" }),
  );
  assert.match(await texto(tela), /não existe na tabela/);
  assert.equal(await tela.calculadora.locator("img").count(), 0);
  await tela.contexto.close();
});

await caso("data antes do início da cobrança não mostra número", async () => {
  const tela = await abrir(390, "?codigo=122011200&valor=1200.00&data=2027-01-15");
  assert.match(await texto(tela), /ainda não são cobrados/);
  assert.doesNotMatch(await texto(tela), /R\$/);
  assert.equal(await tela.calculadora.getByRole("link", { name: /Ver a fonte/ }).count(), 1);
  await tela.calculadora.getByRole("button", { name: "Ver a partir de 1º de março" }).click();
  assert.match(await texto(tela), /R\$ 50,40/);
  assert.match(
    await complementos(tela),
    /Começa em 1º de março de 2027 por decisão do STF, ainda sujeita a confirmação do Plenário/,
  );
  assert.equal(await tela.calculadora.getByRole("radio", { name: "A partir de março de 2027" }).isChecked(), true);
  await tela.contexto.close();
});

await caso("veículo pede o percentual com o motivo e o estado leva a alíquota digitada", async () => {
  const tela = await abrir(390);
  await escolher(tela, "carro", /^Carro/);
  await tela.valor.fill("100000");
  assert.doesNotMatch(await texto(tela), /taxista/i);
  assert.match(await tela.calculadora.locator(".venda").innerText(), /potência, do peso e das emissões/);
  assert.equal((await ultimo(tela.page))?.saida ?? null, null);
  await tela.calculadora.getByLabel("Alíquota do Imposto Seletivo (%)").fill("7,5");
  assert.match(await texto(tela), /R\$ 7\.500,00/);
  assert.match(await texto(tela), /Simulação/i);
  const estado = await tela.page.evaluate(() => document.querySelector("calculadora-reforma-tributaria").estado());
  assert.equal(estado.seletivo, "7.5");
  await tela.contexto.close();
  const outro = await abrir(390);
  await outro.page.evaluate(
    (venda) => document.querySelector("calculadora-reforma-tributaria").definirEstado(venda),
    estado,
  );
  assert.match(await texto(outro), /R\$ 7\.500,00/);
  await outro.contexto.close();
});

await caso("aluguel avisa a pessoa física e cigarro soma o valor por maço", async () => {
  const tela = await abrir(390);
  await escolher(tela, "aluguel de casa", /^Aluguel de casa\s+Aluguel de imóvel/);
  assert.match(
    await tela.calculadora.locator(".venda").innerText(),
    /Pessoa física com poucos imóveis alugados pode não pagar nada/,
  );
  await tela.page.evaluate(() =>
    document.querySelector("calculadora-reforma-tributaria").definirEstado({ codigo: "24022000", valor: "100.00" }),
  );
  assert.match(await texto(tela), /mais R\$ 3,50 por maço de 20/);
  const um = (await ultimo(tela.page)).resumo.seletivo;
  await tela.calculadora.getByLabel("Maços de 20 cigarros nesta venda").fill("10");
  assert.equal(um, "70.20");
  assert.equal((await ultimo(tela.page)).resumo.seletivo, "101.70");
  await tela.contexto.close();
});

await caso("modo completo: variantes do Seletivo sem marcar simulação", async () => {
  const tela = await abrir(1280, "?modo=completo");
  await tela.calculadora.getByRole("button", { name: "Cerveja" }).click();
  await tela.calculadora.getByLabel("Caso do Imposto Seletivo").selectOption("2");
  assert.equal((await ultimo(tela.page)).resumo.seletivo, "3.78");
  assert.doesNotMatch(await texto(tela), /Simulação/i);
  await tela.contexto.close();
});

await caso("modo completo: cupom acompanha a rolagem e textos na mesma coluna", async () => {
  const tela = await abrir(1280, "?modo=completo");
  await tela.calculadora.getByRole("button", { name: "Pré-escola" }).click();
  const medidas = await tela.page.evaluate(() => {
    const raiz = document.querySelector("calculadora-reforma-tributaria").shadowRoot;
    const caixa = (seletor) => raiz.querySelector(seletor).getBoundingClientRect();
    return {
      linhasDoQuando: new Set([...raiz.querySelectorAll(".marcas label")].map((e) => Math.round(e.offsetTop))).size,
      textosDaVenda: [caixa("label[for=busca]").left, caixa("label[for=valor]").left, caixa(".marcas input").left],
      textosDoCupom: [caixa(".recibo h2").left, caixa(".saida table").left, caixa(".acoes button").left],
      topos: [caixa(".venda").top, caixa(".saida").top],
      sobraDaVenda: caixa(".venda").height - caixa(".saida").height,
    };
  });
  assert.equal(medidas.linhasDoQuando, 1);
  for (const lefts of [medidas.textosDaVenda, medidas.textosDoCupom]) {
    assert.ok(Math.max(...lefts) - Math.min(...lefts) <= 1, lefts.join(" "));
  }
  assert.equal(medidas.topos[0], medidas.topos[1]);
  assert.ok(medidas.sobraDaVenda > 40);
  await tela.page.mouse.wheel(0, Math.min(medidas.sobraDaVenda, 300));
  await tela.page.waitForTimeout(150);
  assert.equal(await tela.calculadora.locator(".saida").evaluate((e) => Math.round(e.getBoundingClientRect().top)), 0);
  await tela.contexto.close();
});

await caso("teclado: do exemplo ao valor sem mouse", async () => {
  const tela = await abrir(1280);
  assert.equal(await tela.busca.evaluate((e) => e.getRootNode().activeElement === e), true);
  await tela.page.keyboard.type("arroz");
  await tela.calculadora.getByRole("option").first().waitFor();
  await tela.page.keyboard.press("ArrowDown");
  assert.equal(await tela.busca.getAttribute("aria-activedescendant"), "s0");
  await tela.page.keyboard.press("Enter");
  assert.match(await texto(tela), /0%/);
  for (let i = 0; i < 6 && !(await tela.valor.evaluate((e) => e.getRootNode().activeElement === e)); i++)
    await tela.page.keyboard.press("Tab");
  await tela.page.keyboard.type("250");
  assert.match(await texto(tela), /R\$ 250,00/);
  await tela.busca.focus();
  await tela.page.keyboard.type("feij");
  await tela.page.keyboard.press("Escape");
  assert.equal(await tela.busca.getAttribute("aria-expanded"), "false");
  await tela.contexto.close();
});

await caso("o nome digitado segue no campo e no texto copiado, e volta pelo estado", async () => {
  const tela = await abrir(390);
  await escolher(tela, "salsinha", /^Salsinha/);
  await tela.valor.fill("10");
  assert.equal(await tela.busca.inputValue(), "Salsinha");
  const estado = await tela.page.evaluate(() => document.querySelector("calculadora-reforma-tributaria").estado());
  await semProduto(tela);
  await definir(tela, estado);
  assert.equal(await tela.busca.inputValue(), "Salsinha");
  await definir(tela, { codigo: "07099990", produto: "" });
  assert.equal(await tela.busca.inputValue(), "NCM 0709.99.90");
  await tela.contexto.close();
});

await caso("nome que só a tabela oficial tem pede confirmação antes de escolher", async () => {
  const tela = await abrir(1280);
  await tela.page.keyboard.type("parafuso");
  await tela.calculadora.getByText("Esse nome não está na nossa lista.").waitFor();
  assert.equal(await tela.calculadora.getByRole("option").count(), 0);
  const fala = tela.calculadora.locator(".busca [role=status]");
  assert.equal(await fala.textContent(), "Nome fora da nossa lista. Aperte Enter para procurar na tabela oficial.");
  await tela.page.keyboard.press("Enter");
  await tela.calculadora.getByText("Da tabela oficial: escolha só se a descrição for a do seu produto.").waitFor();
  assert.equal(await fala.textContent(), "7 sugestões da tabela oficial");
  const marcada = tela.calculadora.getByRole("option", { selected: true });
  assert.equal(await marcada.count(), 0);
  await tela.page.keyboard.press("Enter");
  assert.equal(await tela.busca.getAttribute("aria-expanded"), "true");
  assert.equal(await marcada.count(), 1);
  const descricao = await marcada.locator("strong").innerText();
  await tela.page.keyboard.press("Enter");
  assert.equal(await tela.busca.getAttribute("aria-expanded"), "false");
  assert.equal(await tela.busca.inputValue(), "Parafuso");
  await tela.calculadora.getByText("Na tabela oficial: " + descricao).waitFor();
  await tela.busca.fill("salsinha");
  await tela.calculadora.getByRole("option", { name: /^Salsinha/ }).waitFor();
  assert.equal(await tela.calculadora.getByText("Na tabela oficial:").isVisible(), false);
  await tela.page.keyboard.press("Enter");
  assert.equal(await tela.calculadora.getByText("Na tabela oficial:").isVisible(), false);
  await escolher(tela, "0709.99.90", /0709\.99\.90/);
  assert.equal(await tela.busca.inputValue(), "NCM 0709.99.90");
  await tela.contexto.close();
});

await caso("sem conexão para a tabela", async () => {
  const tela = await abrir(390);
  await tela.page.route("**/busca-catalogo*", (r) => r.abort());
  await tela.busca.fill("parafuso");
  await tela.busca.press("Enter");
  await tela.calculadora
    .getByRole("paragraph")
    .filter({ hasText: "Não deu para baixar a tabela de produtos" })
    .waitFor();
  ignorarFalhasDeRede();
  await tela.contexto.close();
});

await caso("modo completo: os rótulos do Seletivo acompanham o produto", async () => {
  const tela = await abrir(1280, "?modo=completo");
  const regraGeral = () =>
    tela.calculadora.getByLabel("Caso do Imposto Seletivo").locator("option").first().textContent();
  await definir(tela, { codigo: "22030000", valor: "100.00" });
  assert.equal(await regraGeral(), "Regra geral (4,2%)");
  await definir(tela, { codigo: "22041010" });
  assert.equal(await regraGeral(), "Regra geral (8%)");
  await tela.contexto.close();
});

await caso("teclado: a opção marcada continua marcada quando a tabela oficial chega", async () => {
  const tela = await abrir(1280);
  let liberar;
  const liberada = new Promise((resolver) => (liberar = resolver));
  await tela.page.route("**/busca-catalogo*", async (rota) => {
    await liberada;
    await rota.continue();
  });
  await tela.busca.focus();
  await tela.page.keyboard.type("arroz");
  const opcoes = tela.calculadora.getByRole("option");
  await opcoes.nth(1).waitFor();
  const antes = await opcoes.count();
  await tela.page.keyboard.press("ArrowDown");
  await tela.page.keyboard.press("ArrowDown");
  const marcada = tela.calculadora.getByRole("option", { selected: true });
  const nome = await marcada.innerText();
  liberar();
  await opcoes.nth(antes).waitFor();
  assert.equal(await marcada.innerText(), nome);
  assert.equal(await tela.busca.getAttribute("aria-activedescendant"), await marcada.getAttribute("id"));
  await tela.contexto.close();
});

await caso("teclado: alcança a venda comum quando a busca não acha nada", async () => {
  const tela = await abrir(1280);
  const comum = tela.calculadora.getByRole("button", { name: "Calcular como venda comum" });
  await tela.page.keyboard.type("qwzxqwzx");
  await comum.waitFor();
  for (let i = 0; i < 2; i++) await tela.page.keyboard.press("Tab");
  assert.equal(await temFoco(comum), true, "o Tab não chegou ao botão");
  await tela.page.keyboard.press("Enter");
  assert.match(await tela.calculadora.locator(".venda").innerText(), /Paga a alíquota cheia/);
  assert.equal(await temFoco(tela.valor), true, "o foco não foi para o valor");
  await tela.busca.focus();
  await tela.page.keyboard.type("qwzxqwzx");
  await comum.waitFor();
  for (let i = 0; i < 4; i++) await tela.page.keyboard.press("Tab");
  assert.equal(await tela.busca.getAttribute("aria-expanded"), "false");
  await tela.contexto.close();
});

await caso("remédio sem nome na busca abre a pergunta do remédio", async () => {
  const tela = await abrir(390);
  await tela.busca.focus();
  await tela.page.keyboard.type("qwzxqwzx");
  await tela.calculadora.getByRole("button", { name: "É remédio" }).click();
  const pergunta = tela.calculadora.getByRole("group", { name: "Qual é o seu caso?" });
  await pergunta.waitFor();
  assert.equal(await tela.busca.inputValue(), "Remédio");
  const regra = tela.calculadora.getByRole("link", { name: "LC 214/2025, art. 146" });
  assert.match(await regra.getAttribute("href"), /#art146$/);
  await tela.contexto.close();
});

await caso("teclado: alcança o tentar de novo quando a tabela não baixa", async () => {
  const tela = await abrir(390);
  await tela.page.route("**/busca-catalogo*", (rota) => rota.abort());
  const tentar = tela.calculadora.getByRole("button", { name: "Tentar de novo" });
  await tela.busca.focus();
  await tela.page.keyboard.type("qwzxqwzx");
  await tela.page.keyboard.press("Enter");
  await tentar.waitFor();
  await tela.page.keyboard.press("Tab");
  assert.equal(await temFoco(tentar), true, "o Tab não chegou ao botão");
  await tela.page.keyboard.press("Enter");
  assert.equal(await temFoco(tela.busca), true, "o foco não voltou para a busca");
  assert.equal(await tela.busca.getAttribute("aria-expanded"), "true");
  ignorarFalhasDeRede();
  await tela.contexto.close();
});

await caso("definirEstado antes de o elemento entrar na página vale na montagem", async () => {
  const tela = await abrir(390);
  const montado = await tela.page.evaluate(async () => {
    const nova = document.createElement("calculadora-reforma-tributaria");
    nova.definirEstado({ codigo: "10063021", valor: "100.00" });
    await new Promise((pronto) => setTimeout(pronto, 20));
    document.body.append(nova);
    return [nova.codigo, nova.valor];
  });
  assert.deepEqual(montado, ["10063021", "100.00"]);
  await tela.contexto.close();
});

await caso("antes de entrar na página, valor e data devolvem o que foi definido", async () => {
  const tela = await abrir(390, "", "light", { agora: new Date("2026-12-24T12:00:00Z") });
  const lidos = await tela.page.evaluate(() => {
    const ler = (valor, data) => {
      const nova = document.createElement("calculadora-reforma-tributaria");
      if (valor !== undefined) nova.valor = valor;
      if (data !== undefined) nova.data = data;
      return [nova.valor, nova.data];
    };
    return [ler("1200.00", "2027-05-01"), ler(), ler("muito", "2027-02-30")];
  });
  assert.deepEqual(lidos, [
    ["1200.00", "2027-05-01"],
    ["", "2027-03-01"],
    ["", "2027-03-01"],
  ]);
  await tela.contexto.close();
});

await caso("teclado: Escape num botão da lista fecha a lista e volta ao campo", async () => {
  const tela = await abrir(1280);
  const comum = tela.calculadora.getByRole("button", { name: "Calcular como venda comum" });
  await tela.page.keyboard.type("qwzxqwzx");
  await comum.waitFor();
  await tela.page.keyboard.press("Tab");
  await tela.page.evaluate(() => {
    window.escapes = 0;
    document.addEventListener("keydown", (evento) => evento.key === "Escape" && window.escapes++);
  });
  await tela.page.keyboard.press("Escape");
  assert.equal(await tela.busca.getAttribute("aria-expanded"), "false");
  assert.equal(await temFoco(tela.busca), true, "o foco não voltou para a busca");
  assert.equal(await tela.page.evaluate(() => window.escapes), 0, "o Escape saiu da calculadora");
  await tela.contexto.close();
});

await caso("atribuir de novo o mesmo valor, código ou data restaura a venda", async () => {
  const tela = await abrir(390);
  const atribuir = (propriedade, novo) =>
    tela.page.evaluate(
      ([nome, texto]) => {
        const calculadora = document.querySelector("calculadora-reforma-tributaria");
        calculadora[nome] = texto;
        return calculadora[nome];
      },
      [propriedade, novo],
    );
  await atribuir("valor", "100.00");
  await tela.valor.fill("200");
  assert.equal(await atribuir("valor", "100.00"), "100.00");
  assert.equal(await tela.valor.inputValue(), "100,00");
  await atribuir("codigo", "10063021");
  await definir(tela, { codigo: "22030000" });
  assert.equal(await atribuir("codigo", "10063021"), "10063021");
  await atribuir("data", "2027-04-01");
  await tela.calculadora.getByRole("radio", { name: /A partir de/ }).check();
  assert.equal(await atribuir("data", "2027-04-01"), "2027-04-01");
  await tela.contexto.close();
});

await caso("teclado: responder e trocar o tratamento não derruba o foco", async () => {
  const tela = await abrir(1280);
  const botao = (nome) => tela.calculadora.getByRole("button", { name: nome });
  const trocar = botao(/^(Meu caso é outro|Fechar)$/);
  await escolher(tela, "cerveja", /^Cerveja/);
  await botao(/Cerveja com álcool/).press("Enter");
  assert.equal(await temFoco(tela.valor), true, "depois da pergunta, o valor");
  await tela.page.keyboard.type("350");
  await trocar.press("Enter");
  assert.equal(await temFoco(trocar), true, "abrir a troca");
  await botao(/^Venda comum/).press("Enter");
  assert.equal(await temFoco(trocar), true, "depois da troca, com o valor preenchido");
  await trocar.press("Enter");
  await botao("Escolher de novo como é vendido").press("Enter");
  const painel = tela.calculadora.locator(".venda > .celula").nth(1);
  assert.equal(await painel.evaluate((e) => e.contains(e.getRootNode().activeElement)), true, "depois de refazer");
  await tela.contexto.close();
});

await caso("modo completo: o cartão aberto continua aberto quando a tela redesenha", async () => {
  const tela = await abrir(1280, "?modo=completo");
  const botao = (nome) => tela.calculadora.getByRole("button", { name: nome });
  const cartoes = tela.calculadora.locator(".item");
  const abertos = () => cartoes.evaluateAll((lista) => lista.map((cartao) => cartao.open));
  await botao("Pré-escola").click();
  await botao("Adicionar item").click();
  await botao("Arroz").click();
  await botao("Adicionar item").click();
  await cartoes.nth(1).locator("summary").click();
  await tela.valor.fill("10");
  assert.deepEqual(await abertos(), [false, true]);
  await cartoes.first().locator("summary").click();
  await cartoes.first().getByRole("button", { name: "Excluir item" }).click();
  assert.deepEqual(await abertos(), [true]);
  await tela.contexto.close();
});

await caso("sem área de transferência, o botão de copiar avisa", async () => {
  const tela = await abrir(390);
  await tela.page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await tela.calculadora.getByRole("button", { name: "Pré-escola" }).click();
  await tela.calculadora.getByRole("button", { name: "Copiar resultado" }).click();
  await tela.calculadora.getByRole("button", { name: "Não deu para copiar" }).waitFor({ timeout: 3000 });
  await tela.calculadora.getByRole("button", { name: "Copiar resultado" }).waitFor({ timeout: 4000 });
  await tela.contexto.close();
});

const DIPIRONA = /^Dipirona.*2933\.11\.11/s;
const barra = (tela) => tela.calculadora.locator(".barra");
const fundoDaBarra = (tela) => barra(tela).evaluate((e) => Math.round(innerHeight - e.getBoundingClientRect().bottom));

async function cerveja(tela) {
  await escolher(tela, "cerveja", /^Cerveja/);
  await tela.calculadora.getByRole("button", { name: /Cerveja com álcool/ }).click();
}

await caso("dipirona: pergunta se é remédio antes de mostrar qualquer número", async () => {
  const tela = await abrir(390);
  await tela.valor.fill("350");
  await escolher(tela, "dipirona", DIPIRONA);
  const pergunta = tela.calculadora.getByRole("group", { name: "Dipirona: remédio ou matéria-prima?" });
  await pergunta.waitFor();
  assert.doesNotMatch(await texto(tela), /%|R\$/);
  assert.match(await texto(tela), /Responda a pergunta acima/);
  const pronto = pergunta.getByRole("button", { name: /Remédio pronto/ });
  assert.equal(await temFoco(pronto), true, "o foco não foi para a pergunta");
  await pronto.click();
  const respostas = tela.calculadora.getByRole("group", { name: "Qual é o seu caso?" }).getByRole("button");
  assert.match(await respostas.first().innerText(), /^Remédio comum de farmácia ou manipulado\s+Redução de 60%$/);
  assert.match(await respostas.last().innerText(), /^Nenhum dos três acima\s+Paga a alíquota cheia$/);
  assert.equal(await temFoco(respostas.first()), true, "o foco não foi para a primeira resposta");
  await respostas.first().click();
  assert.equal(await tela.busca.inputValue(), "Remédio");
  assert.equal(await temFoco(tela.calculadora.getByRole("button", { name: "Meu caso é outro" })), true);
  assert.match(await texto(tela), /R\$ 14,70/);
  await tela.contexto.close();
});

await caso("substância pura segue com o código e o código digitado não pergunta", async () => {
  const tela = await abrir(1280);
  await escolher(tela, "dipirona", DIPIRONA);
  assert.match(await texto(tela), /Responda a pergunta ao lado/);
  await tela.calculadora.getByRole("button", { name: /Substância pura/ }).click();
  await tela.valor.fill("350");
  assert.match(await texto(tela), /R\$ 36,76/);
  assert.match(await tela.calculadora.locator(".venda").innerText(), /Paga a alíquota cheia/);
  await tela.busca.fill("2933.11.11");
  await tela.calculadora.getByRole("option").first().click();
  assert.match(await texto(tela), /R\$ 36,76/);
  await tela.contexto.close();
});

await caso("barra do total com o foco no campo e a janela do teclado aberto", async () => {
  const tela = await abrir(390);
  await tela.page.setViewportSize({ width: 390, height: 460 });
  await cerveja(tela);
  await tela.valor.fill("350");
  assert.equal(await temFoco(tela.valor), true);
  await barra(tela).waitFor();
  assert.equal(await barra(tela).innerText(), "Imposto: R$ 52,99");
  assert.equal(await fundoDaBarra(tela), 0);
  const [campo, faixa] = [await tela.valor.boundingBox(), await barra(tela).boundingBox()];
  assert.ok(campo.y + campo.height <= faixa.y, "a barra cobre o campo");
  await barra(tela).click();
  assert.equal(await temFoco(tela.valor), true, "o toque na barra tirou o foco do campo");
  await barra(tela).waitFor({ state: "hidden" });
  await tela.contexto.close();
});

await caso("barra do total sobe com o teclado e some sem a API do navegador", async () => {
  const tela = await abrir(390);
  await cerveja(tela);
  await tela.valor.fill("350");
  await tela.page.evaluate(() => {
    scrollTo(0, 0);
    Object.defineProperty(window.visualViewport, "height", { value: 460, configurable: true });
    window.visualViewport.dispatchEvent(new Event("resize"));
  });
  await barra(tela).waitFor();
  assert.equal(await fundoDaBarra(tela), 340);
  await tela.page.evaluate(() => Object.defineProperty(window, "visualViewport", { value: null }));
  await tela.page.setViewportSize({ width: 390, height: 460 });
  await barra(tela).waitFor();
  await tela.page.waitForFunction(
    () =>
      document.querySelector("calculadora-reforma-tributaria").shadowRoot.querySelector(".barra").style.bottom ===
      "0px",
  );
  assert.equal(await fundoDaBarra(tela), 0);
  await tela.contexto.close();
});

await caso("com duas calculadoras na página, só a que está no meio da janela mostra a barra", async () => {
  const tela = await abrir(768);
  await tela.page.evaluate(() => {
    const primeira = document.querySelector("calculadora-reforma-tributaria");
    const segunda = document.createElement("calculadora-reforma-tributaria");
    primeira.after(segunda);
    primeira.definirEstado({ codigo: "22030000", valor: "350.00" });
    segunda.definirEstado({ codigo: "122011200", valor: "900.00" });
  });
  const abertas = await tela.page.evaluate(async () => {
    const vistas = [];
    for (let topo = 0; topo <= document.documentElement.scrollHeight; topo += 60) {
      scrollTo(0, topo);
      await new Promise((pronto) => requestAnimationFrame(() => requestAnimationFrame(pronto)));
      const tags = [...document.querySelectorAll("calculadora-reforma-tributaria")];
      vistas.push(tags.filter((tag) => tag.shadowRoot.querySelector(".barra:popover-open")).length);
    }
    return vistas;
  });
  assert.equal(Math.max(...abertas), 1, "barras abertas por rolagem: " + abertas.join(" "));
  await tela.contexto.close();
});

const LARGURA_DA_SETA = 20;

await caso("município inteiro à vista em toda largura", async () => {
  for (const largura of [360, 768, 900, 1024, 1280]) {
    const tela = await abrir(largura);
    await definir(tela, { codigo: "22030000", valor: "350.00", data: "2029-03-10" });
    const folga = await tela.calculadora.getByRole("combobox", { name: "Município" }).evaluate((lista) => {
      const { fontWeight, fontSize, fontFamily, paddingLeft, paddingRight } = getComputedStyle(lista);
      const lapis = document.createElement("canvas").getContext("2d");
      lapis.font = [fontWeight, fontSize, fontFamily].join(" ");
      const texto = lapis.measureText(lista.selectedOptions[0].text).width;
      return lista.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) - texto;
    });
    assert.ok(folga >= LARGURA_DA_SETA, largura + " px: sobram só " + Math.round(folga) + " px");
    await tela.contexto.close();
  }
});

await caso("tela larga não tem barra", async () => {
  const tela = await abrir(1280);
  await tela.page.setViewportSize({ width: 1280, height: 400 });
  await cerveja(tela);
  await tela.valor.fill("350");
  assert.equal(await barra(tela).isVisible(), false);
  await tela.contexto.close();
});

await caso("adicionar item: aviso, lista acima da busca e foco na busca", async () => {
  const tela = await abrir(390, "?modo=completo");
  await cerveja(tela);
  await tela.valor.fill("350");
  await tela.calculadora.getByRole("button", { name: "Adicionar item" }).click();
  await barra(tela).waitFor();
  assert.match(await barra(tela).innerText(), /Adicionado: Cerveja com álcool \(1 item\)\s+Imposto: R\$ 52,99/);
  await tela.calculadora
    .getByRole("status")
    .getByText(/Adicionado: Cerveja com álcool \(1 item\)/)
    .waitFor();
  assert.equal(await temFoco(tela.busca), true);
  const [lista, busca] = await Promise.all([
    tela.calculadora.locator(".itens-da-venda").boundingBox(),
    tela.busca.boundingBox(),
  ]);
  assert.ok(lista.y < busca.y && lista.y + lista.height <= busca.y);
  assert.ok(busca.y >= 0 && busca.y < 400, "a busca saiu da tela: " + busca.y);
  await tela.calculadora.getByRole("button", { name: "Pré-escola" }).click();
  assert.match(await texto(tela), /Imposto nesta venda \(2 itens\)/);
  assert.equal(await tela.calculadora.locator(".itens-da-venda").count(), 1);
  assert.doesNotMatch(await tela.recibo.locator(".recibo").innerText(), /Cerveja com álcool/);
  await tela.contexto.close();
});

await caso("2029 com três percentuais calcula sem município", async () => {
  const tela = await abrir(390, "?codigo=122011200&valor=900.00&data=2029-03-01");
  assert.match(await texto(tela), /Faltam os percentuais da CBS, do IBS do estado e do IBS do município\./);
  assert.match(
    await tela.calculadora.locator(".venda").innerText(),
    /A lei ainda não fixou os percentuais de 2029\. Se o seu contador tem uma estimativa, preencha abaixo\./,
  );
  assert.equal(await tela.calculadora.getByRole("button", { name: "Copiar resultado" }).count(), 0);
  const preencher = tela.calculadora.getByRole("button", { name: "Preencher os percentuais" });
  const cbs = tela.calculadora.getByLabel("CBS", { exact: true });
  await preencher.click();
  assert.equal(await temFoco(cbs), true, "o foco não foi para o primeiro campo vazio");
  const { y, height } = await cbs.boundingBox();
  assert.ok(y >= 0 && y + height <= tela.page.viewportSize().height, "o campo ficou fora da tela");
  await cbs.fill("8,8");
  await tela.calculadora.getByLabel("IBS do estado").fill("1");
  assert.match(await texto(tela), /Falta o percentual do IBS do município\./);
  await preencher.click();
  assert.equal(await temFoco(tela.calculadora.getByLabel("IBS do município")), true);
  await tela.calculadora.getByLabel("IBS do município").fill("1");
  assert.match(await texto(tela), /R\$ 38,88/);
  await tela.contexto.close();
});

await caso("conta passo a passo e base de CBS e IBS no cupom", async () => {
  const tela = await abrir(390);
  await cerveja(tela);
  await tela.valor.fill("350");
  const cupom = await texto(tela);
  assert.match(cupom, /CBS e IBS calculados sobre R\$ 364,70 \(venda \+ Imposto Seletivo\)/);
  assert.ok(cupom.indexOf("Imposto Seletivo\n") < cupom.indexOf("CBS (federal)"), "o Seletivo não vem primeiro");
  await tela.calculadora.getByText("Ver a conta passo a passo").click();
  assert.deepEqual(await tela.calculadora.locator(".memoria p").allInnerTexts(), [
    "Venda R$ 350,00 + Imposto Seletivo 4,2% (R$ 14,70) = R$ 364,70",
    "CBS: 10,4% de R$ 364,70 = R$ 37,93",
    "IBS do estado: 0,05% de R$ 364,70 = R$ 0,18",
    "IBS do município: 0,05% de R$ 364,70 = R$ 0,18",
    "Base legal: LC 214/2025, Art. 412, I",
  ]);
  await tela.contexto.close();
});

await caso("depois de escolher, o formulário encolhe e o copiado não muda de largura", async () => {
  const tela = await abrir(1280);
  await tela.contexto.grantPermissions(["clipboard-read", "clipboard-write"]);
  const exemplos = tela.calculadora.locator(".exemplos");
  assert.equal(await exemplos.isVisible(), true);
  await tela.busca.fill("cer");
  assert.equal(await exemplos.isVisible(), false);
  await cerveja(tela);
  assert.equal(await exemplos.isVisible(), false);
  assert.equal(await tela.busca.inputValue(), "Cerveja com álcool");
  assert.doesNotMatch(await tela.calculadora.locator(".venda").innerText(), /Tratamento/);
  const [linha, outro] = [
    await tela.calculadora.locator(".aplicado").boundingBox(),
    await tela.calculadora.getByRole("button", { name: "Meu caso é outro" }).boundingBox(),
  ];
  assert.ok(outro.x >= linha.x + linha.width, "o botão não está à direita do tratamento");
  assert.ok(outro.y < linha.y + linha.height && outro.y + outro.height > linha.y, "o botão saiu da linha");
  await tela.valor.fill("350");
  const copiar = tela.calculadora.getByRole("button", { name: /^(Copiar resultado|Copiado)$/ });
  const antes = (await copiar.boundingBox()).width;
  await copiar.click();
  await tela.calculadora.getByRole("button", { name: "Copiado" }).waitFor();
  assert.ok(Math.abs((await copiar.boundingBox()).width - antes) < 1);
  const copiado = await tela.page.evaluate(() => navigator.clipboard.readText());
  assert.match(copiado, /^Cerveja com álcool em[\s\S]*Valor com esses impostos: R\$ 402,99$/);
  const [passos, botoes] = await Promise.all([
    tela.calculadora.locator(".saida summary").first().boundingBox(),
    copiar.boundingBox(),
  ]);
  assert.ok(botoes.y - (passos.y + passos.height) <= 16, "vão antes dos botões");
  await tela.contexto.close();
});

await caso("sem resultado não há botões e o cupom guarda margem para o link", async () => {
  const tela = await abrir(390);
  await tela.page.evaluate(() => {
    const botao = document.createElement("button");
    botao.slot = "acoes";
    botao.textContent = "Copiar link";
    document.querySelector("calculadora-reforma-tributaria").append(botao);
  });
  const link = tela.page.getByRole("button", { name: "Copiar link" });
  assert.equal(await link.isVisible(), false);
  await definir(tela, { codigo: "10063021", valor: "100.00" });
  assert.equal(await link.isVisible(), true);
  assert.equal(await tela.recibo.evaluate((e) => getComputedStyle(e).scrollMarginTop), "16px");
  await tela.contexto.close();
});

await caso("toque: escolher na busca não deixa o foco no corpo da página", async () => {
  const contexto = await navegador.newContext({
    viewport: { width: 390, height: 800 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await contexto.newPage();
  page.on("pageerror", (e) => problemas.push(e.message));
  await page.goto(url);
  const calculadora = page.locator("calculadora-reforma-tributaria");
  const tela = { page, calculadora, busca: calculadora.getByRole("combobox") };
  await tela.busca.fill("arroz");
  await calculadora
    .getByRole("option", { name: /^Arroz/ })
    .first()
    .tap();
  assert.equal(await temFoco(calculadora.getByLabel("Valor da venda")), true);
  await contexto.close();
});

const larguraDoTexto = (campo) =>
  campo.evaluate((e) => {
    const contexto = document.createElement("canvas").getContext("2d");
    contexto.font = getComputedStyle(e).font;
    return contexto.measureText(e.value).width;
  });

async function pontosDoNumero(tela) {
  const largura = await larguraDoTexto(tela.valor);
  const caixa = await tela.valor.boundingBox();
  return [2, largura / 2, largura - 2].map((recuo) => ({ x: caixa.x + recuo, y: caixa.y + caixa.height / 2 }));
}

const selecao = (campo) => campo.evaluate((e) => [e.selectionStart, e.selectionEnd]);
const exemplo = (tela, nome) => tela.calculadora.getByRole("button", { name: nome }).click();

await caso("clicar em qualquer ponto do valor e digitar substitui o número", async () => {
  const tela = await abrir(1280);
  await exemplo(tela, "Cerveja");
  for (const ponto of await pontosDoNumero(tela)) {
    await definir(tela, { valor: "150.00" });
    await tela.page.mouse.click(ponto.x, ponto.y);
    await tela.page.keyboard.type("350");
    assert.equal(await tela.valor.inputValue(), "350");
    await tela.valor.blur();
  }
  await tela.contexto.close();
});

await caso("tocar em qualquer ponto do valor e digitar substitui o número", async () => {
  const tela = await abrir(390, "", "light", { toque: true });
  await exemplo(tela, "Cerveja");
  await tela.valor.scrollIntoViewIfNeeded();
  for (const ponto of await pontosDoNumero(tela)) {
    await definir(tela, { valor: "150.00" });
    await tela.page.touchscreen.tap(ponto.x, ponto.y);
    await tela.page.keyboard.type("350");
    assert.equal(await tela.valor.inputValue(), "350");
    await tela.valor.blur();
  }
  await tela.contexto.close();
});

await caso("o clique que dá o foco seleciona tudo mesmo se soltar o mouse mover o cursor", async () => {
  const tela = await abrir(1280);
  await exemplo(tela, "Cerveja");
  for (const campo of [tela.valor, tela.busca]) {
    await campo.evaluate((e) => e.addEventListener("mouseup", () => e.setSelectionRange(0, 0)));
    await campo.click({ position: { x: 30, y: 20 } });
    await tela.page.keyboard.type("7");
    assert.equal(await campo.inputValue(), "7");
  }
  await tela.contexto.close();
});

await caso("o Tab seleciona o valor e o segundo clique posiciona o cursor", async () => {
  const tela = await abrir(1280);
  await exemplo(tela, "Cerveja");
  await tela.page.keyboard.press("Tab");
  assert.equal(await temFoco(tela.valor), true);
  assert.deepEqual(await selecao(tela.valor), [0, 6]);
  const [comeco] = await pontosDoNumero(tela);
  await tela.page.mouse.click(comeco.x, comeco.y);
  assert.deepEqual(await selecao(tela.valor), [0, 0]);
  await tela.contexto.close();
});

await caso("clicar no nome do produto e digitar substitui o nome", async () => {
  const tela = await abrir(1280);
  await exemplo(tela, "Cerveja");
  await tela.busca.click({ position: { x: 30, y: 20 } });
  await tela.page.keyboard.type("arroz");
  assert.equal(await tela.busca.inputValue(), "arroz");
  await tela.contexto.close();
});

const SAIDAS_DA_BUSCA = {
  "clique fora": (tela) => tela.recibo.click(),
  Tab: (tela) => tela.page.keyboard.press("Tab"),
  Escape: (tela) => tela.page.keyboard.press("Escape"),
};

for (const [saida, sair] of Object.entries(SAIDAS_DA_BUSCA)) {
  await caso("sair da busca sem escolher volta ao nome do produto: " + saida, async () => {
    const tela = await abrir(1280);
    await exemplo(tela, "Cerveja");
    const nome = await tela.busca.inputValue();
    await tela.busca.fill("arroz");
    await tela.calculadora.getByRole("option").first().waitFor();
    await sair(tela);
    assert.equal(await tela.busca.inputValue(), nome);
    await tela.contexto.close();
  });
}

await caso("sem produto escolhido, o texto digitado fica", async () => {
  const tela = await abrir(1280);
  await tela.busca.fill("arroz");
  await tela.page.keyboard.press("Escape");
  await tela.recibo.click();
  assert.equal(await tela.busca.inputValue(), "arroz");
  await tela.contexto.close();
});

await caso("o outro caso fica na linha do tratamento, que não muda de altura ao abrir", async () => {
  for (const consulta of ["", "?modo=completo"]) {
    const tela = await abrir(390, consulta);
    await exemplo(tela, "Pré-escola");
    const linha = tela.calculadora.locator(".venda > .celula").nth(1).locator(".topo");
    const antes = (await linha.boundingBox()).height;
    await exemplo(tela, "Meu caso é outro");
    assert.equal((await linha.boundingBox()).height, antes);
    await exemplo(tela, "Fechar");
    assert.equal((await linha.boundingBox()).height, antes);
    await tela.contexto.close();
  }
});

await caso("o destaque do nome termina numa borda visível", async () => {
  const tela = await abrir(1280);
  await exemplo(tela, "Pré-escola");
  await tela.busca.focus();
  const celula = tela.calculadora.locator(".busca");
  assert.equal(await celula.evaluate((e) => getComputedStyle(e).borderBottomWidth), "1px");
  await tela.contexto.close();
});

async function alcancarComProdutoEscolhido(tela, nome) {
  await exemplo(tela, "Pré-escola");
  await tela.busca.focus();
  await tela.page.keyboard.type("qwzxqwzx");
  await tela.page.keyboard.press("Enter");
  const botao = tela.calculadora.getByRole("button", { name: nome });
  await botao.waitFor();
  await tela.page.keyboard.press("Tab");
  assert.equal(await temFoco(botao), true, "o Tab não chegou ao botão");
  assert.equal(await tela.calculadora.locator(".busca > .campo + .lista").count(), 1, "a lista saiu de perto");
}

await caso("teclado: com produto escolhido, o Tab alcança a venda comum", async () => {
  const tela = await abrir(1280);
  await alcancarComProdutoEscolhido(tela, "Calcular como venda comum");
  await tela.contexto.close();
});

await caso("teclado: com produto escolhido, o Tab alcança o tentar de novo", async () => {
  const tela = await abrir(390);
  await tela.page.route("**/busca-catalogo*", (rota) => rota.abort());
  await alcancarComProdutoEscolhido(tela, "Tentar de novo");
  ignorarFalhasDeRede();
  await tela.contexto.close();
});

await caso("depois de voltar à alíquota oficial o foco vai para o valor", async () => {
  const tela = await abrir(1280, "?modo=completo&codigo=10063021&valor=100.00&data=2028-03-01");
  await tela.calculadora.getByLabel("IBS do estado").fill("2");
  await exemplo(tela, "Voltar à oficial");
  assert.equal(await temFoco(tela.valor), true);
  await tela.contexto.close();
});

await caso("depois de voltar à alíquota da lei o foco vai para o valor, e apagar não o tira do campo", async () => {
  const tela = await abrir(1280, "?modo=completo&codigo=22030000&valor=100.00");
  const taxa = tela.calculadora.getByLabel("Alíquota do Imposto Seletivo (%)");
  await taxa.fill("9");
  await taxa.fill("");
  assert.equal(await temFoco(taxa), true);
  await taxa.fill("9");
  await exemplo(tela, "Voltar à alíquota da lei");
  assert.equal(await temFoco(tela.valor), true);
  await tela.contexto.close();
});

await caso("depois de ver a partir de março o foco vai para o valor", async () => {
  const tela = await abrir(390, "?codigo=122011200&valor=1200.00&data=2027-01-15");
  await exemplo(tela, "Ver a partir de 1º de março");
  assert.equal(await temFoco(tela.valor), true);
  await tela.contexto.close();
});

await caso("depois do início da cobrança, ver a partir de março marca outra data", async () => {
  const agora = "2027-04-10T12:00:00-03:00";
  const tela = await abrir(390, "?codigo=122011200&valor=1200.00&data=2027-01-15", "light", { agora });
  await exemplo(tela, "Ver a partir de 1º de março");
  assert.match(await texto(tela), /R\$ 50,40/);
  assert.equal(await tela.calculadora.getByRole("radio", { name: "Outra data" }).isChecked(), true);
  assert.equal(await tela.calculadora.getByLabel("Data da venda").inputValue(), "2027-03-01");
  await tela.contexto.close();
});

await caso("as listas não guardam o conteúdo em atributo", async () => {
  const tela = await abrir(1280, "?modo=completo");
  await definir(tela, { uf: "MG" });
  assert.ok((await tela.calculadora.getByLabel("Município", { exact: true }).locator("option").count()) > 800);
  assert.equal(await tela.calculadora.locator("[data-assinatura]").count(), 0);
  await tela.contexto.close();
});

await caso("o painel do resultado tem a altura do conteúdo e acompanha a rolagem", async () => {
  const tela = await abrir(1280, "?codigo=122011200&valor=900.00&data=2029-03-01");
  await tela.page.setViewportSize({ width: 1280, height: 420 });
  const caixa = (seletor) => tela.calculadora.locator(seletor).boundingBox();
  const [venda, painel, conta] = [await caixa(".venda"), await caixa(".saida"), await caixa(".conta")];
  assert.ok(painel.height < venda.height - 100, "o painel ficou esticado: " + painel.height);
  assert.ok(Math.abs(painel.y - conta.y) < 1, "o painel não está no topo");
  await tela.page.evaluate((recuo) => scrollTo(0, recuo), conta.y + 80);
  assert.ok(Math.abs((await caixa(".saida")).y) < 1, "o painel não acompanhou a rolagem");
  await tela.page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const [noFim, complementares] = [await caixa(".saida"), await caixa(".complementares")];
  assert.ok(noFim.y + noFim.height <= complementares.y + 1, "o painel cobriu as informações complementares");
  await tela.contexto.close();
});

const estados = {
  vazio: async () => {},
  sugestoes: async (tela) => {
    await tela.busca.fill("arroz");
    await tela.calculadora.getByRole("option").nth(3).waitFor();
  },
  resultado: async (tela) => {
    await tela.calculadora.getByRole("button", { name: "Pré-escola" }).click();
  },
  pergunta: async (tela) => {
    await escolher(tela, "remédio", /^Remédio/);
    await tela.valor.fill("100");
  },
  erro: async (tela) => {
    await tela.page.evaluate(() =>
      document.querySelector("calculadora-reforma-tributaria").definirEstado({ codigo: "99999999", valor: "10.00" }),
    );
  },
  simulacao2029: async (tela) => {
    await tela.calculadora.getByRole("button", { name: "Pré-escola" }).click();
    await tela.calculadora.getByRole("radio", { name: "Outra data" }).check();
    await tela.calculadora.getByLabel("Data da venda").fill("2029-03-01");
    await tela.calculadora.getByLabel("CBS", { exact: true }).fill("8,8");
    await tela.calculadora.getByLabel("IBS do estado").fill("17,7");
    await tela.calculadora.getByLabel("IBS do município").fill("0");
    await tela.calculadora.getByLabel("Estado", { exact: true }).selectOption("SP");
    await tela.calculadora.getByLabel("Município", { exact: true }).selectOption({ label: "Campinas" });
  },
  completo: async (tela) => {
    await tela.calculadora.getByRole("button", { name: "Modo completo (para contador)" }).click();
    await tela.calculadora.getByRole("button", { name: "Cerveja" }).click();
    await tela.calculadora.getByRole("button", { name: "Adicionar item" }).click();
    await tela.calculadora.getByRole("button", { name: "Pré-escola" }).click();
    await tela.calculadora.getByText("Mostrar opcionais").click();
    await tela.calculadora.getByText("Ver a conta passo a passo").click();
  },
};

const larguras = [360, 390, 768, 900, 1024, 1280, 1366];
const violacoes = [];
const fotos = [];
for (const esquema of ["light", "dark"]) {
  for (const [nome, preparar] of Object.entries(estados)) {
    for (const largura of larguras) {
      if (esquema === "dark" && ![390, 1280].includes(largura)) continue;
      fotos.push(() =>
        caso("foto " + nome + " " + largura + " " + esquema, async () => {
          const tela = await abrir(largura, "", esquema);
          await preparar(tela);
          await tela.page.screenshot({
            path: destino + "/" + nome + "-" + largura + (esquema === "dark" ? "-escuro" : "") + ".png",
            fullPage: true,
          });
          const rolagem = await tela.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          assert.ok(rolagem <= 0, "rolagem horizontal de " + rolagem);
          const estouros = await tela.page.evaluate(() => {
            const tag = document.querySelector("calculadora-reforma-tributaria");
            const limite = tag.getBoundingClientRect();
            return [...tag.shadowRoot.querySelectorAll("*")]
              .filter((elemento) => {
                const caixa = elemento.getBoundingClientRect();
                if (!caixa.width || elemento.closest(".so-leitor,.barra") || elemento.matches("input,select,option"))
                  return false;
                return (
                  caixa.right > limite.right + 1 ||
                  caixa.left < limite.left - 1 ||
                  (elemento.clientWidth > 0 && elemento.scrollWidth > elemento.clientWidth + 1)
                );
              })
              .map((e) => e.tagName.toLowerCase() + "." + e.className)
              .slice(0, 4);
          });
          assert.deepEqual(estouros, []);
          const pequenos = await tela.page.evaluate(() =>
            [
              ...document
                .querySelector("calculadora-reforma-tributaria")
                .shadowRoot.querySelectorAll(
                  "button,input:not([type=radio]),select,summary,.marcas label,[role=option]",
                ),
            ]
              .filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 43.5)
              .map((e) => e.tagName.toLowerCase() + "." + e.className)
              .slice(0, 4),
          );
          assert.deepEqual(pequenos, []);
          if ([390, 1280].includes(largura)) {
            const axe = await new AxeBuilder({ page: tela.page })
              .analyze()
              .catch((e) => ({ violations: [{ id: "axe-nao-rodou " + e.message.slice(0, 80), nodes: [] }] }));
            for (const violacao of axe.violations)
              violacoes.push(
                nome +
                  " " +
                  largura +
                  " " +
                  esquema +
                  ": " +
                  violacao.id +
                  " " +
                  (violacao.nodes[0]?.target ?? []).join(" "),
              );
          }
          await tela.contexto.close();
        }),
      );
    }
  }
}

await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (fotos.length) await fotos.shift()();
  }),
);

await navegador.close();
fechar();
console.log("violações axe: " + violacoes.length);
for (const violacao of [...new Set(violacoes)].slice(0, 15)) console.log("  " + violacao);
console.log("erros de console ou pedidos externos: " + problemas.length);
for (const problema of [...new Set(problemas)].slice(0, 8)) console.log("  " + problema.slice(0, 250));
console.log("casos com falha: " + falhas.length);
process.exit(falhas.length || violacoes.length || problemas.length ? 1 : 0);
