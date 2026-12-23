import { lerJson } from "../arquivos.mjs";
import { registros } from "../tabelas.mjs";
import { consultas } from "./consultas.mjs";
import { datasDeVirada } from "./datas.mjs";
import { montadores } from "./montagem.mjs";
import { criarSorteio } from "./sorteio.mjs";

export const raizDaBaseDeCalculo = "/api/calculadora/base-calculo/";

export const rota = {
  geral: "/api/calculadora/regime-geral",
  observabilidade: "/api/calculadora/observabilidade/regime-geral",
  pedagio: "/api/calculadora/pedagio",
  simples: "/api/calculadora/observabilidade/simples-nacional",
  simplesNaoAssistido: "/api/calculadora/observabilidade/simples-nacional/nao-assistido",
  baseUnificada: `${raizDaBaseDeCalculo}base-calculo-unificada`,
  baseNfse: `${raizDaBaseDeCalculo}base-calculo-unificada-nfse`,
  baseCbsIbs: `${raizDaBaseDeCalculo}cbs-ibs-mercadorias`,
  baseSeletivo: `${raizDaBaseDeCalculo}is-mercadorias`,
};

export function lerTabelas() {
  const deArquivo = (arquivo) =>
    Object.fromEntries(
      Object.entries(lerJson(`dados/${arquivo}`).tabelas).map(([nome, tabela]) => [nome, registros(tabela)]),
    );
  return { geral: deArquivo("nucleo.json"), simples: deArquivo("simples.json") };
}

export function criarContexto({ geral }, semente) {
  const consulta = consultas(geral);
  return {
    tabelas: geral,
    datas: datasDeVirada(geral),
    novoSorteio: (bloco) => criarSorteio(semente, bloco),
    ...consulta,
    ...montadores(consulta),
  };
}
