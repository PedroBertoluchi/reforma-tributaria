import { test } from "node:test";
import assert from "node:assert/strict";
import { ANEXOS, FORA_DOS_ANEXOS } from "./anexos-da-lei.js";
import { aplicarEstado, avaliar, estadoDaVenda, Motor, novaVenda, POPULARES, usarSugestao } from "./dist/sem-dom.js";
import { populares } from "./dist/sugestoes.js";

const HOJE = "2026-12-23";
const COMUM = "000001";
const motor = new Motor();

function avaliada(preencher) {
  const venda = novaVenda();
  aplicarEstado(venda, { valor: "100.00" }, HOJE, () => false);
  preencher(venda);
  return { venda, avaliacao: avaliar(venda, motor, HOJE) };
}

const pelaBusca = (nome) => {
  const [primeira] = populares(POPULARES, nome);
  assert.ok(primeira, `${nome}: não achado`);
  return avaliada((venda) => usarSugestao(venda, primeira));
};
const peloCodigo = (codigo, produto = "") =>
  avaliada((venda) => aplicarEstado(venda, { codigo, produto }, HOJE, () => false)).avaliacao;

function respostas({ resolvido, tratamento }, opcoes) {
  if (resolvido.tratamento) return [resolvido.tratamento];
  return (tratamento?.faixa.opcoes ?? []).map(({ cClassTrib, posicao }) => cClassTrib ?? opcoes[posicao].cClassTrib);
}

test("todo item dos anexos da lei sai com o tratamento dele na primeira sugestão", () => {
  for (const { anexo, cClassTrib, itens } of ANEXOS) {
    for (const [item, nomes] of Object.entries(itens)) {
      for (const nome of nomes) {
        const { tipo, resolvido } = pelaBusca(nome).avaliacao;
        assert.deepEqual([tipo, resolvido.tratamento], ["calculada", cClassTrib], `Anexo ${anexo}, ${item}: ${nome}`);
      }
    }
  }
});

test("item da lei que depende do preparo pergunta e oferece o tratamento dele", () => {
  for (const { anexo, cClassTrib, respostas: condicionais = {} } of ANEXOS) {
    for (const [item, nomes] of Object.entries(condicionais)) {
      for (const nome of nomes) {
        const { venda, avaliacao } = pelaBusca(nome);
        const onde = `Anexo ${anexo}, ${item}: ${nome}`;
        assert.equal(avaliacao.tipo, "perguntando", onde);
        const oferecidas = respostas(avaliacao, venda.item.opcoes);
        assert.ok(oferecidas.includes(cClassTrib) && oferecidas.includes(COMUM), onde);
      }
    }
  }
});

test("nome parecido que a lei deixa de fora paga a alíquota cheia", () => {
  for (const nome of FORA_DOS_ANEXOS) {
    const { tipo, resolvido } = pelaBusca(nome).avaliacao;
    assert.deepEqual([tipo, resolvido.tratamento], ["calculada", COMUM], nome);
  }
});

const palavrasDe = (texto) => texto.toLowerCase().replaceAll("-", " ").split(" ");
const doMesmoNome = (mostrado, digitado) => {
  const radicais = palavrasDe(mostrado).map((palavra) => palavra.slice(0, 3));
  return palavrasDe(digitado).every((palavra) => radicais.includes(palavra.slice(0, 3)));
};

test("a sugestão mostra o nome digitado, que segue no campo, na cópia e no link", () => {
  for (const { nome, termos, codigo = "", cClassTrib, opcoes } of POPULARES) {
    for (const digitado of [nome, ...termos]) {
      const [aberta] = populares(POPULARES, digitado);
      assert.deepEqual([aberta.codigo, aberta.cClassTrib, aberta.opcoes], [codigo, cClassTrib, opcoes], digitado);
      const { venda, avaliacao } = pelaBusca(digitado);
      const mostrado = avaliacao.formulario.produto;
      assert.ok(doMesmoNome(mostrado, digitado), `${digitado}: mostra ${mostrado}`);
      if (avaliacao.recibo?.textoParaCopiar) assert.ok(avaliacao.recibo.textoParaCopiar.startsWith(mostrado), digitado);
      const estado = estadoDaVenda(venda, avaliacao.resolvido, HOJE);
      if (estado.codigo) assert.equal(peloCodigo(estado.codigo, estado.produto).formulario.produto, mostrado, digitado);
    }
  }
});

test("código sem nome não ganha o nome de um dos produtos que o dividem", () => {
  for (const codigo of ["07099990", "08109090", "19059010"]) {
    assert.match(peloCodigo(codigo).formulario.produto, /^NCM /, codigo);
  }
});

test("só pelo código, a pergunta oferece o tratamento de todos os produtos que o dividem", () => {
  const porCodigo = new Map();
  for (const { codigo, cClassTrib, opcoes = [] } of POPULARES) {
    for (const venda of [{ codigo, cClassTrib }, ...opcoes].filter((candidata) => candidata.cClassTrib)) {
      porCodigo.set(venda.codigo, [...(porCodigo.get(venda.codigo) ?? []), venda.cClassTrib]);
    }
  }
  for (const [codigo, esperadas] of porCodigo) {
    const venda = novaVenda();
    aplicarEstado(venda, { codigo, valor: "100.00" }, HOJE, () => false);
    const oferecidas = respostas(avaliar(venda, motor, HOJE), venda.item.opcoes);
    for (const esperada of esperadas) assert.ok(oferecidas.includes(esperada), `${codigo}: falta ${esperada}`);
  }
});

test("recarregar o link repete a mesma pergunta, com as mesmas respostas", () => {
  for (const { nome, tipo, codigo = "", opcoes } of POPULARES) {
    if (!opcoes || new Set(opcoes.map((opcao) => opcao.codigo)).size > 1) continue;
    const { venda, avaliacao } = avaliada((nova) => usarSugestao(nova, { nome, caminho: "", tipo, codigo, opcoes }));
    const estado = estadoDaVenda(venda, avaliacao.resolvido, HOJE);
    assert.equal(avaliacao.tipo, "perguntando", nome);
    assert.deepEqual(peloCodigo(estado.codigo, estado.produto).tratamento, avaliacao.tratamento, nome);
  }
});

test("absorvente continua absorvente depois de recarregar e sai sem CBS e IBS", () => {
  const recarregado = peloCodigo("96190000", "Absorvente");
  assert.match(recarregado.tratamento.faixa.opcoes[0].principal, /^Absorvente/);
  const venda = novaVenda();
  aplicarEstado(venda, { codigo: "96190000", valor: "100.00" }, HOJE, () => false);
  const { faixa } = avaliar(venda, motor, HOJE).tratamento;
  assert.deepEqual(
    faixa.opcoes.map(({ cClassTrib }) => cClassTrib),
    ["200013", "200035", COMUM],
  );
  aplicarEstado(venda, { codigo: "96190000", produto: "Absorvente", tratamento: "200013" }, HOJE, () => false);
  assert.equal(avaliar(venda, motor, HOJE).recibo.total, "R$ 0,00");
});
