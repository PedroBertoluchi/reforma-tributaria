import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { nucleoEmbutido } from "../dist/dados.js";
import { Calculadora } from "../dist/index.js";

const raiz = new URL("../../../vetores/", import.meta.url);
const casos = ["regime-geral", "base-calculo", "observabilidade"].flatMap((familia) =>
  readdirSync(new URL(familia + "/", raiz)).flatMap((arquivo) =>
    JSON.parse(readFileSync(new URL(`${familia}/${arquivo}`, raiz), "utf8")).map((c) => [
      c.caminho ?? familia,
      typeof c.entrada === "string" ? c.entrada : JSON.stringify(c.entrada),
    ]),
  ),
);

const responder =
  (calc) =>
  ([rota, corpo]) =>
    JSON.stringify(calc.executar(rota, corpo));

test("mesma entrada, mesma saída, em qualquer ordem e instância", () => {
  const calc = new Calculadora();
  const primeira = casos.map(responder(calc));
  assert.deepEqual(casos.map(responder(calc)), primeira);
  assert.deepEqual([...casos].reverse().map(responder(calc)).reverse(), primeira);
  assert.deepEqual(casos.map(responder(new Calculadora())), primeira);
});

test("calcular não altera o núcleo recebido nem a entrada", () => {
  const nucleo = structuredClone(nucleoEmbutido());
  const antes = JSON.stringify(nucleo);
  const calc = new Calculadora(nucleo);
  casos.forEach(responder(calc));
  assert.equal(JSON.stringify(nucleo), antes);
  const entrada = {
    id: "a",
    versao: "1",
    dhFatoGerador: "2026-01-01T00:00:00-03:00",
    municipio: 4314902,
    itens: [{ numero: 1, cst: "000", cClassTrib: "000001", baseCalculo: 100 }],
  };
  const copia = structuredClone(entrada);
  assert.deepEqual(calc.calcular(entrada), calc.calcular(entrada));
  assert.deepEqual(entrada, copia);
});
