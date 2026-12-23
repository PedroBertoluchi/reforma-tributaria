import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { aliquotaDoSeletivo, Calculadora, cobranca } from "../dist/index.js";

const complementos = JSON.parse(readFileSync(new URL("../../../dados/complementos.json", import.meta.url), "utf8"));
const linha = (ncm) => complementos.seletivo.find((l) => l.ncm === ncm);
const DATA = "2027-12-15";

test("cobranca devolve o bloco do dado", () => {
  assert.deepEqual(cobranca(), complementos.cobranca);
});

test("cerveja traz a alíquota da lei, as variantes e a fonte", () => {
  const r = aliquotaDoSeletivo("2203.00.00", DATA);
  assert.equal(r.adValorem, "4.2");
  assert.equal(r.adRem, null);
  assert.equal(r.variantes.length, linha("2203").variantes.length);
  assert.deepEqual(r.fonte, linha("2203").fonte);
});

test("o prefixo mais específico vale primeiro", () => {
  assert.equal(aliquotaDoSeletivo("22084000", DATA).adValorem, linha("22084000").adValorem);
  assert.equal(aliquotaDoSeletivo("22083020", DATA).adValorem, linha("2208").adValorem);
  assert.equal(aliquotaDoSeletivo("24022000", DATA).adRem, "3.50");
  assert.equal(aliquotaDoSeletivo("24022000", DATA).unidade, "VN");
});

test("exceções ficam fora da linha", () => {
  assert.equal(aliquotaDoSeletivo("22060090", DATA).fonte.trecho, linha("22060090").fonte.trecho);
  assert.equal(aliquotaDoSeletivo("88026000", DATA), null);
  assert.equal(aliquotaDoSeletivo("89031200", DATA), null);
});

test("veículo não tem percentual fixo e diz o motivo", () => {
  for (const codigo of ["87032100", "87042100"]) {
    const r = aliquotaDoSeletivo(codigo, DATA);
    assert.equal(r.origem, "semPercentualFixo");
    assert.match(r.texto, /Caminhão de carga não paga/);
    assert.ok(r.fonte.url);
    assert.equal(r.adValorem, undefined);
  }
  assert.equal(aliquotaDoSeletivo("87042200", DATA), null);
});

test("fora da vigência não há alíquota", () => {
  assert.equal(aliquotaDoSeletivo("22030000", "2027-02-01"), null);
  assert.equal(aliquotaDoSeletivo("22030000", "2028-01-01"), null);
  assert.equal(aliquotaDoSeletivo("87032100", "2027-02-01"), null);
});

test("código de serviço e entradas ruins", () => {
  assert.equal(aliquotaDoSeletivo("125080000", DATA).adValorem, "0.5");
  for (const codigo of ["", "abc", "1".repeat(100000), "10063021"])
    assert.equal(aliquotaDoSeletivo(codigo, DATA), null);
  assert.throws(() => aliquotaDoSeletivo("2203", "2027-02-30"));
});

test("a classe Calculadora responde o mesmo que as funções", () => {
  const calc = new Calculadora();
  assert.deepEqual(calc.cobranca(), cobranca());
  assert.deepEqual(calc.aliquotaDoSeletivo("2203.00.00", DATA), aliquotaDoSeletivo("2203.00.00", DATA));
});

test("código informado como número responde como o texto", () => {
  assert.deepEqual(aliquotaDoSeletivo(22030000, DATA), aliquotaDoSeletivo("22030000", DATA));
  assert.notEqual(aliquotaDoSeletivo(22030000, DATA), null);
});
