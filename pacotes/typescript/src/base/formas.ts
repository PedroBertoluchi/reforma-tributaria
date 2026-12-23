import type { Decimal } from "../nucleo/decimal.js";
import type { Campo, Forma } from "../nucleo/entrada.js";
import { LIMITE_DE_LISTA } from "../nucleo/json.js";

export const COMPONENTES = ["vProd", "vFrete", "vSeg", "vOutro", "vII", "vIS", "vDesc", "vPIS", "vCOFINS", "vICMS", "vICMSUFDest", "vFCP", "vFCPUFDest", "vICMSMono", "vISSQN"] as const;

export type Componentes = Partial<Record<(typeof COMPONENTES)[number], Decimal>>;

const PACOTE = "br.gov.serpro.rtc.api.model.input.basecalculo.";
const ano: Campo = { t: "inteiro", obrigatorio: true };
const anoPositivo: Campo = { t: "inteiro", obrigatorio: true, positivo: true };
const valor: Campo = { t: "decimal", positivo: true };
const exigido: Campo = { t: "decimal", obrigatorio: true, positivo: true };

const NATUREZAS = ["BEM", "SERVICO"];
const SEM_ACENTO: Record<string, string> = { Á: "A", À: "A", Ã: "A", Ç: "C", É: "E", Ê: "E", Í: "I", Ó: "O", Ô: "O", Õ: "O", Ú: "U", " ": "_" };

function natureza(v: string): string | undefined {
  const limpo = v.toUpperCase().replace(/[ÁÀÃÇÉÊÍÓÔÕÚ ]/g, (c) => SEM_ACENTO[c]!);
  return NATUREZAS.includes(limpo) ? limpo : undefined;
}

export const formaUnificada: Forma = {
  nome: `${PACOTE}BaseCalculoUnificadaInput`,
  campos: {
    anoFatoGerador: ano,
    tipoDocumento: ano,
    natureza: { t: "texto", obrigatorio: true, normalizar: natureza },
    ...Object.fromEntries(COMPONENTES.map((n): [string, Campo] => [n, { t: "decimal", positivo: true, em: "componentes" }])),
  },
};

type Parcelas = { integra: readonly string[]; naoIntegra: readonly string[] };

export const PARCELAS_IS: Parcelas = {
  integra: ["valorBem", "ajusteAcrescimos", "juros", "multas", "encargos", "freteCobrado", "outrosTributos", "demaisImportancias"],
  naoIntegra: ["cosip", "ipi", "descontoIncondicional", "bonificacao", "devolucaoVendas", "icms", "iss"],
};

export const PARCELAS_CIBS: Parcelas = {
  integra: ["valorBem", "ajusteAcrescimos", "juros", "multas", "encargos", "frete", "impostoSeletivo", "outrosTributos", "demaisImportancias"],
  naoIntegra: ["cosip", "ipi", "descontoIncondicional", "pis", "pisImportacao", "cofins", "cofinsImportacao", "icms", "iss"],
};

const mercadorias = (nome: string, parcelas: Parcelas): Forma => ({
  nome: `${PACOTE}${nome}`,
  campos: { anoFatoGerador: anoPositivo, ...Object.fromEntries([...parcelas.integra, ...parcelas.naoIntegra].map((n): [string, Campo] => [n, valor])) },
});

export const formaIs = mercadorias("BaseCalculoISMercadoriasInput", PARCELAS_IS);
export const formaCibs = mercadorias("BaseCalculoCibsInput", PARCELAS_CIBS);

const codigo = (tipo: string, valores: number[]): Campo => ({
  t: "enum",
  tipo: `${PACOTE}enumeration.${tipo}`,
  valores,
  mensagem: (v) => `Cannot construct instance of \`${PACOTE}enumeration.${tipo}\`, problem: Código inválido para ${tipo}: ${v}`,
});

const formaDocumento: Forma = {
  nome: `${PACOTE}DocumentoAjusteNfseInput`,
  campos: { tpAjusteBC: { t: "texto", emBranco: true }, vAjusteAplic: exigido, xTpAjusteBC: { t: "texto" } },
};

const formaLocacao: Forma = {
  nome: `${PACOTE}LocacaoNfseInput`,
  campos: { pCopropriedade: exigido, vTotOper: exigido, vDescIncondTot: exigido, somaAjustesLocImoveis: exigido },
};

export const formaNfse: Forma = {
  nome: `${PACOTE}BaseCalculoUnificadaNfseInput`,
  campos: {
    anoFatoGerador: ano,
    opSimpNac: { ...codigo("OpcaoSimplesNacional", [1, 2, 3, 4]), obrigatorio: true },
    situacao: { t: "enum", obrigatorio: true, tipo: `${PACOTE}enumeration.SituacaoOperacaoNfse`, valores: ["comum", "salaoParceiro", "locacao9903"], porPosicao: true },
    vServ: { t: "decimal" },
    vDescIncond: { t: "decimal" },
    vISSQN: { t: "decimal" },
    vPIS: { t: "decimal" },
    vCOFINS: { t: "decimal" },
    regApIBSCBSSN: codigo("RegimeApuracaoIbsCbsSN", [1, 2, 3]),
    documentos: { t: "lista", maximo: LIMITE_DE_LISTA, excesso: "Lista de documentos inválida", forma: formaDocumento },
    locacao: { t: "objeto", forma: formaLocacao },
  },
};

export const formaComponentes: Forma = {
  nome: `${PACOTE}ComponentesBaseCalculoInput`,
  campos: Object.fromEntries(COMPONENTES.map((n): [string, Campo] => [n, { t: "decimal", positivo: true }])),
};
