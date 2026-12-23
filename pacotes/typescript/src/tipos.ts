/** Número ou texto decimal; use texto quando as casas importarem. */
export type Valor = number | string;

/** `rawJSON` ou texto quando o valor não cabe em `number` sem perda. */
export type NumeroExato = number | string | { readonly rawJSON: string };

/** Parcelas do documento fiscal que formam a base de cálculo. */
export interface Componentes<N = Valor> {
  vProd?: N;
  vFrete?: N;
  vSeg?: N;
  vOutro?: N;
  vII?: N;
  vIS?: N;
  vDesc?: N;
  vPIS?: N;
  vCOFINS?: N;
  vICMS?: N;
  vICMSUFDest?: N;
  vFCP?: N;
  vFCPUFDest?: N;
  vICMSMono?: N;
  vISSQN?: N;
}

/** Item da operação do regime geral. */
export interface ItemOperacao<N = Valor> {
  numero: number;
  ncm?: string;
  nbs?: string;
  cst: string;
  cClassTrib: string;
  baseCalculo?: N;
  quantidade?: N;
  unidade?: string;
  impostoSeletivo?: {
    cst: string;
    cClassTrib: string;
    baseCalculo: N;
    quantidade?: N;
    unidade?: string;
    impostoInformado?: N;
  };
  tributacaoRegular?: { cst: string; cClassTrib: string };
  gComponentesBC?: Componentes<N>;
  /** Alíquotas em percentual; `adRem` é um valor em reais por unidade. */
  aliquotasNominais?: {
    cbs?: N;
    ibsEstadual?: N;
    ibsMunicipal?: N;
    impostoSeletivo?: { adValorem?: N; adRem?: N };
  };
}

/** Entrada do regime geral. */
export interface Operacao<N = Valor> {
  id: string;
  versao: string;
  /** AAAA-MM-DDTHH:mm:ss seguido de Z ou ±HH:mm, sem milissegundos. Prevalece sobre `dataHoraEmissao`. */
  dhFatoGerador?: string;
  /** AAAA-MM-DDTHH:mm:ss seguido de Z ou ±HH:mm, sem milissegundos. */
  dataHoraEmissao?: string;
  /** Código IBGE. */
  municipio: number;
  uf?: string;
  tpDoc?: number;
  gCompraGov?: { tpEnteGov: 1 | 2 | 3 | 4 | 5 | 6; tpOperGov?: 1 | 2 | 3 | 4 | 5 };
  itens: ItemOperacao<N>[];
}

/** Redução de alíquota. */
export interface Reducao<N = string> {
  pRedAliq: N;
  pAliqEfet: N;
}

/** Parcela diferida do tributo. */
export interface Diferimento<N = string> {
  pDif: N;
  vDif: N;
}

interface GrupoTributo<N> {
  gDif?: Diferimento<N> | undefined;
  gRed?: Reducao<N> | undefined;
}

/** Grupo de IBS e CBS do item. */
export interface GrupoIbsCbs<N = string> {
  vBC: N;
  gIBSUF?: (GrupoTributo<N> & { pIBSUF: N; vIBSUF: N }) | undefined;
  gIBSMun?: (GrupoTributo<N> & { pIBSMun: N; vIBSMun: N }) | undefined;
  vIBS: N;
  gCBS?: (GrupoTributo<N> & { pCBS: N; vCBS: N }) | undefined;
  gTribRegular?:
    | {
        CSTReg: string;
        cClassTribReg: string;
        pAliqEfetRegIBSUF: N;
        vTribRegIBSUF: N;
        pAliqEfetRegIBSMun: N;
        vTribRegIBSMun: N;
        pAliqEfetRegCBS: N;
        vTribRegCBS: N;
      }
    | undefined;
  gTribCompraGov?:
    | {
        pAliqIBSUF: N;
        vTribIBSUF: N;
        pAliqIBSMun: N;
        vTribIBSMun: N;
        pAliqCBS: N;
        vTribCBS: N;
      }
    | undefined;
}

/** Grupo da tributação monofásica do item. */
export interface GrupoMonofasico<N = string> {
  gMonoPadrao?: { qBCMono: N; adRemIBS: N; adRemCBS: N; vIBSMono: N; vCBSMono: N } | undefined;
  gMonoReten?: { qBCMonoReten: N; adRemIBSReten: N; vIBSMonoReten: N; adRemCBSReten: N; vCBSMonoReten: N } | undefined;
  gMonoRet?: { qBCMonoRet: N; adRemIBSRet: N; vIBSMonoRet: N; adRemCBSRet: N; vCBSMonoRet: N } | undefined;
  gMonoDif?: { pDifIBS: N; vIBSMonoDif: N; pDifCBS: N; vCBSMonoDif: N } | undefined;
  vTotIBSMonoItem: N;
  vTotCBSMonoItem: N;
}

/** Tributos de um item. */
export interface TributacaoDoItem<N = string> {
  IS?:
    | {
        CSTIS: string;
        cClassTribIS: string;
        vBCIS: N;
        pIS?: N | undefined;
        pISEspec?: N | undefined;
        adRemIS?: N | undefined;
        uTrib?: string | undefined;
        qTrib?: N | undefined;
        vIS?: N | undefined;
        memoriaCalculo: string;
      }
    | undefined;
  IBSCBS: {
    CST: string;
    cClassTrib: string;
    gIBSCBS?: GrupoIbsCbs<N> | undefined;
    gIBSCBSMono?: GrupoMonofasico<N> | undefined;
    memoriaCalculo: { cbs?: string | undefined; ibsUF?: string | undefined; ibsMun?: string | undefined };
  };
}

/** Soma dos tributos da operação. */
export interface TotalDaOperacao<N = string> {
  tribCalc: {
    ISTot?: { vIS: N } | undefined;
    IBSCBSTot: {
      vBCIBSCBS: N;
      gIBS: {
        gIBSUF: { vDif: N; vDevTrib: N; vIBSUF: N };
        gIBSMun: { vDif: N; vDevTrib: N; vIBSMun: N };
        vIBS: N;
        vCredPres: N;
        vCredPresCondSus: N;
      };
      gCBS: { vDif: N; vDevTrib: N; vCBS: N; vCredPres: N; vCredPresCondSus: N };
      gMono: { vIBSMono: N; vCBSMono: N; vIBSMonoReten: N; vCBSMonoReten: N; vIBSMonoRet: N; vCBSMonoRet: N };
    };
  };
}

/** Dados da compra governamental da operação. */
export interface CabecalhoDaOperacao<N = string> {
  gCompraGov: { tpEnteGov: number; pRedutor: N; tpOperGov?: number | undefined };
}

/** Resultado do regime geral. */
export interface Roc {
  oper?: CabecalhoDaOperacao;
  objetos: { nObj: number; tribCalc: TributacaoDoItem; calculoSimulado: boolean }[];
  total: TotalDaOperacao;
}

/** Problema apontado num campo da entrada. */
export interface ErroDeItem {
  type: string;
  title: string;
  code: string;
  pointer: string;
  detail: string;
}

/** Estado de um item calculado item a item. */
export type EstadoItem =
  "CALCULADO" | "CALCULO_SIMULADO" | "INCONSISTENCIA_ENTRADA" | "NAO_IMPLEMENTADO" | "FALHA_TECNICA";

/** Resultado item a item, com o estado de cada um. */
export interface Observacao {
  oper?: CabecalhoDaOperacao;
  objetos: {
    nObj: number;
    estadoItem: EstadoItem;
    tribCalc?: TributacaoDoItem;
    erros?: ErroDeItem[];
  }[];
  total?: TotalDaOperacao;
}

/** Entrada do pedágio. */
export interface OperacaoPedagio<N = Valor> {
  /** AAAA-MM-DDTHH:mm:ss seguido de Z ou ±HH:mm, sem milissegundos. */
  dataHoraEmissao: string;
  codigoMunicipioOrigem: number;
  ufMunicipioOrigem: string;
  cst: string;
  cClassTrib: string;
  baseCalculo: N;
  trechos: { numero: number; municipio: number; uf: string; extensao: N }[];
}

/** Alíquotas e tributo de um trecho do pedágio. */
export interface TributoTrecho {
  aliquota: NumeroExato;
  aliquotaEfetiva: NumeroExato;
  tributoCalculado: NumeroExato;
}

/** Total de um tributo no pedágio. */
export interface TotalTributoPedagio {
  baseCalculo: string;
  valorApurado: string;
  valorDevido: string;
  valorTributo: string;
}

/** Resultado do pedágio, com os totais e o rateio por trecho. */
export interface SaidaPedagio {
  baseCalculo: NumeroExato;
  cClassTrib: string;
  cst: string;
  dataHoraEmissao: string;
  extensaoTotal: NumeroExato;
  municipioOrigem: number;
  total: {
    cbsTotal: TotalTributoPedagio;
    ibsEstadualTotal: TotalTributoPedagio;
    ibsMunicipalTotal: TotalTributoPedagio;
  };
  trechos: {
    baseCalculo: NumeroExato;
    cbs: TributoTrecho;
    extensaoTrecho: NumeroExato;
    ibsEstadual: TributoTrecho;
    ibsMunicipal: TributoTrecho;
    municipio: number;
    numero: number;
    uf: string;
  }[];
  ufMunicipioOrigem: string;
}

/** Entrada da modalidade `base-calculo-unificada`. */
export interface EntradaBaseUnificada<N = Valor> extends Componentes<N> {
  anoFatoGerador: number;
  tipoDocumento: number;
  natureza: "BEM" | "SERVICO";
}

/** Entrada da modalidade `base-calculo-unificada-nfse`. */
export interface EntradaBaseNfse<N = Valor> {
  anoFatoGerador: number;
  opSimpNac: 1 | 2 | 3 | 4;
  situacao: "comum" | "salaoParceiro" | "locacao9903";
  vServ?: N;
  vDescIncond?: N;
  vISSQN?: N;
  vPIS?: N;
  vCOFINS?: N;
  regApIBSCBSSN?: 1 | 2 | 3;
  documentos?: { tpAjusteBC: string; vAjusteAplic: N; xTpAjusteBC?: string }[];
  locacao?: { pCopropriedade: N; vTotOper: N; vDescIncondTot: N; somaAjustesLocImoveis: N };
}

interface ParcelasComuns<N> {
  anoFatoGerador: number;
  valorBem?: N;
  ajusteAcrescimos?: N;
  juros?: N;
  multas?: N;
  encargos?: N;
  outrosTributos?: N;
  demaisImportancias?: N;
  cosip?: N;
  ipi?: N;
  descontoIncondicional?: N;
  icms?: N;
  iss?: N;
}

/** Entrada da modalidade `is-mercadorias`. */
export interface EntradaIsMercadorias<N = Valor> extends ParcelasComuns<N> {
  freteCobrado?: N;
  bonificacao?: N;
  devolucaoVendas?: N;
}

/** Entrada da modalidade `cbs-ibs-mercadorias`. */
export interface EntradaCbsIbsMercadorias<N = Valor> extends ParcelasComuns<N> {
  frete?: N;
  impostoSeletivo?: N;
  pis?: N;
  pisImportacao?: N;
  cofins?: N;
  cofinsImportacao?: N;
}

/** Saída da modalidade `base-calculo-unificada`. */
export interface SaidaBaseUnificada {
  avisos: string[];
  baseIS: NumeroExato;
  baseRG: NumeroExato;
  baseSN: NumeroExato;
}

/** Saída da modalidade `base-calculo-unificada-nfse`. */
export interface SaidaBaseNfse {
  avisos: string[];
  baseRG: NumeroExato | null;
  baseSN: NumeroExato | null;
  erros: { codigo: string; mensagem: string }[];
}

/** Saída das modalidades `is-mercadorias` e `cbs-ibs-mercadorias`. */
export interface SaidaBaseMercadorias {
  baseCalculo: NumeroExato;
}

/** Entrada e saída de cada modalidade de base de cálculo. */
export interface ModalidadesDeBase {
  "base-calculo-unificada": [EntradaBaseUnificada, SaidaBaseUnificada];
  "base-calculo-unificada-nfse": [EntradaBaseNfse, SaidaBaseNfse];
  "is-mercadorias": [EntradaIsMercadorias, SaidaBaseMercadorias];
  "cbs-ibs-mercadorias": [EntradaCbsIbsMercadorias, SaidaBaseMercadorias];
}

/** Versões do que foi portado. */
export interface Versao {
  motor: string;
  base: string;
  data: string;
  motorSimples: string;
}
