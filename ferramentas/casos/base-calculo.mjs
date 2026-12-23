import { casoDaPasta, repetir } from "./caso.mjs";
import { rota } from "./contexto.mjs";
import { decimal, numeroCru } from "./numeros.mjs";

export const COMPONENTES_DA_BASE = [
  "vFrete",
  "vSeg",
  "vOutro",
  "vII",
  "vIS",
  "vDesc",
  "vPIS",
  "vCOFINS",
  "vICMS",
  "vICMSUFDest",
  "vFCP",
  "vFCPUFDest",
  "vICMSMono",
  "vISSQN",
];

const VALORES_DE_MERCADORIA = [
  "ajusteAcrescimos",
  "juros",
  "multas",
  "encargos",
  "outrosTributos",
  "demaisImportancias",
  "cosip",
  "ipi",
  "descontoIncondicional",
];

const TRIBUTOS_EM_EXTINCAO = ["icms", "iss", "pis", "pisImportacao", "cofins", "cofinsImportacao"];

const caso = casoDaPasta("base-calculo");

function sortearValores(sorteio, nomes, { chance, maximo = 100000 }) {
  return Object.fromEntries(
    nomes
      .filter(() => sorteio.talvez(chance))
      .map((nome) => [nome, numeroCru(decimal(sorteio.inteiro(0, maximo), sorteio.um([2, 2, 2, 3])))]),
  );
}

const sortearValor = (sorteio, maximo) => numeroCru(decimal(sorteio.inteiro(0, maximo), 2));

function casosDaUnificada(sorteio) {
  return repetir(120, (i) =>
    caso(`unificada ${i}`, rota.baseUnificada, {
      anoFatoGerador: sorteio.um([2025, 2026, 2027, 2029, 2032, 2033, 2034]),
      tipoDocumento: sorteio.um([55, 65, 55, 65, 55, 57]),
      natureza: sorteio.um(["bem", "servico", "BEM", "serviço", "outra", undefined]),
      vProd: sortearValor(sorteio, 1000000),
      ...sortearValores(sorteio, COMPONENTES_DA_BASE, { chance: 0.4 }),
    }),
  );
}

function casoDeCbsIbs(sorteio, i) {
  const ano = sorteio.um([2025, 2026, 2027, 2032, 2033]);
  const semTributosAntigos = ano >= 2027 && sorteio.talvez(0.7);
  const antigos = semTributosAntigos ? [] : TRIBUTOS_EM_EXTINCAO;
  return caso(`cbs ibs ${i}`, rota.baseCbsIbs, {
    anoFatoGerador: ano,
    valorBem: numeroCru(decimal(sorteio.inteiro(100000, 1000000), sorteio.um([2, 4, 8]))),
    ...sortearValores(sorteio, [...VALORES_DE_MERCADORIA, "frete", "impostoSeletivo"], { chance: 0.3, maximo: 10000 }),
    ...sortearValores(sorteio, antigos, { chance: 0.4, maximo: 10000 }),
  });
}

function casoDeImpostoSeletivo(sorteio, i) {
  const comuns = [...VALORES_DE_MERCADORIA, "freteCobrado", "bonificacao", "devolucaoVendas"];
  return caso(`imposto seletivo ${i}`, rota.baseSeletivo, {
    anoFatoGerador: sorteio.um([2026, 2027, 2030, 2033]),
    valorBem: sortearValor(sorteio, 1000000),
    ...sortearValores(sorteio, comuns, { chance: 0.25, maximo: 20000 }),
    ...sortearValores(sorteio, ["icms", "iss"], { chance: 0.15, maximo: 10000 }),
  });
}

function casosDeMercadorias(sorteio) {
  return repetir(60, (i) => [casoDeCbsIbs(sorteio, i), casoDeImpostoSeletivo(sorteio, i)]).flat();
}

function sortearDocumentosDeAjuste(sorteio) {
  return repetir(sorteio.inteiro(1, 3), () => ({
    tpAjusteBC: sorteio.um(["101", "102", "103", "104", "105", "199", "9", "777"]),
    vAjusteAplic: sortearValor(sorteio, 200000),
    xTpAjusteBC: sorteio.talvez(0.5) ? "ajuste" : undefined,
  }));
}

function sortearLocacao(sorteio) {
  return {
    pCopropriedade: numeroCru(sorteio.um(["100", "50", "33.33", "12.5", "0"])),
    vTotOper: sortearValor(sorteio, 1000000),
    vDescIncondTot: sortearValor(sorteio, 20000),
    somaAjustesLocImoveis: sortearValor(sorteio, 20000),
  };
}

function casoDeNfse(sorteio, i) {
  const situacao = sorteio.um(["comum", "comum", "salaoParceiro", "locacao9903"]);
  const comLocacao = (situacao === "locacao9903") !== sorteio.talvez(0.05);
  return caso(`nfse ${i}`, rota.baseNfse, {
    anoFatoGerador: sorteio.um([2026, 2027, 2032, 2033]),
    opSimpNac: sorteio.um([1, 1, 2, 3, 3, 4, 4, 5]),
    situacao,
    vServ: sortearValor(sorteio, 1000000),
    ...sortearValores(sorteio, ["vDescIncond", "vISSQN", "vPIS", "vCOFINS"], { chance: 0.5, maximo: 30000 }),
    regApIBSCBSSN: sorteio.um([undefined, undefined, 1, 2, 3]),
    documentos: sorteio.talvez(0.4) ? sortearDocumentosDeAjuste(sorteio) : undefined,
    locacao: comLocacao ? sortearLocacao(sorteio) : undefined,
  });
}

function casosVaziosENegativos() {
  const negativa = {
    anoFatoGerador: 2026,
    tipoDocumento: 55,
    natureza: "bem",
    opSimpNac: 1,
    situacao: "comum",
    vProd: numeroCru(-1),
    valorBem: numeroCru(-1),
    vServ: numeroCru(-1),
  };
  return [rota.baseUnificada, rota.baseNfse, rota.baseCbsIbs, rota.baseSeletivo].flatMap((caminho) => {
    const nome = caminho.split("/").at(-1);
    return [caso(`vazio ${nome}`, caminho, {}), caso(`negativo ${nome}`, caminho, negativa)];
  });
}

export function casosBaseDeCalculo(contexto) {
  const sorteio = contexto.novoSorteio("base-calculo");
  return [
    ...casosDaUnificada(sorteio),
    ...casosDeMercadorias(sorteio),
    ...repetir(180, (i) => casoDeNfse(sorteio, i)),
    ...casosVaziosENegativos(),
  ];
}
