import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("../../..", import.meta.url));
const ler = (caminho) => JSON.parse(readFileSync(join(raiz, caminho), "utf8"));
const pasta = mkdtempSync(join(tmpdir(), "conferidor-"));
after(() => rmSync(pasta, { recursive: true, force: true }));

function conferir(mudar) {
  const complementos = ler("dados/complementos.json");
  const nucleo = ler("dados/nucleo.json");
  mudar({ complementos, nucleo });
  const arquivos = [
    ["complementos.json", complementos],
    ["nucleo.json", nucleo],
  ].map(([nome, dado]) => {
    writeFileSync(join(pasta, nome), JSON.stringify(dado));
    return join(pasta, nome);
  });
  return spawnSync(process.execPath, [join(raiz, "ferramentas/conferir-complementos.mjs"), ...arquivos], {
    encoding: "utf8",
  });
}

const acrescentar = (tabela, linha) => tabela.linhas.push(tabela.colunas.map((coluna) => linha[coluna]));
const vigencia = { inicio: "2027-01-01", fim: "2033-12-31" };
const complementos = ler("dados/complementos.json");

const tributoDe = ({ tabelas }, sigla) => {
  const t = tabelas.tributos;
  return t.linhas.find((l) => l[t.colunas.indexOf("sigla")] === sigla)[t.colunas.indexOf("id")];
};

const cbsOficial =
  (valor) =>
  ({ nucleo }) =>
    acrescentar(nucleo.tabelas.aliquotasReferencia, { id: 900, tributo: tributoDe(nucleo, "CBS"), valor, ...vigencia });

const seletivoOficial =
  (valor) =>
  ({ nucleo }) => {
    acrescentar(nucleo.tabelas.aliquotasAdValorem, {
      id: 900,
      classificacao: null,
      tributo: tributoDe(nucleo, "IS"),
      valor,
      ...vigencia,
    });
    acrescentar(nucleo.tabelas.aliquotasAdValoremProduto, { id: 9000, ncm: "22030000", aliquota: 900, ...vigencia });
  };

const cbs = complementos.aliquotas.find((a) => a.tributo === "CBS");
const cerveja = complementos.seletivo.find((l) => l.ncm === "2203");

for (const [nome, oficial, nosso, igual, diferente] of [
  ["CBS", cbsOficial, cbs, cbs.valor, "99"],
  ["Imposto Seletivo", seletivoOficial, cerveja, cerveja.adValorem, "99"],
]) {
  test(`${nome} oficial igual ao complemento vira aviso`, () => {
    const r = conferir(oficial(igual));
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, new RegExp(`aviso: ${nome}.*igual ao complemento`));
  });

  test(`${nome} oficial diferente do complemento para a entrega`, () => {
    const r = conferir(oficial(diferente));
    assert.equal(r.status, 1);
    const erro = r.stderr.split("\n").find((l) => l.startsWith(nome));
    for (const parte of [
      `de ${nosso.inicio} a ${nosso.fim}`,
      `oficial ${diferente}`,
      `nosso ${igual}`,
      "alguém precisa decidir",
    ])
      assert.ok(erro.includes(parte), erro);
  });
}

const comInicio =
  (inicio) =>
  ({ complementos: c }) => {
    c.cobranca.inicio = inicio;
    for (const lista of [c.aliquotas, c.seletivo, c.seletivoSemPercentualFixo]) {
      for (const item of lista) item.inicio = item.inicioNaLei > inicio ? item.inicioNaLei : inicio;
    }
  };

test("o início de cada item é o maior entre inicioNaLei e o início da cobrança", () => {
  for (const inicio of ["2027-01-01", "2027-03-01", "2027-04-01"])
    assert.equal(conferir(comInicio(inicio)).status, 0, inicio);
  const r = conferir(({ complementos: c }) => {
    comInicio("2027-01-01")({ complementos: c });
    c.seletivo[0].inicio = "2027-01-01";
  });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /o maior entre inicioNaLei e o início da cobrança/);
});
