import assert from "node:assert/strict";
import { test } from "node:test";
import { avaliar } from "../dist/nucleo/avaliador.js";
import { Decimal } from "../dist/nucleo/decimal.js";

const variaveis = new Map([
  ["a", Decimal.de("10")],
  ["b", Decimal.de("4")],
]);
const resultado = (expressao) => avaliar(expressao, variaveis).textoPlano();

test("precedência, parênteses e sinal", () => {
  assert.equal(resultado("a + b * 2"), "18");
  assert.equal(resultado("(a + b) * 2"), "28");
  assert.equal(resultado("-a + b"), "-6");
  assert.equal(resultado("a - b - 1"), "5");
});

test("texto malicioso não é executado", () => {
  const textos = [
    "process.exit(1)",
    "globalThis",
    "this",
    "constructor",
    "__proto__",
    "toString",
    "a.constructor",
    "a; b",
    "a ** b",
    "a[0]",
    "`${a}`",
    "require('fs')",
    "a = 1",
    "1e9",
    "a b",
    "(a",
    "a)",
    "",
    "+",
  ];
  for (const texto of textos)
    assert.throws(
      () => avaliar(texto, variaveis),
      (e) => e instanceof SyntaxError || e instanceof ReferenceError,
      texto,
    );
});

test("aninhamento e tamanho excessivos falham sem estourar a pilha", () => {
  for (const texto of [
    "(".repeat(400) + "a" + ")".repeat(400),
    "-".repeat(900) + "a",
    "(".repeat(1_000_000),
    "a+".repeat(200) + "a",
    "a*".repeat(200) + "a",
    "1".repeat(2_000_000),
  ]) {
    assert.throws(() => avaliar(texto, variaveis), SyntaxError, texto.slice(0, 20));
  }
});

test("aninhamento dentro do limite funciona", () => {
  assert.equal(resultado("(".repeat(60) + "a" + ")".repeat(60)), "10");
});
