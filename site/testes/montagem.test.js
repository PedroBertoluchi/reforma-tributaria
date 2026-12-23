import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { lerExemplos } from "../scripts/exemplos.mjs";

const site = fileURLToPath(new URL("..", import.meta.url));
const raiz = fileURLToPath(new URL("../..", import.meta.url));
const tsc = raiz + "node_modules/typescript/bin/tsc";
const executar = (argumentos, ambiente = {}) => execFileSync(process.execPath, argumentos, { cwd: raiz, encoding: "utf8", env: { ...process.env, ...ambiente } });

async function montar(conformidade) {
  const pasta = await mkdtemp(join(tmpdir(), "reforma-site-"));
  try {
    const arquivo = join(pasta, "conformidade.json");
    if (conformidade) await writeFile(arquivo, JSON.stringify(conformidade));
    executar([site + "scripts/montar.mjs"], { SAIDA: join(pasta, "dist"), CONFORMIDADE: arquivo });
    return await readFile(join(pasta, "dist", "index.html"), "utf8");
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
}

test("a página tem CSP, busca, dados estruturados, versão da base e nada embutido executável", async () => {
  const html = await montar();
  const versao = JSON.parse(await readFile(raiz + "dados/versao.json", "utf8"));
  assert.match(html, /default-src 'self'/);
  assert.match(html, /<title>Simulador da reforma tributária: calculadora CBS e IBS 2027<\/title>/);
  assert.ok(html.includes("Base de dados: " + versao.base));
  assert.doesNotMatch(html, /<style|\sstyle=|\son\w+=|<script(?![^>]*(src=|application\/ld\+json))/);
  const dados = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.deepEqual(dados["@graph"].map((n) => n["@type"]), ["SoftwareApplication", "FAQPage"]);
  assert.equal(dados["@graph"][1].mainEntity.length, 6);
  const { cobranca } = JSON.parse(await readFile(raiz + "dados/complementos.json", "utf8"));
  const quando = dados["@graph"][1].mainEntity[0].acceptedAnswer.text;
  assert.ok(quando.startsWith(`Em ${cobranca.inicio.split("-").reverse().join("/")}.`), quando);
  assert.equal(/ainda depende de confirmação/.test(quando), cobranca.situacao !== "confirmada", quando);
  assert.doesNotMatch(html, /id="conferido"/);
});

test("a frase de conformidade sai do JSON real", async () => {
  const dados = JSON.parse(await readFile(site + "dados/conformidade.json", "utf8"));
  const numero = dados.casosDaConferenciaGrande.toLocaleString("pt-BR");
  const data = dados.data.split("-").reverse().join("/");
  assert.ok((await montar(dados)).includes(`${numero} casos comparados com o motor oficial em ${data}: nenhum valor diferente.`));
});

test("a frase de conformidade some quando o JSON não permite afirmar", async () => {
  const bom = { casosDaConferenciaGrande: 10, iguais: 8, diferencasSoDeTexto: 2, data: "2026-12-23" };
  assert.match(await montar(bom), /10 casos comparados com o motor oficial em 23\/12\/2026: nenhum valor diferente\./);
  for (const ruim of [{ iguais: 7 }, { diferencasSoDeTexto: undefined }, { data: undefined }, { casosDaConferenciaGrande: 0, iguais: 0, diferencasSoDeTexto: 0 }]) {
    assert.doesNotMatch(await montar({ ...bom, ...ruim }), /id="conferido"|nenhum valor diferente/);
  }
});

test("o exemplo TypeScript do README executa", async () => {
  const instalacao = JSON.parse(await readFile(site + "dados/instalacao.json", "utf8"));
  const exemplo = (await lerExemplos(raiz, instalacao)).find((e) => e.id === "typescript").usar;
  const { outputFiles } = await build({ stdin: { contents: exemplo + "\nconsole.log(typeof roc);", resolveDir: raiz, loader: "ts" }, bundle: true, write: false, format: "esm", platform: "node" });
  const pasta = await mkdtemp(join(tmpdir(), "reforma-exemplo-"));
  try {
    await writeFile(join(pasta, "exemplo.mjs"), outputFiles[0].text);
    assert.equal(executar([join(pasta, "exemplo.mjs")]).trim().split("\n").at(-1), "object");
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
});

test("o exemplo React compila e o site passa na conferência de tipos", () => {
  executar([tsc, "-p", raiz + "exemplos/react/tsconfig.json"]);
  executar([raiz + "exemplos/react/montar.mjs"]);
  executar([tsc, "-p", site + "tsconfig.json"]);
});
