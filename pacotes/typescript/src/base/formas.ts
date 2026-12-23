import type { Decimal } from "../nucleo/decimal.js";
import type { Campo, Forma } from "../nucleo/entrada.js";
import { LIMITE_DE_LISTA } from "../nucleo/json.js";
import { PACOTE_DE_ENTRADA } from "../nucleo/rota.js";
import type { Componentes as ComponentesDaEntrada, EntradaCbsIbsMercadorias, EntradaIsMercadorias } from "../tipos.js";

export const COMPONENTES = [
  "vProd",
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
] as const;

export type Componentes = ComponentesDaEntrada<Decimal>;

export type CampoDeParcela = Exclude<keyof EntradaIsMercadorias | keyof EntradaCbsIbsMercadorias, "anoFatoGerador">;

export interface Parcelas {
  integra: readonly CampoDeParcela[];
  naoIntegra: readonly CampoDeParcela[];
}

const PACOTE = `${PACOTE_DE_ENTRADA}basecalculo.`;
const inteiroExigido: Campo = { especie: "inteiro", obrigatorio: true };
const inteiroPositivoExigido: Campo = { especie: "inteiro", obrigatorio: true, positivo: true };
const valorOpcional: Campo = { especie: "decimal", naoNegativo: true };
const valorExigido: Campo = { especie: "decimal", obrigatorio: true, naoNegativo: true };

const NATUREZAS = ["BEM", "SERVICO"];
const SEM_ACENTO: Record<string, string> = {
  Á: "A",
  À: "A",
  Ã: "A",
  Ç: "C",
  É: "E",
  Ê: "E",
  Í: "I",
  Ó: "O",
  Ô: "O",
  Õ: "O",
  Ú: "U",
  " ": "_",
};

function normalizarNatureza(texto: string): string | undefined {
  const limpo = texto.toUpperCase().replace(/[ÁÀÃÇÉÊÍÓÔÕÚ ]/g, (letra) => SEM_ACENTO[letra]!);
  return NATUREZAS.includes(limpo) ? limpo : undefined;
}

const camposDe = (nomes: readonly string[], campo: Campo): Record<string, Campo> =>
  Object.fromEntries(nomes.map((nome) => [nome, campo]));

export const formaUnificada: Forma = {
  nome: `${PACOTE}BaseCalculoUnificadaInput`,
  campos: {
    anoFatoGerador: inteiroExigido,
    tipoDocumento: inteiroExigido,
    natureza: { especie: "texto", obrigatorio: true, normalizar: normalizarNatureza },
    ...camposDe(COMPONENTES, { especie: "decimal", naoNegativo: true, em: "componentes" }),
  },
};

export const PARCELAS_IS: Parcelas = {
  integra: [
    "valorBem",
    "ajusteAcrescimos",
    "juros",
    "multas",
    "encargos",
    "freteCobrado",
    "outrosTributos",
    "demaisImportancias",
  ],
  naoIntegra: ["cosip", "ipi", "descontoIncondicional", "bonificacao", "devolucaoVendas", "icms", "iss"],
};

export const PARCELAS_CIBS: Parcelas = {
  integra: [
    "valorBem",
    "ajusteAcrescimos",
    "juros",
    "multas",
    "encargos",
    "frete",
    "impostoSeletivo",
    "outrosTributos",
    "demaisImportancias",
  ],
  naoIntegra: [
    "cosip",
    "ipi",
    "descontoIncondicional",
    "pis",
    "pisImportacao",
    "cofins",
    "cofinsImportacao",
    "icms",
    "iss",
  ],
};

const formaDeMercadorias = (nome: string, { integra, naoIntegra }: Parcelas): Forma => ({
  nome: `${PACOTE}${nome}`,
  campos: { anoFatoGerador: inteiroPositivoExigido, ...camposDe([...integra, ...naoIntegra], valorOpcional) },
});

export const formaIs = formaDeMercadorias("BaseCalculoISMercadoriasInput", PARCELAS_IS);
export const formaCibs = formaDeMercadorias("BaseCalculoCibsInput", PARCELAS_CIBS);

const campoEnumerado = (enumeracao: string, valores: number[]): Campo => {
  const tipo = `${PACOTE}enumeration.${enumeracao}`;
  return {
    especie: "enum",
    tipo,
    valores,
    mensagem: (valor) =>
      `Cannot construct instance of \`${tipo}\`, problem: Código inválido para ${enumeracao}: ${valor}`,
  };
};

const formaDocumento: Forma = {
  nome: `${PACOTE}DocumentoAjusteNfseInput`,
  campos: {
    tpAjusteBC: { especie: "texto", naoEmBranco: true },
    vAjusteAplic: valorExigido,
    xTpAjusteBC: { especie: "texto" },
  },
};

const formaLocacao: Forma = {
  nome: `${PACOTE}LocacaoNfseInput`,
  campos: camposDe(["pCopropriedade", "vTotOper", "vDescIncondTot", "somaAjustesLocImoveis"], valorExigido),
};

export const formaNfse: Forma = {
  nome: `${PACOTE}BaseCalculoUnificadaNfseInput`,
  campos: {
    anoFatoGerador: inteiroExigido,
    opSimpNac: { ...campoEnumerado("OpcaoSimplesNacional", [1, 2, 3, 4]), obrigatorio: true },
    situacao: {
      especie: "enum",
      obrigatorio: true,
      tipo: `${PACOTE}enumeration.SituacaoOperacaoNfse`,
      valores: ["comum", "salaoParceiro", "locacao9903"],
      porPosicao: true,
    },
    ...camposDe(["vServ", "vDescIncond", "vISSQN", "vPIS", "vCOFINS"], { especie: "decimal" }),
    regApIBSCBSSN: campoEnumerado("RegimeApuracaoIbsCbsSN", [1, 2, 3]),
    documentos: {
      especie: "lista",
      maximo: LIMITE_DE_LISTA,
      excesso: "Lista de documentos inválida",
      forma: formaDocumento,
    },
    locacao: { especie: "objeto", forma: formaLocacao },
  },
};

export const formaComponentes: Forma = {
  nome: `${PACOTE}ComponentesBaseCalculoInput`,
  campos: camposDe(COMPONENTES, valorOpcional),
};
