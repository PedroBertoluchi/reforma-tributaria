import { test as base, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { build } from "esbuild";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { servir } from "../../ferramentas/servir.mjs";

const site = fileURLToPath(new URL("..", import.meta.url));
const raiz = fileURLToPath(new URL("../..", import.meta.url));

const test = base.extend({
  url: [
    async ({}, usar) => {
      const servidor = await servir(site + "dist", 0);
      await usar(`http://127.0.0.1:${servidor.address().port}/reforma-tributaria/`);
      servidor.close();
    },
    { scope: "worker" },
  ],
  vigia: [
    async ({ context, url }, usar) => {
      const externos = [];
      const erros = [];
      context.on("request", (pedido) => {
        const url = pedido.url();
        if (/^https?:/.test(url) && new URL(url).hostname !== "127.0.0.1") externos.push(url);
      });
      context.on("console", (m) => m.type() === "error" && erros.push(m.text()));
      context.on("weberror", (e) => erros.push(String(e.error())));
      await usar({ externos, erros });
      expect(externos, "pedidos a terceiros").toEqual([]);
      expect(erros, "erros de console").toEqual([]);
    },
    { auto: true },
  ],
});

const principal = (page) => page.locator("#calculadora");
const abrirPrevia = (page) => page.locator("#area-previa").evaluate((area) => (area.open = true));
const semViolacao = async (page) =>
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map(
      (v) => v.id + ": " + v.nodes.map((n) => n.target.join(" ")).join(", "),
    ),
  ).toEqual([]);

for (const esquema of ["light", "dark"]) {
  test(`axe sem violação, vazio, com resultado e em cada aba (${esquema})`, async ({ page, url }) => {
    await page.emulateMedia({ colorScheme: esquema, reducedMotion: "reduce" });
    await page.goto(url);
    await abrirPrevia(page);
    await semViolacao(page);
    await principal(page).getByRole("button", { name: "Cerveja" }).click();
    await expect(principal(page).locator(".saida .total").first()).toBeVisible();
    await semViolacao(page);
    for (const aba of await page.getByRole("tab").all()) {
      await aba.click();
      await semViolacao(page);
    }
  });
}

test("exemplo pronto mostra o imposto em uma ação e o link reabre o cálculo", async ({ page, url, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(url);
  await principal(page).getByRole("button", { name: "Arroz" }).click();
  await expect(principal(page).locator(".saida .total").first()).toBeVisible();
  await expect(page).toHaveURL(/#codigo=10063021&/);
  await principal(page).getByLabel("Valor da venda").fill("25000");
  await expect(page).toHaveURL(/valor=25000\.00/);
  const copiarLink = page.locator("#copiar-link");
  const { width } = await copiarLink.boundingBox();
  await copiarLink.click();
  await expect(copiarLink).toHaveText("Copiado");
  expect((await copiarLink.boundingBox()).width).toBeCloseTo(width, 0);
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toBe(page.url());
  const outra = await context.newPage();
  await outra.goto(link);
  await expect
    .poll(() => principal(outra).evaluate((e) => e.estado()))
    .toEqual(await principal(page).evaluate((e) => e.estado()));
});

test("fragmento inválido é ignorado", async ({ page, url }) => {
  await page.goto(url + "#codigo=%3Cimg%3E&valor=1e9&data=ontem&uf=zz");
  await expect.poll(() => principal(page).evaluate((e) => e.estado?.()?.codigo)).toBe("");
  expect(await principal(page).evaluate((e) => e.estado().valor)).toBe("");
});

test("abas trocam por toque e por teclado, e Copiar leva o código da aba", async ({ page, url, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(url);
  const exemplo = (await readFile(raiz + "exemplos/react/src/Pagina.tsx", "utf8")).replace(/\r/g, "").trimEnd();
  await page.getByRole("button", { name: "Copiar o código de React" }).click();
  expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, "")).toBe(exemplo);
  await page.getByRole("tab", { name: "React" }).press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Blazor" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "Blazor" })).toBeFocused();
  await expect(page.locator("#painel-react")).toBeHidden();
  await page.getByRole("tab", { name: "Rust" }).click();
  await page.getByRole("button", { name: "Copiar o comando de instalação de Rust" }).click();
  const instalacao = JSON.parse(await readFile(site + "dados/instalacao.json", "utf8"));
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(instalacao.rust);
});

test("o botão Copiar volta ao conteúdo original depois do aviso", async ({ page, url, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(url);
  const botao = page.locator("#painel-react button[data-copiar]").first();
  const original = await botao.innerHTML();
  await botao.click();
  await expect(botao).toHaveText("Copiado");
  await expect.poll(() => botao.innerHTML()).toBe(original);
  await page.evaluate(() => (navigator.clipboard.writeText = () => Promise.reject(new Error("sem permissão"))));
  await botao.click();
  await expect(botao).toHaveText("Não deu para copiar");
  await expect.poll(() => botao.innerHTML()).toBe(original);
});

for (const largura of [390, 1280]) {
  test(`o componente de exemplo começa fechado e abre pelo título em ${largura}`, async ({ page, url }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    await page.goto(url);
    await expect(page.locator("#previa")).toBeHidden();
    await page.getByText("Ver o componente funcionando").click();
    await expect(page.locator("#previa")).toBeVisible();
  });
}

test("a prévia muda a tag e o código junto", async ({ page, url }) => {
  await page.goto(url);
  await abrirPrevia(page);
  await page.getByLabel("Tema", { exact: true }).selectOption("escuro");
  await page.getByLabel("Modo").selectOption("completo");
  await page.getByLabel("Produto inicial").selectOption("10063021");
  const previa = page.locator("#previa");
  await expect(previa).toHaveAttribute("tema", "escuro");
  await expect(previa).toHaveAttribute("codigo", "10063021");
  await expect(page.locator("#usar-react")).toContainText('tema="escuro" modo="completo" codigo="10063021"');
  await expect(page.locator("#usar-blazor")).toContainText(
    'Tema="TemaDaCalculadora.Escuro" Modo="ModoDaCalculadora.Completo" Codigo="10063021"',
  );
  await expect(page.locator("#usar-html")).toContainText('tema="escuro" modo="completo" codigo="10063021"');
});

test("o botão de tema alterna e a escolha fica guardada", async ({ page, url }) => {
  await page.goto(url);
  await page.getByRole("button", { name: "Tema: automático" }).click();
  await page.getByRole("button", { name: "Tema: claro" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Tema: escuro" })).toBeVisible();
  await expect(principal(page)).toHaveAttribute("tema", "escuro");
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(["tema"]);
});

for (const largura of [360, 390, 768, 900, 1024, 1280, 1366]) {
  test(`sem rolagem lateral em ${largura}`, async ({ page, url }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    await page.goto(url + "#codigo=22030000&valor=150.00&data=2027-03-01");
    await abrirPrevia(page);
    for (const aba of await page.getByRole("tab").all()) {
      await aba.click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);
    }
  });
}

test("o botão de copiar não encosta no código", async ({ page, url }) => {
  await page.goto(url);
  const topo = page.locator(".bloco-topo").first();
  await topo.waitFor();
  const respiro = await topo.evaluate((linha) => {
    const botao = linha.querySelector("button").getBoundingClientRect();
    return linha.nextElementSibling.getBoundingClientRect().top - botao.bottom;
  });
  expect(respiro).toBeGreaterThanOrEqual(8);
});

test("a página 404 abre e leva de volta", async ({ page, url, vigia }) => {
  const resposta = await page.goto(url + "nao/existe");
  expect(resposta.status()).toBe(404);
  await page.getByRole("link", { name: "Ir para a calculadora" }).click();
  await expect(principal(page)).toBeVisible();
  vigia.erros.splice(0, vigia.erros.length, ...vigia.erros.filter((e) => !e.includes("404")));
});

test("o exemplo HTML funciona com o arquivo publicado", async ({ page, url }) => {
  const pagina = await readFile(raiz + "exemplos/html/index.html", "utf8");
  const arquivo = join(site, "dist", "exemplo-html.html");
  await writeFile(
    arquivo,
    pagina
      .replace("https://pedrobertoluchi.github.io/reforma-tributaria/", "")
      .replace("<title>", '<link rel="icon" href="data:,"><title>'),
  );
  try {
    await page.goto(url + "exemplo-html.html");
    await expect(page.locator("calculadora-reforma-tributaria").getByLabel("O que você vende")).toBeVisible();
  } finally {
    await rm(arquivo);
  }
});

test("a casca React repassa atributos, entrega o cálculo e carrega o motor sob demanda", async ({ page }) => {
  const pasta = await mkdtemp(join(tmpdir(), "reforma-react-"));
  await build({
    stdin: {
      resolveDir: raiz,
      loader: "jsx",
      contents: `
        import { createRoot } from "react-dom/client";
        import { useState } from "react";
        import { Calculadora, useCalculadora } from "@bertoluchi/reforma-tributaria-react";
        const PROPRIEDADES = {
          tema: "escuro",
          codigo: "94036000",
          valor: "1000.00",
          data: "2027-03-01",
          exemplos: true,
        };
        function Prova() {
          const [cheio, definir] = useState(true);
          const [total, definirTotal] = useState("");
          const motor = useCalculadora();
          return <main>
            <button onClick={() => definir(!cheio)}>trocar</button>
            <output id="total">{total}</output>
            <output id="motor">{motor ? "pronto" : "carregando"}</output>
            <Calculadora
              {...(cheio ? PROPRIEDADES : {})}
              className="caixa"
              aoCalcular={({ resumo }) => definirTotal(resumo.total)}
            />
          </main>;
        }
        createRoot(document.getElementById("raiz")).render(<Prova />);
      `,
    },
    outdir: pasta,
    entryNames: "prova",
    bundle: true,
    splitting: true,
    format: "esm",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"development"' },
  });
  await writeFile(
    join(pasta, "index.html"),
    '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">' +
      '<div id="raiz"></div><script type="module" src="prova.js"></script>',
  );
  const servidor = await servir(pasta, 0);
  try {
    await page.goto(`http://127.0.0.1:${servidor.address().port}/`);
    const tag = page.locator("calculadora-reforma-tributaria");
    await expect(page.locator("#total")).toHaveText(/^105/);
    await expect(page.locator("#motor")).toHaveText("pronto");
    await expect(tag).toHaveAttribute("tema", "escuro");
    await expect(tag).toHaveAttribute("exemplos", "");
    await expect(tag).toHaveClass("caixa");
    await page.getByRole("button", { name: "trocar", exact: true }).click();
    for (const atributo of ["tema", "codigo", "valor", "data", "exemplos"])
      await expect(tag).not.toHaveAttribute(atributo);
    await page.getByRole("button", { name: "trocar", exact: true }).click();
    await expect(tag).toHaveAttribute("codigo", "94036000");
  } finally {
    servidor.close();
    await rm(pasta, { recursive: true, force: true });
  }
});

for (const largura of [360, 390, 1280]) {
  test(`cabeçalho, seções e valor alinhados em ${largura}`, async ({ page, url }) => {
    const altura = largura < 600 ? 640 : 800;
    await page.setViewportSize({ width: largura, height: altura });
    await page.goto(url);
    const caixa = (seletor) => page.locator(seletor).first().boundingBox();
    const documento = await caixa("#calculadora");
    for (const seletor of [".marca", ".cabecalho", "#no-seu-sistema", "#conferencia", "#perguntas"]) {
      expect(Math.abs((await caixa(seletor)).x - documento.x), seletor).toBeLessThanOrEqual(1);
    }
    const tema = await caixa("#tema");
    expect(Math.abs(tema.x + tema.width - (documento.x + documento.width))).toBeLessThanOrEqual(1);
    const valor = await principal(page).getByLabel("Valor da venda").boundingBox();
    expect(valor.y + valor.height).toBeLessThanOrEqual(altura);
  });
}
