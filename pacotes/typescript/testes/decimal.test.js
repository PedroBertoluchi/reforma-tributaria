import assert from "node:assert/strict";
import { test } from "node:test";
import { Decimal } from "../dist/nucleo/decimal.js";

const d = (texto) => Decimal.de(texto);
const escrito = (v) => v.textoPlano();

test("empates vão para o par, também nos negativos", () => {
  const casos = [
    ["0.125", "0.12"],
    ["0.135", "0.14"],
    ["-0.125", "-0.12"],
    ["-0.135", "-0.14"],
    ["0.005", "0.00"],
    ["0.015", "0.02"],
    ["-0.005", "0.00"],
    ["-0.015", "-0.02"],
    ["0.1250000000000000000000000000000001", "0.13"],
    ["-0.1250000000000000000000000000000001", "-0.13"],
  ];
  for (const [entrada, saida] of casos) assert.equal(escrito(d(entrada).comEscala(2)), saida, entrada);
  assert.equal(escrito(d("2.5").comEscala(0)), "2");
  assert.equal(escrito(d("-2.5").comEscala(0)), "-2");
  assert.equal(escrito(d("-3.5").comEscala(0)), "-4");
});

test("modo baixo trunca em direção a zero", () => {
  assert.equal(escrito(d("1.999").comEscala(2, "baixo")), "1.99");
  assert.equal(escrito(d("-1.999").comEscala(2, "baixo")), "-1.99");
});

test("divisão com 34 dígitos significativos", () => {
  assert.equal(escrito(d("1").dividir(d("3"))), "0." + "3".repeat(34));
  assert.equal(escrito(d("2").dividir(d("3"))), "0." + "6".repeat(33) + "7");
  assert.equal(escrito(d("-2").dividir(d("3"))), "-0." + "6".repeat(33) + "7");
  assert.equal(escrito(d("2").dividir(d("-3"))), "-0." + "6".repeat(33) + "7");
});

test("empate no 35º dígito vai para o par", () => {
  const par = "1" + "0".repeat(33);
  assert.equal(escrito(d("1" + "0".repeat(33) + "5").dividir(d("10"))), par);
  assert.equal(escrito(d("1" + "0".repeat(32) + "15").dividir(d("10"))), "1" + "0".repeat(32) + "2");
  assert.equal(escrito(d("-1" + "0".repeat(32) + "15").dividir(d("10"))), "-1" + "0".repeat(32) + "2");
});

test("soma, subtração e multiplicação são exatas", () => {
  const a = "123456789012345678901234567890";
  assert.equal(escrito(d(a).vezes(d(a))), (BigInt(a) * BigInt(a)).toString());
  assert.equal(escrito(d(a).mais(d("0.000000000000000000000000000001"))), a + ".000000000000000000000000000001");
  assert.equal(escrito(d("0.1").mais(d("0.2"))), "0.3");
  assert.equal(escrito(d("1").menos(d("1.00"))), "0.00");
});

test("divisão por zero e textos inválidos são recusados", () => {
  assert.throws(() => d("1").dividir(d("0")), RangeError);
  assert.throws(() => d("0").dividir(d("0")), RangeError);
  for (const texto of [
    "",
    ".",
    "NaN",
    "Infinity",
    "0x10",
    "1_000",
    "1,5",
    " 1",
    "1e",
    "1e1000000000",
    "1e201",
    "1e-201",
    "1".repeat(201),
  ])
    assert.throws(() => d(texto), RangeError, texto.slice(0, 20));
  for (const texto of ["1e200", "1e-200", "1".repeat(200)]) assert.doesNotThrow(() => d(texto), texto.slice(0, 20));
});
