import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { nucleoEmbutido } from "../dist/dados.js";
import { Calculadora } from "../dist/simples/index.js";
import { comparavel, entradasCruas } from "./apoio.js";

const ler = (nome) => readFileSync(new URL(`../../../vetores/base-alterada/${nome}`, import.meta.url), "utf8");

function nucleoAlterado() {
  const nucleo = structuredClone(nucleoEmbutido());
  for (const [tabela, { colunas, linhas }] of Object.entries(JSON.parse(ler("linhas.json")))) {
    const destino = nucleo.tabelas[tabela];
    assert.deepEqual(
      colunas.filter((c) => !destino.colunas.includes(c)),
      [],
      tabela,
    );
    destino.linhas.push(...linhas.map((linha) => destino.colunas.map((c) => linha[colunas.indexOf(c)] ?? null)));
  }
  return nucleo;
}

test("base-alterada/casos.json", (t) => {
  const calc = new Calculadora(nucleoAlterado());
  const texto = ler("casos.json");
  const casos = JSON.parse(texto);
  const cruas = entradasCruas(texto);
  assert.equal(cruas.length, casos.length);
  const erradas = [];
  casos.forEach((caso, i) => {
    const r = calc.executar(caso.rota, cruas[i]);
    if (r.status !== caso.status || comparavel(r.corpo) !== comparavel(caso.saida)) erradas.push({ caso, r });
  });
  t.diagnostic(`base-alterada/casos.json: ${casos.length - erradas.length}/${casos.length} iguais`);
  for (const { caso, r } of erradas.slice(0, 10)) {
    const a = JSON.stringify(caso.saida);
    const b = JSON.stringify(r.corpo);
    let k = 0;
    while (a[k] === b[k]) k++;
    t.diagnostic(
      `${caso.nome} | ${caso.status}/${r.status} | oficial ${a.slice(Math.max(0, k - 60), k + 90)} | motor ${b.slice(Math.max(0, k - 60), k + 90)}`,
    );
  }
  assert.equal(erradas.length, 0, `${erradas.length} divergências`);
});
