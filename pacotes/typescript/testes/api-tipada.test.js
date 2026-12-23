import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogoSimples } from "../dist/simples/catalogo.js";
import { Calculadora, ErroDeItens } from "../dist/simples/index.js";

const calc = new Calculadora();
const item = { numero: 1, cst: "000", cClassTrib: "000001", baseCalculo: "100.00", quantidade: 1, unidade: "UN" };
const operacao = {
  id: "caso",
  versao: "1.0.0",
  dhFatoGerador: "2026-10-10T10:00:00-03:00",
  municipio: 3550308,
  uf: "SP",
  itens: [item],
};
const pedagio = {
  dataHoraEmissao: "2026-06-03T03:00:00-03:00",
  ufMunicipioOrigem: "AC",
  codigoMunicipioOrigem: 1200013,
  cst: "000",
  cClassTrib: "000002",
  baseCalculo: 200,
  trechos: [{ numero: 1, uf: "AC", municipio: 1200013, extensao: 10 }],
};
const unificada = { anoFatoGerador: 2026, tipoDocumento: 55, natureza: "BEM", vProd: "1000.00" };
const simples = { id: "venda", versao: "1.0.0", data: "2027-03-15", tpDoc: "55", CRT: "1", itens: [] };

const falha = (codigo, status) => ({ name: "ErroDeCalculo", codigo, status });

test("calcular lança o codigo da exceção", () => {
  assert.throws(() => calc.calcular({ ...operacao, uf: "XX" }), falha("UfNaoEncontrada", 404));
  assert.throws(() => calc.calcular({ ...operacao, id: undefined }), falha("CamposInvalidos", 400));
  assert.throws(
    () => calc.calcular({ ...operacao, itens: [{ ...item, cClassTrib: "999999" }] }),
    falha("ClassificacaoTributariaNaoEncontrada", 404),
  );
  assert.throws(() => calc.calcular({ ...operacao, dhFatoGerador: "ontem" }), {
    ...falha("CampoInvalido", 400),
    message: /^JSON parse error: Campo 'dhFatoGerador'/,
  });
  assert.throws(() => calc.calcular({ ...operacao, itens: [null] }), falha("ErroInterno", 500));
});

test("observar, base de cálculo, pedágio e Simples lançam o codigo da exceção", () => {
  assert.throws(() => calc.observar({ ...operacao, dhFatoGerador: "ontem" }), falha("CampoInvalido", 400));
  assert.throws(
    () => calc.calcularBase("base-calculo-unificada", { ...unificada, natureza: undefined }),
    falha("CamposInvalidos", 400),
  );
  assert.throws(
    () => calc.calcularPedagio({ ...pedagio, codigoMunicipioOrigem: 1234567 }),
    falha("MunicipioNaoEncontrado", 404),
  );
  assert.throws(() => calc.calcularSimplesNacional({ ...simples, itens: "x" }), falha("CampoInvalido", 400));
});

test("os erros em lista saem como ErroDeItens, com o nome da classe", () => {
  const lista = { name: "ErroDeItens", codigo: "ErrosCalculo", status: 422 };
  assert.throws(() => calc.observar({ ...operacao, id: undefined }), lista);
  assert.throws(() => calc.calcularSimplesNacional(simples), lista);
  assert.throws(() => calc.calcularSimplesNacional(simples), ErroDeItens);
});

test("número não finito é campo inválido, nunca campo ausente", () => {
  const invalido = (campo) => ({ ...falha("CampoInvalido", 400), message: new RegExp(`\\b${campo}\\b`) });
  assert.throws(
    () => calc.calcularBase("base-calculo-unificada", { ...unificada, vDesc: Number("50,00") }),
    invalido("vDesc"),
  );
  assert.throws(() => calc.calcular({ ...operacao, itens: [{ ...item, quantidade: NaN }] }), invalido("quantidade"));
  assert.throws(
    () => calc.calcularPedagio({ ...pedagio, trechos: [{ ...pedagio.trechos[0], extensao: Infinity }] }),
    invalido("extensao"),
  );
});

test("código do Simples sem cadastro é erro, nunca texto vazio", () => {
  assert.throws(() => catalogoSimples().erro("VSN-998", "#/itens", "x"), falha("ErroInterno", 500));
  assert.throws(() => catalogoSimples().motivo("MOTIVO_SEM_CADASTRO"), falha("ErroInterno", 500));
});

test("erro interno sai com mensagem e com a exceção original como causa", () => {
  const entrada = { anoFatoGerador: 2027, valorBem: "10", frete: null };
  assert.throws(
    () => calc.calcularBase("cbs-ibs-mercadorias", entrada),
    (erro) => erro.codigo === "ErroInterno" && erro.message === "Erro inesperado" && erro.cause instanceof TypeError,
  );
});

test("modalidade ou apuração desconhecida é campo inválido", () => {
  assert.throws(() => calc.calcularBase("x", {}), falha("CampoInvalido", 400));
  assert.throws(() => calc.calcularSimplesNacional(simples, "nao-assistido"), falha("CampoInvalido", 400));
});
