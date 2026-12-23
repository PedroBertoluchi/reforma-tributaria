import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const dist = new URL("../dist/", import.meta.url);
const manifestoDoCompilador = createRequire(import.meta.url).resolve("typescript/package.json");

const consumidor = (indice) => `import type { DetalheCalculo } from "${indice}";

const tag = document.createElement("calculadora-reforma-tributaria");
const ouvinte = (evento: CustomEvent<DetalheCalculo>): object | null => evento.detail.entrada;
tag.addEventListener("keydown", (e) => e.key);
tag.addEventListener("calculo", ouvinte);
tag.removeEventListener("calculo", ouvinte);
document.addEventListener("calculo", ({ detail }) => detail.resumo.total);
`;

async function conferirTipos(codigo, pasta) {
  const opcoes = { strict: true, noEmit: true, target: "es2022", module: "es2022", moduleResolution: "bundler" };
  const projeto = { compilerOptions: { ...opcoes, lib: ["es2022", "dom"], types: [] }, files: ["consumidor.ts"] };
  await writeFile(join(pasta, "consumidor.ts"), codigo);
  await writeFile(join(pasta, "tsconfig.json"), JSON.stringify(projeto));
  const { bin } = JSON.parse(await readFile(manifestoDoCompilador, "utf8"));
  const compilador = join(dirname(manifestoDoCompilador), bin.tsc);
  return spawnSync(process.execPath, [compilador, "-p", pasta], { encoding: "utf8" });
}

test("as declarações publicadas resolvem sem nada de fora do pacote", async () => {
  const declaracoes = (await readdir(dist, { recursive: true })).filter((nome) => nome.endsWith(".d.ts"));
  assert.ok(declaracoes.includes("index.d.ts"));
  for (const nome of declaracoes) {
    const arquivo = new URL(nome.replaceAll("\\", "/"), dist);
    const texto = await readFile(arquivo, "utf8");
    for (const [, importado] of texto.matchAll(/(?:from |import\()["']([^"']+)["']/g)) {
      assert.match(importado, /^\.{1,2}\//, nome);
      await readFile(new URL(importado.replace(/\.js$/, ".d.ts"), arquivo));
    }
  }
  assert.match(await readFile(new URL("index.d.ts", dist), "utf8"), /HTMLElementTagNameMap/);
});

test("quem consome o pacote ouve `calculo` sem perder os eventos do HTMLElement", async () => {
  const pasta = await mkdtemp(fileURLToPath(new URL("../testes/dist/consumidor-", import.meta.url)));
  try {
    const indice = relative(pasta, fileURLToPath(new URL("index.js", dist))).replaceAll("\\", "/");
    const { status, stdout } = await conferirTipos(consumidor(indice), pasta);
    assert.equal(status, 0, stdout);
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
});
