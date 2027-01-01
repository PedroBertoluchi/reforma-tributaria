import assert from "node:assert/strict";
import { test } from "node:test";
import { linhasAlteradas } from "./linhas-alteradas.mjs";

const oficiais = (ncms) => ncms.map((ncm, id) => ({ id: id + 1, ncm, inicio: "2099-01-01" }));

test("exceções se ligam à linha oficial do NCM em qualquer data de início", () => {
  const ncms = ["8903", "89032100", "87032100", "88026000", "88021100", "89031100"];
  const tabelas = {
    aliquotasAdValoremProduto: oficiais(ncms),
    aliquotasAdRemProduto: oficiais(["24021000", "24022000"]),
  };

  const { excecoesAdValoremProduto } = linhasAlteradas({ tabelas });

  const ligadas = excecoesAdValoremProduto.map(({ vinculo }) => vinculo).filter((vinculo) => vinculo <= ncms.length);
  assert.deepEqual(ligadas, [2, 3, 4, 5, 6, 1]);
});
