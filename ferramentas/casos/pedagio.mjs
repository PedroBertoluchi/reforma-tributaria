import { casoDaPasta, repetir } from "./caso.mjs";
import { TRIBUTACAO_INTEGRAL } from "./consultas.mjs";
import { rota } from "./contexto.mjs";
import { decimal, numeroCru } from "./numeros.mjs";
import { dataNoAno, dataQualquer, dinheiro } from "./sorteio.mjs";

const ESTRAGOS_DO_PEDAGIO = {
  "trecho duplicado": ({ trechos }) => {
    trechos.push({ ...trechos[0] });
  },
  "numero zero": ({ trechos }) => {
    trechos[0].numero = 0;
  },
  "sem trechos": (pedagio) => {
    pedagio.trechos = [];
  },
  "sem base": (pedagio) => {
    pedagio.baseCalculo = undefined;
  },
  "base negativa": (pedagio) => {
    pedagio.baseCalculo = numeroCru("-1.00");
  },
  "base com tres casas": (pedagio) => {
    pedagio.baseCalculo = numeroCru("1.001");
  },
  "origem de outra UF": (pedagio) => {
    pedagio.ufMunicipioOrigem = pedagio.ufMunicipioOrigem === "SP" ? "RS" : "SP";
  },
  "trecho com municipio inexistente": ({ trechos }) => {
    trechos[0].municipio = 1234567;
  },
  "extensao zero": ({ trechos }) =>
    trechos.forEach((trecho) => {
      trecho.extensao = numeroCru("0");
    }),
  "extensao negativa": ({ trechos }) => {
    trechos[0].extensao = numeroCru("-10");
  },
  "sem extensao": ({ trechos }) => {
    trechos[0].extensao = undefined;
  },
  "cst curto": (pedagio) => {
    pedagio.cst = "00";
  },
  "cClassTrib qualquer": (pedagio) => Object.assign(pedagio, { cst: "999", cClassTrib: "999999" }),
  "sem data": (pedagio) => {
    pedagio.dataHoraEmissao = undefined;
  },
  "ano fora da tabela": (pedagio) => {
    pedagio.dataHoraEmissao = "2025-05-05T12:00:00-03:00";
  },
};

const caso = casoDaPasta("pedagio");

function sortearTrecho(contexto, sorteio, numero) {
  const local = contexto.municipio(sorteio);
  const extensao = sorteio.um([
    numeroCru(1),
    numeroCru(decimal(sorteio.inteiro(1, 50000), 2)),
    numeroCru(decimal(sorteio.inteiro(1, 900), 3)),
    numeroCru(3),
  ]);
  return { numero, municipio: local.codigo, uf: local.uf, extensao };
}

function sortearPedagio(contexto, sorteio, i) {
  const data = i % 8 === 0 ? dataQualquer(sorteio) : dataNoAno(sorteio, 2026);
  const origem = contexto.municipio(sorteio);
  const trechos = repetir(sorteio.inteiro(1, i % 10 === 0 ? 12 : 5), (k) => {
    const trecho = sortearTrecho(contexto, sorteio, k + 1);
    return i % 3 === 0 ? { ...trecho, extensao: numeroCru("1") } : trecho;
  });
  if (i % 5 === 0) trechos.reverse();
  return {
    dataHoraEmissao: `${data}T12:00:00-03:00`,
    codigoMunicipioOrigem: origem.codigo,
    ufMunicipioOrigem: origem.uf,
    ...TRIBUTACAO_INTEGRAL,
    baseCalculo: i % 3 === 0 ? numeroCru(decimal(sorteio.inteiro(1, 5000), 2)) : dinheiro(sorteio),
    trechos,
  };
}

export function casosPedagio(contexto) {
  const sorteio = contexto.novoSorteio("pedagio");
  const rateios = repetir(120, (i) => caso(`rateio ${i}`, rota.pedagio, sortearPedagio(contexto, sorteio, i)));
  const estragados = Object.entries(ESTRAGOS_DO_PEDAGIO).map(([nome, estragar]) => {
    const pedagio = sortearPedagio(contexto, sorteio, 1);
    estragar(pedagio);
    return caso(nome, rota.pedagio, pedagio);
  });
  return [...rateios, ...estragados];
}
