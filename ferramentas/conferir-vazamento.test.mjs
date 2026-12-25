import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const roteiro = fileURLToPath(new URL("conferir-vazamento.mjs", import.meta.url));
const repositorio = mkdtempSync(join(tmpdir(), "rtc-vazamento-"));
execFileSync("git", ["init", "--quiet"], { cwd: repositorio });
after(() => rmSync(repositorio, { recursive: true, force: true }));

const conferir = (TERMOS_PRIVADOS, EXIGIR_TERMOS) =>
  spawnSync(process.execPath, [roteiro], {
    cwd: repositorio,
    encoding: "utf8",
    env: { ...process.env, TERMOS_PRIVADOS, EXIGIR_TERMOS },
  });

const LISTA_VAZIA = /lista de termos vazia: só as regras gerais foram conferidas/;

test("sem lista de termos, o resultado diz o que ficou sem conferir", () => {
  const { status, stdout } = conferir("", "");
  assert.equal(status, 0);
  assert.match(stdout, LISTA_VAZIA);
});

test("sem lista de termos, falha quando ela é exigida", () => {
  assert.equal(conferir("", "sim").status, 1);
});

test("com lista de termos, o resultado é o completo", () => {
  const { status, stdout } = conferir("termo-que-nao-existe", "sim");
  assert.equal(status, 0);
  assert.doesNotMatch(stdout, LISTA_VAZIA);
});
