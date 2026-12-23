import type { Decimal } from "../nucleo/decimal.js";
import type { Forma } from "../nucleo/entrada.js";
import { LIMITE_DE_LISTA } from "../nucleo/json.js";

export interface TrechoPedagio {
  numero: number;
  municipio: number;
  uf: string;
  extensao: Decimal;
}

export interface OperacaoPedagio {
  dataHoraEmissao: string;
  codigoMunicipioOrigem: number;
  ufMunicipioOrigem: string;
  cst: string;
  cClassTrib: string;
  baseCalculo: Decimal;
  trechos: (TrechoPedagio | undefined)[];
}

const PACOTE = "br.gov.serpro.rtc.api.model.input.pedagio.";

const formaTrecho: Forma = {
  nome: PACOTE + "TrechoPedagioInput",
  campos: {
    numero: { t: "inteiro", obrigatorio: true, min: 1 },
    municipio: { t: "inteiro", obrigatorio: true, min: 0, max: 9999999, longo: true },
    uf: { t: "texto", obrigatorio: true, tamanho: [2, 2] },
    extensao: { t: "decimal", obrigatorio: true },
  },
};

export const formaPedagio: Forma = {
  nome: PACOTE + "PedagioInput",
  campos: {
    dataHoraEmissao: { t: "dataHora", obrigatorio: true },
    codigoMunicipioOrigem: { t: "inteiro", obrigatorio: true, min: 0, max: 9999999, longo: true },
    ufMunicipioOrigem: { t: "texto", obrigatorio: true, tamanho: [2, 2] },
    cst: { t: "texto", obrigatorio: true, tamanho: [3, 3] },
    cClassTrib: { t: "texto", obrigatorio: true, tamanho: [6, 6] },
    baseCalculo: { t: "decimal", obrigatorio: true, positivo: true, casas: [13, 2] },
    trechos: { t: "lista", naoVazia: true, maximo: LIMITE_DE_LISTA, excesso: "Quantidade de trechos acima do limite", forma: formaTrecho },
  },
};
