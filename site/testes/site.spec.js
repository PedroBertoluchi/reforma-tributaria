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
      context.on("request", (p) => {
        if (/^https?:/.test(p.url()) && new URL(p.url()).hostname !== "127.0.0.1") externos.push(p.url());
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
const semViolacao = async (page) => expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id + ": " + v.nodes.map((n) => n.target.join(" ")).join(", "))).toEqual([]);

for (const esquema of ["light", "dark"]) {
  test(`axe sem violação, vazio, com resultado e em cada aba (${esquema})`, async ({ page, url }) => {
    await page.emulateMedia({ colorScheme: esquema, reducedMotion: "reduce" });
    await page.goto(url);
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
  await expect(page).toHaveURL(/valor=250\.00|valor=25000/);
  await page.getByRole("button", { name: "Copiar link deste cálculo" }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toBe(page.url());
  const outra = await context.newPage();
  await outra.goto(link);
  await expect.poll(() => principal(outra).evaluate((e) => e.estado())).toEqual(await principal(page).evaluate((e) => e.estado()));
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

test("a prévia muda a tag e o código junto", async ({ page, url }) => {
  await page.goto(url);
  await page.getByLabel("Tema", { exact: true }).selectOption("escuro");
  await page.getByLabel("Modo").selectOption("completo");
  await page.getByLabel("Produto inicial").selectOption("10063021");
  const previa = page.locator("#previa");
  await expect(previa).toHaveAttribute("tema", "escuro");
  await expect(previa).toHaveAttribute("codigo", "10063021");
  await expect(page.locator("#usar-react")).toContainText('tema="escuro" modo="completo" codigo="10063021"');
  await expect(page.locator("#usar-blazor")).toContainText('Tema="escuro" Modo="completo" Codigo="10063021"');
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
    for (const aba of await page.getByRole("tab").all()) {
      await aba.click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);
    }
  });
}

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
  await writeFile(arquivo, pagina.replace("https://pedrobertoluchi.github.io/reforma-tributaria/", "").replace("<title>", '<link rel="icon" href="data:,"><title>'));
  try {
    await page.goto(url + "exemplo-html.html");
    await expect(page.locator("calculadora-reforma-tributaria").getByLabel("O que você vende?")).toBeVisible();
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
        function Prova() {
          const [cheio, definir] = useState(true);
          const [total, definirTotal] = useState("");
          const motor = useCalculadora();
          return <main>
            <button onClick={() => definir(!cheio)}>trocar</button>
            <output id="total">{total}</output>
            <output id="motor">{motor ? "pronto" : "carregando"}</output>
            <Calculadora {...(cheio ? { tema: "escuro", codigo: "94036000", valor: "1000.00", data: "2027-03-01", exemplos: true } : {})} className="caixa" aoCalcular={({ resumo }) => definirTotal(resumo.total)} />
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
  await writeFile(join(pasta, "index.html"), '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><div id="raiz"></div><script type="module" src="prova.js"></script>');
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
    for (const atributo of ["tema", "codigo", "valor", "data", "exemplos"]) await expect(tag).not.toHaveAttribute(atributo);
    await page.getByRole("button", { name: "trocar", exact: true }).click();
    await expect(tag).toHaveAttribute("codigo", "94036000");
  } finally {
    servidor.close();
    await rm(pasta, { recursive: true, force: true });
  }
});

for (const largura of [360, 390, 1280]) {
  test(`respiro do título e alinhamento na mesma grade em ${largura}`, async ({ page, url }) => {
    await page.setViewportSize({ width: largura, height: largura < 600 ? 640 : 800 });
    await page.goto(url);
    const caixa = async (seletor) => page.locator(seletor).first().boundingBox();
    const topo = await caixa(".topo");
    const titulo = await caixa("h1");
    expect(topo.height).toBe(64);
    expect(titulo.y - (topo.y + topo.height)).toBeGreaterThanOrEqual(24);
    const superficie = await caixa("#calculadora");
    for (const seletor of [".marca", "h1", ".fatos", "#titulo-coloque", "#titulo-certo", "#titulo-perguntas", ".rodape div"]) {
      expect(Math.abs((await caixa(seletor)).x - superficie.x), seletor).toBeLessThanOrEqual(1);
    }
    const tema = await caixa("#tema");
    expect(Math.abs(tema.x + tema.width - (superficie.x + superficie.width))).toBeLessThanOrEqual(1);
    const valor = await principal(page).getByLabel("Valor da venda").boundingBox();
    expect(valor.y + valor.height).toBeLessThanOrEqual(largura < 600 ? 640 : 800);
    if (largura === 1280) {
      const colunas = await principal(page).evaluate((e) => [...e.shadowRoot.querySelector(".grade").children].map((c) => c.getBoundingClientRect().width));
      expect(Math.abs(colunas[0] - colunas[1])).toBeLessThanOrEqual(1);
    }
  });
}
