import { formaComponentes } from "../base/formas.js";
import type { Decimal } from "../nucleo/decimal.js";
import type { Campo, Forma } from "../nucleo/entrada.js";
import { LIMITE_DE_LISTA } from "../nucleo/json.js";
import { PACOTE_DE_ENTRADA as PACOTE } from "../nucleo/rota.js";
import type { ItemOperacao, Operacao as OperacaoPublica } from "../tipos.js";

export type Item = ItemOperacao<Decimal>;
export type Operacao = OperacaoPublica<Decimal>;

const campoDeCodigo = (digitos: number): Campo => ({
  especie: "texto",
  obrigatorio: true,
  digitos: true,
  tamanho: { minimo: digitos, maximo: digitos },
});
const aliquotaNominal: Campo = {
  especie: "decimal",
  naoNegativo: true,
  casas: { inteiras: 3, decimais: 4 },
  maximo: "100.00",
};
const valorMonetario: Campo = { especie: "decimal", naoNegativo: true, casas: { inteiras: 13, decimais: 2 } };
const quantidadeTributavel: Campo = { especie: "decimal", casas: { inteiras: 11, decimais: 4 } };

const aliquotasNominais: Forma = {
  nome: `${PACOTE}AliquotasNominaisInput`,
  campos: {
    cbs: aliquotaNominal,
    ibsEstadual: aliquotaNominal,
    ibsMunicipal: aliquotaNominal,
    impostoSeletivo: {
      especie: "objeto",
      forma: {
        nome: `${PACOTE}AliquotasNominaisImpostoSeletivo`,
        campos: { adValorem: aliquotaNominal, adRem: { especie: "decimal", minimo: "0.00" } },
      },
    },
  },
};

const impostoSeletivo: Forma = {
  nome: `${PACOTE}ImpostoSeletivoInput`,
  campos: {
    cst: campoDeCodigo(3),
    cClassTrib: campoDeCodigo(6),
    baseCalculo: { ...valorMonetario, obrigatorio: true },
    quantidade: { ...quantidadeTributavel, naoNegativo: true },
    unidade: { especie: "texto" },
    impostoInformado: valorMonetario,
  },
};

const tributacaoRegular: Forma = {
  nome: `${PACOTE}TributacaoRegularInput`,
  campos: { cst: campoDeCodigo(3), cClassTrib: campoDeCodigo(6) },
};

const item: Forma = {
  nome: `${PACOTE}ItemOperacaoInput`,
  campos: {
    numero: { especie: "inteiro", obrigatorio: true, min: 1, max: 9999999 },
    ncm: { especie: "texto" },
    nbs: { especie: "texto" },
    cst: campoDeCodigo(3),
    cClassTrib: campoDeCodigo(6),
    baseCalculo: valorMonetario,
    quantidade: quantidadeTributavel,
    unidade: { especie: "texto" },
    impostoSeletivo: { especie: "objeto", forma: impostoSeletivo },
    tributacaoRegular: { especie: "objeto", forma: tributacaoRegular },
    gComponentesBC: { especie: "objeto", forma: formaComponentes },
    aliquotasNominais: { especie: "objeto", forma: aliquotasNominais },
  },
};

const compraGovernamental: Forma = {
  nome: `${PACOTE}CompraGovernamentalInput`,
  campos: {
    tpEnteGov: {
      especie: "enum",
      obrigatorio: true,
      tipo: `${PACOTE}calculadora.enumeration.TipoEnteGovernamental`,
      valores: [1, 2, 3, 4, 5, 6],
    },
    tpOperGov: {
      especie: "enum",
      tipo: `${PACOTE}calculadora.enumeration.TipoOperacaoGovernamental`,
      valores: [1, 2, 3, 4, 5],
    },
  },
};

export const formaOperacao: Forma = {
  nome: `${PACOTE}OperacaoInput`,
  campos: {
    id: { especie: "texto", obrigatorio: true },
    versao: { especie: "texto", obrigatorio: true },
    dhFatoGerador: { especie: "dataHora" },
    dataHoraEmissao: { especie: "dataHora" },
    municipio: { especie: "inteiro", longo: true, obrigatorio: true, min: 0, max: 9999999 },
    uf: { especie: "texto", tamanho: { minimo: 2, maximo: 2 } },
    tpDoc: { especie: "inteiro", min: 1, max: 999 },
    gCompraGov: { especie: "objeto", forma: compraGovernamental },
    itens: { especie: "lista", naoVazia: true, maximo: LIMITE_DE_LISTA, forma: item },
  },
};
