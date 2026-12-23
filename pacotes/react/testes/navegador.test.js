import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { build } from "esbuild";

const ENTRADA = `
import { Component, createElement, useState } from "react";
import { createRoot } from "react-dom/client";
import { Calculadora } from "../dist/index.js";

class Falha extends Component {
  state = {};
  static getDerivedStateFromError(falha) {
    return { falha };
  }
  render() {
    return this.state.falha ? createElement("p", { role: "alert" }, this.state.falha.message) : this.props.children;
  }
}

function Pai({ iniciais }) {
  const [props, definir] = useState(iniciais);
  const [avisos, contar] = useState(0);
  window.mudar = (novas) => definir((atuais) => ({ ...atuais, ...novas }));
  window.redesenhar = () => contar((n) => n + 1);
  const calculadora = createElement(Calculadora, { ...props, aoCalcular: () => contar((n) => n + 1) });
  return createElement("div", { "data-avisos": avisos }, createElement(Falha, null, calculadora));
}

window.montar = (iniciais) => {
  const raiz = createRoot(document.body.appendChild(document.createElement("main")));
  raiz.render(createElement(Pai, { iniciais }));
};
`;

let navegador;
let roteiro;
let roteiroSemTag;

const semATag = {
  name: "sem-a-tag",
  setup(montagem) {
    montagem.onResolve({ filter: /\/src-\w+\.js$/ }, () => ({ path: "tag", namespace: "falha" }));
    montagem.onLoad({ filter: /./, namespace: "falha" }, () => ({ contents: 'throw new Error("tag não carregou");' }));
  },
};

async function empacotar(plugins) {
  const resultado = await build({
    stdin: { contents: ENTRADA, resolveDir: fileURLToPath(new URL(".", import.meta.url)), loader: "js" },
    bundle: true,
    format: "iife",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
    plugins,
  });
  return resultado.outputFiles[0].text;
}

before(async () => {
  roteiro = await empacotar([]);
  roteiroSemTag = await empacotar([semATag]);
  const comPlaca = { args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] };
  const opcoes = process.platform === "win32" ? comPlaca : {};
  navegador = await chromium.launch(opcoes).catch(() => chromium.launch({ ...opcoes, channel: "msedge" }));
});

after(() => navegador?.close());

async function montar(props, script) {
  const pagina = await navegador.newPage();
  await pagina.route("http://teste.local/**", (rota) =>
    rota.fulfill({ contentType: "text/html", body: "<!doctype html><meta charset=utf-8><body></body>" }),
  );
  await pagina.goto("http://teste.local/");
  await pagina.addScriptTag({ content: script });
  await pagina.evaluate((iniciais) => window.montar(iniciais), props);
  return pagina;
}

async function abrir(props) {
  const pagina = await montar(props, roteiro);
  await pagina.locator("calculadora-reforma-tributaria input#valor").waitFor();
  return pagina;
}

const atributo = (pagina, nome) => pagina.locator("calculadora-reforma-tributaria").getAttribute(nome);

async function redesenhar(pagina) {
  const avisos = () => pagina.locator("[data-avisos]").getAttribute("data-avisos");
  const antes = await avisos();
  await pagina.evaluate(() => window.redesenhar());
  await pagina.waitForFunction((n) => document.querySelector("[data-avisos]").dataset.avisos !== n, antes);
  await pagina.evaluate(() => new Promise((pronto) => setTimeout(pronto, 50)));
}

async function mudar(pagina, props, nome, esperado) {
  await pagina.evaluate((novas) => window.mudar(novas), props);
  await pagina.waitForFunction(
    ([n, v]) => document.querySelector("calculadora-reforma-tributaria").getAttribute(n) === v,
    [nome, esperado],
  );
}

test("a falha ao carregar a tag é relançada na renderização", async () => {
  const pagina = await montar({}, roteiroSemTag);
  assert.equal(await pagina.getByRole("alert").textContent({ timeout: 5000 }), "tag não carregou");
  await pagina.close();
});

test("a tag montada pelo React leva a própria folha de estilo", async () => {
  const pagina = await abrir({});
  const colunas = await pagina.locator("calculadora-reforma-tributaria .conta").evaluate((conta) => {
    return getComputedStyle(conta).display;
  });
  assert.equal(colunas, "grid");
  await pagina.close();
});

test("sem a prop modo, o modo completo escolhido sobrevive aos novos desenhos do pai", async () => {
  const pagina = await abrir({ codigo: "10063021" });
  await pagina.getByRole("button", { name: "Modo completo (para contador)" }).click();
  await pagina.locator("input#valor").pressSequentially("100");
  await redesenhar(pagina);
  assert.equal(await atributo(pagina, "modo"), "completo");
  await pagina.close();
});

test("com a prop modo fixa, a volta ao modo simples não é desfeita", async () => {
  const pagina = await abrir({ modo: "completo" });
  await pagina.getByRole("button", { name: "Voltar ao modo simples" }).click();
  await redesenhar(pagina);
  assert.equal(await atributo(pagina, "modo"), "simples");
  await pagina.close();
});

test("a prop que muda é aplicada e a que deixa de existir é removida", async () => {
  const pagina = await abrir({});
  await mudar(pagina, { modo: "completo", valor: "100.00", data: "2028-05-10", exemplos: true }, "modo", "completo");
  assert.equal(await atributo(pagina, "valor"), "100.00");
  assert.equal(await atributo(pagina, "data"), "2028-05-10");
  assert.equal(await atributo(pagina, "exemplos"), "");
  await mudar(pagina, { modo: undefined }, "modo", null);
  await mudar(pagina, { valor: null }, "valor", null);
  await mudar(pagina, { data: null }, "data", null);
  await mudar(pagina, { exemplos: false }, "exemplos", null);
  await pagina.close();
});
