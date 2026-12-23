import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Calculadora } from "../dist/simples/index.js";
import { comparavel, entradasCruas } from "./apoio.js";

test("regressao/casos.json", () => {
  const texto = readFileSync(new URL("../../../vetores/regressao/casos.json", import.meta.url), "utf8");
  const casos = JSON.parse(texto);
  const cruas = entradasCruas(texto);
  assert.equal(cruas.length, casos.length);
  const calc = new Calculadora();
  casos.forEach((caso, i) => {
    const r = calc.executar(caso.rota, typeof caso.entrada === "string" ? caso.entrada : cruas[i]);
    assert.equal(r.status, caso.status, caso.nome);
    assert.equal(comparavel(r.corpo), comparavel(caso.saida), caso.nome);
  });
});
