import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const pacote = fileURLToPath(new URL("..", import.meta.url));
const manifesto = JSON.parse(readFileSync(join(pacote, "package.json"), "utf8"));
const leiame = readFileSync(join(pacote, "README.md"), "utf8").replaceAll("\r\n", "\n");
const exemplos = [...leiame.matchAll(/```ts\n([\s\S]*?)```\n(?:\n```json\n([\s\S]*?)```)?/g)].map(
  ([, codigo, saida]) => ({ codigo, saida }),
);
const pasta = mkdtempSync(join(tmpdir(), "leiame-"));
copyFileSync(join(pacote, "../../dados/nucleo.json"), join(pasta, "nucleo.json"));
after(() => rmSync(pasta, { recursive: true, force: true }));

function apontar(codigo, endereco) {
  return codigo.replace(/"@bertoluchi\/reforma-tributaria(\/[a-z]+)?"/g, (_, sub) => {
    const alvo = manifesto.exports["." + (sub ?? "")];
    assert.ok(alvo, `ponto de entrada ausente no package.json: ${sub}`);
    return JSON.stringify(endereco(join(pacote, alvo.default)));
  });
}

test("o README tem exemplos, todos com a saída mostrada", () => {
  assert.equal(exemplos.length, leiame.split("```ts\n").length - 1);
  assert.ok(exemplos.length >= 8);
  assert.ok(exemplos.every((e) => e.saida !== undefined));
});

exemplos.forEach(({ codigo, saida }, i) => {
  test(`exemplo ${i + 1} do README imprime o que está escrito`, () => {
    const arquivo = join(pasta, `exemplo${i + 1}.mjs`);
    writeFileSync(
      arquivo,
      apontar(codigo, (alvo) => pathToFileURL(alvo).href),
    );
    const impresso = execFileSync(process.execPath, [arquivo], { encoding: "utf8" });
    assert.deepEqual(JSON.parse(impresso), JSON.parse(saida));
  });
});

test("os exemplos do README passam na conferência de tipos", () => {
  exemplos.forEach(({ codigo }, i) => {
    const corpo = apontar(codigo, (alvo) => alvo.replaceAll("\\", "/"));
    writeFileSync(join(pasta, `tipo${i + 1}.mts`), `declare const console: { log(...a: unknown[]): void };\n${corpo}`);
  });
  const compilerOptions = {
    noEmit: true,
    strict: true,
    exactOptionalPropertyTypes: true,
    noUncheckedIndexedAccess: true,
    module: "NodeNext",
    target: "ES2022",
    lib: ["ES2022"],
    types: [],
  };
  writeFileSync(join(pasta, "tsconfig.json"), JSON.stringify({ compilerOptions, include: ["*.mts"] }));
  const tsc = join(dirname(createRequire(import.meta.url).resolve("typescript/package.json")), "bin", "tsc");
  try {
    execFileSync(process.execPath, [tsc, "-p", pasta], { encoding: "utf8" });
  } catch (e) {
    assert.fail(e.stdout || e.message);
  }
});
