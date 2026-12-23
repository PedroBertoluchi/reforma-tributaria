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
const navegador = await chromium.launch().catch(() => chromium.launch({ channel: "msedge" }));
const falhas = [];
const problemas = [];

async function abrir(largura = 390, consulta = "", esquema = "light") {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: largura < 700 ? 800 : 900 }, colorScheme: esquema, reducedMotion: "reduce" });
  const page = await contexto.newPage();
  page.on("console", (m) => m.type() === "error" && problemas.push(m.text()));
  page.on("pageerror", (e) => problemas.push(e.message));
  page.on("request", (r) => !r.url().startsWith("http://127.0.0.1") && !/^(data|blob):/.test(r.url()) && problemas.push("pedido externo " + r.url()));
  await page.goto(url + consulta);
  const c = page.locator("calculadora-reforma-tributaria");
  return { page, contexto, c, busca: c.getByRole("combobox"), valor: c.getByLabel("Valor da venda"), recibo: c.locator(".saida") };
}

async function caso(nome, funcao) {
  try {
    await funcao();
    console.log("ok   " + nome);
  } catch (e) {
    falhas.push(nome);
    console.log("FALHA " + nome + ": " + String(e.message).split("\n").slice(0, 6).join(" | ").slice(0, 600));
  }
}

async function escolher(t, consulta, nome) {
  await t.busca.fill(consulta);
  await t.c.getByRole("option", { name: nome }).first().click();
}

const ultimo = (page) => page.evaluate(() => window.eventos.at(-1));
const texto = (t) => t.recibo.innerText();

await caso("sem o catálogo antes do foco, exemplo em 1 ação", async () => {
  const t = await abrir(390);
  const pedidos = [];
  t.page.on("request", (r) => pedidos.push(r.url()));
  await t.c.getByRole("button", { name: "Pré-escola" }).click();
  assert.match(await texto(t), /R\$ 50,40/);
  assert.match(await texto(t), /4,2% do valor/);
  assert.match(await texto(t), /Sem essa redução seriam R\$ 126,00/);
  assert.equal(pedidos.filter((u) => u.includes("busca-catalogo")).length, 0);
  const d = await ultimo(t.page);
  assert.deepEqual(d.resumo, { total: "50.40", percentual: "4.20", cbs: "49.92", ibsEstado: "0.24", ibsMunicipio: "0.24", seletivo: "0.00", simulacao: false });
  assert.ok(d.entrada && d.saida);
  await t.c.getByRole("button", { name: "Arroz" }).click();
  assert.match(await texto(t), /R\$ 0,00/);
  await t.c.getByRole("button", { name: "Cerveja" }).click();
  assert.doesNotMatch(await texto(t), /Simulação/i);
  assert.match(await texto(t), /Lei nº 15\.588/);
  assert.match(await texto(t), /R\$ 22,72/);
  assert.equal((await ultimo(t.page)).resumo.seletivo, "6.30");
  assert.equal(await t.c.getByLabel("Alíquota do Imposto Seletivo (%)").inputValue(), "4,2");
  await t.contexto.close();
});

function contador(orcamento) {
  let passos = 0;
  return {
    async acao(fazer) {
      passos++;
      await fazer();
    },
    conferir(rotulo) {
      console.log("ok   passos " + rotulo + ": " + passos + " (orçamento " + orcamento[rotulo] + ", especificacao-tela.md seção 1)");
      assert.ok(passos <= orcamento[rotulo]);
    },
  };
}

const ORCAMENTO = { exemplo: 1, aliquota: 2, reais: 3, ambiguo: 4 };

await caso("contagem de ações dos fluxos da seção 1", async () => {
  let t = await abrir(390);
  let p = contador(ORCAMENTO);
  await p.acao(() => t.c.getByRole("button", { name: "Pré-escola" }).click());
  assert.match(await texto(t), /R\$ 50,40/);
  p.conferir("exemplo");
  await t.contexto.close();

  t = await abrir(390);
  p = contador(ORCAMENTO);
  await p.acao(() => t.busca.fill("arroz"));
  await p.acao(() => t.c.getByRole("option", { name: /^Arroz/ }).first().click());
  assert.match(await texto(t), /0%\s*do valor/);
  p.conferir("aliquota");
  await p.acao(() => t.valor.fill("100"));
  assert.match(await texto(t), /R\$ 0,00/);
  assert.match(await texto(t), /não paga CBS nem IBS/);
  p.conferir("reais");
  await t.contexto.close();
});

await caso("produto ambíguo em 4 ações e Trocar", async () => {
  const t = await abrir(390);
  const p = contador(ORCAMENTO);
  await p.acao(() => t.busca.fill("remédio"));
  await p.acao(() => t.c.getByRole("option", { name: /^Remédio/ }).first().click());
  await t.c.getByRole("group", { name: "Como essa venda acontece?" }).waitFor();
  assert.match(await texto(t), /Pode pagar menos/);
  await p.acao(() => t.c.getByRole("button", { name: /Outro remédio/ }).click());
  await p.acao(() => t.valor.fill("100"));
  assert.match(await texto(t), /60% de redução/);
  p.conferir("ambiguo");
  await t.c.getByRole("button", { name: "Trocar" }).click();
  await t.c.getByRole("button", { name: /^Venda comum/ }).click();
  assert.match(await texto(t), /R\$ 10,50/);
  await t.contexto.close();
});

await caso("catálogo: nome que só existe na tabela, código e nada achado", async () => {
  const t = await abrir(1280);
  await t.busca.fill("parafuso");
  await t.c.getByRole("option").first().waitFor();
  assert.ok((await t.c.getByRole("option").count()) <= 7);
  await t.busca.fill("2203.00.00");
  await t.c.getByRole("option").first().click();
  await t.valor.fill("100");
  assert.match(await texto(t), /Imposto Seletivo/);
  await t.busca.fill("qwzxqwzx");
  await t.c.getByRole("button", { name: "Calcular como venda comum" }).click();
  await t.valor.fill("1000");
  assert.match(await texto(t), /R\$ 105,00/);
  await t.contexto.close();
});

await caso("Imposto Seletivo pede a alíquota e 2028/2029 pedem as que faltam", async () => {
  const t = await abrir(390);
  await escolher(t, "cerveja", /^Cerveja/);
  await t.c.getByRole("button", { name: /Cerveja com álcool/ }).click();
  await t.valor.fill("150");
  const taxa = t.c.getByLabel("Alíquota do Imposto Seletivo (%)");
  assert.equal(await taxa.inputValue(), "4,2");
  assert.doesNotMatch(await texto(t), /Simulação/i);
  await taxa.fill("4,20");
  assert.doesNotMatch(await texto(t), /Simulação/i);
  await taxa.fill("0");
  assert.match(await texto(t), /Simulação/i);
  assert.match(await texto(t), /R\$ 15,76/);
  await t.c.getByRole("radio", { name: "Outra data" }).check();
  await t.c.getByLabel("Data da venda").fill("2028-03-01");
  assert.match(await texto(t), /CBS de 2028 ainda não foi definida/);
  assert.equal((await ultimo(t.page))?.saida ?? null, null);
  await t.c.getByLabel("CBS", { exact: true }).fill("9");
  assert.match(await texto(t), /paga Imposto Seletivo/);
  await taxa.fill("0");
  assert.match(await texto(t), /Simulação/i);
  await t.c.getByLabel("Data da venda").fill("2029-03-01");
  await t.c.getByLabel("IBS do estado").fill("2");
  await t.c.getByLabel("IBS do município").fill("1");
  await t.c.getByLabel("CBS", { exact: true }).fill("9");
  await taxa.fill("0");
  assert.match(await texto(t), /Escolha o estado e o município/);
  await t.c.getByLabel("Estado", { exact: true }).selectOption("SP");
  await t.c.getByLabel("Município", { exact: true }).selectOption({ label: "Campinas" });
  assert.match(await texto(t), /R\$ 18,00/);
  await t.c.getByRole("radio", { name: /Hoje/ }).check();
  assert.match(await texto(t), /ano de teste/);
  await t.contexto.close();
});

await caso("modo completo: itens, desfazer, exportar e compra do governo", async () => {
  const t = await abrir(1280, "?modo=completo");
  await t.c.getByRole("button", { name: "Pré-escola" }).click();
  await t.c.getByRole("button", { name: "Adicionar item" }).click();
  await t.c.getByRole("button", { name: "Arroz" }).click();
  assert.match(await texto(t), /2 itens/);
  assert.match(await texto(t), /R\$ 50,40/);
  await t.c.getByRole("button", { name: "Cerveja" }).click();
  await t.c.getByLabel("Alíquota do Imposto Seletivo (%)").fill("10");
  await t.c.getByRole("button", { name: "Adicionar item" }).click();
  await t.c.getByRole("button", { name: "Arroz" }).click();
  assert.match(await texto(t), /3 itens/);
  assert.match(await texto(t), /Simulação/i);
  await t.c.locator(".cartao summary").nth(1).click();
  await t.c.locator(".cartao").nth(1).getByRole("button", { name: "Excluir item" }).click();
  assert.doesNotMatch(await texto(t), /Simulação/i);
  await t.c.locator(".cartao summary").first().click();
  await t.c.getByRole("button", { name: "Excluir item" }).click();
  await t.c.getByRole("button", { name: "Desfazer" }).click();
  assert.match(await texto(t), /2 itens/);
  const [baixado] = await Promise.all([t.page.waitForEvent("download"), t.c.getByRole("button", { name: "Exportar entrada (JSON)" }).click()]);
  assert.equal(baixado.suggestedFilename(), "entrada.json");
  await t.c.getByLabel("Compra governamental").selectOption("1");
  assert.match(await texto(t), /Imposto nesta venda/);
  await t.c.getByLabel("CBS", { exact: true }).fill("12");
  assert.match(await texto(t), /Simulação/i);
  await t.c.getByRole("button", { name: "Voltar à oficial" }).click();
  assert.doesNotMatch(await texto(t), /Simulação/i);
  await t.contexto.close();
});

await caso("atributos, propriedades, estado, definirEstado e texto hostil", async () => {
  const t = await abrir(390, "?codigo=122011200&valor=1200.00&data=2027-03-01&cor-destaque=%23ffee00&tema=escuro");
  assert.match(await texto(t), /R\$ 50,40/);
  const estado = await t.page.evaluate(() => document.querySelector("calculadora-reforma-tributaria").estado());
  assert.deepEqual(estado, { codigo: "122011200", tratamento: "200028", valor: "1200.00", data: "2027-03-01", uf: "", municipio: "", seletivo: "", quantidade: "" });
  await t.page.evaluate((e) => document.querySelector("calculadora-reforma-tributaria").definirEstado({ ...e, tratamento: "000001", valor: "100.00" }), estado);
  assert.match(await texto(t), /R\$ 10,50/);
  await t.page.evaluate(() => document.querySelector("calculadora-reforma-tributaria").definirEstado({ codigo: "<img src=x onerror=alert(1)>" }));
  assert.match(await texto(t), /não existe na tabela/);
  assert.equal(await t.c.locator("img").count(), 0);
  await t.contexto.close();
});

await caso("data antes do início da cobrança não mostra número", async () => {
  const t = await abrir(390, "?codigo=122011200&valor=1200.00&data=2027-01-15");
  assert.match(await texto(t), /ainda não são cobrados/);
  assert.doesNotMatch(await texto(t), /R\$/);
  assert.equal(await t.c.getByRole("link", { name: /Ver a fonte/ }).count(), 1);
  await t.c.getByRole("button", { name: "Ver a partir de 1º de março" }).click();
  assert.match(await texto(t), /R\$ 50,40/);
  assert.match(await texto(t), /Começa em 1º de março de 2027 por decisão do STF, ainda sujeita a confirmação do Plenário/);
  assert.equal(await t.c.getByRole("radio", { name: "A partir de março de 2027" }).isChecked(), true);
  await t.contexto.close();
});

await caso("veículo pede o percentual com o motivo e o estado leva a alíquota digitada", async () => {
  const t = await abrir(390);
  await escolher(t, "carro", /^Carro/);
  await t.valor.fill("100000");
  assert.doesNotMatch(await texto(t), /taxista/i);
  assert.match(await texto(t), /potência, do peso e das emissões/);
  assert.equal((await ultimo(t.page))?.saida ?? null, null);
  await t.c.getByLabel("Alíquota do Imposto Seletivo (%)").fill("7,5");
  assert.match(await texto(t), /R\$ 7\.500,00/);
  assert.match(await texto(t), /Simulação/i);
  const estado = await t.page.evaluate(() => document.querySelector("calculadora-reforma-tributaria").estado());
  assert.equal(estado.seletivo, "7.5");
  await t.contexto.close();
  const outro = await abrir(390);
  await outro.page.evaluate((e) => document.querySelector("calculadora-reforma-tributaria").definirEstado(e), estado);
  assert.match(await texto(outro), /R\$ 7\.500,00/);
  await outro.contexto.close();
});

await caso("aluguel avisa a pessoa física e cigarro soma o valor por maço", async () => {
  const t = await abrir(390);
  await escolher(t, "aluguel de casa", /^Aluguel de imóvel/);
  assert.match(await t.c.locator(".grade > .coluna").first().innerText(), /Pessoa física com poucos imóveis alugados pode não pagar nada/);
  await t.page.evaluate(() => document.querySelector("calculadora-reforma-tributaria").definirEstado({ codigo: "24022000", valor: "100.00" }));
  assert.match(await texto(t), /mais R\$ 3,50 por maço de 20/);
  const um = (await ultimo(t.page)).resumo.seletivo;
  await t.c.getByLabel("Maços de 20 cigarros nesta venda").fill("10");
  assert.equal(um, "70.20");
  assert.equal((await ultimo(t.page)).resumo.seletivo, "101.70");
  await t.contexto.close();
});

await caso("modo completo: variantes do Seletivo sem marcar simulação", async () => {
  const t = await abrir(1280, "?modo=completo");
  await t.c.getByRole("button", { name: "Cerveja" }).click();
  await t.c.getByLabel("Caso do Imposto Seletivo").selectOption("2");
  assert.equal((await ultimo(t.page)).resumo.seletivo, "3.78");
  assert.doesNotMatch(await texto(t), /Simulação/i);
  await t.contexto.close();
});

await caso("opções de data numa linha e links na coluna do texto", async () => {
  const t = await abrir(1280, "?modo=completo");
  await t.c.getByRole("button", { name: "Pré-escola" }).click();
  const m = await t.page.evaluate(() => {
    const raiz = document.querySelector("calculadora-reforma-tributaria").shadowRoot;
    const x = (e) => Math.round(e.getBoundingClientRect().left + parseFloat(getComputedStyle(e).paddingLeft));
    const botao = (nome) => [...raiz.querySelectorAll("button")].find((b) => b.textContent.startsWith(nome));
    return {
      coluna: Math.round(raiz.querySelector(".grade > .coluna").getBoundingClientRect().width),
      topos: [...new Set([...raiz.querySelectorAll(".segmentos label")].map((e) => Math.round(e.getBoundingClientRect().top)))].length,
      esquerda: [x(botao("Voltar ao modo")), x(raiz.querySelector("label[for=busca]"))],
      direita: [x(botao("Copiar resultado")), x(raiz.querySelector(".recibo h2"))],
      topo: [Math.round(raiz.querySelector(".saida .recibo").getBoundingClientRect().top), Math.round(raiz.querySelector(".grade > .coluna").getBoundingClientRect().top)],
    };
  });
  console.log("     medida " + JSON.stringify(m));
  assert.ok(m.coluna >= 440);
  assert.equal(m.topos, 1);
  assert.equal(m.esquerda[0], m.esquerda[1]);
  assert.ok(Math.abs(m.direita[0] - m.direita[1]) <= 1);
  assert.equal(m.topo[0], m.topo[1]);
  const alturas = await t.c.locator(".grade > .coluna").evaluateAll((e) => e.map((n) => Math.round(n.getBoundingClientRect().height)));
  console.log("     alturas " + alturas.join(" e "));
  const folga = alturas[0] - alturas[1];
  assert.ok(folga > 40);
  await t.page.mouse.wheel(0, Math.min(folga, 300));
  await t.page.waitForTimeout(150);
  assert.equal(await t.c.locator(".saida").evaluate((e) => Math.round(e.getBoundingClientRect().top)), 16);
  await t.contexto.close();
});

await caso("teclado: do exemplo ao valor sem mouse", async () => {
  const t = await abrir(1280);
  assert.equal(await t.busca.evaluate((e) => e.getRootNode().activeElement === e), true);
  await t.page.keyboard.type("arroz");
  await t.c.getByRole("option").first().waitFor();
  await t.page.keyboard.press("ArrowDown");
  assert.equal(await t.busca.getAttribute("aria-activedescendant"), "s0");
  await t.page.keyboard.press("Enter");
  assert.match(await texto(t), /0%/);
  for (let i = 0; i < 6 && !(await t.valor.evaluate((e) => e.getRootNode().activeElement === e)); i++) await t.page.keyboard.press("Tab");
  await t.page.keyboard.type("250");
  assert.match(await texto(t), /R\$ 250,00/);
  await t.busca.focus();
  await t.page.keyboard.type("feij");
  await t.page.keyboard.press("Escape");
  assert.equal(await t.busca.getAttribute("aria-expanded"), "false");
  await t.contexto.close();
});

await caso("sem conexão para a tabela", async () => {
  const t = await abrir(390);
  await t.page.route("**/busca-catalogo*", (r) => r.abort());
  await t.busca.fill("parafuso");
  await t.c.getByText("Sem conexão para baixar a tabela de produtos").waitFor();
  problemas.splice(0, problemas.length, ...problemas.filter((p) => !/ERR_FAILED/.test(p)));
  await t.contexto.close();
});

const estados = {
  vazio: async () => {},
  sugestoes: async (t) => {
    await t.busca.fill("arroz");
    await t.c.getByRole("option").nth(3).waitFor();
  },
  resultado: async (t) => {
    await t.c.getByRole("button", { name: "Pré-escola" }).click();
  },
  pergunta: async (t) => {
    await escolher(t, "remédio", /^Remédio/);
    await t.valor.fill("100");
  },
  erro: async (t) => {
    await t.page.evaluate(() => document.querySelector("calculadora-reforma-tributaria").definirEstado({ codigo: "99999999", valor: "10.00" }));
  },
  simulacao2029: async (t) => {
    await t.c.getByRole("button", { name: "Pré-escola" }).click();
    await t.c.getByRole("radio", { name: "Outra data" }).check();
    await t.c.getByLabel("Data da venda").fill("2029-03-01");
    await t.c.getByLabel("CBS", { exact: true }).fill("8,8");
    await t.c.getByLabel("IBS do estado").fill("17,7");
    await t.c.getByLabel("IBS do município").fill("0");
    await t.c.getByLabel("Estado", { exact: true }).selectOption("SP");
    await t.c.getByLabel("Município", { exact: true }).selectOption({ label: "Campinas" });
  },
  completo: async (t) => {
    await t.c.getByRole("button", { name: "Modo completo (para contador)" }).click();
    await t.c.getByRole("button", { name: "Cerveja" }).click();
    await t.c.getByRole("button", { name: "Adicionar item" }).click();
    await t.c.getByRole("button", { name: "Pré-escola" }).click();
    await t.c.getByText("Mostrar opcionais").click();
    await t.c.getByText("Como chegamos nesse número").click();
  },
};

const larguras = [360, 390, 768, 900, 1024, 1280, 1366];
const violacoes = [];
for (const esquema of ["light", "dark"]) {
  for (const [nome, preparar] of Object.entries(estados)) {
    for (const largura of larguras) {
      if (esquema === "dark" && ![390, 1280].includes(largura)) continue;
      await caso("foto " + nome + " " + largura + " " + esquema, async () => {
        const t = await abrir(largura, "", esquema);
        await preparar(t);
        await t.page.screenshot({ path: destino + "/" + nome + "-" + largura + (esquema === "dark" ? "-escuro" : "") + ".png", fullPage: true });
        const rolagem = await t.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(rolagem <= 0, "rolagem horizontal de " + rolagem);
        const estouros = await t.page.evaluate(() => {
          const tag = document.querySelector("calculadora-reforma-tributaria");
          const limite = tag.getBoundingClientRect();
          return [...tag.shadowRoot.querySelectorAll("*")]
            .filter((e) => {
              const caixa = e.getBoundingClientRect();
              if (!caixa.width || e.closest(".so-leitor") || e.matches("input,select,option")) return false;
              return caixa.right > limite.right + 1 || caixa.left < limite.left - 1 || (e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1);
            })
            .map((e) => e.tagName.toLowerCase() + "." + e.className)
            .slice(0, 4);
        });
        assert.deepEqual(estouros, []);
        const pequenos = await t.page.evaluate(() => [...document.querySelector("calculadora-reforma-tributaria").shadowRoot.querySelectorAll("button,input:not([type=radio]),select,summary,.segmentos label,[role=option]")].filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 43.5).map((e) => e.tagName.toLowerCase() + "." + e.className).slice(0, 4));
        assert.deepEqual(pequenos, []);
        if ([390, 1280].includes(largura)) {
          const axe = await new AxeBuilder({ page: t.page }).analyze().catch((e) => ({ violations: [{ id: "axe-nao-rodou " + e.message.slice(0, 80), nodes: [] }] }));
          for (const v of axe.violations) violacoes.push(nome + " " + largura + " " + esquema + ": " + v.id + " " + (v.nodes[0]?.target ?? []).join(" "));
        }
        await t.contexto.close();
      });
    }
  }
}

await navegador.close();
fechar();
console.log("violações axe: " + violacoes.length);
for (const v of [...new Set(violacoes)].slice(0, 15)) console.log("  " + v);
console.log("erros de console ou pedidos externos: " + problemas.length);
for (const p of [...new Set(problemas)].slice(0, 8)) console.log("  " + p.slice(0, 250));
console.log("casos com falha: " + falhas.length);
process.exit(falhas.length || violacoes.length || problemas.length ? 1 : 0);
