import type { Decimal } from "../nucleo/decimal.js";
import type { Campo, Forma } from "../nucleo/entrada.js";
import { LIMITE_DE_LISTA } from "../nucleo/json.js";
import { PACOTE_DE_ENTRADA } from "../nucleo/rota.js";
import type { OperacaoPedagio as EntradaDePedagio } from "../tipos.js";

export type TrechoPedagio = EntradaDePedagio<Decimal>["trechos"][number];

export type OperacaoPedagio = Omit<EntradaDePedagio<Decimal>, "trechos"> & {
  trechos: (TrechoPedagio | undefined)[];
};

const PACOTE = `${PACOTE_DE_ENTRADA}pedagio.`;

const municipio: Campo = { especie: "inteiro", obrigatorio: true, min: 0, max: 9999999, longo: true };
const uf: Campo = { especie: "texto", obrigatorio: true, tamanho: { minimo: 2, maximo: 2 } };

const formaTrecho: Forma = {
  nome: `${PACOTE}TrechoPedagioInput`,
  campos: {
    numero: { especie: "inteiro", obrigatorio: true, min: 1 },
    municipio,
    uf,
    extensao: { especie: "decimal", obrigatorio: true },
  },
};

export const formaPedagio: Forma = {
  nome: `${PACOTE}PedagioInput`,
  campos: {
    dataHoraEmissao: { especie: "dataHora", obrigatorio: true },
    codigoMunicipioOrigem: municipio,
    ufMunicipioOrigem: uf,
    cst: { especie: "texto", obrigatorio: true, tamanho: { minimo: 3, maximo: 3 } },
    cClassTrib: { especie: "texto", obrigatorio: true, tamanho: { minimo: 6, maximo: 6 } },
    baseCalculo: { especie: "decimal", obrigatorio: true, naoNegativo: true, casas: { inteiras: 13, decimais: 2 } },
    trechos: {
      especie: "lista",
      naoVazia: true,
      maximo: LIMITE_DE_LISTA,
      excesso: "Quantidade de trechos acima do limite",
      forma: formaTrecho,
    },
  },
};
