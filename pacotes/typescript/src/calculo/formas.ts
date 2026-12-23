import type { Decimal } from "../nucleo/decimal.js";
import type { Campo, Forma } from "../nucleo/entrada.js";
import { formaComponentes, type Componentes } from "../base/formas.js";
import { LIMITE_DE_LISTA } from "../nucleo/json.js";

const P = "br.gov.serpro.rtc.api.model.input.";

export interface AliquotasNominais {
  cbs?: Decimal;
  ibsEstadual?: Decimal;
  ibsMunicipal?: Decimal;
  impostoSeletivo?: { adValorem?: Decimal; adRem?: Decimal };
}
export interface ImpostoSeletivo {
  cst: string;
  cClassTrib: string;
  baseCalculo?: Decimal;
  quantidade?: Decimal;
  unidade?: string;
  impostoInformado?: Decimal;
}
export interface Item {
  numero: number;
  ncm?: string;
  nbs?: string;
  cst: string;
  cClassTrib: string;
  baseCalculo?: Decimal;
  quantidade?: Decimal;
  unidade?: string;
  impostoSeletivo?: ImpostoSeletivo;
  tributacaoRegular?: { cst: string; cClassTrib: string };
  gComponentesBC?: Componentes;
  aliquotasNominais?: AliquotasNominais;
}
export interface Operacao {
  id: string;
  versao: string;
  dhFatoGerador?: string;
  dataHoraEmissao?: string;
  municipio: number;
  uf?: string;
  tpDoc?: number;
  gCompraGov?: { tpEnteGov: number; tpOperGov?: number };
  itens: Item[];
}

export const codigo = (tamanho: number, obrigatorio = true): Campo => ({ t: "texto", obrigatorio, digitos: true, tamanho: [tamanho, tamanho] });
const nominal: Campo = { t: "decimal", positivo: true, casas: [3, 4], maximo: "100.00" };
const valorEntrada: Campo = { t: "decimal", positivo: true, casas: [13, 2] };

const aliquotasNominais: Forma = {
  nome: P + "AliquotasNominaisInput",
  campos: {
    cbs: nominal,
    ibsEstadual: nominal,
    ibsMunicipal: nominal,
    impostoSeletivo: { t: "objeto", forma: { nome: P + "AliquotasNominaisImpostoSeletivo", campos: { adValorem: nominal, adRem: { t: "decimal", minimo: "0.00" } } } },
  },
};

const item: Forma = {
  nome: P + "ItemOperacaoInput",
  campos: {
    numero: { t: "inteiro", obrigatorio: true, min: 1, max: 9999999 },
    ncm: { t: "texto" },
    nbs: { t: "texto" },
    cst: codigo(3),
    cClassTrib: codigo(6),
    baseCalculo: valorEntrada,
    quantidade: { t: "decimal", casas: [11, 4] },
    unidade: { t: "texto" },
    impostoSeletivo: {
      t: "objeto",
      forma: {
        nome: P + "ImpostoSeletivoInput",
        campos: {
          cst: codigo(3),
          cClassTrib: codigo(6),
          baseCalculo: { ...valorEntrada, obrigatorio: true },
          quantidade: { t: "decimal", positivo: true, casas: [11, 4] },
          unidade: { t: "texto" },
          impostoInformado: valorEntrada,
        },
      },
    },
    tributacaoRegular: { t: "objeto", forma: { nome: P + "TributacaoRegularInput", campos: { cst: codigo(3), cClassTrib: codigo(6) } } },
    gComponentesBC: { t: "objeto", forma: formaComponentes },
    aliquotasNominais: { t: "objeto", forma: aliquotasNominais },
  },
};

export const tpEnteGov: Campo = { t: "enum", obrigatorio: true, tipo: P + "calculadora.enumeration.TipoEnteGovernamental", valores: [1, 2, 3, 4, 5, 6] };
export const tpOperGov: Campo = { t: "enum", tipo: P + "calculadora.enumeration.TipoOperacaoGovernamental", valores: [1, 2, 3, 4, 5] };

export const formaOperacao: Forma = {
  nome: P + "OperacaoInput",
  campos: {
    id: { t: "texto", obrigatorio: true },
    versao: { t: "texto", obrigatorio: true },
    dhFatoGerador: { t: "dataHora" },
    dataHoraEmissao: { t: "dataHora" },
    municipio: { t: "inteiro", longo: true, obrigatorio: true, min: 0, max: 9999999 },
    uf: { t: "texto", tamanho: [2, 2] },
    tpDoc: { t: "inteiro", min: 1, max: 999 },
    gCompraGov: { t: "objeto", forma: { nome: P + "CompraGovernamentalInput", campos: { tpEnteGov, tpOperGov } } },
    itens: { t: "lista", naoVazia: true, maximo: LIMITE_DE_LISTA, forma: item },
  },
};
