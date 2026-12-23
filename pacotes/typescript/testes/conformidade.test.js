import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { Calculadora } from "../dist/simples/index.js";
import { comparavel, entradasCruas } from "./apoio.js";

const raiz = new URL("../../../vetores/", import.meta.url);
const calc = new Calculadora();

for (const familia of readdirSync(raiz).filter((f) => f !== "base-alterada" && f !== "regressao")) {
  for (const arquivo of readdirSync(new URL(familia + "/", raiz))) {
    const texto = readFileSync(new URL(`${familia}/${arquivo}`, raiz), "utf8");
    const casos = JSON.parse(texto);
    const cruas = entradasCruas(texto);
    test(`${familia}/${arquivo}`, (t) => {
      assert.equal(cruas.length, casos.length);
      const erradas = [];
      let tempo = 0;
      casos.forEach((caso, i) => {
        const corpo = typeof caso.entrada === "string" && /^\s*\{/.test(caso.entrada) ? caso.entrada : cruas[i];
        const antes = process.hrtime.bigint();
        const r = calc.executar(caso.caminho ?? familia, corpo);
        tempo += Number(process.hrtime.bigint() - antes) / 1e6;
        if (r.status !== caso.status || comparavel(r.corpo) !== comparavel(caso.saida))
          erradas.push({ nome: caso.nome, caso, r });
      });
      t.diagnostic(
        `${familia}/${arquivo}: ${casos.length - erradas.length}/${casos.length} iguais, ${(tempo / casos.length).toFixed(3)} ms por cálculo`,
      );
      for (const { nome, caso, r } of erradas.slice(0, 10)) {
        const a = JSON.stringify(caso.saida);
        const b = JSON.stringify(r.corpo);
        let k = 0;
        while (a[k] === b[k]) k++;
        t.diagnostic(
          `${nome} | ${caso.status}/${r.status} | oficial ${a.slice(Math.max(0, k - 60), k + 90)} | motor ${b.slice(Math.max(0, k - 60), k + 90)}`,
        );
      }
      assert.equal(erradas.length, 0, `${erradas.length} divergências`);
    });
  }
}
